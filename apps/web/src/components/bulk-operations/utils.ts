import type { Field, Row, TaskInput } from "./types";

export const MAX_TASKS = 500;
export function addRow(rows: Row[], row: Row, index = rows.length): Row[] {
  if (rows.length >= MAX_TASKS) return rows;
  return [...rows.slice(0, index), row, ...rows.slice(index)];
}
export function newRow(status: string, fields: Field[]): Row {
  return {
    clientId: crypto.randomUUID(),
    title: "",
    description: "",
    status,
    priority: "no-priority",
    userId: "",
    startDate: "",
    dueDate: "",
    labelIds: [],
    collaboratorIds: [],
    customFields: Object.fromEntries(
      fields.map((f) => [f.id, f.defaultValue ?? ""]),
    ),
  };
}
export function duplicateRow(row: Row): Row {
  return { ...structuredClone(row), clientId: crypto.randomUUID() };
}
export function toTask(row: Row): TaskInput {
  return {
    clientId: row.clientId,
    title: row.title.trim(),
    description: row.description.trim(),
    status: row.status,
    priority: row.priority,
    userId: row.userId,
    ...(row.startDate && {
      startDate: new Date(`${row.startDate}T00:00:00`).toISOString(),
    }),
    ...(row.dueDate && {
      dueDate: new Date(`${row.dueDate}T00:00:00`).toISOString(),
    }),
    labelIds: row.labelIds,
    collaboratorIds: row.collaboratorIds.filter((id) => id !== row.userId),
    customFields: Object.entries(row.customFields)
      .filter(([, value]) => value.trim())
      .map(([fieldId, value]) => ({ fieldId, value })),
  };
}
export function isValidRow(
  row: Row,
  members: OptionLike[],
  fields: Field[],
): boolean {
  return Boolean(
    row.title.trim() &&
    row.status &&
    members.some((m) => m.id === row.userId) &&
    row.collaboratorIds.length <= 50 &&
    (!row.startDate || !row.dueDate || row.startDate <= row.dueDate) &&
    fields.every(
      (field) =>
        !field.required ||
        ((row.customFields[field.id] ?? "").trim() &&
          (field.type !== "multiselect" ||
            row.customFields[field.id] !== "[]")),
    ),
  );
}
type OptionLike = { id: string };
