import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import {
  externalLinkTable,
  integrationTable,
  taskTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import { closeGitHubIssues } from "../../plugins/github/services/close-task-issues";
import { findProjectRepository } from "../resolve-task-repository";
import { withLockedTask } from "./with-locked-task";

/**
 * Choose the GitHub repository that receives the task's issue, or null for
 * none. Moving the task closes the issue it had in the old repository, so the
 * call fails and leaves the task untouched if GitHub cannot close it.
 */
async function updateTaskRepository({
  id,
  integrationId,
  currentUserId,
}: {
  id: string;
  integrationId: string | null;
  currentUserId: string;
}) {
  const { before, after } = await withLockedTask(id, async (tx, task) => {
    if (task.integrationId === integrationId) return task;
    if (
      integrationId !== null &&
      !(await findProjectRepository(task.projectId, integrationId, tx))
    )
      throw new HTTPException(400, {
        message:
          "integrationId must be a GitHub repository connected to this project",
      });

    if (task.integrationId) {
      const integration = await tx.query.integrationTable.findFirst({
        where: and(
          eq(integrationTable.id, task.integrationId),
          eq(integrationTable.type, "github"),
        ),
        columns: { config: true },
      });
      const links = await tx
        .select({
          id: externalLinkTable.id,
          resourceType: externalLinkTable.resourceType,
          externalId: externalLinkTable.externalId,
        })
        .from(externalLinkTable)
        .where(
          and(
            eq(externalLinkTable.taskId, id),
            eq(externalLinkTable.integrationId, task.integrationId),
          ),
        )
        .for("update");

      const issueNumbers = links
        .filter((link) => link.resourceType === "issue")
        .map((link) => link.externalId);

      if (links.length) {
        await tx
          .delete(externalLinkTable)
          .where(
            and(
              eq(externalLinkTable.taskId, id),
              eq(externalLinkTable.integrationId, task.integrationId),
            ),
          );
      }

      if (issueNumbers.length) {
        if (!integration?.config)
          throw new HTTPException(502, {
            message:
              "The GitHub issue could not be closed, so the repository was not changed",
          });
        try {
          // Closing before commit lets a failure roll the detachment back. The
          // locked task keeps the resulting webhook waiting until its link is
          // gone, so the old issue cannot move the task from GitHub.
          await closeGitHubIssues(integration.config, issueNumbers);
        } catch {
          throw new HTTPException(502, {
            message:
              "The GitHub issue could not be closed, so the repository was not changed",
          });
        }
      }
    }

    const [updated] = await tx
      .update(taskTable)
      .set({ integrationId })
      .where(eq(taskTable.id, id))
      .returning();
    if (!updated)
      throw new HTTPException(500, {
        message: "Failed to update task repository",
      });
    return updated;
  });

  if (before.integrationId !== after.integrationId) {
    await publishEvent("task.updated", {
      taskId: after.id,
      projectId: after.projectId,
      userId: currentUserId,
      title: after.title,
    });
    if (after.integrationId)
      await publishEvent("task.repository_changed", {
        taskId: after.id,
        projectId: after.projectId,
        integrationId: after.integrationId,
      });
  }

  return after;
}

export default updateTaskRepository;
