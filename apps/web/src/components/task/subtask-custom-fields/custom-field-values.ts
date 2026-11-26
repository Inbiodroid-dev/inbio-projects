import type { CustomFieldDefinition } from "@/components/project/custom-field-editor";

type FieldLike = Pick<CustomFieldDefinition, "id" | "defaultValue">;

/** Value of every field by id. A missing id means "not touched": use its default. */
export type CustomFieldValues = Record<string, string>;

export function effectiveValue(
  field: FieldLike,
  edits: CustomFieldValues,
): string {
  return edits[field.id] ?? field.defaultValue ?? "";
}

/** The `customFields` of a create request: only fields that end up with a value. */
export function customFieldPayload(
  fields: FieldLike[],
  edits: CustomFieldValues,
): Array<{ fieldId: string; value: string }> {
  return fields.flatMap((field) => {
    const value = effectiveValue(field, edits);
    return value.trim() === "" ? [] : [{ fieldId: field.id, value }];
  });
}

/** How many fields the user set to something other than what they start as. */
export function countEditedFields(
  fields: FieldLike[],
  edits: CustomFieldValues,
): number {
  return fields.filter(
    (field) => effectiveValue(field, edits) !== (field.defaultValue ?? ""),
  ).length;
}

export function hasMissingRequiredField(
  fields: Array<FieldLike & Pick<CustomFieldDefinition, "required">>,
  edits: CustomFieldValues,
): boolean {
  return fields.some(
    (field) => field.required && effectiveValue(field, edits).trim() === "",
  );
}

/** A multiselect value is a JSON array; older data may be comma separated. */
export function parseSelection(value: string): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return value.split(",").filter((item) => item.length > 0);
  }
}
