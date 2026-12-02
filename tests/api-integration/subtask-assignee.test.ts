import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  addMemberToWorkspace,
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

const json = { "content-type": "application/json" };

async function setup() {
  const admin = await createWorkspaceMember({ role: "owner" });
  const other = await addMemberToWorkspace(admin.workspace.id);
  const helper = await addMemberToWorkspace(admin.workspace.id);
  const { project } = await createProjectFixture({
    workspaceId: admin.workspace.id,
  });
  mockAuthenticatedSession(admin.user);
  const { app } = createApp();

  const createTask = async (body: Record<string, unknown>) => {
    const response = await app.request(`/api/task/${project.id}`, {
      method: "POST",
      headers: json,
      body: JSON.stringify({
        description: "",
        priority: "low",
        status: "to-do",
        ...body,
      }),
    });
    return response;
  };
  const idOf = async (response: Response) =>
    ((await response.json()) as { id: string }).id;

  const parentId = await idOf(
    await createTask({
      title: "Parent",
      userId: admin.user.id,
      isParentTask: true,
    }),
  );
  const childId = await idOf(
    await createTask({ title: "Child", parentTaskId: parentId }),
  );

  const assigneeOf = async (taskId: string) =>
    (
      await db.query.taskTable.findFirst({
        where: eq(schema.taskTable.id, taskId),
      })
    )?.userId;
  const collaboratorsOf = async (taskId: string) =>
    (
      await db
        .select({ userId: schema.taskCollaboratorTable.userId })
        .from(schema.taskCollaboratorTable)
        .where(eq(schema.taskCollaboratorTable.taskId, taskId))
    ).map((row) => row.userId);
  const addCollaborators = (taskId: string, userIds: string[]) =>
    app.request(`/api/task/${taskId}/collaborators`, {
      method: "POST",
      headers: json,
      body: JSON.stringify({ userIds }),
    });
  const removeCollaborator = (taskId: string, userId: string) =>
    app.request(`/api/task/${taskId}/collaborators/${userId}`, {
      method: "DELETE",
    });
  const setAssignee = (taskId: string, userId: string) =>
    app.request(`/api/task/assignee/${taskId}`, {
      method: "PUT",
      headers: json,
      body: JSON.stringify({ userId }),
    });

  return {
    admin,
    other,
    helper,
    project,
    app,
    createTask,
    idOf,
    parentId,
    childId,
    assigneeOf,
    collaboratorsOf,
    addCollaborators,
    removeCollaborator,
    setAssignee,
  };
}

