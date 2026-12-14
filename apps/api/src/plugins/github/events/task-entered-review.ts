import db from "../../../database";
import { resolveWorkflowStatus } from "../../../workflow-rule/resolve-workflow-status";
import type { PluginContext, TaskStatusChangedEvent } from "../../types";
import { type GitHubConfig, hasVerifiedGitHubBinding } from "../config";
import { findExternalLinksByTask } from "../services/link-manager";
import { findTaskById } from "../services/task-service";
import {
  getGithubApp,
  getVerifiedInstallationOctokit,
} from "../utils/github-app";
import { parseLinkMetadata } from "../utils/parse-link-metadata";
import { targetsConfiguredBranch } from "../utils/target-branch";

type PullRequestMetadata = { state: string; draft: boolean; base: string };

/**
 * Someone moved a task into review: ready its draft pull request, or open one
 * from the task's branch into the target branch. The webhook GitHub sends back
 * links the pull request to the task, as for one opened on GitHub.
 */
export async function handleTaskEnteredReview(
  event: TaskStatusChangedEvent,
  context: PluginContext,
): Promise<void> {
  // Moves made by webhooks and automations carry no user: only a person's
  // decision to ask for review writes to GitHub.
  if (event.userId === null) return;
  const config = context.config as GitHubConfig;
  if (!hasVerifiedGitHubBinding(config) || !getGithubApp()) return;

  // The review column is the one the project's "PR opened" rule targets.
  const review = await resolveWorkflowStatus(
    event.projectId,
    "github",
    "pr_opened",
  );
  if (!review || event.newStatus !== review || event.oldStatus === review)
    return;

  const { repositoryOwner: owner, repositoryName: repo } = config;
  const task = await findTaskById(event.taskId);
  if (!task || task.integrationId !== context.integrationId) return;
  const links = (await findExternalLinksByTask(event.taskId)).filter(
    (link) => link.integrationId === context.integrationId,
  );
  const openPullRequests = links
    .filter((link) => link.resourceType === "pull_request")
    .map((link) => ({
      number: Number.parseInt(link.externalId, 10),
      metadata: parseLinkMetadata<PullRequestMetadata>(link.metadata, {
        externalLinkId: link.id,
        source: "task_entered_review",
      }),
    }))
    .filter(
      ({ metadata }) =>
        metadata.state === "open" &&
        targetsConfiguredBranch(config, metadata.base),
    );
  if (openPullRequests.some(({ metadata }) => metadata.draft !== true)) return;

  try {
    const octokit = await getVerifiedInstallationOctokit(config);
    const draft = openPullRequests[0];
    if (draft) {
      const { data } = await octokit.rest.pulls.get({
        owner,
        repo,
        pull_number: draft.number,
      });
      await octokit.graphql(
        `mutation ReadyForReview($id: ID!) {
          markPullRequestReadyForReview(input: { pullRequestId: $id }) {
            clientMutationId
          }
        }`,
        { id: data.node_id },
      );
      return;
    }

    const branch = links
      .filter((link) => link.resourceType === "branch")
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
    if (!branch) return;

    const project = await db.query.projectTable.findFirst({
      where: (project, { eq }) => eq(project.id, event.projectId),
      columns: { slug: true },
    });
    if (!project) return;

    const base =
      config.targetBranch?.trim() ||
      (await octokit.rest.repos.get({ owner, repo })).data.default_branch;
    const key = `${project.slug}-${task.number}`;
    await octokit.rest.pulls.create({
      owner,
      repo,
      head: branch.externalId,
      base,
      title: `${key}: ${task.title}`,
      body: `Opened from Kaneo when ${key} moved to review.`,
    });
  } catch (error) {
    // GitHub refuses when the branch has no new commits, is gone, or the App
    // lacks the pull request permission; the task stays where it was moved.
    console.error("Failed to open or ready the GitHub pull request:", error);
  }
}
