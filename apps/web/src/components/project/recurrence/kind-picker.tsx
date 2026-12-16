import { useTranslation } from "react-i18next";
import { Label } from "@/components/ui/label";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { cn } from "@/lib/cn";
import type { RecurrenceKind } from "./form-state";

const KINDS: RecurrenceKind[] = ["parent", "parentWithSubtasks", "subtask"];

type Props = {
  value: RecurrenceKind;
  onChange: (kind: RecurrenceKind) => void;
};

/** The three things a recurrence can create, each with a line saying what it means. */
export default function KindPicker({ value, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <RadioGroup
      aria-label={t("settings:recurrences.kind.legend")}
      value={value}
      onValueChange={(next) => onChange(next as RecurrenceKind)}
      className="grid gap-2 sm:grid-cols-3"
    >
      {KINDS.map((kind) => (
        <Label
          key={kind}
          className={cn(
            "flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 transition-colors",
            "has-[[data-checked]]:border-primary has-[[data-checked]]:bg-primary/5",
          )}
        >
          <Radio value={kind} className="mt-0.5" />
          <span className="space-y-0.5">
            <span className="block text-sm font-medium">
              {t(`settings:recurrences.kind.${kind}.title`)}
            </span>
            <span className="block text-xs text-muted-foreground">
              {t(`settings:recurrences.kind.${kind}.hint`)}
            </span>
          </span>
        </Label>
      ))}
    </RadioGroup>
  );
}
