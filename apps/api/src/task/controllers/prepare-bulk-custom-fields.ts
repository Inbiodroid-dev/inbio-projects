import { HTTPException } from "hono/http-exception";
import type { customFieldDefinitionTable } from "../../database/schema";
import {
  isCustomFieldValueEmpty,
  validateCustomFieldValue,
} from "../validate-task-fields";

type Definition = typeof customFieldDefinitionTable.$inferSelect;
type Value = { fieldId: string; value: string };
type FieldType = Parameters<typeof isCustomFieldValueEmpty>[1];

/** Mirrors task creation's defaults and validation before trimming stored values. */
export function prepareBulkCustomFields(
  definitions: Definition[],
  values: Value[] = [],
): Value[] {
  const byId = new Map(
    definitions.map((definition) => [definition.id, definition]),
  );
  const supplied = new Map<string, string>();
  for (const field of values) {
    if (supplied.has(field.fieldId))
      throw new HTTPException(400, {
        message: `Duplicate custom field ID: ${field.fieldId}`,
      });
    if (!byId.has(field.fieldId))
      throw new HTTPException(400, {
        message: `Field "${field.fieldId}" does not belong to this project.`,
      });
    supplied.set(field.fieldId, field.value);
  }
  const merged = [...values];
  for (const field of definitions) {
    if (
      !supplied.has(field.id) &&
      field.required &&
      field.defaultValue != null &&
      !isCustomFieldValueEmpty(field.defaultValue, field.type as FieldType)
    ) {
      merged.push({ fieldId: field.id, value: field.defaultValue });
    }
  }
  for (const field of merged) {
    const definition = byId.get(field.fieldId)!;
    const type = definition.type as FieldType;
    if (isCustomFieldValueEmpty(field.value, type)) {
      if (definition.required)
        throw new HTTPException(400, {
          message: `Custom field "${definition.name}" is required to create a task.`,
        });
      continue;
    }
    const error = validateCustomFieldValue(
      field.value,
      type,
      definition.name,
      definition.options,
    );
    if (error) throw new HTTPException(400, { message: error });
  }
  for (const field of definitions) {
    if (
      field.required &&
      !merged.some(
        (value) =>
          value.fieldId === field.id &&
          !isCustomFieldValueEmpty(value.value, field.type as FieldType),
      )
    ) {
      throw new HTTPException(400, {
        message: `Custom field "${field.name}" is required to create a task.`,
      });
    }
  }
  return merged.map((field) => ({ ...field, value: field.value.trim() }));
}
