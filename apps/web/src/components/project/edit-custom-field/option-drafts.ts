import type { CustomFieldDefinition } from "../custom-field-editor";

// A row of the option list. `originalValue` is what the option is called on the
// server today; it is what lets a rename carry over the values tasks already hold.
export type OptionDraft = {
  id: string;
  originalValue?: string;
  value: string;
};

export type UpdateCustomFieldBody = {
  name?: string;
  options?: Array<{ originalValue?: string; value: string }>;
  updatedAt: string;
};

export type EditErrors = {
  name?: "nameRequired";
  options?: "optionEmpty" | "optionDuplicate" | "minOptions";
};

let newOptionCounter = 0;

export function hasOptions(field: Pick<CustomFieldDefinition, "type">) {
  return field.type === "dropdown" || field.type === "multiselect";
}

export function minOptionCount(type: CustomFieldDefinition["type"]) {
  return type === "multiselect" ? 2 : 1;
}

export function newOptionDraft(): OptionDraft {
  newOptionCounter += 1;
  return { id: `new-${newOptionCounter}`, value: "" };
}

export function draftsFromField(
  field: Pick<CustomFieldDefinition, "options">,
): OptionDraft[] {
  return (field.options ?? []).map((option, index) => ({
    id: `existing-${index}`,
    originalValue: option,
    value: option,
  }));
}

export function isRenamed(draft: OptionDraft) {
  return (
    draft.originalValue !== undefined &&
    draft.value.trim() !== draft.originalValue
  );
}

export function validateEdit(
  field: Pick<CustomFieldDefinition, "type">,
  name: string,
  drafts: OptionDraft[],
): EditErrors {
  const errors: EditErrors = {};

  if (name.trim() === "") errors.name = "nameRequired";

  if (hasOptions(field)) {
    const values = drafts.map((draft) => draft.value.trim());
    if (values.some((value) => value === "")) {
      errors.options = "optionEmpty";
    } else if (new Set(values).size !== values.length) {
      errors.options = "optionDuplicate";
    } else if (values.length < minOptionCount(field.type)) {
      errors.options = "minOptions";
    }
  }

  return errors;
}

/** The request for the edit, or null when nothing differs from the saved field. */
export function buildUpdateBody(
  field: Pick<CustomFieldDefinition, "type" | "name" | "options" | "updatedAt">,
  name: string,
  drafts: OptionDraft[],
): UpdateCustomFieldBody | null {
  const saved = field.options ?? [];
  const nameChanged = name.trim() !== field.name;
  const optionsChanged =
    hasOptions(field) &&
    (drafts.length !== saved.length ||
      drafts.some(
        (draft, index) =>
          draft.originalValue === undefined ||
          draft.originalValue !== saved[index] ||
          isRenamed(draft),
      ));

  if (!nameChanged && !optionsChanged) return null;

  return {
    ...(nameChanged && { name: name.trim() }),
    ...(optionsChanged && {
      options: drafts.map((draft) => ({
        ...(draft.originalValue !== undefined && {
          originalValue: draft.originalValue,
        }),
        value: draft.value.trim(),
      })),
    }),
    updatedAt: field.updatedAt,
  };
}
