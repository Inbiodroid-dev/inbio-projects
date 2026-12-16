import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import createIntegration from "../../apps/api/src/github-integration/controllers/create-github-integration";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

const { verify } = vi.hoisted(() => ({ verify: vi.fn() }));
vi.mock(
  "../../apps/api/src/github-integration/controllers/verify-repository-owner",
  () => ({ verifyRepositoryOwner: verify }),
);

beforeEach(async () => {
  await resetTestDatabase();
  verify.mockReset();
});

async function projectWithOwner() {
  const member = await createWorkspaceMember({ role: "owner" });
  const { project } = await createProjectFixture({
    workspaceId: member.workspace.id,
  });
  return { member, project };
}

function insertGithub(projectId: string, repositoryId: number | null) {
  return db
    .insert(schema.integrationTable)
    .values({
      projectId,
      type: "github",
      config: JSON.stringify({ repositoryId }),
      repositoryId,
    })
    .returning();
}

async function databaseErrorCode(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause;
    return cause?.code ?? (error as { code?: string }).code;
  }
  return null;
}

describe("API integration: one GitHub integration per repository", () => {
  it("lets a project bind several repositories, each only once", async () => {
    const { project } = await projectWithOwner();
    await insertGithub(project.id, 101);
    await insertGithub(project.id, 102);

    expect(await databaseErrorCode(insertGithub(project.id, 101))).toBe(
      "23505",
    );
    const rows = await db
      .select()
      .from(schema.integrationTable)
      .where(eq(schema.integrationTable.projectId, project.id));
    expect(rows.map((row) => row.repositoryId).sort()).toEqual([101, 102]);
  });

  it("keeps other integration types to one per project", async () => {
    const { project } = await projectWithOwner();
    const discord = {
      projectId: project.id,
      type: "discord",
      config: "{}",
    };
    await db.insert(schema.integrationTable).values(discord);

    expect(
      await databaseErrorCode(
        db.insert(schema.integrationTable).values(discord),
      ),
    ).toBe("23505");
  });

  it("still replaces a project's Discord integration on reconnect", async () => {
    const { member, project } = await projectWithOwner();
    await insertGithub(project.id, 101);
    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const connect = (channelName: string) =>
      app.request(`/api/discord-integration/project/${project.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUrl: "https://discord.com/api/webhooks/1/token",
          channelName,
        }),
      });

    expect((await connect("first")).status).toBe(200);
    expect((await connect("second")).status).toBe(200);

    const rows = await db
      .select()
      .from(schema.integrationTable)
      .where(eq(schema.integrationTable.type, "discord"));
    expect(rows).toHaveLength(1);
    expect(JSON.parse(rows[0].config).channelName).toBe("second");
  });

  it("records the repository when GitHub is connected or re-verified", async () => {
    const { member, project } = await projectWithOwner();
    verify.mockResolvedValue({
      repositoryOwner: "owner",
      repositoryName: "repo",
      repositoryId: 4242,
      installationId: 1,
      verifiedGithubAccountId: "3",
      verifiedByUserId: member.user.id,
    });
    const connect = () =>
      createIntegration({
        userId: member.user.id,
        projectId: project.id,
        repositoryOwner: "owner",
        repositoryName: "repo",
      });

    await connect();
    await db
      .update(schema.integrationTable)
      .set({ repositoryId: null })
      .where(eq(schema.integrationTable.projectId, project.id));
    await connect();

    const [row] = await db
      .select()
      .from(schema.integrationTable)
      .where(eq(schema.integrationTable.projectId, project.id));
    expect(row.repositoryId).toBe(4242);
  });

  it("clears a task's repository when its integration is removed", async () => {
    const { project } = await projectWithOwner();
    const [integration] = await insertGithub(project.id, 101);
    const [task] = await db
      .insert(schema.taskTable)
      .values({
        isParentTask: true,
        projectId: project.id,
        title: "Task",
        number: 1,
        integrationId: integration.id,
      })
      .returning();

    await db
      .delete(schema.integrationTable)
      .where(eq(schema.integrationTable.id, integration.id));

    const [current] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, task.id));
    expect(current.integrationId).toBeNull();
  });

  it("lists, configures and disconnects each repository separately", async () => {
    const { member, project } = await projectWithOwner();
    const binding = (repositoryId: number) => ({
      repositoryOwner: "owner",
      repositoryName: `repo-${repositoryId}`,
      repositoryId,
      installationId: 1,
      verifiedGithubAccountId: "3",
      verifiedByUserId: member.user.id,
    });
    const connect = async (repositoryId: number) => {
      verify.mockResolvedValueOnce(binding(repositoryId));
      return createIntegration({
        userId: member.user.id,
        projectId: project.id,
        repositoryOwner: "owner",
        repositoryName: `repo-${repositoryId}`,
      });
    };
    const first = await connect(101);
    const second = await connect(102);
    expect(second.id).not.toBe(first.id);
    expect((await connect(101)).id).toBe(first.id);

    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const base = `/api/github-integration/project/${project.id}`;
    const json = (method: string, body: unknown) => ({
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const listed = await app.request(`${base}/integrations`);
    expect(listed.status).toBe(200);
    expect(
      ((await listed.json()) as { repositoryName: string }[]).map(
        (row) => row.repositoryName,
      ),
    ).toEqual(["repo-101", "repo-102"]);

    const settings = { commentTaskLinkOnGitHubIssue: false };
    expect((await app.request(base, json("PATCH", settings))).status).toBe(409);
    const patched = await app.request(
      `${base}?integrationId=${second.id}`,
      json("PATCH", settings),
    );
    expect(patched.status).toBe(200);
    expect(await patched.json()).toMatchObject({
      id: second.id,
      commentTaskLinkOnGitHubIssue: false,
    });
    const untouched = await app.request(`${base}?integrationId=${first.id}`);
    expect(await untouched.json()).toMatchObject({
      id: first.id,
      commentTaskLinkOnGitHubIssue: true,
    });

    const sync = `/api/integration-sync/project/${project.id}/github`;
    expect((await app.request(sync)).status).toBe(409);
    expect(
      (await app.request(`${sync}?integrationId=${second.id}`)).status,
    ).toBe(200);
    const imported = await app.request(
      "/api/github-integration/import-issues",
      json("POST", { projectId: project.id }),
    );
    expect(imported.status).toBe(409);

    expect((await app.request(base, { method: "DELETE" })).status).toBe(409);
    expect(
      (
        await app.request(`${base}?integrationId=${first.id}`, {
          method: "DELETE",
        })
      ).status,
    ).toBe(200);
    const remaining = await db
      .select({ id: schema.integrationTable.id })
      .from(schema.integrationTable)
      .where(eq(schema.integrationTable.projectId, project.id));
    expect(remaining).toEqual([{ id: second.id }]);
    expect((await app.request(base, { method: "DELETE" })).status).toBe(200);
  });

  it("refuses a second repository while an existing one cannot be identified", async () => {
    const { member, project } = await projectWithOwner();
    await db.insert(schema.integrationTable).values({
      projectId: project.id,
      type: "github",
      config: JSON.stringify({
        repositoryOwner: "owner",
        repositoryName: "legacy",
        installationId: 1,
      }),
    });
    verify.mockResolvedValue({
      repositoryOwner: "owner",
      repositoryName: "other",
      repositoryId: 7,
      installationId: 1,
      verifiedGithubAccountId: "3",
      verifiedByUserId: member.user.id,
    });

    await expect(
      createIntegration({
        userId: member.user.id,
        projectId: project.id,
        repositoryOwner: "owner",
        repositoryName: "other",
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
