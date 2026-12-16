import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { handleTaskEnteredReview } from "../../apps/api/src/plugins/github/events/task-entered-review";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

const github = vi.hoisted(() => ({
  create: vi.fn(),
  get: vi.fn(),
  repo: vi.fn(),
  graphql: vi.fn(),
}));
vi.mock("../../apps/api/src/plugins/github/utils/github-app", () => ({
  getGithubApp: () => ({}),
  getVerifiedInstallationOctokit: async () => ({
    rest: {
      pulls: { create: github.create, get: github.get },
      repos: { get: github.repo },
    },
    graphql: github.graphql,
  }),
}));

describe("moving a task into review opens its GitHub pull request", () => {
  let fixture: {
    projectId: string;
    integrationId: string;
    taskId: string;
    userId: string;
    config: Record<string, unknown>;
  };

  const link = (
    resourceType: "branch" | "pull_request",
    externalId: string,
    metadata: Record<string, unknown> = {},
  ) =>
    db.insert(schema.externalLinkTable).values({
      taskId: fixture.taskId,
      integrationId: fixture.integrationId,
      resourceType,
      externalId,
      url: `https://github.com/acme/repo/${externalId}`,
      metadata: JSON.stringify(metadata),
    });
  const move = (
    oldStatus: string,
    newStatus: string,
    userId: string | null = fixture.userId,
    config: Record<string, unknown> = {},
  ) =>
    handleTaskEnteredReview(
      {
        taskId: fixture.taskId,
        projectId: fixture.projectId,
        userId,
        oldStatus,
        newStatus,
        title: "Copy message text",
      },
      {
        integrationId: fixture.integrationId,
        projectId: fixture.projectId,
        config: { ...fixture.config, ...config },
      },
    );

  beforeEach(async () => {
    await resetTestDatabase();
    vi.clearAllMocks();
    github.repo.mockResolvedValue({ data: { default_branch: "main" } });
    github.get.mockResolvedValue({ data: { node_id: "PR_node" } });
    const member = await createWorkspaceMember();
    const { project, columns } = await createProjectFixture({
      workspaceId: member.workspace.id,
      slug: "KAN",
    });
    const config = {
      repositoryOwner: "acme",
      repositoryName: "repo",
      installationId: 1,
      repositoryId: 2,
      verifiedGithubAccountId: "4",
      verifiedByUserId: member.user.id,
      pullRequestDirection: "both",
    };
    const [integration] = await db
      .insert(schema.integrationTable)
      .values({
        projectId: project.id,
        type: "github",
        isActive: true,
        config: JSON.stringify(config),
      })
      .returning();
    const [task] = await db
      .insert(schema.taskTable)
      .values({
        isParentTask: true,
        projectId: project.id,
        number: 42,
        title: "Copy message text",
        status: "in-review",
        columnId: columns.inReview.id,
        priority: "medium",
        position: 1,
      })
      .returning();
    fixture = {
      projectId: project.id,
      integrationId: integration.id,
      taskId: task.id,
      userId: member.user.id,
      config,
    };
  });

  it("opens a pull request from the task's branch into the default branch", async () => {
    await link("branch", "kan-42");
    await move("in-progress", "in-review");
    expect(github.create).toHaveBeenCalledWith({
      owner: "acme",
      repo: "repo",
      head: "kan-42",
      base: "main",
      title: "KAN-42: Copy message text",
      body: "Opened from Kaneo when KAN-42 moved to review.",
    });
  });

  it("opens it into the target branch when one is set", async () => {
    await link("branch", "kan-42");
    await move("to-do", "in-review", fixture.userId, {
      targetBranch: "develop",
    });
    expect(github.create).toHaveBeenCalledWith(
      expect.objectContaining({ base: "develop" }),
    );
    expect(github.repo).not.toHaveBeenCalled();
  });

  it("marks an open draft ready instead of opening another", async () => {
    await link("branch", "kan-42");
    await link("pull_request", "109", { state: "open", draft: true });
    await move("in-progress", "in-review");
    expect(github.graphql).toHaveBeenCalledWith(expect.any(String), {
      id: "PR_node",
    });
    expect(github.create).not.toHaveBeenCalled();
  });

  it("does nothing when a pull request is already open for review", async () => {
    await link("branch", "kan-42");
    await link("pull_request", "109", { state: "open", draft: false });
    await move("in-progress", "in-review");
    expect(github.create).not.toHaveBeenCalled();
    expect(github.graphql).not.toHaveBeenCalled();
  });

  it("does not write back a move made by a webhook", async () => {
    await link("branch", "kan-42");
    await move("in-progress", "in-review", null);
    expect(github.create).not.toHaveBeenCalled();
  });

  it("ignores moves into other columns", async () => {
    await link("branch", "kan-42");
    await move("to-do", "in-progress");
    expect(github.create).not.toHaveBeenCalled();
  });

  it("does nothing without a linked branch", async () => {
    await move("in-progress", "in-review");
    expect(github.create).not.toHaveBeenCalled();
  });
});
