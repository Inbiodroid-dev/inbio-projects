import { inArray } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

async function addTask(projectId: string) {
  const [task] = await db
    .insert(schema.taskTable)
    .values({
      isParentTask: true,
      projectId,
      title: "Task",
      status: "to-do",
      number: null,
    })
    .returning();
  return task;
}

async function relate(
  sourceTaskId: string,
  targetTaskId: string,
  relationType = "subtask",
) {
  await db
    .insert(schema.taskRelationTable)
    .values({ sourceTaskId, targetTaskId, relationType });
}

async function remainingIds(ids: string[]) {
  const rows = await db
    .select({ id: schema.taskTable.id })
    .from(schema.taskTable)
    .where(inArray(schema.taskTable.id, ids));
  return rows.map((row) => row.id).sort();
}

describe("API integration: deleting a parent task", () => {
  beforeEach(resetTestDatabase);

  it("always deletes its subtasks, even when a client asks to keep them", async () => {
    const member = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const { project: otherProject } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const parent = await addTask(project.id);
    const child = await addTask(project.id);
    const childElsewhere = await addTask(otherProject.id);
    const blocked = await addTask(project.id);
    await relate(parent.id, child.id);
    await relate(parent.id, childElsewhere.id);
    await relate(parent.id, blocked.id, "blocks");

    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const response = await app.request(
      `/api/task/${parent.id}?deleteSubtasks=false`,
      { method: "DELETE" },
    );

    expect(response.status).toBe(200);
    expect(
      await remainingIds([parent.id, child.id, childElsewhere.id, blocked.id]),
    ).toEqual([blocked.id]);
  });

  it("deletes only the subtask when a subtask is deleted", async () => {
    const member = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const parent = await addTask(project.id);
    const child = await addTask(project.id);
    const sibling = await addTask(project.id);
    await relate(parent.id, child.id);
    await relate(parent.id, sibling.id);

    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const response = await app.request(`/api/task/${child.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(200);
    expect(await remainingIds([parent.id, child.id, sibling.id])).toEqual(
      [parent.id, sibling.id].sort(),
    );
  });

  it("leaves a subtask relation into another workspace untouched", async () => {
    const member = await createWorkspaceMember({ role: "owner" });
    const stranger = await createWorkspaceMember();
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const { project: foreignProject } = await createProjectFixture({
      workspaceId: stranger.workspace.id,
    });
    const parent = await addTask(project.id);
    const foreign = await addTask(foreignProject.id);
    await relate(parent.id, foreign.id);

    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const response = await app.request(`/api/task/${parent.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(200);
    expect(await remainingIds([parent.id, foreign.id])).toEqual([foreign.id]);
  });
});
