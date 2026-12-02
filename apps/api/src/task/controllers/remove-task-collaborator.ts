import { and, eq } from "drizzle-orm";
import { taskCollaboratorTable } from "../../database/schema";
import { publishEvent } from "../../events";
import {
  publishProjectsRefresh,
  removeCollaboratorFromSubtasks,
} from "../subtask-collaborators";
import { listTaskCollaborators } from "./list-task-collaborators";
import { withLockedTask } from "./with-locked-task";

async function removeTaskCollaborator({
  id,
  collaboratorId,
  currentUserId,
}: {
  id: string;
  collaboratorId: string;
  currentUserId: string;
}) {
  const { before: task, after: result } = await withLockedTask(
    id,
    async (tx) => {
      const deleted = await tx
        .delete(taskCollaboratorTable)
        .where(
          and(
            eq(taskCollaboratorTable.taskId, id),
            eq(taskCollaboratorTable.userId, collaboratorId),
          ),
        )
        .returning({ userId: taskCollaboratorTable.userId });
      if (deleted.length === 0) return { removed: false, subtasks: [] };
      // They stop helping with the parent's subtasks too.
      const subtasks = await removeCollaboratorFromSubtasks(tx, {
        parentId: id,
        userId: collaboratorId,
        actorId: currentUserId,
      });
      return { removed: true, subtasks };
    },
  );

  // Removing someone who is not a collaborator is a no-op, not an error.
  if (result.removed) {
    await publishProjectsRefresh(
      result.subtasks.map((subtask) => subtask.projectId),
      currentUserId,
    );
    await publishEvent("task.collaborator_removed", {
      taskId: task.id,
      projectId: task.projectId,
      userId: currentUserId,
      title: task.title,
      collaboratorId,
      type: "collaborator_removed",
    });
  }

  return listTaskCollaborators(id);
}

export default removeTaskCollaborator;
