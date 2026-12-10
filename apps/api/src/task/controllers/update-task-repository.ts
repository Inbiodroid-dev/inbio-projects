import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import {
  externalLinkTable,
  integrationTable,
  taskTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import { findProjectRepository } from "../resolve-task-repository";
import { withLockedTask } from "./with-locked-task";

/**
 * Choose the GitHub repository that receives the task's issue, or null for
 * none. An issue number only means something in its own repository, so the
 * choice is fixed once an issue is linked.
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
    const [issue] = await tx
      .select({ id: externalLinkTable.id })
      .from(externalLinkTable)
      .innerJoin(
        integrationTable,
        eq(externalLinkTable.integrationId, integrationTable.id),
      )
      .where(
        and(
          eq(externalLinkTable.taskId, id),
          eq(externalLinkTable.resourceType, "issue"),
          eq(integrationTable.type, "github"),
        ),
      )
      .limit(1);
    if (issue)
      throw new HTTPException(409, {
        message:
          "The task already has a GitHub issue; its repository cannot change",
      });
    if (
      integrationId !== null &&
      !(await findProjectRepository(task.projectId, integrationId, tx))
    )
      throw new HTTPException(400, {
        message:
          "integrationId must be a GitHub repository connected to this project",
      });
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
