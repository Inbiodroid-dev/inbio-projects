import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { githubPlugin } from "../../apps/api/src/plugins/github";
import { handleIssueOpened } from "../../apps/api/src/plugins/github/webhooks/issue-opened";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

const github = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  comment: vi.fn(),
}));
vi.mock(
  "../../apps/api/src/plugins/github/utils/github-app",
  async (importOriginal) => {
    const octokit = {
      rest: {
        issues: {
          create: github.create,
          update: github.update,
          createComment: github.comment,
        },
      },
    };
    return {
      ...(await importOriginal<object>()),
      getGithubApp: () => ({ getInstallationOctokit: async () => octokit }),
      getVerifiedInstallationOctokit: async () => octokit,
    };
  },
);
vi.mock("../../apps/api/src/plugins/github/services/link-sub-issues", () => ({
  linkSubIssues: async () => {},
}));
vi.mock("../../apps/api/src/plugins/github/utils/labels", () => ({
  addLabelsToIssue: async () => {},
  removeLabel: async () => {},
}));

beforeEach(async () => {
  await resetTestDatabase();
  vi.clearAllMocks();
  let issue = 0;
  github.create.mockImplementation(async ({ repo, title }) => {
    issue++;
    return {
      data: {
        number: issue,
        html_url: `https://github.com/team/${repo}/issues/${issue}`,
        title,
        state: "open",
      },
    };
  });
  github.update.mockResolvedValue({ data: { updated_at: "2026-12-10" } });
  github.comment.mockResolvedValue({ data: { id: 1 } });
});

async function setup(repositories: number[]) {
  const member = await createWorkspaceMember({ role: "owner" });
  const { project } = await createProjectFixture({
    workspaceId: member.workspace.id,
  });
  const integrations = [];
  for (const repositoryId of repositories) {
    const [integration] = await db
      .insert(schema.integrationTable)
      .values({
        projectId: project.id,
        type: "github",
        isActive: true,
        repositoryId,
        config: JSON.stringify({
          repositoryOwner: "team",
          repositoryName: `repo-${repositoryId}`,
          repositoryId,
          installationId: 2,
          verifiedGithubAccountId: "3",
          verifiedByUserId: member.user.id,
          commentTaskLinkOnGitHubIssue: false,
        }),
      })
      .returning();
    integrations.push(integration!);
  }
  mockAuthenticatedSession(member.user);
  const { app } = createApp();
  const createTask = (body: Record<string, unknown> = {}) =>
    app.request(`/api/task/${project.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Task",
        description: "",
        status: "to-do",
        priority: "no-priority",
        userId: member.user.id,
        ...(body.parentTaskId ? {} : { isParentTask: true }),
        ...body,
      }),
    });
  const setRepository = (taskId: string, integrationId: string | null) =>
    app.request(`/api/task/repository/${taskId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ integrationId }),
    });
  return { member, project, integrations, app, createTask, setRepository };
}

const repositoryOf = async (response: Response) =>
  ((await response.json()) as { integrationId: string | null }).integrationId;

