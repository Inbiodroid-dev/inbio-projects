import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

vi.mock("../../apps/api/src/events", async (original) => ({
  ...(await original<object>()),
  publishEvent: vi.fn(async () => undefined),
}));
beforeEach(resetTestDatabase);

// A and B are parent tasks; C was created as a subtask of A. Every task is a
// parent or a subtask from the moment it exists, so these are the only shapes.
async function context() {
  const member = await createWorkspaceMember();
  const { project } = await createProjectFixture({
    workspaceId: member.workspace.id,
  });
  const tasks = await db.transaction(async (tx) => {
    const [a, b] = await tx
      .insert(schema.taskTable)
      .values(
        ["A", "B"].map((title, i) => ({
          projectId: project.id,
          isParentTask: true,
          title,
          number: i + 1,
        })),
      )
      .returning();
    const [c] = await tx
      .insert(schema.taskTable)
      .values({ projectId: project.id, title: "C", number: 3 })
      .returning();
    await tx.insert(schema.taskRelationTable).values({
      sourceTaskId: a!.id,
      targetTaskId: c!.id,
      relationType: "subtask",
    });
    return [a!, b!, c!];
  });
  return { ...member, tasks };
}

/** The database error behind a failed drizzle query. */
async function reason(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    const cause = (error as { cause?: { message?: string } }).cause;
    return cause?.message ?? (error as Error).message;
  }
  return null;
}

function subtask(sourceTaskId: string, targetTaskId: string) {
  return createApp().app.request("/api/task-relation", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      sourceTaskId,
      targetTaskId,
      relationType: "subtask",
    }),
  });
}

function insertRaw(sourceTaskId: string, targetTaskId: string) {
  return db
    .insert(schema.taskRelationTable)
    .values({ sourceTaskId, targetTaskId, relationType: "subtask" });
}

describe("subtask hierarchy", () => {
  it("rejects a second parent through the API", async () => {
    const { user, tasks } = await context();
    const [, b, c] = tasks;
    mockAuthenticatedSession(user);
    const response = await subtask(b.id, c.id);
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("only have one parent");
  });

  it("will not turn a task created as a parent into a subtask", async () => {
    const { user, tasks } = await context();
    const [a, b] = tasks;
    mockAuthenticatedSession(user);
    const response = await subtask(a.id, b.id);
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("created as a parent task");
  });

  it("rejects direct SQL inserts that break the hierarchy", async () => {
    const { tasks } = await context();
    const [a, b, c] = tasks;
    expect(await reason(insertRaw(c.id, b.id))).toMatch(/subtask_hierarchy/);
    expect(await reason(insertRaw(b.id, a.id))).toMatch(/subtask_hierarchy/);
    expect(await reason(insertRaw(a.id, a.id))).toMatch(/subtask_hierarchy/);
    expect(await db.query.taskRelationTable.findMany()).toHaveLength(1);
  });

  it("does not restrict other relation types", async () => {
    const { tasks } = await context();
    const [a, b, c] = tasks;
    await db.insert(schema.taskRelationTable).values([
      { sourceTaskId: b.id, targetTaskId: c.id, relationType: "blocks" },
      { sourceTaskId: a.id, targetTaskId: b.id, relationType: "related" },
    ]);
    expect(await db.query.taskRelationTable.findMany()).toHaveLength(3);
  });
});
