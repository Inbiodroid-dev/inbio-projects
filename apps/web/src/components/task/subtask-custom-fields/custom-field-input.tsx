import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { CustomFieldDefinition } from "@/components/project/custom-field-editor";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxValue,
} from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { parseSelection } from "./custom-field-values";

type CustomFieldInputProps = {
  field: CustomFieldDefinition;
  id: string;
  value: string;
  invalid?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
};

function CustomFieldInput({
  field,
  id,
  value,
  invalid,
  disabled,
  onChange,
}: CustomFieldInputProps) {
  const { t } = useTranslation();
  const options = useMemo(
    () => Array.from(new Set(field.options ?? [])),
    [field.options],
  );
  const items = useMemo(
    () => options.map((option) => ({ label: option, value: option })),
    [options],
  );

  switch (field.type) {
    case "dropdown":
      return (
        <Select
          items={items}
          value={value || null}
          disabled={disabled}
          onValueChange={(next) => onChange(next ?? "")}
        >
          <SelectTrigger id={id} aria-invalid={invalid || undefined}>
            <SelectValue placeholder={t("tasks:detail.selectOption")} />
          </SelectTrigger>
          <SelectPopup>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      );

    case "multiselect":
      return (
        <Combobox
          multiple
          items={options}
          value={parseSelection(value)}
          disabled={disabled}
          onValueChange={(next) =>
            onChange(next.length ? JSON.stringify(next) : "")
          }
        >
          <ComboboxChips>
            <ComboboxValue>
              {(selected: string[]) => (
                <>
                  {selected.map((option) => (
                    <ComboboxChip key={option} aria-label={option}>
                      {option}
                    </ComboboxChip>
                  ))}
                  <ComboboxChipsInput
                    id={id}
                    aria-invalid={invalid || undefined}
                    placeholder={
                      selected.length === 0
                        ? t("tasks:detail.selectOption")
                        : undefined
                    }
                  />
                </>
              )}
            </ComboboxValue>
          </ComboboxChips>
          <ComboboxPopup>
            <ComboboxEmpty>
              {t("settings:customFields.noOptionsPlaceholder")}
            </ComboboxEmpty>
            <ComboboxList>
              {(option: string) => (
                <ComboboxItem key={option} value={option}>
                  {option}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxPopup>
        </Combobox>
      );

    case "boolean":
      return (
        <div className="flex h-9 items-center sm:h-8">
          <Switch
            id={id}
            checked={value === "true"}
            disabled={disabled}
            onCheckedChange={(checked) => onChange(checked ? "true" : "false")}
          />
        </div>
      );

    case "date":
    case "number":
      return (
        <Input
          id={id}
          type={field.type}
          step={field.type === "number" ? "any" : undefined}
          value={value}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      );

    default:
      return (
        <Input
          id={id}
          type="text"
          value={value}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}

export default CustomFieldInput;
