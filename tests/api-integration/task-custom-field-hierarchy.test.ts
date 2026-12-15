import { beforeEach, describe, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

type BoardTask = { id: string; parentTask: { id: string } | null };
function taskIds(body: {
  data: {
    columns: Array<{ tasks: BoardTask[] }>;
    plannedTasks: BoardTask[];
    archivedTasks: BoardTask[];
  };
}) {
  return [
    ...body.data.columns.flatMap((column) => column.tasks),
    ...body.data.plannedTasks,
    ...body.data.archivedTasks,
  ];
}

describe("custom field filtering of task hierarchies", () => {
  beforeEach(resetTestDatabase);

  it.each([
    ["only parent", true, false],
    ["only subtask", false, true],
    ["both", true, true],
    ["neither", false, false],
  ])(
    "returns only matching tasks when %s matches",
    async (_scenario, parentMatches, childMatches) => {
      const member = await createWorkspaceMember();
      const { project, columns } = await createProjectFixture({
        workspaceId: member.workspace.id,
      });
      const [parent, child] = await db
        .insert(schema.taskTable)
        .values([
          {
            projectId: project.id,
            title: "Parent",
            isParentTask: true,
            status: columns.todo.slug,
            columnId: columns.todo.id,
            userId: member.user.id,
            number: 1,
          },
          {
            projectId: project.id,
            title: "Child",
            status: "planned",
            userId: member.user.id,
            number: 2,
          },
        ])
        .returning();
      await db.insert(schema.taskRelationTable).values({
        sourceTaskId: parent.id,
        targetTaskId: child.id,
        relationType: "subtask",
      });
      const [field] = await db
        .insert(schema.customFieldDefinitionTable)
        .values({
          projectId: project.id,
          name: "Mes planeado",
          type: "dropdown",
        })
        .returning();
      await db.insert(schema.customFieldValueTable).values([
        {
          fieldId: field.id,
          taskId: parent.id,
          value: parentMatches ? "Marzo" : "Abril",
        },
        {
          fieldId: field.id,
          taskId: child.id,
          value: childMatches ? "Marzo" : "Abril",
        },
      ]);
      mockAuthenticatedSession(member.user);
      const { app } = createApp();
      const query = `customFieldId=${field.id}&customFieldValue=Marzo`;
      const request = (extra = "") =>
        app.request(`/api/task/tasks/${project.id}?${query}${extra}`);
      const response = await request();
      expect(response.status).toBe(200);
      const body = await response.json();
      const expected = [
        parentMatches && parent.id,
        childMatches && child.id,
      ].filter(Boolean);
      expect(body.pagination.total).toBe(expected.length);
      expect(
        taskIds(body)
          .map((task) => task.id)
          .sort(),
      ).toEqual(expected.sort());
      if (childMatches)
        expect(
          taskIds(body).find((task) => task.id === child.id)?.parentTask?.id,
        ).toBe(parent.id);
      const parentOnly = await (await request("&isParentTask=true")).json();
      expect(taskIds(parentOnly).map((task) => task.id)).toEqual(
        parentMatches ? [parent.id] : [],
      );
      const childOnly = await (
        await request(`&parentTaskId=${parent.id}`)
      ).json();
      expect(taskIds(childOnly).map((task) => task.id)).toEqual(
        childMatches ? [child.id] : [],
      );
      const pages: string[] = [];
      for (let page = 1; page <= expected.length; page++) {
        const paginated = await (await request(`&limit=1&page=${page}`)).json();
        expect(paginated.pagination).toMatchObject({
          total: expected.length,
          totalPages: expected.length,
        });
        pages.push(...taskIds(paginated).map((task) => task.id));
      }
      expect(pages.sort()).toEqual(expected.sort());
    },
  );
});
