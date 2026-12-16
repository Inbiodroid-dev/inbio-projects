import { formatDistanceStrict } from "date-fns";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isValidWindow, type RecurrenceFormState } from "./form-state";
import OptionSelect from "./option-select";
import { SCHEDULE_PRESETS, type SchedulePreset } from "./schedule-presets";

type Props = {
  state: RecurrenceFormState;
  patch: (changes: Partial<RecurrenceFormState>) => void;
  timeZone: string;
};

/** When it repeats, when the first task starts and ends, and when to stop. */
export default function ScheduleSection({ state, patch, timeZone }: Props) {
  const { t } = useTranslation();
  const presets = SCHEDULE_PRESETS.map((preset) => ({
    value: preset,
    label: t(`settings:recurrences.preset.${preset}`),
  }));
  const valid = isValidWindow(state);
  const duration = valid
    ? formatDistanceStrict(new Date(state.start), new Date(state.due))
    : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <div className="space-y-2">
          <Label>{t("settings:recurrences.repeats")}</Label>
          <OptionSelect
            value={state.preset}
            options={presets}
            label={t("settings:recurrences.repeats")}
            onChange={(preset) => patch({ preset: preset as SchedulePreset })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="recurrence-interval">
            {t(
              state.preset === "everyNDays"
                ? "settings:recurrences.everyDays"
                : "settings:recurrences.everyTimes",
            )}
          </Label>
          <Input
            id="recurrence-interval"
            type="number"
            min={1}
            max={1000}
            value={state.interval}
            onChange={(event) =>
              patch({
                interval: Math.max(
                  1,
                  Math.floor(Number(event.target.value)) || 1,
                ),
              })
            }
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="recurrence-start">
            {t("settings:recurrences.startLabel")}
          </Label>
          <Input
            id="recurrence-start"
            type="datetime-local"
            value={state.start}
            onChange={(event) => patch({ start: event.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="recurrence-due">
            {t("settings:recurrences.dueLabel")}
          </Label>
          <Input
            id="recurrence-due"
            type="datetime-local"
            value={state.due}
            aria-invalid={!valid}
            aria-describedby="recurrence-window-note"
            onChange={(event) => patch({ due: event.target.value })}
          />
        </div>
      </div>
      <p
        id="recurrence-window-note"
        role={valid ? undefined : "alert"}
        className={
          valid ? "text-xs text-muted-foreground" : "text-xs text-destructive"
        }
      >
        {valid
          ? t("settings:recurrences.durationNote", { duration, timeZone })
          : t("settings:recurrences.windowError")}
      </p>

      <div className="space-y-2 sm:max-w-xs">
        <Label htmlFor="recurrence-ends">
          {t("settings:recurrences.endsLabel")}
        </Label>
        <Input
          id="recurrence-ends"
          type="date"
          value={state.endsOn}
          onChange={(event) => patch({ endsOn: event.target.value })}
        />
        <p className="text-xs text-muted-foreground">
          {t("settings:recurrences.endsHint")}
        </p>
      </div>
    </div>
  );
}
