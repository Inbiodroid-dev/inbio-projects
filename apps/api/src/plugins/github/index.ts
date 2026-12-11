import type { IntegrationPlugin, PluginContext } from "../types";
import { writesIssues } from "./issue-direction";
import { validateGitHubConfig } from "./config";
import { handleTaskCommentCreated } from "./events/task-comment-created";
import { handleTaskCreated } from "./events/task-created";
import { handleTaskDescriptionChanged } from "./events/task-description-changed";
import { handleTaskEnteredReview } from "./events/task-entered-review";
import { handleTaskPriorityChanged } from "./events/task-priority-changed";
import { handleTaskStatusChanged } from "./events/task-status-changed";
import { handleTaskTitleChanged } from "./events/task-title-changed";
import { writesPullRequests } from "./pull-request-direction";
import { setupWebhookHandlers } from "./webhook-handler";

/** Task changes reach the repository only while it accepts issues from Kaneo. */
function outgoing<E>(
  handle: (event: E, context: PluginContext) => Promise<void>,
) {
  return async (event: E, context: PluginContext) => {
    if (writesIssues(context.config)) await handle(event, context);
  };
}

export const githubPlugin: IntegrationPlugin = {
  type: "github",
  name: "GitHub",
  onTaskCreated: outgoing(handleTaskCreated),
  onTaskStatusChanged: async (event, context) => {
    await outgoing(handleTaskStatusChanged)(event, context);
    if (writesPullRequests(context.config))
      await handleTaskEnteredReview(event, context);
  },
  onTaskPriorityChanged: outgoing(handleTaskPriorityChanged),
  onTaskTitleChanged: outgoing(handleTaskTitleChanged),
  onTaskDescriptionChanged: outgoing(handleTaskDescriptionChanged),
  onTaskCommentCreated: outgoing(handleTaskCommentCreated),
  validateConfig: validateGitHubConfig,
};

export function initializeGitHubPlugin() {
  setupWebhookHandlers();
}
