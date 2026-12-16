import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  customFieldDefinitionTable,
  labelTable,
  taskTable,
} from "../../database/schema";
import { findProjectRepository } from "../../task/resolve-task-repository";
import { assertValidCollaborators } from "../../task/controllers/collaborator-rules";
import { assertCollaboratorsOfParent } from "../../task/subtask-collaborators";
import { assertValidTaskStatus } from "../../task/validate-task-fields";
import { assertAssignableUser } from "../../utils/assert-assignable-user";
import { nextOccurrence, type RecurrenceRule } from "../next-occurrence";
import type { RecurrenceTemplate } from "../template";
import { unknownPlaceholders } from "../title-template";
import { isValidTimeZone } from "../zoned-time";

const bad = (message: string) => new HTTPException(400, { message });

/** What a schedule's two dates define: when it starts and how long each task lasts. */
export function parseDates(startDate: string, dueDate: string) {
  const start = new Date(startDate);
  const due = new Date(dueDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(due.getTime()))
    throw bad("startDate and dueDate must be valid ISO 8601 dates");
  if (due <= start) throw bad("dueDate must be after startDate");
  return {
    start,
    durationMinutes: Math.round((due.getTime() - start.getTime()) / 60_000),
  };
}

export function parseEndsAt(endsAt: string | null) {
  if (endsAt === null) return null;
  const date = new Date(endsAt);
  if (Number.isNaN(date.getTime())) throw bad("endsAt must be a valid date");
  return date;
}

/** The local HH:mm an occurrence starts at, from the first start date. */
export function startTimeOf(start: Date, timeZone: string) {
  if (!isValidTimeZone(timeZone)) throw bad(`Unknown time zone "${timeZone}"`);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(start);
  return time;
}

/** The first occurrence on or after the rule's start date. */
export function firstOccurrence(rule: RecurrenceRule) {
  const first = nextOccurrence(rule, new Date(rule.anchorAt.getTime() - 1));
  if (!first) throw bad("The rule never produces an occurrence");
  return first;
}

export function assertWeekdays(rule: RecurrenceRule) {
  if (rule.frequency !== "weekly" && rule.weekdays.length)
    throw bad("weekdays only applies to weekly rules");
  if (
    (rule.frequency === "daily" || rule.frequency === "weekly") &&
    rule.monthDay !== null
  )
    throw bad("monthDay only applies to monthly and yearly rules");
}

/** Everything in the template that depends on the project: people, column, labels, fields, repository. */
export async function assertValidTemplate(
  projectId: string,
  workspaceId: string,
  template: RecurrenceTemplate,
) {
  const unknown = unknownPlaceholders(template.title);
  if (unknown.length)
    throw bad(
      `Unknown title placeholder ${unknown.map((name) => `{${name}}`).join(", ")}. Use {YYYY}, {MM}, {DD}, {WW} or {n}`,
    );
  await assertValidTaskStatus(template.status, projectId);
  if (template.parentTaskId) {
    if (template.subtasks.length)
      throw bad("A subtask recurrence cannot create subtasks of its own");
    const [parent] = await db
      .select({
        projectId: taskTable.projectId,
        isParentTask: taskTable.isParentTask,
        userId: taskTable.userId,
      })
      .from(taskTable)
      .where(eq(taskTable.id, template.parentTaskId));
    if (!parent || parent.projectId !== projectId)
      throw bad("parentTaskId must be a task of this project");
    if (!parent.isParentTask)
      throw bad("parentTaskId must be a parent task, not a subtask");
    // A subtask is assigned like its parent and only helped by its parent's helpers.
    await assertCollaboratorsOfParent(
      db,
      template.parentTaskId,
      template.collaboratorIds,
    );
  } else {
    if (!template.userId) throw bad("userId is required for a parent task");
    await assertAssignableUser(template.userId, workspaceId, projectId);
    await assertValidCollaborators(db, {
      userIds: template.collaboratorIds,
      assigneeId: template.userId,
      projectId,
    });
  }
  if (
    template.integrationId &&
    !(await findProjectRepository(projectId, template.integrationId))
  )
    throw bad(
      "integrationId must be a GitHub repository connected to this project",
    );
  if (template.labelIds.length) {
    const labels = await db
      .select({ id: labelTable.id })
      .from(labelTable)
      .where(
        and(
          inArray(labelTable.id, template.labelIds),
          isNull(labelTable.taskId),
          eq(labelTable.workspaceId, workspaceId),
          or(isNull(labelTable.projectId), eq(labelTable.projectId, projectId)),
        ),
      );
    if (labels.length !== new Set(template.labelIds).size)
      throw bad("A label does not exist or is not available to this project");
  }
  if (template.customFields.length) {
    const fieldIds = template.customFields.map((field) => field.fieldId);
    const fields = await db
      .select({ id: customFieldDefinitionTable.id })
      .from(customFieldDefinitionTable)
      .where(
        and(
          inArray(customFieldDefinitionTable.id, fieldIds),
          eq(customFieldDefinitionTable.projectId, projectId),
        ),
      );
    if (fields.length !== new Set(fieldIds).size)
      throw bad("A custom field does not belong to this project");
  }
}
