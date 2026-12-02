import { HTTPException } from "hono/http-exception";
import { taskCollaboratorTable } from "../../database/schema";
import { publishEvent } from "../../events";
import {
  assertAssignableUser,
  getProjectWorkspaceId,
} from "../../utils/assert-assignable-user";
import { listTaskCollaborators } from "./list-task-collaborators";
import { withLockedTask } from "./with-locked-task";

async function addTaskCollaborators({
  id,
  userIds,
  currentUserId,
}: {
  id: string;
  userIds: string[];
  currentUserId: string;
}) {
  const requested = [...new Set(userIds.map((userId) => userId.trim()))].filter(
    Boolean,
  );

  const { before: task, after: addedIds } = await withLockedTask(
    id,
    async (tx, task) => {
      if (task.userId && requested.includes(task.userId)) {
        throw new HTTPException(400, {
          message: "The task assignee cannot also be a collaborator",
        });
      }

      const workspaceId = await getProjectWorkspaceId(task.projectId, tx);
      for (const userId of requested) {
        await assertAssignableUser(userId, workspaceId, task.projectId, tx);
      }

      const inserted = await tx
        .insert(taskCollaboratorTable)
        .values(requested.map((userId) => ({ taskId: id, userId })))
        .onConflictDoNothing()
        .returning({ userId: taskCollaboratorTable.userId });

      return inserted.map((row) => row.userId);
    },
  );

  // Only people who were actually added are announced, so repeating a request
  // does not produce duplicate events.
  for (const collaboratorId of addedIds) {
    await publishEvent("task.collaborator_added", {
      taskId: task.id,
      projectId: task.projectId,
      userId: currentUserId,
      title: task.title,
      collaboratorId,
      type: "collaborator_added",
    });
  }

  return listTaskCollaborators(id);
}

export default addTaskCollaborators;
