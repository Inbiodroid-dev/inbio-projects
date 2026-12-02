import { eq } from "drizzle-orm";
import db from "../../database";
import { projectTable } from "../../database/schema";
import createNotification from "./create-notification";

/**
 * One notification per person. `taskCount` above one summarizes a batch, such
 * as an import, so a collaborator is not notified once per task.
 */
export async function notifyCollaboratorAdded({
  collaboratorId,
  taskId,
  taskTitle,
  projectId,
  taskCount = 1,
}: {
  collaboratorId: string;
  taskId: string;
  taskTitle: string;
  projectId: string;
  taskCount?: number;
}) {
  const [project] = await db
    .select({ workspaceId: projectTable.workspaceId })
    .from(projectTable)
    .where(eq(projectTable.id, projectId))
    .limit(1);

  return createNotification({
    userId: collaboratorId,
    type: "task_collaborator_added",
    title: "Added as a collaborator",
    content:
      taskCount > 1
        ? `You were added as a collaborator on ${taskCount} tasks.`
        : `You were added as a collaborator on ${taskTitle}.`,
    eventData: {
      taskTitle,
      taskCount,
      projectId,
      workspaceId: project?.workspaceId ?? null,
    },
    resourceId: taskId,
    resourceType: "task",
  });
}
