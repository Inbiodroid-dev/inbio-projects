import { format } from "date-fns";
import { Pencil, Repeat, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { Recurrence } from "./form-state";
import { fieldsToPreset } from "./schedule-presets";

type Props = {
  recurrence: Recurrence;
  /** The parent a subtask recurrence hangs from, when it is known. */
  parentTitle?: string;
  canEdit: boolean;
  canDelete: boolean;
  busy: boolean;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
};

export default function RecurrenceRow({
  recurrence,
  parentTitle,
  canEdit,
  canDelete,
  busy,
  onToggle,
  onEdit,
  onDelete,
}: Props) {
  const { t } = useTranslation();
  const preset = fieldsToPreset(recurrence);
  const schedule = preset
    ? t(`settings:recurrences.preset.${preset}`)
    : t("settings:recurrences.presetOther");
  const finished =
    !recurrence.enabled &&
    recurrence.endsAt !== null &&
    new Date(recurrence.endsAt) <= new Date();

  return (
    <li className="flex items-center gap-3 rounded-xl border border-border p-4">
      <Repeat
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm font-medium">
          {recurrence.template.title}
        </p>
        <p className="text-xs text-muted-foreground">
          {schedule}
          {recurrence.interval > 1 &&
            ` · ${t("settings:recurrences.intervalBadge", { count: recurrence.interval })}`}
          {recurrence.enabled &&
            ` · ${t("settings:recurrences.nextRun", {
              date: format(new Date(recurrence.nextRunAt), "PPp"),
            })}`}
        </p>
        {recurrence.template.parentTaskId && (
          <p className="truncate text-xs text-muted-foreground">
            {t("settings:recurrences.subtaskOf", {
              title: parentTitle ?? t("settings:recurrences.parentUnknown"),
            })}
          </p>
        )}
      </div>
      {finished && (
        <Badge variant="outline">{t("settings:recurrences.finished")}</Badge>
      )}
      {!recurrence.enabled && !finished && (
        <Badge variant="outline">{t("settings:recurrences.paused")}</Badge>
      )}
      <Switch
        checked={recurrence.enabled}
        disabled={!canEdit || busy || finished}
        aria-label={t("settings:recurrences.toggle", {
          title: recurrence.template.title,
        })}
        onCheckedChange={(checked) => onToggle(checked)}
      />
      {canEdit && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("settings:recurrences.edit", {
            title: recurrence.template.title,
          })}
          onClick={onEdit}
        >
          <Pencil aria-hidden="true" className="size-4" />
        </Button>
      )}
      {canDelete && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("settings:recurrences.delete", {
            title: recurrence.template.title,
          })}
          onClick={onDelete}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </Button>
      )}
    </li>
  );
}