describe("API integration: the GitHub repository of a task", () => {
  it("uses a project's only repository unless told otherwise", async () => {
    const { integrations, createTask } = await setup([101]);
    expect(await repositoryOf(await createTask())).toBe(integrations[0]!.id);
    expect(
      await repositoryOf(
        await createTask({
          isParentTask: true,
          integrationId: null,
        }),
      ),
    ).toBeNull();
  });

  it("leaves the repository unset with several, and validates a choice", async () => {
    const { integrations, createTask } = await setup([101, 102]);
    expect(await repositoryOf(await createTask())).toBeNull();
    expect(
      await repositoryOf(
        await createTask({
          isParentTask: true,
          integrationId: integrations[1]!.id,
        }),
      ),
    ).toBe(integrations[1]!.id);
    expect(
      (
        await createTask({
          isParentTask: true,
          integrationId: "missing",
        })
      ).status,
    ).toBe(400);
  });

  it("gives a new subtask its parent's repository", async () => {
    const { integrations, createTask } = await setup([101, 102]);
    const parent = (await (
      await createTask({
        integrationId: integrations[1]!.id,
        isParentTask: true,
      })
    ).json()) as { id: string };
    const child = await createTask({ parentTaskId: parent.id });
    expect(await repositoryOf(child)).toBe(integrations[1]!.id);
    expect(
      await repositoryOf(
        await createTask({ parentTaskId: parent.id, integrationId: null }),
      ),
    ).toBeNull();
  });

  it("closes the old issue when the task changes repository", async () => {
    const { app, integrations, createTask, setRepository } = await setup([
      101, 102,
    ]);
    const task = (await (await createTask()).json()) as { id: string };
    const chosen = await setRepository(task.id, integrations[0]!.id);
    expect(chosen.status).toBe(200);
    expect(await repositoryOf(chosen)).toBe(integrations[0]!.id);
    // The task panel reads the repository from the task itself.
    expect(await repositoryOf(await app.request(`/api/task/${task.id}`))).toBe(
      integrations[0]!.id,
    );
    expect((await setRepository(task.id, "missing")).status).toBe(400);

    await db.insert(schema.externalLinkTable).values({
      taskId: task.id,
      integrationId: integrations[0]!.id,
      resourceType: "issue",
      externalId: "7",
      url: "https://github.com/team/repo-101/issues/7",
      metadata: JSON.stringify({ createdFrom: "github" }),
    });
    const changed = await setRepository(task.id, integrations[1]!.id);
    expect(changed.status).toBe(200);
    expect(github.update).toHaveBeenCalledWith(
      expect.objectContaining({
        owner: "team",
        repo: "repo-101",
        issue_number: 7,
        state: "closed",
        state_reason: "not_planned",
      }),
    );
    const oldLinks = await db
      .select()
      .from(schema.externalLinkTable)
      .where(
        and(
          eq(schema.externalLinkTable.taskId, task.id),
          eq(schema.externalLinkTable.integrationId, integrations[0]!.id),
        ),
      );
    expect(oldLinks).toHaveLength(0);
  });

  it("keeps the repository when GitHub cannot close the old issue", async () => {
    const { integrations, createTask, setRepository } = await setup([101, 102]);
    const task = (await (await createTask()).json()) as { id: string };
    await db.insert(schema.externalLinkTable).values({
      taskId: task.id,
      integrationId: integrations[0]!.id,
      resourceType: "issue",
      externalId: "7",
      url: "https://github.com/team/repo-101/issues/7",
    });
    github.update.mockRejectedValueOnce(
      Object.assign(new Error("GitHub is unavailable"), { status: 500 }),
    );

    expect((await setRepository(task.id, integrations[1]!.id)).status).toBe(
      502,
    );
    const [row] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, task.id));
    expect(row!.integrationId).toBe(integrations[0]!.id);
    const links = await db
      .select()
      .from(schema.externalLinkTable)
      .where(eq(schema.externalLinkTable.taskId, task.id));
    expect(links).toHaveLength(1);
  });

  it("clears the repository when the task moves to another project", async () => {
    const { member, integrations, app, createTask } = await setup([101]);
    const { project: destination } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const task = (await (await createTask()).json()) as { id: string };
    const moved = await app.request(`/api/task/move/${task.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destinationProjectId: destination.id }),
    });
    expect(moved.status).toBe(200);
    const [row] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, task.id));
    expect(row!.integrationId).toBeNull();
    expect(integrations).toHaveLength(1);
  });
});

describe("API integration: issues follow the task's repository", () => {
  async function insertTask(
    projectId: string,
    integrationId: string | null,
    number: number,
  ) {
    const [task] = await db
      .insert(schema.taskTable)
      .values({
        isParentTask: true,
        projectId,
        title: `Task ${number}`,
        number,
        integrationId,
      })
      .returning();
    return task!;
  }
  const broadcast = async (
    task: typeof schema.taskTable.$inferSelect,
    integrations: (typeof schema.integrationTable.$inferSelect)[],
  ) => {
    for (const integration of integrations)
      await githubPlugin.onTaskCreated!(
        {
          taskId: task.id,
          projectId: task.projectId,
          userId: "",
          title: task.title,
          description: "",
          priority: "low",
          status: "to-do",
          number: task.number!,
        },
        {
          integrationId: integration.id,
          projectId: integration.projectId,
          config: JSON.parse(integration.config),
        },
      );
  };

  it("creates the issue only in the chosen repository, and none without one", async () => {
    const { project, integrations } = await setup([101, 102]);
    await broadcast(
      await insertTask(project.id, integrations[1]!.id, 1),
      integrations,
    );
    expect(github.create).toHaveBeenCalledTimes(1);
    expect(github.create.mock.calls[0]![0]).toMatchObject({
      repo: "repo-102",
    });

    await broadcast(await insertTask(project.id, null, 2), integrations);
    expect(github.create).toHaveBeenCalledTimes(1);
  });

  it("writes nothing to a repository that only sends issues to Kaneo", async () => {
    const { project, integrations } = await setup([101]);
    const [incoming] = await db
      .update(schema.integrationTable)
      .set({
        config: JSON.stringify({
          ...JSON.parse(integrations[0]!.config),
          issueDirection: "incoming",
        }),
      })
      .returning();
    await broadcast(await insertTask(project.id, incoming!.id, 1), [incoming!]);
    expect(github.create).not.toHaveBeenCalled();
  });

  const openIssue = (repositoryId: number, number: number) =>
    handleIssueOpened({
      action: "opened",
      issue: {
        number,
        title: `Issue ${number}`,
        body: "",
        html_url: `https://github.com/team/repo-${repositoryId}/issues/${number}`,
        labels: [],
        user: { login: "reporter" },
      },
      installation: { id: 2 },
      repository: {
        id: repositoryId,
        owner: { login: "team" },
        name: `repo-${repositoryId}`,
        full_name: `team/repo-${repositoryId}`,
      },
    });

  it("files an incoming issue's task under the repository it came from", async () => {
    const { project, integrations } = await setup([101, 102]);
    await openIssue(102, 5);
    const tasks = await db.query.taskTable.findMany({
      where: eq(schema.taskTable.projectId, project.id),
    });
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      title: "Issue 5",
      integrationId: integrations[1]!.id,
    });
  });

  it("ignores issues from a repository that only receives them", async () => {
    const { project, integrations } = await setup([101]);
    await db
      .update(schema.integrationTable)
      .set({
        config: JSON.stringify({
          ...JSON.parse(integrations[0]!.config),
          issueDirection: "outgoing",
        }),
      })
      .where(eq(schema.integrationTable.id, integrations[0]!.id));
    await openIssue(101, 5);
    expect(
      await db.query.taskTable.findMany({
        where: eq(schema.taskTable.projectId, project.id),
      }),
    ).toHaveLength(0);
  });
});
