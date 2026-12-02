import { taskCollaboratorTable } from "../../database/schema";
import { publishEvent } from "../../events";
import {
  assertValidCollaborators,
  normalizeCollaboratorIds,
} from "./collaborator-rules";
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
  const requested = normalizeCollaboratorIds(userIds);

  const { before: task, after: addedIds } = await withLockedTask(
    id,
    async (tx, task) => {
      await assertValidCollaborators(tx, {
        userIds: requested,
        assigneeId: task.userId,
        projectId: task.projectId,
      });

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
