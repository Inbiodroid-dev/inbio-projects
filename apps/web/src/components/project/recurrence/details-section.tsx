import { useTranslation } from "react-i18next";
import RepositoryChoice from "@/components/task/repository-choice";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { GithubIntegration } from "@/fetchers/github-integration/list-github-integrations";
import type { RecurrenceFormState, RequiredField } from "./form-state";
import MultiPick, { type PickOption } from "./multi-pick";
import OptionSelect from "./option-select";

const PRIORITIES = ["no-priority", "low", "medium", "high", "urgent"] as const;
const REQUIRABLE: RequiredField[] = ["collaborators", "labels", "integration"];

type Props = {
  state: RecurrenceFormState;
  patch: (changes: Partial<RecurrenceFormState>) => void;
  assigneeId: string;
  people: PickOption[];
  labels: PickOption[];
  statuses: PickOption[];
  repositories: GithubIntegration[];
};

/** What each created task starts with, and which of those details must never be left empty. */
export default function DetailsSection({
  state,
  patch,
  assigneeId,
  people,
  labels,
  statuses,
  repositories,
}: Props) {
  const { t } = useTranslation();
  const subtask = state.kind === "subtask";
  const priorities = PRIORITIES.map((priority) => ({
    value: priority,
    label: t(`tasks:priority.${priority}`),
  }));
  const toggleRequired = (field: RequiredField, on: boolean) =>
    patch({
      required: on
        ? [...state.required, field]
        : state.required.filter((item) => item !== field),
    });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-2">
          <Label>{t("settings:recurrences.statusLabel")}</Label>
          <OptionSelect
            value={state.status}
            options={statuses}
            label={t("settings:recurrences.statusLabel")}
            onChange={(status) => patch({ status })}
          />
        </div>
        <div className="space-y-2">
          <Label>{t("settings:recurrences.priorityLabel")}</Label>
          <OptionSelect
            value={state.priority}
            options={priorities}
            label={t("settings:recurrences.priorityLabel")}
            onChange={(priority) => patch({ priority })}
          />
        </div>
        <div className="space-y-2">
          <Label>{t("settings:recurrences.assigneeLabel")}</Label>
          <OptionSelect
            value={assigneeId}
            options={people}
            label={t("settings:recurrences.assigneeLabel")}
            disabled={subtask}
            placeholder={
              subtask ? t("settings:recurrences.assigneeInherited") : undefined
            }
            onChange={(userId) => patch({ userId })}
          />
        </div>
      </div>
      {subtask && (
        <p className="text-xs text-muted-foreground">
          {t("settings:recurrences.assigneeInheritedHint")}
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="recurrence-collaborators">
          {t("settings:recurrences.collaboratorsLabel")}
        </Label>
        <MultiPick
          id="recurrence-collaborators"
          options={people.filter((person) => person.value !== assigneeId)}
          selected={state.collaboratorIds}
          onChange={(collaboratorIds) => patch({ collaboratorIds })}
          placeholder={t("settings:recurrences.collaboratorsPlaceholder")}
          emptyText={t("settings:recurrences.noMatches")}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="recurrence-labels">
          {t("settings:recurrences.labelsLabel")}
        </Label>
        <MultiPick
          id="recurrence-labels"
          options={labels}
          selected={state.labelIds}
          onChange={(labelIds) => patch({ labelIds })}
          placeholder={t("settings:recurrences.labelsPlaceholder")}
          emptyText={t("settings:recurrences.noMatches")}
        />
      </div>
      {repositories.length > 0 && (
        <div className="space-y-2">
          <Label>{t("settings:recurrences.repositoryLabel")}</Label>
          <RepositoryChoice
            value={state.integrationId}
            repositories={repositories}
            onChange={(integrationId) => patch({ integrationId })}
            label={t("settings:recurrences.repositoryLabel")}
          />
        </div>
      )}
      <fieldset className="space-y-2 rounded-lg border border-border p-3">
        <legend className="px-1 text-sm font-medium">
          {t("settings:recurrences.requiredLegend")}
        </legend>
        <p className="text-xs text-muted-foreground">
          {t("settings:recurrences.requiredHint")}
        </p>
        {REQUIRABLE.filter(
          (field) => field !== "integration" || repositories.length > 0,
        ).map((field) => (
          <Label key={field} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={state.required.includes(field)}
              onCheckedChange={(checked) =>
                toggleRequired(field, checked === true)
              }
            />
            {t(`settings:recurrences.required.${field}`)}
          </Label>
        ))}
      </fieldset>
    </div>
  );
}
