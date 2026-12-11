import { eq, inArray } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAnonymousSession, mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  addMemberToWorkspace,
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";
import { readErrorBody } from "./helpers/error-body";

describe("API integration: project creation", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("rejects unauthenticated project creation requests", async () => {
    mockAnonymousSession();
    const { app } = createApp();

    const response = await app.request("/api/project", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        workspaceId: "workspace-missing",
        name: "Unauthorized Project",
        icon: "Folder",
        slug: "unauthorized-project",
      }),
    });

    expect(response.status).toBe(401);
    expect(await readErrorBody(response)).toMatchObject({
      message: "Unauthorized",
      code: "UNAUTHORIZED",
    });
  });

  it("rejects project creation by a plain member", async () => {
    const member = await createWorkspaceMember({ role: "member" });
    mockAuthenticatedSession(member.user);
    const { app } = createApp();

    const response = await app.request("/api/project", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        workspaceId: member.workspace.id,
        name: "Roadmap",
        icon: "FolderKanban",
        slug: "roadmap",
        leadId: member.user.id,
      }),
    });

    expect(response.status).toBe(403);
  });

  it("creates a project for a workspace admin and seeds default columns", async () => {
    const member = await createWorkspaceMember({ role: "admin" });
    mockAuthenticatedSession(member.user);
    const { app } = createApp();

    const response = await app.request("/api/project", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        workspaceId: member.workspace.id,
        name: "Roadmap",
        icon: "FolderKanban",
        slug: "roadmap",
        leadId: member.user.id,
      }),
    });

    expect(response.status).toBe(200);
    const payload =
      (await response.json()) as typeof schema.projectTable.$inferSelect;

    expect(payload).toMatchObject({
      workspaceId: member.workspace.id,
      name: "Roadmap",
      icon: "FolderKanban",
      slug: "roadmap",
      leadId: member.user.id,
    });

    const persistedProject = await db.query.projectTable.findFirst({
      where: eq(schema.projectTable.id, payload.id),
    });

    expect(persistedProject).toMatchObject({
      id: payload.id,
      workspaceId: member.workspace.id,
      name: "Roadmap",
      slug: "roadmap",
      leadId: member.user.id,
    });

    const columns = await db.query.columnTable.findMany({
      where: eq(schema.columnTable.projectId, payload.id),
      orderBy: (column, { asc }) => [asc(column.position)],
    });

    expect(columns).toHaveLength(4);
    expect(columns.map((column) => column.slug)).toEqual([
      "to-do",
      "in-progress",
      "in-review",
      "done",
    ]);
    expect(columns.map((column) => column.isFinal)).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it("rejects project creation for users outside the workspace", async () => {
    const member = await createWorkspaceMember();
    const outsiderId = "user-outsider";

    const [outsider] = await db
      .insert(schema.userTable)
      .values({
        id: outsiderId,
        email: `${outsiderId}@example.com`,
        emailVerified: true,
        name: "Outsider",
      })
      .returning();

    mockAuthenticatedSession(outsider);
    const { app } = createApp();

    const response = await app.request("/api/project", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        workspaceId: member.workspace.id,
        name: "Forbidden Project",
        icon: "Folder",
        slug: "forbidden-project",
      }),
    });

    expect(response.status).toBe(404);
    expect(await readErrorBody(response)).toMatchObject({
      message: "Workspace not found",
      code: "NOT_FOUND",
    });
  });

  it("rejects a project key already used in the workspace", async () => {
    const member = await createWorkspaceMember();
    const other = await createWorkspaceMember();
    await createProjectFixture({
      workspaceId: member.workspace.id,
      name: "Kanban",
      slug: "KAN",
    });
    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const create = (workspaceId: string, slug: string, leadId: string) =>
      app.request("/api/project", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          name: "New",
          icon: "Folder",
          slug,
          leadId,
        }),
      });

    const duplicate = await create(member.workspace.id, "kan", member.user.id);
    expect(duplicate.status).toBe(409);
    const duplicateError = await readErrorBody(duplicate);
    expect(duplicateError.code).toBe("CONFLICT");
    expect(duplicateError.message).toContain('"kan" (Kanban)');
    expect(
      (await create(member.workspace.id, "ＫＡＮ", member.user.id)).status,
    ).toBe(409);

    mockAuthenticatedSession(other.user);
    expect(
      (await create(other.workspace.id, "KAN", other.user.id)).status,
    ).toBe(200);
  });

  it("rejects renaming a project to a key already used in the workspace", async () => {
    const member = await createWorkspaceMember({ role: "admin" });
    await createProjectFixture({
      workspaceId: member.workspace.id,
      name: "Kanban",
      slug: "KAN",
    });
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
      name: "Design",
      slug: "DES",
    });
    const { project: twin } = await createProjectFixture({
      workspaceId: member.workspace.id,
      name: "Design Twin",
      slug: "des",
    });
    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const update = (id: string, name: string, slug: string) =>
      app.request(`/api/project/${id}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          icon: "Folder",
          slug,
          description: "",
          isPublic: false,
        }),
      });

    expect((await update(twin.id, "Design Twin Renamed", "des")).status).toBe(
      200,
    );
    expect((await update(project.id, "Design", "KAN")).status).toBe(409);
    expect((await update(project.id, "Design", "DSN")).status).toBe(200);
  });

  it("rejects unarchiving a project whose key another project uses", async () => {
    const member = await createWorkspaceMember({ role: "admin" });
    await createProjectFixture({
      workspaceId: member.workspace.id,
      name: "Kanban",
      slug: "KAN",
    });
    const { project: archived } = await createProjectFixture({
      workspaceId: member.workspace.id,
      slug: "kan",
    });
    const { project: archivedTwin } = await createProjectFixture({
      workspaceId: member.workspace.id,
      slug: "OLD",
    });
    const { project: otherArchived } = await createProjectFixture({
      workspaceId: member.workspace.id,
      slug: "old",
    });
    const { project: uniqueArchived } = await createProjectFixture({
      workspaceId: member.workspace.id,
      slug: "NEW",
    });
    await db
      .update(schema.projectTable)
      .set({ archivedAt: new Date() })
      .where(
        inArray(schema.projectTable.id, [
          archived.id,
          archivedTwin.id,
          otherArchived.id,
          uniqueArchived.id,
        ]),
      );
    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const unarchive = (id: string) =>
      app.request(`/api/project/${id}/unarchive`, { method: "PUT" });

    const conflict = await unarchive(archived.id);
    expect(conflict.status).toBe(409);
    await expect(conflict.text()).resolves.toContain("(Kanban)");
    expect((await unarchive(archivedTwin.id)).status).toBe(409);
    expect((await unarchive(uniqueArchived.id)).status).toBe(200);
  });
  describe("project lead", () => {
    const createProject = (
      app: ReturnType<typeof createApp>["app"],
      body: Record<string, unknown>,
    ) =>
      app.request("/api/project", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Led",
          icon: "Folder",
          slug: "LED",
          ...body,
        }),
      });

    it("requires a lead when creating a project", async () => {
      const member = await createWorkspaceMember();
      mockAuthenticatedSession(member.user);
      const { app } = createApp();

      const response = await createProject(app, {
        workspaceId: member.workspace.id,
      });

      expect(response.status).toBe(400);
    });

    it("rejects a lead who is not a member of the workspace", async () => {
      const member = await createWorkspaceMember();
      const outsider = await createWorkspaceMember();
      mockAuthenticatedSession(member.user);
      const { app } = createApp();

      const response = await createProject(app, {
        workspaceId: member.workspace.id,
        leadId: outsider.user.id,
      });

      expect(response.status).toBe(403);
    });

    it("lets another member lead a project they did not create", async () => {
      const creator = await createWorkspaceMember({ role: "admin" });
      const lead = await addMemberToWorkspace(creator.workspace.id);
      mockAuthenticatedSession(creator.user);
      const { app } = createApp();

      const response = await createProject(app, {
        workspaceId: creator.workspace.id,
        leadId: lead.id,
      });

      expect(response.status).toBe(200);
      expect(((await response.json()) as { leadId: string }).leadId).toBe(
        lead.id,
      );
    });

    const changeLead = (
      app: ReturnType<typeof createApp>["app"],
      projectId: string,
      leadId: string,
    ) =>
      app.request(`/api/project/${projectId}/lead`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId }),
      });

    it("lets the current lead hand the project to another member", async () => {
      const lead = await createWorkspaceMember({ role: "member" });
      const next = await addMemberToWorkspace(lead.workspace.id);
      const { project } = await createProjectFixture({
        workspaceId: lead.workspace.id,
      });
      await db
        .update(schema.projectTable)
        .set({ leadId: lead.user.id })
        .where(eq(schema.projectTable.id, project.id));
      mockAuthenticatedSession(lead.user);
      const { app } = createApp();

      const response = await changeLead(app, project.id, next.id);

      expect(response.status).toBe(200);
      const persisted = await db.query.projectTable.findFirst({
        where: eq(schema.projectTable.id, project.id),
      });
      expect(persisted?.leadId).toBe(next.id);
    });

    it("lets the workspace owner change the lead", async () => {
      const owner = await createWorkspaceMember({ role: "owner" });
      const lead = await addMemberToWorkspace(owner.workspace.id);
      const { project } = await createProjectFixture({
        workspaceId: owner.workspace.id,
      });
      await db
        .update(schema.projectTable)
        .set({ leadId: lead.id })
        .where(eq(schema.projectTable.id, project.id));
      mockAuthenticatedSession(owner.user);
      const { app } = createApp();

      const response = await changeLead(app, project.id, owner.user.id);

      expect(response.status).toBe(200);
    });

    it("rejects a change from someone who is neither owner nor lead", async () => {
      const admin = await createWorkspaceMember({ role: "admin" });
      const lead = await addMemberToWorkspace(admin.workspace.id);
      const { project } = await createProjectFixture({
        workspaceId: admin.workspace.id,
      });
      await db
        .update(schema.projectTable)
        .set({ leadId: lead.id })
        .where(eq(schema.projectTable.id, project.id));
      mockAuthenticatedSession(admin.user);
      const { app } = createApp();

      const response = await changeLead(app, project.id, admin.user.id);

      expect(response.status).toBe(403);
      const persisted = await db.query.projectTable.findFirst({
        where: eq(schema.projectTable.id, project.id),
      });
      expect(persisted?.leadId).toBe(lead.id);
    });
  });
});
