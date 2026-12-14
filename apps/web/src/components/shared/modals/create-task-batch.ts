import type { BulkCreateSubtasksRequest } from "@/fetchers/task/bulk-create-subtasks";
import type { BulkCreateTasksRequest } from "@/fetchers/task/bulk-create-tasks";
import type {
  CustomFieldDefinition,
  Label,
  Priority,
} from "./create-task-types";

export const MAX_DRAFTS = 500;
export const canAddDraft = (count: number) => count < MAX_DRAFTS;

export type TaskDraft = {
  clientId: string;
  title: string;
  description: string;
  priority: Priority;
  userId: string;
  collaboratorIds: string[];
  startDate?: Date;
  dueDate?: Date;
  labels: Label[];
  customFields: Record<string, string>;
  draftAssetIds: string[];
  integrationId?: string | null;
};
export type BatchExecution =
  | Extract<BulkCreateTasksRequest, { idempotencyKey: string }>
  | Extract<BulkCreateSubtasksRequest, { idempotencyKey: string }>;
export function makeDraft(fields: CustomFieldDefinition[]): TaskDraft {
  return {
    clientId: crypto.randomUUID(),
    title: "",
    description: "",
    priority: "no-priority",
    userId: "",
    collaboratorIds: [],
    labels: [],
    customFields: Object.fromEntries(
      fields.map((field) => [field.id, field.defaultValue ?? ""]),
    ),
    draftAssetIds: [],
  };
}
export function canDuplicateDraft(draft: TaskDraft): boolean {
  return !draft.draftAssetIds.some((id) =>
    draft.description.includes(`/asset/${id}`),
  );
}
export function duplicateDraft(draft: TaskDraft): TaskDraft | null {
  if (!canDuplicateDraft(draft)) return null;
  return {
    ...structuredClone(draft),
    clientId: crypto.randomUUID(),
    draftAssetIds: [],
  };
}
export function batchTask(
  draft: TaskDraft,
  status: string,
  isParentTask?: boolean,
) {
  return {
    clientId: draft.clientId,
    ...(isParentTask ? { isParentTask: true } : {}),
    title: draft.title.trim(),
    description: draft.description.trim(),
    priority: draft.priority,
    status,
    userId: draft.userId,
    collaboratorIds: draft.collaboratorIds.filter((id) => id !== draft.userId),
    ...(draft.startDate && { startDate: draft.startDate.toISOString() }),
    ...(draft.dueDate && { dueDate: draft.dueDate.toISOString() }),
    labelIds: draft.labels.map((label) => label.id),
    customFields: Object.entries(draft.customFields)
      .filter(([, value]) => value.trim())
      .map(([fieldId, value]) => ({ fieldId, value })),
    draftAssetIds: draft.draftAssetIds.filter((id) =>
      draft.description.includes(`/asset/${id}`),
    ),
    ...(draft.integrationId !== undefined
      ? { integrationId: draft.integrationId }
      : {}),
  };
}
/** Subtask assignment and parent are resolved by the server from the route. */
export function batchSubtask(draft: TaskDraft, status: string) {
  const { userId: _userId, ...subtask } = batchTask(draft, status);
  return subtask;
}
export function draftIsValid(
  draft: TaskDraft,
  members: { id: string }[],
  fields: CustomFieldDefinition[],
) {
  return Boolean(
    draft.title.trim() &&
    members.some((m) => m.id === draft.userId) &&
    draft.collaboratorIds.length <= 50 &&
    (!draft.startDate || !draft.dueDate || draft.startDate <= draft.dueDate) &&
    fields.every(
      (field) =>
        !field.required ||
        (draft.customFields[field.id]?.trim() &&
          (field.type !== "multiselect" ||
            draft.customFields[field.id] !== "[]")),
    ),
  );
}
