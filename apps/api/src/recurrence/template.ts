import { z } from "../openapi";
import { VALID_PRIORITIES } from "../task/validate-task-fields";

/** The fields a generated task can be created with, kept inside the recurrence. */
export const recurrenceTemplateSchema = z.object({
  title: z.string().trim().min(1).max(500),
  description: z.string().max(100_000).nullable().default(null),
  priority: z.enum(VALID_PRIORITIES).default("low"),
  /** The column's slug the generated task starts in. */
  status: z.string().trim().min(1).max(128),
  /** The assignee. Ignored when `parentTaskId` is set: a subtask has its parent's. */
  userId: z.string().min(1).nullable().default(null),
  /**
   * Set: every occurrence is a subtask of this parent task, which must be a
   * parent task of the same project. Null: every occurrence is a parent task,
   * and `subtasks` are created under it.
   */
  parentTaskId: z.string().min(1).nullable().default(null),
  collaboratorIds: z.array(z.string().min(1)).max(50).default([]),
  labelIds: z.array(z.string().min(1)).max(50).default([]),
  customFields: z
    .array(z.object({ fieldId: z.string(), value: z.string() }))
    .max(100)
    .default([]),
  integrationId: z.string().min(1).nullable().default(null),
  subtasks: z
    .array(z.object({ title: z.string().trim().min(1).max(500) }))
    .max(50)
    .default([]),
  /**
   * Fields that must be filled for the task to be complete. A generated task
   * that is missing one is still created and flagged as pending setup.
   */
  required: z
    .array(z.enum(["collaborators", "labels", "customFields", "integration"]))
    .default([]),
});

export type RecurrenceTemplate = z.infer<typeof recurrenceTemplateSchema>;
export type PendingField = RecurrenceTemplate["required"][number];

export type RecurrenceKind = "parent" | "subtask" | "parentWithSubtasks";

/** What each occurrence creates, derived from the template. */
export function recurrenceKind(
  template: Pick<RecurrenceTemplate, "parentTaskId" | "subtasks">,
): RecurrenceKind {
  if (template.parentTaskId) return "subtask";
  return template.subtasks.length ? "parentWithSubtasks" : "parent";
}

/**
 * The template fields of an update, each optional and with no default. zod's
 * `partial()` keeps a field's default, so a body that only changed the title
 * would have reset the collaborators, labels, subtasks and the rest.
 */
export const recurrenceTemplateUpdateSchema = z
  .object(
    Object.fromEntries(
      Object.entries(recurrenceTemplateSchema.shape).map(([key, field]) => [
        key,
        "removeDefault" in field && typeof field.removeDefault === "function"
          ? (field.removeDefault() as z.ZodType)
          : field,
      ]),
    ) as typeof recurrenceTemplateSchema.shape,
  )
  .partial();
