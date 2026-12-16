import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { taskRecurrenceTable, taskTable } from "../../database/schema";
import setCustomFieldValue from "../../custom-field/controllers/set-custom-field-value";
import assignLabelToTask from "../../label/controllers/assign-label-to-task";
import addTaskCollaborators from "../../task/controllers/add-task-collaborators";
import updateTaskRepository from "../../task/controllers/update-task-repository";
import { getProjectWorkspaceId } from "../../utils/assert-assignable-user";
import { resolveTemplate } from "../resolve-template";
import type { PendingField } from "../template";

/**
 * Fills the pending details of a generated task from the recurrence as it is
 * now. After someone completes the template, this brings the task that was
 * already created up to date, so the fix is made once and not on every task.
 */
async function applyRecurrenceToTask(
  recurrenceId: string,
  taskId: string,
  currentUserId: string,
) {
  const [row] = await db
    .select({
      recurrence: taskTable.recurrenceId,
      pending: taskTable.pendingSetup,
    })
    .from(taskTable)
    .where(eq(taskTable.id, taskId));
  if (!row || row.recurrence !== recurrenceId)
    throw new HTTPException(404, {
      message: "Task not found in this recurrence",
    });
  const [recurrence] = await db
    .select()
    .from(taskRecurrenceTable)
    .where(eq(taskRecurrenceTable.id, recurrenceId));
  if (!recurrence)
    throw new HTTPException(404, { message: "Recurrence not found" });

  const resolved = await resolveTemplate(
    recurrence.projectId,
    await getProjectWorkspaceId(recurrence.projectId),
    recurrence.template,
  );
  const stillPending: PendingField[] = [];
  for (const field of row.pending as PendingField[]) {
    if (field === "collaborators") {
      if (resolved.collaboratorIds.length)
        await addTaskCollaborators({
          id: taskId,
          userIds: resolved.collaboratorIds,
          currentUserId,
        });
      else stillPending.push(field);
    } else if (field === "labels") {
      if (resolved.labelIds.length)
        for (const labelId of resolved.labelIds)
          await assignLabelToTask(labelId, taskId, currentUserId);
      else stillPending.push(field);
    } else if (field === "customFields") {
      if (resolved.customFields.length)
        for (const item of resolved.customFields)
          await setCustomFieldValue(taskId, item.fieldId, item.value);
      else stillPending.push(field);
    } else if (resolved.integrationId)
      await updateTaskRepository({
        id: taskId,
        integrationId: resolved.integrationId,
        currentUserId,
      });
    else stillPending.push(field);
  }

  const [updated] = await db
    .update(taskTable)
    .set({ pendingSetup: stillPending })
    .where(eq(taskTable.id, taskId))
    .returning({ id: taskTable.id, pendingSetup: taskTable.pendingSetup });
  return updated;
}

export default applyRecurrenceToTask;
