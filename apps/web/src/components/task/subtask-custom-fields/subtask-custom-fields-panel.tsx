import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { CustomFieldDefinition } from "@/components/project/custom-field-editor";
import { Field, FieldLabel } from "@/components/ui/field";
import CustomFieldInput from "./custom-field-input";
import { type CustomFieldValues, effectiveValue } from "./custom-field-values";

type SubtaskCustomFieldsPanelProps = {
  fields: CustomFieldDefinition[];
  edits: CustomFieldValues;
  disabled?: boolean;
  onChange: (fieldId: string, value: string) => void;
};

function SubtaskCustomFieldsPanel({
  fields,
  edits,
  disabled,
  onChange,
}: SubtaskCustomFieldsPanelProps) {
  const { t } = useTranslation();
  const panelId = useId();

  return (
    <fieldset
      className="mt-2 grid gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2"
      disabled={disabled}
    >
      <legend className="sr-only">
        {t("tasks:subtasks.customFieldsPanel")}
      </legend>
      {fields.map((field) => {
        const value = effectiveValue(field, edits);
        const missing = field.required && value.trim() === "";
        const inputId = `${panelId}-${field.id}`;

        return (
          <Field key={field.id} invalid={missing} className="min-w-0">
            <FieldLabel htmlFor={inputId} className="text-xs">
              <span className="truncate">{field.name}</span>
              {field.required && (
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              )}
            </FieldLabel>
            <CustomFieldInput
              field={field}
              id={inputId}
              value={value}
              invalid={missing}
              disabled={disabled}
              onChange={(next) => onChange(field.id, next)}
            />
          </Field>
        );
      })}
    </fieldset>
  );
}

export default SubtaskCustomFieldsPanel;