describe("API integration: subtask assignees", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("gives a new subtask its parent's assignee", async () => {
    const ctx = await setup();

    expect(await ctx.assigneeOf(ctx.childId)).toBe(ctx.admin.user.id);
  });

  it("rejects a subtask created with a different assignee", async () => {
    const ctx = await setup();

    const response = await ctx.createTask({
      title: "Other",
      parentTaskId: ctx.parentId,
      userId: ctx.other.id,
    });

    expect(response.status).toBe(400);
  });

  it("creates a subtask with its collaborators", async () => {
    const ctx = await setup();
    await ctx.addCollaborators(ctx.parentId, [ctx.other.id, ctx.helper.id]);

    const response = await ctx.createTask({
      title: "With helpers",
      parentTaskId: ctx.parentId,
      collaboratorIds: [ctx.other.id, ctx.helper.id],
    });

    expect(response.status).toBe(200);
    const id = await ctx.idOf(response);
    expect(await ctx.assigneeOf(id)).toBe(ctx.admin.user.id);
    expect((await ctx.collaboratorsOf(id)).sort()).toEqual(
      [ctx.other.id, ctx.helper.id].sort(),
    );
  });

  it("rejects a subtask collaborator who does not collaborate on the parent", async () => {
    const ctx = await setup();
    await ctx.addCollaborators(ctx.parentId, [ctx.other.id]);

    const response = await ctx.createTask({
      title: "Outsider helper",
      parentTaskId: ctx.parentId,
      collaboratorIds: [ctx.other.id, ctx.helper.id],
    });

    expect(response.status).toBe(400);
    expect(((await response.json()) as { message: string }).message).toContain(
      "parent task",
    );
    // Nothing was created for the failed request.
    const titles = (await db.select().from(schema.taskTable)).map(
      (task) => task.title,
    );
    expect(titles).not.toContain("Outsider helper");
  });

  it("only lets the parent's collaborators be added to a subtask", async () => {
    const ctx = await setup();

    const rejected = await ctx.addCollaborators(ctx.childId, [ctx.other.id]);
    expect(rejected.status).toBe(400);
    expect(await ctx.collaboratorsOf(ctx.childId)).toEqual([]);

    await ctx.addCollaborators(ctx.parentId, [ctx.other.id]);
    const accepted = await ctx.addCollaborators(ctx.childId, [ctx.other.id]);
    expect(accepted.status).toBe(200);
    expect(await ctx.collaboratorsOf(ctx.childId)).toEqual([ctx.other.id]);
  });

  it("removes someone from a parent's subtasks when they stop collaborating on it", async () => {
    const ctx = await setup();
    await ctx.addCollaborators(ctx.parentId, [ctx.other.id, ctx.helper.id]);
    await ctx.addCollaborators(ctx.childId, [ctx.other.id, ctx.helper.id]);

    const response = await ctx.removeCollaborator(ctx.parentId, ctx.other.id);

    expect(response.status).toBe(200);
    expect(await ctx.collaboratorsOf(ctx.parentId)).toEqual([ctx.helper.id]);
    expect(await ctx.collaboratorsOf(ctx.childId)).toEqual([ctx.helper.id]);
    const activities = await db
      .select()
      .from(schema.activityTable)
      .where(eq(schema.activityTable.taskId, ctx.childId));
    expect(activities.map((row) => row.type)).toContain("collaborator_removed");
  });

  it("can still remove a subtask collaborator on its own", async () => {
    const ctx = await setup();
    await ctx.addCollaborators(ctx.parentId, [ctx.other.id]);
    await ctx.addCollaborators(ctx.childId, [ctx.other.id]);

    await ctx.removeCollaborator(ctx.childId, ctx.other.id);

    expect(await ctx.collaboratorsOf(ctx.childId)).toEqual([]);
    expect(await ctx.collaboratorsOf(ctx.parentId)).toEqual([ctx.other.id]);
  });

  it("does not let the parent's assignee be a collaborator of a subtask", async () => {
    const ctx = await setup();

    const response = await ctx.createTask({
      title: "Self helper",
      parentTaskId: ctx.parentId,
      collaboratorIds: [ctx.admin.user.id],
    });

    expect(response.status).toBe(400);
  });

  it("cascades a new parent assignee to its subtasks", async () => {
    const ctx = await setup();

    const response = await ctx.setAssignee(ctx.parentId, ctx.other.id);

    expect(response.status).toBe(200);
    expect(await ctx.assigneeOf(ctx.parentId)).toBe(ctx.other.id);
    expect(await ctx.assigneeOf(ctx.childId)).toBe(ctx.other.id);
    // Who held the subtask stays on it, as a collaborator, and so is also a
    // collaborator of the parent: the subtask rule keeps holding.
    expect(await ctx.collaboratorsOf(ctx.childId)).toEqual([ctx.admin.user.id]);
    expect(await ctx.collaboratorsOf(ctx.parentId)).toEqual([
      ctx.admin.user.id,
    ]);
  });

  it("does not keep the new assignee as a collaborator of a subtask", async () => {
    const ctx = await setup();
    await ctx.addCollaborators(ctx.parentId, [ctx.other.id]);
    await ctx.addCollaborators(ctx.childId, [ctx.other.id]);

    await ctx.setAssignee(ctx.parentId, ctx.other.id);

    expect(await ctx.collaboratorsOf(ctx.childId)).not.toContain(ctx.other.id);
    expect(await ctx.collaboratorsOf(ctx.parentId)).not.toContain(ctx.other.id);
  });

  it("refuses to change a subtask's assignee on its own", async () => {
    const ctx = await setup();

    const response = await ctx.setAssignee(ctx.childId, ctx.other.id);

    expect(response.status).toBe(409);
    expect(await ctx.assigneeOf(ctx.childId)).toBe(ctx.admin.user.id);
  });

  it("refuses a bulk assignment that includes a subtask", async () => {
    const ctx = await setup();

    const response = await ctx.app.request("/api/task/bulk", {
      method: "PATCH",
      headers: json,
      body: JSON.stringify({
        taskIds: [ctx.parentId, ctx.childId],
        operation: "updateAssignee",
        value: ctx.other.id,
      }),
    });

    expect(response.status).toBe(409);
    expect(await ctx.assigneeOf(ctx.parentId)).toBe(ctx.admin.user.id);
  });

  it("cascades a bulk assignment of a parent", async () => {
    const ctx = await setup();

    const response = await ctx.app.request("/api/task/bulk", {
      method: "PATCH",
      headers: json,
      body: JSON.stringify({
        taskIds: [ctx.parentId],
        operation: "updateAssignee",
        value: ctx.other.id,
      }),
    });

    expect(response.status).toBe(200);
    expect(await ctx.assigneeOf(ctx.childId)).toBe(ctx.other.id);
  });

  it("aligns an existing task that is linked as a subtask", async () => {
    const ctx = await setup();
    const loose = await ctx.idOf(
      await ctx.createTask({ title: "Loose", userId: ctx.helper.id }),
    );

    const response = await ctx.app.request("/api/task-relation", {
      method: "POST",
      headers: json,
      body: JSON.stringify({
        sourceTaskId: ctx.parentId,
        targetTaskId: loose,
        relationType: "subtask",
      }),
    });

    expect(response.status).toBe(200);
    expect(await ctx.assigneeOf(loose)).toBe(ctx.admin.user.id);
    expect(await ctx.collaboratorsOf(loose)).toEqual([ctx.helper.id]);
    // The previous holder now helps with a subtask, so also with its parent.
    expect(await ctx.collaboratorsOf(ctx.parentId)).toEqual([ctx.helper.id]);
  });

  it("realigns subtasks when the parent is given the same assignee again", async () => {
    const ctx = await setup();
    // A subtask left with someone else, as it could be before this rule.
    await db
      .update(schema.taskTable)
      .set({ userId: ctx.helper.id })
      .where(eq(schema.taskTable.id, ctx.childId));

    const response = await ctx.setAssignee(ctx.parentId, ctx.admin.user.id);

    expect(response.status).toBe(200);
    expect(await ctx.assigneeOf(ctx.childId)).toBe(ctx.admin.user.id);
    expect(await ctx.collaboratorsOf(ctx.childId)).toEqual([ctx.helper.id]);
    expect(await ctx.collaboratorsOf(ctx.parentId)).toEqual([ctx.helper.id]);
  });

  it("migration 0067 adds subtask collaborators to their parent", async () => {
    const ctx = await setup();
    // State that migration 0066 could leave behind: a subtask helper who does
    // not collaborate on the parent.
    await db
      .insert(schema.taskCollaboratorTable)
      .values({ taskId: ctx.childId, userId: ctx.helper.id });
    expect(await ctx.collaboratorsOf(ctx.parentId)).toEqual([]);

    const sqlText = readFileSync(
      fileURLToPath(
        new URL(
          "../../apps/api/drizzle/0067_subtask_collaborators_on_parent.sql",
          import.meta.url,
        ),
      ),
      "utf8",
    );
    for (const statement of sqlText.split("--> statement-breakpoint")) {
      if (statement.trim()) await db.execute(sql.raw(statement));
    }

    expect(await ctx.collaboratorsOf(ctx.parentId)).toEqual([ctx.helper.id]);
    // Running it again changes nothing.
    for (const statement of sqlText.split("--> statement-breakpoint")) {
      if (statement.trim()) await db.execute(sql.raw(statement));
    }
    expect(await ctx.collaboratorsOf(ctx.parentId)).toEqual([ctx.helper.id]);
  });

  it("records the reassignment in the subtask's history", async () => {
    const ctx = await setup();

    await ctx.setAssignee(ctx.parentId, ctx.other.id);

    const activities = await db
      .select()
      .from(schema.activityTable)
      .where(eq(schema.activityTable.taskId, ctx.childId));
    expect(activities.map((row) => row.type)).toContain("assignee_changed");
  });
});
