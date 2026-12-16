import { eq } from "drizzle-orm";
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
  const member = await createWorkspaceMember({ role: "owner" });
  const { project } = await createProjectFixture({
    workspaceId: member.workspace.id,
  });
  mockAuthenticatedSession(member.user);
  const { app } = createApp();
  const send = (method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const create = async (body: Record<string, unknown>) =>
    send("POST", `/api/task/${project.id}`, {
      title: "Task",
      description: "",
      status: "to-do",
      priority: "low",
      userId: member.user.id,
      ...body,
    });
  return { ...member, project, send, create };
}

const idOf = async (response: Response) =>
  ((await response.json()) as { id: string }).id;
const flagOf = async (id: string) =>
  (
    await db
      .select({ value: schema.taskTable.isParentTask })
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, id))
  )[0]?.value;

describe("every task is a parent task or a subtask", () => {
  it("rejects a task created with neither", async () => {
    const c = await context();
    const response = await c.create({});
    expect(response.status).toBe(400);
    expect(((await response.json()) as { message: string }).message).toMatch(
      /parent task or a subtask/,
    );
  });

  it("accepts a parent task, and a subtask of it", async () => {
    const c = await context();
    const parentId = await idOf(await c.create({ isParentTask: true }));
    const child = await c.create({ parentTaskId: parentId, userId: undefined });
    expect(child.status).toBe(200);
    expect(await flagOf(await idOf(child))).toBe(false);
  });

  it("refuses at the database a task that is neither", async () => {
    const c = await context();
    const failure = await db
      .insert(schema.taskTable)
      .values({
        projectId: c.project.id,
        userId: c.user.id,
        title: "Loose",
        number: 1,
        status: "to-do",
      })
      .then(
        () => null,
        (error: { cause?: { message?: string } }) => error,
      );
    expect(failure?.cause?.message).toMatch(/parent task or a subtask/);
  });

  it("lets a task and its subtask link be written in one transaction", async () => {
    const c = await context();
    await db.transaction(async (tx) => {
      const [parent] = await tx
        .insert(schema.taskTable)
        .values({
          projectId: c.project.id,
          userId: c.user.id,
          isParentTask: true,
          title: "P",
          number: 1,
          status: "to-do",
        })
        .returning();
      const [child] = await tx
        .insert(schema.taskTable)
        .values({
          projectId: c.project.id,
          userId: c.user.id,
          title: "C",
          number: 2,
          status: "to-do",
        })
        .returning();
      await tx.insert(schema.taskRelationTable).values({
        sourceTaskId: parent!.id,
        targetTaskId: child!.id,
        relationType: "subtask",
      });
    });
    expect(await db.select().from(schema.taskTable)).toHaveLength(2);
  });

  it("makes a subtask a parent task when its link is removed", async () => {
    const c = await context();
    const parentId = await idOf(await c.create({ isParentTask: true }));
    const childId = await idOf(
      await c.create({ parentTaskId: parentId, userId: undefined }),
    );
    const [relation] = await db.select().from(schema.taskRelationTable);
    const removed = await c.send(
      "DELETE",
      `/api/task-relation/${relation!.id}`,
    );
    expect(removed.status).toBe(200);
    expect(await flagOf(childId)).toBe(true);
  });

  it("refuses to clear the parent mark of a task that is not a subtask", async () => {
    const c = await context();
    const id = await idOf(await c.create({ isParentTask: true }));
    const response = await c.send("PUT", `/api/task/hierarchy/${id}`, {
      isParentTask: false,
    });
    expect(response.status).toBe(400);
    expect(await flagOf(id)).toBe(true);
  });

  it("deletes a parent with its subtasks without tripping the rule", async () => {
    const c = await context();
    const parentId = await idOf(await c.create({ isParentTask: true }));
    await c.create({ parentTaskId: parentId, userId: undefined });
    const response = await c.send("DELETE", `/api/task/${parentId}`);
    expect(response.status).toBe(200);
    expect(await db.select().from(schema.taskTable)).toHaveLength(0);
  });
});
