import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import useCreateRecurrence from "@/hooks/mutations/recurrence/use-create-recurrence";
import useUpdateRecurrence from "@/hooks/mutations/recurrence/use-update-recurrence";
import useRecurrenceTitlePreview from "@/hooks/queries/recurrence/use-recurrence-title-preview";
import { toast } from "@/lib/toast";
import DetailsSection from "./details-section";
import {
  buildCreateBody,
  buildUpdateBody,
  emptyFormState,
  isValidWindow,
  type Recurrence,
  type RecurrenceFormState,
  stateFromRecurrence,
} from "./form-state";
import KindFields from "./kind-fields";
import KindPicker from "./kind-picker";
import ScheduleSection from "./schedule-section";
import SectionHeading from "./section-heading";
import useRecurrenceLookups from "./use-recurrence-lookups";

type Props = {
  projectId: string;
  /** The recurrence being edited; null creates a new one. */
  recurrence: Recurrence | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export default function RecurrenceDialog({
  projectId,
  recurrence,
  open,
  onOpenChange,
}: Props) {
  const { t } = useTranslation();
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timeZone = recurrence?.timeZone ?? browserZone;
  const lookups = useRecurrenceLookups(projectId);
  const create = useCreateRecurrence();
  const update = useUpdateRecurrence();

  const firstStatus = lookups.statuses[0]?.value ?? "";
  const [state, setState] = useState<RecurrenceFormState | null>(null);
  // Fresh state each time the dialog opens, so a cancelled edit leaves no trace.
  useEffect(() => {
    if (!open) return;
    setState(
      recurrence
        ? stateFromRecurrence(recurrence)
        : emptyFormState({ status: firstStatus, userId: "" }),
    );
  }, [open, recurrence, firstStatus]);

  const preview = useRecurrenceTitlePreview({
    projectId,
    title: state?.title ?? "",
    date: state ? new Date(state.start).toISOString() : "",
    timeZone,
  });

  if (!state) return null;
  const patch = (changes: Partial<RecurrenceFormState>) =>
    setState((current) => (current ? { ...current, ...changes } : current));

  const unknown = preview.data?.unknownPlaceholders ?? [];
  const pending = create.isPending || update.isPending;
  const assigneeId =
    state.kind === "subtask"
      ? ""
      : state.userId || lookups.people[0]?.value || "";
  const hasSubtasks = state.subtaskTitles.trim().length > 0;
  const targetReady =
    state.kind === "subtask"
      ? Boolean(state.parentTaskId)
      : state.kind === "parentWithSubtasks"
        ? hasSubtasks
        : true;
  const canSave =
    !pending &&
    state.title.trim().length > 0 &&
    state.status !== "" &&
    (state.kind === "subtask" || assigneeId !== "") &&
    targetReady &&
    isValidWindow(state) &&
    unknown.length === 0;

  const save = () => {
    const complete = { ...state, userId: assigneeId };
    const done = () => onOpenChange(false);
    const failed = () => toast.error(t("settings:recurrences.saveError"));
    if (recurrence)
      update.mutate(
        { id: recurrence.id, json: buildUpdateBody(recurrence, complete) },
        { onSuccess: done, onError: failed },
      );
    else
      create.mutate(buildCreateBody(projectId, complete, timeZone), {
        onSuccess: done,
        onError: failed,
      });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {t(
              recurrence
                ? "settings:recurrences.editTitle"
                : "settings:recurrences.createTitle",
            )}
          </DialogTitle>
          <DialogDescription>
            {t("settings:recurrences.dialogDescription")}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <form
            id="recurrence-form"
            className="space-y-7"
            onSubmit={(event) => {
              event.preventDefault();
              if (canSave) save();
            }}
          >
            <section className="space-y-3">
              <SectionHeading step={1}>
                {t("settings:recurrences.step.what")}
              </SectionHeading>
              <KindPicker
                value={state.kind}
                onChange={(kind) => patch({ kind })}
              />
              <KindFields
                state={state}
                patch={patch}
                parents={lookups.parents}
              />
            </section>

            <section className="space-y-3">
              <SectionHeading step={2}>
                {t("settings:recurrences.step.name")}
              </SectionHeading>
              <div className="space-y-2">
                <Label htmlFor="recurrence-title">
                  {t("settings:recurrences.titleLabel")}
                </Label>
                <Input
                  id="recurrence-title"
                  value={state.title}
                  maxLength={500}
                  aria-invalid={unknown.length > 0}
                  aria-describedby="recurrence-title-note"
                  placeholder={t("settings:recurrences.titlePlaceholder")}
                  onChange={(event) => patch({ title: event.target.value })}
                />
                <p
                  id="recurrence-title-note"
                  role={unknown.length > 0 ? "alert" : undefined}
                  className={
                    unknown.length > 0
                      ? "text-xs text-destructive"
                      : "text-xs text-muted-foreground"
                  }
                >
                  {unknown.length > 0
                    ? t("settings:recurrences.unknownPlaceholders", {
                        list: unknown.map((name) => `{${name}}`).join(", "),
                      })
                    : preview.data
                      ? t("settings:recurrences.titlePreview", {
                          title: preview.data.title,
                        })
                      : t("settings:recurrences.titleHint")}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="recurrence-description">
                  {t("settings:recurrences.descriptionLabel")}
                </Label>
                <Textarea
                  id="recurrence-description"
                  rows={3}
                  value={state.description}
                  onChange={(event) =>
                    patch({ description: event.target.value })
                  }
                />
              </div>
            </section>

            <section className="space-y-3">
              <SectionHeading step={3}>
                {t("settings:recurrences.step.when")}
              </SectionHeading>
              <ScheduleSection
                state={state}
                patch={patch}
                timeZone={timeZone}
              />
            </section>

            <Accordion>
              <AccordionItem
                value="details"
                className="rounded-lg border border-border px-4"
              >
                <AccordionTrigger>
                  <span>
                    {t("settings:recurrences.step.details")}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {t("settings:recurrences.step.detailsHint")}
                    </span>
                  </span>
                </AccordionTrigger>
                <AccordionPanel className="text-foreground">
                  <DetailsSection
                    state={state}
                    patch={patch}
                    assigneeId={assigneeId}
                    people={lookups.people}
                    labels={lookups.labels}
                    statuses={lookups.statuses}
                    repositories={lookups.repositories}
                  />
                </AccordionPanel>
              </AccordionItem>
            </Accordion>
          </form>
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            {t("common:actions.cancel")}
          </DialogClose>
          <Button type="submit" form="recurrence-form" disabled={!canSave}>
            {t(
              pending
                ? "settings:recurrences.saving"
                : "settings:recurrences.save",
            )}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
