import { useTranslation } from "react-i18next";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { RecurrenceFormState } from "./form-state";
import type { ParentOption } from "./parent-picker";
import ParentPicker from "./parent-picker";

type Props = {
  state: RecurrenceFormState;
  patch: (changes: Partial<RecurrenceFormState>) => void;
  parents: ParentOption[];
};

/** The extra field a kind needs: the parent to hang from, or the subtasks to create. */
export default function KindFields({ state, patch, parents }: Props) {
  const { t } = useTranslation();
  if (state.kind === "subtask")
    return (
      <div className="space-y-2">
        <Label>{t("settings:recurrences.parentLabel")}</Label>
        <ParentPicker
          value={state.parentTaskId}
          options={parents}
          label={t("settings:recurrences.parentLabel")}
          placeholder={t("settings:recurrences.parentPlaceholder")}
          emptyText={t("settings:recurrences.parentNoMatches")}
          onChange={(parentTaskId) => patch({ parentTaskId })}
        />
        <p className="text-xs text-muted-foreground">
          {parents.length === 0
            ? t("settings:recurrences.noParents")
            : t("settings:recurrences.parentHint")}
        </p>
      </div>
    );
  if (state.kind === "parentWithSubtasks")
    return (
      <div className="space-y-2">
        <Label htmlFor="recurrence-subtasks">
          {t("settings:recurrences.subtasksLabel")}
        </Label>
        <Textarea
          id="recurrence-subtasks"
          rows={4}
          value={state.subtaskTitles}
          placeholder={t("settings:recurrences.subtasksPlaceholder")}
          onChange={(event) => patch({ subtaskTitles: event.target.value })}
        />
        <p className="text-xs text-muted-foreground">
          {t("settings:recurrences.subtasksHint")}
        </p>
      </div>
    );
  return null;
}
