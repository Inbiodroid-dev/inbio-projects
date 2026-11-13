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

async function context() {
  const member = await createWorkspaceMember();
  const { project } = await createProjectFixture({
    workspaceId: member.workspace.id,
  });
  const tasks = await db
    .insert(schema.taskTable)
    .values(
      ["A", "B", "C"].map((title, i) => ({
        projectId: project.id,
        title,
        number: i + 1,
      })),
    )
    .returning();
  return { ...member, tasks };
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
  it("lets only one of two concurrent requests that would build a chain win", async () => {
    const { user, tasks } = await context();
    const [a, b, c] = tasks;
    mockAuthenticatedSession(user);
    const results = await Promise.all([
      subtask(a.id, b.id),
      subtask(b.id, c.id),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await db.query.taskRelationTable.findMany()).toHaveLength(1);
  });

  it("lets only one of two concurrent requests that would give a task two parents win", async () => {
    const { user, tasks } = await context();
    const [a, b, c] = tasks;
    mockAuthenticatedSession(user);
    const results = await Promise.all([
      subtask(a.id, c.id),
      subtask(b.id, c.id),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await db.query.taskRelationTable.findMany()).toHaveLength(1);
  });

  it("rejects a second parent through the API", async () => {
    const { user, tasks } = await context();
    const [a, b, c] = tasks;
    mockAuthenticatedSession(user);
    expect((await subtask(a.id, c.id)).status).toBe(200);
    const response = await subtask(b.id, c.id);
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("only have one parent");
  });

  it("rejects direct SQL inserts that break the hierarchy", async () => {
    const { tasks } = await context();
    const [a, b, c] = tasks;
    await insertRaw(a.id, b.id);
    await expect(insertRaw(b.id, c.id)).rejects.toThrow(/subtask_hierarchy/);
    await expect(insertRaw(c.id, a.id)).rejects.toThrow(/subtask_hierarchy/);
    await expect(insertRaw(c.id, b.id)).rejects.toThrow(/subtask_hierarchy/);
    await expect(insertRaw(a.id, a.id)).rejects.toThrow(/subtask_hierarchy/);
    expect(await db.query.taskRelationTable.findMany()).toHaveLength(1);
  });

  it("does not restrict other relation types or extra children", async () => {
    const { tasks } = await context();
    const [a, b, c] = tasks;
    await insertRaw(a.id, b.id);
    await insertRaw(a.id, c.id);
    await db.insert(schema.taskRelationTable).values({
      sourceTaskId: b.id,
      targetTaskId: c.id,
      relationType: "blocks",
    });
    expect(await db.query.taskRelationTable.findMany()).toHaveLength(3);
  });
});
