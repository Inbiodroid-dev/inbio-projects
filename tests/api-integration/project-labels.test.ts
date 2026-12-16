import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import { readErrorBody } from "./helpers/error-body";
import {
  addMemberToWorkspace,
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

const json = { "content-type": "application/json" };

async function setup() {
  const owner = await createWorkspaceMember({ role: "owner" });
  const member = await addMemberToWorkspace(owner.workspace.id, "member");
  const admin = await addMemberToWorkspace(owner.workspace.id, "admin");
  const a = await createProjectFixture({ workspaceId: owner.workspace.id });
  const b = await createProjectFixture({ workspaceId: owner.workspace.id });
  return {
    owner,
    member,
    admin,
    a: a.project,
    b: b.project,
    aColumns: a.columns,
  };
}

function createProjectLabel(projectId: string, body: Record<string, unknown>) {
  return createApp().app.request(`/api/label/project/${projectId}`, {
    method: "POST",
    headers: json,
    body: JSON.stringify({ color: "blue", ...body }),
  });
}

describe("API integration: project labels", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("lets owners and admins, but not members, create project labels", async () => {
    const { owner, member, admin, a } = await setup();

    mockAuthenticatedSession(member);
    const denied = await createProjectLabel(a.id, { name: "Backend" });
    expect(denied.status).toBe(403);

    mockAuthenticatedSession(admin);
    const created = await createProjectLabel(a.id, { name: "  Backend " });
    expect(created.status).toBe(200);
    expect(await created.json()).toMatchObject({
      name: "Backend",
      projectId: a.id,
      workspaceId: owner.workspace.id,
      taskId: null,
    });
  });

  it("returns the project's and the workspace's labels separately", async () => {
    const { owner, member, admin, a, b } = await setup();
    mockAuthenticatedSession(admin);
    await createProjectLabel(a.id, { name: "Backend" });
    await createProjectLabel(b.id, { name: "Design" });
    await createApp().app.request("/api/label/workspace", {
      method: "POST",
      headers: json,
      body: JSON.stringify({
        name: "Urgent",
        color: "red",
        workspaceId: owner.workspace.id,
      }),
    });

    mockAuthenticatedSession(member);
    const { app } = createApp();
    const project = await (
      await app.request(`/api/label/project/${a.id}`)
    ).json();
    expect(project.project.map((l: { name: string }) => l.name)).toEqual([
      "Backend",
    ]);
    expect(project.workspace.map((l: { name: string }) => l.name)).toEqual([
      "Urgent",
    ]);

    const all = await (
      await app.request(`/api/label/workspace/${owner.workspace.id}`)
    ).json();
    expect(all.workspace).toHaveLength(1);
    expect(Object.keys(all.projects).sort()).toEqual([a.id, b.id].sort());

    const onlyProjects = await (
      await app.request(
        `/api/label/workspace/${owner.workspace.id}?scope=project`,
      )
    ).json();
    expect(onlyProjects.workspace).toEqual([]);
    const onlyWorkspace = await (
      await app.request(
        `/api/label/workspace/${owner.workspace.id}?scope=workspace`,
      )
    ).json();
    expect(onlyWorkspace.projects).toEqual({});
  });

  it("makes the workspace label win and reports the clash", async () => {
    const { owner, admin, a, b } = await setup();
    mockAuthenticatedSession(admin);
    const workspaceBody = (name: string) =>
      JSON.stringify({ name, color: "red", workspaceId: owner.workspace.id });

    const first = await createProjectLabel(a.id, { name: "Backend" });
    const projectLabel = await first.json();

    const clash = await createApp().app.request("/api/label/workspace", {
      method: "POST",
      headers: json,
      body: workspaceBody(" backend"),
    });
    expect(clash.status).toBe(409);
    expect(await readErrorBody(clash)).toMatchObject({
      code: "LABEL_NAME_CONFLICT",
      conflicts: [{ labelId: projectLabel.id, projectId: a.id }],
    });

    await createApp().app.request("/api/label/workspace", {
      method: "POST",
      headers: json,
      body: workspaceBody("Shared"),
    });
    const blocked = await createProjectLabel(b.id, { name: "SHARED" });
    expect(blocked.status).toBe(409);
  });

  it("keeps a project label off tasks of other projects", async () => {
    const { owner, admin, a, b } = await setup();
    const { columns } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    mockAuthenticatedSession(admin);
    const label = await (
      await createProjectLabel(a.id, { name: "Backend" })
    ).json();
    const [task] = await db
      .insert(schema.taskTable)
      .values({
        isParentTask: true,
        projectId: b.id,
        userId: admin.id,
        title: "Elsewhere",
        status: "to-do",
        columnId: columns.todo.id,
        priority: "medium",
        number: 1,
        position: 1,
      })
      .returning();
    const response = await createApp().app.request(
      `/api/label/${label.id}/task`,
      {
        method: "PUT",
        headers: json,
        body: JSON.stringify({ taskId: task.id }),
      },
    );
    expect(response.status).toBe(400);
  });

  it("moves a project label to the workspace and merges its twins", async () => {
    const { owner, admin, a, b, aColumns } = await setup();
    mockAuthenticatedSession(admin);
    const fromA = await (
      await createProjectLabel(a.id, { name: "Backend" })
    ).json();
    const fromB = await (
      await createProjectLabel(b.id, { name: "backend" })
    ).json();
    const [task] = await db
      .insert(schema.taskTable)
      .values({
        isParentTask: true,
        projectId: a.id,
        userId: admin.id,
        title: "Tagged",
        status: "to-do",
        columnId: aColumns.todo.id,
        priority: "medium",
        number: 1,
        position: 1,
      })
      .returning();
    const { app } = createApp();
    await app.request(`/api/label/${fromA.id}/task`, {
      method: "PUT",
      headers: json,
      body: JSON.stringify({ taskId: task.id }),
    });
    await db.insert(schema.calendarFeedTable).values({
      projectId: b.id,
      token: "token-for-label-test",
      labelIds: [fromB.id],
    });

    const moved = await app.request(
      `/api/label/${fromA.id}/move-to-workspace`,
      {
        method: "POST",
      },
    );
    expect(moved.status).toBe(200);
    expect(await moved.json()).toMatchObject({ id: fromA.id, projectId: null });

    expect(
      await db.query.labelTable.findFirst({
        where: eq(schema.labelTable.id, fromB.id),
      }),
    ).toBeUndefined();
    const copy = await db.query.labelTable.findFirst({
      where: and(
        eq(schema.labelTable.taskId, task.id),
        eq(schema.labelTable.workspaceId, owner.workspace.id),
      ),
    });
    expect(copy).toMatchObject({ projectId: null, name: "Backend" });
    const [feed] = await db.select().from(schema.calendarFeedTable);
    expect(feed?.labelIds).toEqual([fromA.id]);
  });

  it("only moves catalog project labels", async () => {
    const { owner, admin } = await setup();
    mockAuthenticatedSession(admin);
    const workspaceLabel = await (
      await createApp().app.request("/api/label/workspace", {
        method: "POST",
        headers: json,
        body: JSON.stringify({
          name: "Plain",
          color: "gray",
          workspaceId: owner.workspace.id,
        }),
      })
    ).json();
    const response = await createApp().app.request(
      `/api/label/${workspaceLabel.id}/move-to-workspace`,
      { method: "POST" },
    );
    expect(response.status).toBe(400);
  });

  it("scopes renames to the project and requires project permission", async () => {
    const { member, admin, a, b } = await setup();
    mockAuthenticatedSession(admin);
    const labelA = await (
      await createProjectLabel(a.id, { name: "Backend" })
    ).json();
    await createProjectLabel(b.id, { name: "Backend" });

    const rename = (id: string) =>
      createApp().app.request(`/api/label/${id}`, {
        method: "PUT",
        headers: json,
        body: JSON.stringify({ name: "Services", color: "green" }),
      });
    mockAuthenticatedSession(member);
    expect((await rename(labelA.id)).status).toBe(403);

    mockAuthenticatedSession(admin);
    expect((await rename(labelA.id)).status).toBe(200);
    const untouched = await db.query.labelTable.findFirst({
      where: and(
        eq(schema.labelTable.projectId, b.id),
        eq(schema.labelTable.name, "Backend"),
      ),
    });
    expect(untouched).toBeDefined();
  });
});
