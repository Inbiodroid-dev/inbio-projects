import { eq } from "drizzle-orm";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  registerMcpTools,
  toMcpToolRegistrar,
} from "../../apps/api/src/mcp/tools";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

describe("task custom field filter", () => {
  beforeEach(resetTestDatabase);

  it("filters before pagination, combines filters and checks project access", async () => {
    const member = await createWorkspaceMember();
    const outsider = await createWorkspaceMember();
    const { project, columns } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const other = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const [field, foreign] = await db
      .insert(schema.customFieldDefinitionTable)
      .values([
        { projectId: project.id, name: "Mes planeado", type: "dropdown" },
        { projectId: other.project.id, name: "Other", type: "text" },
      ])
      .returning();
    const tasks = await db
      .insert(schema.taskTable)
      .values(
        ["Marzo", "Marzo", "Abril"].map((title, index) => ({
          projectId: project.id,
          title,
          status: index === 1 ? "planned" : columns.todo.slug,
          columnId: index === 1 ? null : columns.todo.id,
          userId: member.user.id,
          number: index + 1,
        })),
      )
      .returning();
    await db.insert(schema.customFieldValueTable).values(
      tasks.map((task) => ({
        taskId: task.id,
        fieldId: field.id,
        value: task.title,
      })),
    );
    const session = mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const list = (query = "") =>
      app.request(`/api/task/tasks/${project.id}${query}`);
    const filter = `customFieldId=${field.id}&customFieldValue=Marzo`;
    let response = await list(`?${filter}&limit=1`);
    expect(response.status).toBe(200);
    let body = await response.json();
    expect(body.pagination).toMatchObject({ total: 2, totalPages: 2 });
    const secondPage = await (await list(`?${filter}&limit=1&page=2`)).json();
    expect(secondPage.pagination.total).toBe(2);
    response = await list(`?${filter}&status=planned`);
    body = await response.json();
    expect(body.pagination.total).toBe(1);
    expect(
      body.data.plannedTasks.map((task: { id: string }) => task.id),
    ).toEqual([tasks[1].id]);
    body = await (
      await list(`?customFieldId=${field.id}&customFieldValue=May`)
    ).json();
    expect(body.pagination.total).toBe(0);
    body = await (await list()).json();
    expect(body.pagination.total).toBe(3);
    expect((await list(`?customFieldId=${field.id}`)).status).toBe(400);
    expect((await list("?customFieldValue=Marzo")).status).toBe(400);
    expect(
      (await list(`?customFieldId=${foreign.id}&customFieldValue=Marzo`))
        .status,
    ).toBe(404);
    expect(
      (await list("?customFieldId=missing&customFieldValue=Marzo")).status,
    ).toBe(404);
    const [multi] = await db
      .insert(schema.customFieldDefinitionTable)
      .values({ projectId: project.id, name: "Months", type: "multiselect" })
      .returning();
    await db.insert(schema.customFieldValueTable).values([
      { taskId: tasks[0].id, fieldId: multi.id, value: '["Marzo","Abril"]' },
      { taskId: tasks[1].id, fieldId: multi.id, value: "Marzo,Mayo" },
      { taskId: tasks[2].id, fieldId: multi.id, value: '["Marzoso"]' },
    ]);
    body = await (
      await list(`?customFieldId=${multi.id}&customFieldValue=Marzo`)
    ).json();
    expect(body.pagination.total).toBe(2);
    body = await (
      await list(`?customFieldId=${multi.id}&customFieldValue=Mar`)
    ).json();
    expect(body.pagination.total).toBe(0);

    for (const [type, stored, match, mismatch] of [
      ["number", "1.0", "1.0", "1"],
      ["date", "2026-03-01", "2026-03-01", "2026-03-02"],
      ["text", "Marzo", "Marzo", "marzo"],
      ["boolean", "true", "true", "false"],
    ]) {
      const [typedField] = await db
        .insert(schema.customFieldDefinitionTable)
        .values({ projectId: project.id, name: type, type })
        .returning();
      await db
        .insert(schema.customFieldValueTable)
        .values({ taskId: tasks[0].id, fieldId: typedField.id, value: stored });
      for (const [value, expected] of [
        [match, 1],
        [mismatch, 0],
      ] as const) {
        const result = await (
          await list(
            `?customFieldId=${typedField.id}&customFieldValue=${value}`,
          )
        ).json();
        expect(result.pagination.total).toBe(expected);
      }
    }

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((input, init) =>
        app.request(input instanceof Request ? input : String(input), init),
      );
    const server = new McpServer({ name: "k5-test", version: "1" });
    registerMcpTools(
      toMcpToolRegistrar(server),
      "http://localhost",
      "test-token",
    );
    const client = new Client({ name: "k5-test", version: "1" });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const result = await client.callTool({
        name: "list_tasks",
        arguments: {
          projectId: project.id,
          customFieldId: field.id,
          customFieldValue: "Marzo",
          status: "planned",
        },
      });
      expect(result.isError).toBeFalsy();
      const content = result.content as Array<{ text: string }>;
      expect(JSON.parse(content[0].text).pagination.total).toBe(1);
    } finally {
      await client.close();
      await server.close();
      fetchSpy.mockRestore();
    }
    await db
      .update(schema.projectTable)
      .set({ isPublic: true })
      .where(eq(schema.projectTable.id, project.id));
    const publicBody = await (
      await app.request(`/api/public-project/${project.id}?${filter}`)
    ).json();
    expect(publicBody.pagination.total).toBe(3);
    session.mockRestore();
    mockAuthenticatedSession(outsider.user);
    expect((await list(`?${filter}`)).status).toBe(404);
  });
});
