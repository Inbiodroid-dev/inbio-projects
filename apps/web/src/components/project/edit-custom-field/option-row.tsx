import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isRenamed, type OptionDraft } from "./option-drafts";

type OptionRowProps = {
  draft: OptionDraft;
  number: number;
  invalid: boolean;
  disabled: boolean;
  focusOnMount: boolean;
  showStatus?: boolean;
  onChange: (value: string) => void;
  onRemove: () => void;
  onEnter: () => void;
};

function OptionRow({
  draft,
  number,
  invalid,
  disabled,
  focusOnMount,
  showStatus = true,
  onChange,
  onRemove,
  onEnter,
}: OptionRowProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusOnMount) inputRef.current?.focus();
  }, [focusOnMount]);

  const isNew = draft.originalValue === undefined;
  const renamed = isRenamed(draft);

  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <Input
          ref={inputRef}
          type="text"
          value={draft.value}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-label={t("settings:customFields.optionAria", { number })}
          placeholder={t("settings:customFields.optionPlaceholder")}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            // Enter adds the next option instead of submitting the whole form.
            if (event.key !== "Enter") return;
            event.preventDefault();
            onEnter();
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          onClick={onRemove}
          aria-label={t("settings:customFields.removeOption", { number })}
          className="shrink-0 text-muted-foreground hover:text-destructive"
        >
          <X className="size-4" />
        </Button>
      </div>
      {showStatus && (renamed || isNew) && (
        <p className="ps-1 text-xs text-muted-foreground">
          {renamed
            ? t("settings:customFields.renamedFrom", {
                value: draft.originalValue,
              })
            : t("settings:customFields.newOption")}
        </p>
      )}
    </li>
  );
}

export default OptionRow;
