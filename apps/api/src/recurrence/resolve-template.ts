import { and, eq, inArray, isNull, or } from "drizzle-orm";
import db from "../database";
import {
  customFieldDefinitionTable,
  labelTable,
  projectTable,
  taskTable,
} from "../database/schema";
import { findProjectRepository } from "../task/resolve-task-repository";
import { getValidTaskStatuses } from "../task/validate-task-fields";
import { filterAssignableUsers } from "../utils/assert-assignable-user";
import type { PendingField, RecurrenceTemplate } from "./template";

/** The parent task a subtask recurrence hangs from no longer exists or can no longer be one. */
export class RecurrenceParentGone extends Error {}

export type ResolvedTemplate = {
  userId: string;
  /** Set when every occurrence is a subtask of this task. */
  parentTaskId: string | null;
  status: string;
  collaboratorIds: string[];
  labelIds: string[];
  customFields: RecurrenceTemplate["customFields"];
  integrationId: string | null;
  pendingSetup: PendingField[];
};

/**
 * The template against what the project looks like today. People, labels,
 * fields and repositories can disappear after the rule was saved: they are
 * dropped instead of failing the task, and a dropped one that the rule marks
 * as required is reported as pending setup.
 */
export async function resolveTemplate(
  projectId: string,
  workspaceId: string,
  template: RecurrenceTemplate,
): Promise<ResolvedTemplate> {
  let parentTaskId: string | null = null;
  let inheritedUserId: string | null = null;
  if (template.parentTaskId) {
    const [parent] = await db
      .select({
        id: taskTable.id,
        userId: taskTable.userId,
        projectId: taskTable.projectId,
        isParentTask: taskTable.isParentTask,
      })
      .from(taskTable)
      .where(eq(taskTable.id, template.parentTaskId));
    if (!parent || parent.projectId !== projectId || !parent.isParentTask)
      throw new RecurrenceParentGone(template.parentTaskId);
    parentTaskId = parent.id;
    inheritedUserId = parent.userId;
  }
  const wanted = inheritedUserId ?? template.userId ?? "";
  const people = await filterAssignableUsers(
    [wanted, ...template.collaboratorIds],
    workspaceId,
  );
  let userId = wanted;
  if (!people.has(userId)) {
    const [project] = await db
      .select({ leadId: projectTable.leadId })
      .from(projectTable)
      .where(eq(projectTable.id, projectId));
    userId = project?.leadId ?? wanted;
  }
  const collaboratorIds = template.collaboratorIds.filter(
    (id) => id !== userId && people.has(id),
  );

  const statuses = await getValidTaskStatuses(projectId);
  const status = statuses.includes(template.status)
    ? template.status
    : (statuses[0] ?? "to-do");

  const labelIds = template.labelIds.length
    ? (
        await db
          .select({ id: labelTable.id })
          .from(labelTable)
          .where(
            and(
              inArray(labelTable.id, template.labelIds),
              isNull(labelTable.taskId),
              isNull(labelTable.deletionStartedAt),
              eq(labelTable.workspaceId, workspaceId),
              or(
                isNull(labelTable.projectId),
                eq(labelTable.projectId, projectId),
              ),
            ),
          )
      ).map((row) => row.id)
    : [];

  const fieldIds = new Set(
    template.customFields.length
      ? (
          await db
            .select({ id: customFieldDefinitionTable.id })
            .from(customFieldDefinitionTable)
            .where(
              and(
                inArray(
                  customFieldDefinitionTable.id,
                  template.customFields.map((field) => field.fieldId),
                ),
                eq(customFieldDefinitionTable.projectId, projectId),
              ),
            )
        ).map((row) => row.id)
      : [],
  );
  const customFields = template.customFields.filter((field) =>
    fieldIds.has(field.fieldId),
  );

  const integrationId =
    template.integrationId &&
    (await findProjectRepository(projectId, template.integrationId))
      ? template.integrationId
      : null;

  const empty: Record<PendingField, boolean> = {
    collaborators: collaboratorIds.length === 0,
    labels: labelIds.length === 0,
    customFields: customFields.length === 0,
    integration: integrationId === null,
  };
  return {
    userId,
    parentTaskId,
    status,
    collaboratorIds,
    labelIds,
    customFields,
    integrationId,
    pendingSetup: template.required.filter((field) => empty[field]),
  };
}
