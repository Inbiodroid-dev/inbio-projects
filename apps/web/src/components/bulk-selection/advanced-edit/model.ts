import type { BulkPatchTasksRequest } from "@/fetchers/task/bulk-patch-tasks";
import type BoardTask from "@/types/task";
import type getLabelsByTask from "@/fetchers/label/get-labels-by-task";

export type Task = Pick<
  BoardTask,
  | "id"
  | "projectId"
  | "number"
  | "title"
  | "description"
  | "status"
  | "priority"
  | "userId"
  | "startDate"
  | "dueDate"
  | "parentTask"
  | "assigneeName"
>;
export type Label = Awaited<ReturnType<typeof getLabelsByTask>>[number];
export type Changes = BulkPatchTasksRequest["body"]["tasks"][number]["changes"];
export type Priority = NonNullable<Changes["priority"]>;
export type Draft = {
  task: Task;
  original: Values;
  values: Values;
};
export type Values = {
  title: string;
  description: string;
  status: string;
  priority: Priority;
  userId: string;
  startDate: string;
  dueDate: string;
  labels: string[];
  customFields: Record<string, string>;
};
export type Field = keyof Values;

export function createDraft(
  task: Task,
  labels: Pick<Label, "name">[],
  fields: { fieldId: string; value: string | null }[],
): Draft {
  const values: Values = {
    title: task.title,
    description: task.description ?? "",
    status: task.status,
    priority: task.priority as Priority,
    userId: task.userId ?? "",
    startDate: task.startDate?.slice(0, 10) ?? "",
    dueDate: task.dueDate?.slice(0, 10) ?? "",
    labels: Array.from(new Set(labels.map((label) => label.name))).sort(),
    customFields: Object.fromEntries(
      fields.map(({ fieldId, value }) => [fieldId, value ?? ""]),
    ),
  };
  return { task, original: values, values: structuredClone(values) };
}

export function fieldChanged(draft: Draft, field: Field): boolean {
  return (
    JSON.stringify(draft.original[field]) !==
    JSON.stringify(draft.values[field])
  );
}

export function changesFor(draft: Draft, availableLabels: Label[]): Changes {
  const { original: before, values: after } = draft;
  const changes: Changes = {};
  if (before.title !== after.title) changes.title = after.title;
  if (before.description !== after.description)
    changes.description = after.description;
  if (before.status !== after.status) changes.status = after.status;
  if (before.priority !== after.priority) changes.priority = after.priority;
  if (before.userId !== after.userId) changes.userId = after.userId;
  if (before.startDate !== after.startDate)
    changes.startDate = after.startDate || null;
  if (before.dueDate !== after.dueDate) changes.dueDate = after.dueDate || null;
  const add = after.labels.filter((name) => !before.labels.includes(name));
  const remove = before.labels.filter((name) => !after.labels.includes(name));
  const labelIds = (names: string[]) =>
    names
      .map(
        (name) =>
          availableLabels.find(
            (label) => label.name === name && label.taskId === null,
          )?.id,
      )
      .filter((id): id is string => Boolean(id));
  if (add.length || remove.length)
    changes.labels = {
      ...(add.length && { add: labelIds(add) }),
      ...(remove.length && { remove: labelIds(remove) }),
    };
  const customFields = Object.entries(after.customFields)
    .filter(([id, value]) => value !== (before.customFields[id] ?? ""))
    .map(([fieldId, value]) => ({ fieldId, value }));
  if (customFields.length) changes.customFields = customFields;
  return changes;
}
