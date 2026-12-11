import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { taskCollaboratorTable, taskTable } from "../../database/schema";
import { publishEvent } from "../../events";
import {
  assertValidCollaborators,
  normalizeCollaboratorIds,
} from "./collaborator-rules";
import { getParentOfSubtask } from "../subtask-assignment";
import { assertCollaboratorsOfParent } from "../subtask-collaborators";
import { listTaskCollaborators } from "./list-task-collaborators";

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

  const { task, addedIds } = await db.transaction(async (tx) => {
    const initialParent = await getParentOfSubtask(tx, id);
    if (initialParent) {
      await tx
        .select({ id: taskTable.id })
        .from(taskTable)
        .where(eq(taskTable.id, initialParent.id))
        .for("update");
    }
    const [task] = await tx
      .select()
      .from(taskTable)
      .where(eq(taskTable.id, id))
      .for("update");
    if (!task) throw new HTTPException(404, { message: "Task not found" });
    const parent = await getParentOfSubtask(tx, id);
    if (parent?.id !== initialParent?.id)
      throw new HTTPException(409, {
        message: "Task hierarchy changed; retry the request",
      });
    await assertValidCollaborators(tx, {
      userIds: requested,
      assigneeId: task.userId,
      projectId: task.projectId,
    });
    // A subtask can only be helped by the parent's collaborators.
    if (parent) await assertCollaboratorsOfParent(tx, parent.id, requested);

    const inserted = await tx
      .insert(taskCollaboratorTable)
      .values(requested.map((userId) => ({ taskId: id, userId })))
      .onConflictDoNothing()
      .returning({ userId: taskCollaboratorTable.userId });

    return { task, addedIds: inserted.map((row) => row.userId) };
  });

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
