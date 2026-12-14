import { and, eq } from "drizzle-orm";
import db from "../../../database";
import { externalLinkTable } from "../../../database/schema";
import { publishEvent } from "../../../events";
import type { GitHubConfig } from "../config";
import { readsPullRequests } from "../pull-request-direction";
import { updateExternalLink } from "../services/link-manager";
import {
  enterReview,
  enterWork,
  leaveReview,
} from "../services/pull-request-task-status";
import {
  findAllIntegrationsByRepo,
  findTaskById,
} from "../services/task-service";
import { withIntegrationLink } from "../services/with-integration-link";
import { parseLinkMetadata } from "../utils/parse-link-metadata";
import { targetsConfiguredBranch } from "../utils/target-branch";
import { handlePullRequestOpened } from "./pull-request-opened";

type PRUpdatedPayload = Parameters<typeof handlePullRequestOpened>[0] & {
  action: string;
  pull_request: { base?: { ref: string } };
  changes?: { base?: { ref?: { from: string } } };
};

/**
 * A pull request changed after it was opened: reopened, marked ready for
 * review, turned back into a draft, or retargeted to another base branch. One
 * Kaneo has not linked yet is linked as if it had just opened.
 */
export async function handlePullRequestUpdated(payload: PRUpdatedPayload) {
  const { action, pull_request } = payload;
  const retargetedFrom = payload.changes?.base?.ref?.from;
  // Editing the title or body alone says nothing about the task's state.
  if (action === "edited" && retargetedFrom === undefined) return;

  const integrations = await findAllIntegrationsByRepo(payload);

  for (const integration of integrations) {
    const config = JSON.parse(integration.config) as GitHubConfig;
    const externalLink = await db.query.externalLinkTable.findFirst({
      where: and(
        eq(externalLinkTable.integrationId, integration.id),
        eq(externalLinkTable.resourceType, "pull_request"),
        eq(externalLinkTable.externalId, pull_request.number.toString()),
      ),
    });
    if (!externalLink) continue;

    await withIntegrationLink(
      externalLink,
      integration,
      async (database, afterCommit, lockedLink) => {
        const task = await findTaskById(externalLink.taskId, database);
        if (!task || task.integrationId !== integration.id) return;

        const existing = parseLinkMetadata(lockedLink.metadata, {
          externalLinkId: externalLink.id,
          source: `pull_request_${action}`,
        });
        await updateExternalLink(
          externalLink.id,
          {
            metadata: {
              ...existing,
              state: pull_request.state,
              draft: pull_request.draft,
              ...(pull_request.base ? { base: pull_request.base.ref } : {}),
            },
          },
          database,
        );
        afterCommit(() =>
          publishEvent("task.updated", {
            projectId: integration.projectId,
            taskId: task.id,
          }),
        );

        if (!readsPullRequests(config) || pull_request.state !== "open") return;
        const counts = targetsConfiguredBranch(config, pull_request.base?.ref);
        const scope = {
          task,
          linkId: externalLink.id,
          integration,
          config,
          database,
          afterCommit,
        };

        if (action === "edited") {
          const counted = targetsConfiguredBranch(config, retargetedFrom);
          if (counted === counts) return;
          if (!counts) {
            await leaveReview(scope, "pr_draft");
            return;
          }
        } else if (!counts) {
          return;
        } else if (action === "converted_to_draft") {
          await leaveReview(scope, "pr_draft");
          return;
        }

        if (pull_request.draft) await enterWork(scope);
        else await enterReview(scope);
      },
    );
    return;
  }

  if (action === "reopened" || action === "ready_for_review")
    await handlePullRequestOpened(payload);
}
