import createNotification from "../notification/controllers/create-notification";
import assignLabelToTask from "../label/controllers/assign-label-to-task";
import createTask from "../task/controllers/create-task";
import type { taskRecurrenceTable } from "../database/schema";
import { getProjectWorkspaceId } from "../utils/assert-assignable-user";
import { isUniqueViolation } from "./is-unique-violation";
import { resolveTemplate } from "./resolve-template";
import { renderTitle } from "./title-template";

type Recurrence = typeof taskRecurrenceTable.$inferSelect;

/**
 * Creates the task of one occurrence. "exists" means another instance, or an
 * earlier interrupted run, already created it: the unique (recurrence,
 * occurrence) pair makes the insert fail, so no task is ever duplicated.
 */
export async function generateOccurrence(
  recurrence: Recurrence,
  occurrence: Date,
  count: number,
): Promise<"created" | "exists"> {
  const { template } = recurrence;
  const workspaceId = await getProjectWorkspaceId(recurrence.projectId);
  const resolved = await resolveTemplate(
    recurrence.projectId,
    workspaceId,
    template,
  );
  // The creator may have left; the assignee always has access to their task.
  const actorId = recurrence.createdBy ?? resolved.userId;

  let task: Awaited<ReturnType<typeof createTask>>;
  try {
    task = await createTask({
      projectId: recurrence.projectId,
      currentUserId: actorId,
      // A subtask takes its parent's assignee; a parent task is the assignee's.
      userId: resolved.parentTaskId ? undefined : resolved.userId,
      parentTaskId: resolved.parentTaskId ?? undefined,
      isParentTask: !resolved.parentTaskId,
      collaboratorIds: resolved.collaboratorIds,
      title: renderTitle(
        template.title,
        occurrence,
        recurrence.timeZone,
        count,
      ),
      description: template.description ?? "",
      status: resolved.status,
      priority: template.priority,
      startDate: occurrence,
      dueDate: new Date(
        occurrence.getTime() + recurrence.durationMinutes * 60_000,
      ),
      customFields: resolved.customFields,
      integrationId: resolved.integrationId,
      recurrence: {
        id: recurrence.id,
        occurrence,
        pendingSetup: resolved.pendingSetup,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return "exists";
    throw error;
  }

  // Labels and subtasks come after the task exists. One that fails (a label
  // deleted a moment ago) must not undo a task that was already created.
  for (const labelId of resolved.labelIds) {
    await assignLabelToTask(labelId, task.id, actorId).catch((error) =>
      console.error("Recurring task label not applied", {
        recurrenceId: recurrence.id,
        labelId,
        error,
      }),
    );
  }
  for (const subtask of template.subtasks) {
    await createTask({
      projectId: recurrence.projectId,
      currentUserId: actorId,
      title: subtask.title,
      status: resolved.status,
      parentTaskId: task.id,
    }).catch((error) =>
      console.error("Recurring task subtask not created", {
        recurrenceId: recurrence.id,
        error,
      }),
    );
  }

  if (resolved.pendingSetup.length)
    await createNotification({
      userId: actorId,
      type: "recurrence_pending_setup",
      eventData: {
        taskTitle: task.title,
        recurrenceId: recurrence.id,
        fields: resolved.pendingSetup,
      },
      resourceId: task.id,
      resourceType: "task",
    }).catch((error) =>
      console.error("Recurring task notification failed", {
        recurrenceId: recurrence.id,
        error,
      }),
    );
  return "created";
}
