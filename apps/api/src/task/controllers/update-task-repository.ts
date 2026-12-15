import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { taskTable } from "../../database/schema";
import { publishEvent } from "../../events";
import { detachTaskRepository } from "../detach-task-repository";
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

    if (task.integrationId)
      await detachTaskRepository(tx, id, task.integrationId);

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
