import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { taskTable } from "../../database/schema";
import {
  assertAssignableUser,
  getProjectWorkspaceId,
} from "../../utils/assert-assignable-user";
import {
  cascadeAssigneeToSubtasks,
  getParentOfSubtask,
  publishSubtaskReassignment,
  SUBTASK_ASSIGNEE_LOCKED,
} from "../subtask-assignment";
import { removeAssigneeFromCollaborators } from "./collaborator-rules";
import { publishTaskMutation } from "./task-mutation-effects";
import { withLockedTask } from "./with-locked-task";

async function updateTaskAssignee({
  id,
  userId,
  currentUserId,
}: {
  id: string;
  userId: string;
  currentUserId: string;
}) {
  const { before: existingTask, after: result } = await withLockedTask(
    id,
    async (tx, existingTask) => {
      const nextAssigneeId = userId.trim();
      if (!nextAssigneeId) {
        throw new HTTPException(400, {
          message: "A task must have an assignee",
        });
      }

      const changes = existingTask.userId !== nextAssigneeId;
      // A subtask's assignee is its parent's, so it cannot be set on its own.
      if (changes && (await getParentOfSubtask(tx, id))) {
        throw new HTTPException(409, { message: SUBTASK_ASSIGNEE_LOCKED });
      }

      let updatedTask = existingTask;
      if (changes) {
        await assertAssignableUser(
          nextAssigneeId,
          await getProjectWorkspaceId(existingTask.projectId, tx),
          existingTask.projectId,
          tx,
        );
        await removeAssigneeFromCollaborators(tx, [id], nextAssigneeId);

        const [row] = await tx
          .update(taskTable)
          .set({ userId: nextAssigneeId })
          .where(eq(taskTable.id, id))
          .returning();
        if (!row) {
          throw new HTTPException(500, {
            message: "Failed to update task assignee",
          });
        }
        updatedTask = row;
      }

      // The parent's subtasks follow it in the same transaction. This also
      // runs when the assignee did not change, which realigns subtasks that
      // were left with someone else before this rule existed.
      const reassigned = await cascadeAssigneeToSubtasks(tx, {
        parentIds: [id],
        assigneeId: nextAssigneeId,
        actorId: currentUserId,
      });

      return { updatedTask, reassigned };
    },
  );

  await publishTaskMutation(existingTask, result.updatedTask, currentUserId, {
    fields: ["userId"],
  });
  await publishSubtaskReassignment(result.reassigned, currentUserId);

  return result.updatedTask;
}

export default updateTaskAssignee;
