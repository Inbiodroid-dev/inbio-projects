import { and, eq } from "drizzle-orm";
import { externalLinkTable } from "../../../database/schema";
import { publishEvent } from "../../../events";
import { resolveWorkflowStatus } from "../../../workflow-rule/resolve-workflow-status";
import type { GitHubConfig } from "../config";
import { parseLinkMetadata } from "../utils/parse-link-metadata";
import { targetsConfiguredBranch } from "../utils/target-branch";
import type { IntegrationDatabase } from "./integration-task-scope";
import { updateTaskStatus } from "./task-service";

type PullRequestMetadata = {
  state: string;
  draft: boolean;
  merged: boolean;
  base: string;
};

type Scope = {
  task: { id: string; status: string };
  /** The link of the pull request the event is about. */
  linkId: string;
  integration: { id: string; projectId: string };
  config: GitHubConfig;
  database: IntegrationDatabase;
  afterCommit: (effect: () => Promise<void>) => void;
};

const isOpen = (pr: Partial<PullRequestMetadata>) => pr.state === "open";
const asksForReview = (pr: Partial<PullRequestMetadata>) =>
  isOpen(pr) && pr.draft !== true;

/** The task's other pull requests that may move it, as their links record them. */
export async function otherPullRequests({
  task,
  linkId,
  integration,
  config,
  database,
}: Scope) {
  const links = await database.query.externalLinkTable.findMany({
    where: and(
      eq(externalLinkTable.taskId, task.id),
      eq(externalLinkTable.resourceType, "pull_request"),
    ),
  });
  return links
    .filter((link) => link.id !== linkId)
    .map((link) => ({
      integrationId: link.integrationId,
      metadata: parseLinkMetadata<PullRequestMetadata>(link.metadata, {
        externalLinkId: link.id,
        source: "pull_request_task_status",
      }),
    }))
    .filter(
      (link) =>
        link.integrationId !== integration.id ||
        targetsConfiguredBranch(config, link.metadata.base),
    )
    .map((link) => link.metadata);
}

const ruleStatus = (
  { integration, database }: Scope,
  eventType: "pr_opened" | "branch_push" | "pr_closed" | "pr_merged",
) =>
  resolveWorkflowStatus(integration.projectId, "github", eventType, database);

const reviewStatus = (scope: Scope) => ruleStatus(scope, "pr_opened");

// A null target means the project saved no rule for the event: leave the task.
async function moveTask(scope: Scope, targetStatus: string | null) {
  if (!targetStatus || scope.task.status === targetStatus) return;
  const result = await updateTaskStatus(
    scope.task.id,
    targetStatus,
    scope.database,
  );
  if (!result.applied || result.before.status === result.after.status) return;
  scope.afterCommit(() =>
    publishEvent("task.status_changed", {
      taskId: result.after.id,
      projectId: result.after.projectId,
      userId: null,
      oldStatus: result.before.status,
      newStatus: result.after.status,
      title: result.after.title,
      assigneeId: result.after.userId,
      type: "status_changed",
    }),
  );
}

/** A pull request is open and ready: the task waits for review. */
export async function enterReview(scope: Scope) {
  await moveTask(scope, await reviewStatus(scope));
}

/** A draft is open: the task is being worked on, unless another PR is ready. */
export async function enterWork(scope: Scope) {
  if ((await otherPullRequests(scope)).some(asksForReview)) return;
  await moveTask(scope, await ruleStatus(scope, "branch_push"));
}

/**
 * A pull request stopped asking for review: closed without merging, turned
 * back into a draft, or retargeted away from the target branch. Only undo its
 * own review state; a task moved elsewhere by hand, or whose work already
 * landed through another merged PR, stays where it is.
 */
export async function leaveReview(
  scope: Scope,
  reason: "pr_closed" | "pr_draft",
) {
  const others = await otherPullRequests(scope);
  if (others.some(asksForReview)) return;
  if (others.some((pr) => pr.merged === true)) return;
  const review = await reviewStatus(scope);
  if (!review || scope.task.status !== review) return;
  await moveTask(
    scope,
    await ruleStatus(
      scope,
      reason === "pr_closed" ? "pr_closed" : "branch_push",
    ),
  );
}

/** The pull request merged: done, once no other pull request is still open. */
export async function completeWork(scope: Scope) {
  if ((await otherPullRequests(scope)).some(isOpen)) return;
  await moveTask(scope, await ruleStatus(scope, "pr_merged"));
}
