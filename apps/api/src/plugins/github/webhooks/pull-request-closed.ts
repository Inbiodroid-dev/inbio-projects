import { withIntegrationLink } from "../services/with-integration-link";
import { and, eq } from "drizzle-orm";
import db from "../../../database";
import { externalLinkTable } from "../../../database/schema";
import { publishEvent } from "../../../events";
import type { GitHubConfig } from "../config";
import { readsPullRequests } from "../pull-request-direction";
import { updateExternalLink } from "../services/link-manager";
import {
  completeWork,
  leaveReview,
} from "../services/pull-request-task-status";
import {
  findAllIntegrationsByRepo,
  findTaskById,
} from "../services/task-service";
import { parseLinkMetadata } from "../utils/parse-link-metadata";
import { targetsConfiguredBranch } from "../utils/target-branch";

type PRClosedPayload = {
  action: string;
  pull_request: {
    number: number;
    title: string;
    html_url: string;
    state: string;
    merged: boolean;
    merged_at: string | null;
    head: {
      ref: string;
    };
    base?: {
      ref: string;
    };
  };
  installation?: { id: number };
  repository: {
    id: number;
    owner: { login: string };
    name: string;
  };
};

export async function handlePullRequestClosed(payload: PRClosedPayload) {
  const { pull_request } = payload;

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

    if (!externalLink) {
      continue;
    }

    await withIntegrationLink(
      externalLink,
      integration,
      async (database, afterCommit, lockedLink) => {
        const task = await findTaskById(externalLink.taskId, database);

        if (!task || task.integrationId !== integration.id) {
          return;
        }

        const existingMetadata = parseLinkMetadata(lockedLink.metadata, {
          externalLinkId: externalLink.id,
          source: "pull_request_closed",
        });

        await updateExternalLink(
          externalLink.id,
          {
            metadata: {
              ...existingMetadata,
              state: "closed",
              merged: pull_request.merged,
              mergedAt: pull_request.merged_at,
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

        if (
          !readsPullRequests(config) ||
          !targetsConfiguredBranch(config, pull_request.base?.ref)
        )
          return;
        const scope = {
          task,
          linkId: externalLink.id,
          integration,
          config,
          database,
          afterCommit,
        };
        if (pull_request.merged) await completeWork(scope);
        else await leaveReview(scope, "pr_closed");
      },
    );

    return;
  }
}
