import { HTTPException } from "hono/http-exception";
import type { z } from "../../openapi";
import type { bulkPatchTasksBody } from "../schema";
import type {
  customFieldDefinitionTable,
  customFieldValueTable,
  labelTable,
  taskTable,
} from "../../database/schema";
import {
  isCustomFieldValueEmpty,
  validateCustomFieldValue,
} from "../validate-task-fields";
import { resolveBulkPatchDates } from "./prepare-bulk-patch";

type Task = typeof taskTable.$inferSelect;
type Label = typeof labelTable.$inferSelect;
type Definition = typeof customFieldDefinitionTable.$inferSelect;
type Value = typeof customFieldValueTable.$inferSelect;
type Item = z.output<typeof bulkPatchTasksBody>["tasks"][number];

type FieldType = Parameters<typeof isCustomFieldValueEmpty>[1];

export function planBulkPatch(
  items: Item[],
  tasks: Task[],
  labels: Label[],
  assignments: Label[],
  definitions: Definition[],
  values: Value[],
  statuses: Map<string, string | null>,
  workspaceId: string,
  repositories: ReadonlySet<string> = new Set(),
) {
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const labelById = new Map(labels.map((label) => [label.id, label]));
  const definitionById = new Map(definitions.map((field) => [field.id, field]));
  const labelsByTask = new Map<string, Map<string, Label>>();
  for (const label of assignments) {
    if (!label.taskId) continue;
    const byName = labelsByTask.get(label.taskId) ?? new Map<string, Label>();
    byName.set(label.name, label);
    labelsByTask.set(label.taskId, byName);
  }
  const valuesByTask = new Map<string, Map<string, string | null>>();
  for (const value of values) {
    const byField =
      valuesByTask.get(value.taskId) ?? new Map<string, string | null>();
    byField.set(value.fieldId, value.value);
    valuesByTask.set(value.taskId, byField);
  }
  return items.map(({ taskId, changes }) => {
    const before = taskById.get(taskId);
    if (!before)
      throw new HTTPException(404, {
        message: `Task ${taskId} not found in project`,
      });
    const dates = resolveBulkPatchDates(changes, before);
    if (changes.status !== undefined && !statuses.has(changes.status))
      throw new HTTPException(400, {
        message: `Invalid status "${changes.status}"`,
      });
    if (
      changes.integrationId &&
      changes.integrationId !== before.integrationId &&
      !repositories.has(changes.integrationId)
    )
      throw new HTTPException(400, {
        message: `Task ${taskId}: integrationId must be a GitHub repository connected to this project`,
      });
    const status = changes.status ?? before.status;
    const after = {
      ...before,
      ...dates,
      title: changes.title ?? before.title,
      description: changes.description ?? before.description,
      status,
      columnId:
        changes.status === undefined ? before.columnId : statuses.get(status)!,
      priority: changes.priority ?? before.priority,
      userId: changes.userId === undefined ? before.userId : changes.userId,
      integrationId:
        changes.integrationId === undefined
          ? before.integrationId
          : changes.integrationId,
    };
    const currentLabels = labelsByTask.get(taskId) ?? new Map<string, Label>();
    const added: Label[] = [];
    const removed: Label[] = [];
    const seenNames = new Set<string>();
    for (const [action, ids] of [
      ["add", changes.labels?.add ?? []],
      ["remove", changes.labels?.remove ?? []],
    ] as const) {
      for (const id of ids) {
        const label = labelById.get(id);
        if (
          !label ||
          label.taskId !== null ||
          label.workspaceId !== workspaceId
        )
          throw new HTTPException(400, {
            message: `Label ${id} is unavailable in this workspace`,
          });
        if (label.projectId && label.projectId !== before.projectId)
          throw new HTTPException(400, {
            message: `Label ${id} belongs to another project`,
          });
        if (label.deletionStartedAt)
          throw new HTTPException(409, {
            message: `Label ${id} is being deleted`,
          });
        if (seenNames.has(label.name))
          throw new HTTPException(400, {
            message: `Conflicting label name: ${label.name}`,
          });
        seenNames.add(label.name);
        const existing = currentLabels.get(label.name);
        if (action === "add" && !existing) added.push(label);
        if (action === "remove" && existing) removed.push(existing);
      }
    }
    const fieldChanges: { fieldId: string; value: string }[] = [];
    const currentValues = valuesByTask.get(taskId);
    for (const field of changes.customFields ?? []) {
      const definition = definitionById.get(field.fieldId);
      if (!definition)
        throw new HTTPException(400, {
          message: `Field "${field.fieldId}" does not belong to this project`,
        });
      const value = field.value.trim();
      const type = definition.type as FieldType;
      if (isCustomFieldValueEmpty(value, type)) {
        if (definition.required)
          throw new HTTPException(400, {
            message: `Custom field "${definition.name}" is required`,
          });
      } else {
        const error = validateCustomFieldValue(
          value,
          type,
          definition.name,
          definition.options,
        );
        if (error) throw new HTTPException(400, { message: error });
      }
      if (currentValues?.get(field.fieldId) !== value)
        fieldChanges.push({ fieldId: field.fieldId, value });
    }
    const scalarChanged =
      before.title !== after.title ||
      before.description !== after.description ||
      before.status !== after.status ||
      before.columnId !== after.columnId ||
      before.priority !== after.priority ||
      before.userId !== after.userId ||
      before.startDate?.getTime() !== after.startDate?.getTime() ||
      before.dueDate?.getTime() !== after.dueDate?.getTime();
    const repositoryChanged = before.integrationId !== after.integrationId;
    return {
      before,
      after,
      scalarChanged,
      repositoryChanged,
      added,
      removed,
      fieldChanges,
      changed:
        scalarChanged ||
        repositoryChanged ||
        added.length > 0 ||
        removed.length > 0 ||
        fieldChanges.length > 0,
    };
  });
}
