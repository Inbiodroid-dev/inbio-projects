import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import useDeleteRecurrence from "@/hooks/mutations/recurrence/use-delete-recurrence";
import useUpdateRecurrence from "@/hooks/mutations/recurrence/use-update-recurrence";
import useGetRecurrencesByProject from "@/hooks/queries/recurrence/use-get-recurrences-by-project";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import { kindOf, type Recurrence, type RecurrenceKind } from "./form-state";
import RecurrenceDialog from "./recurrence-dialog";
import RecurrenceRow from "./recurrence-row";
import useRecurrenceLookups from "./use-recurrence-lookups";

const SECTIONS: RecurrenceKind[] = ["parent", "parentWithSubtasks", "subtask"];

export function RecurrenceSettings({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const permissions = useWorkspacePermission();
  const query = useGetRecurrencesByProject(projectId);
  const update = useUpdateRecurrence();
  const remove = useDeleteRecurrence();
  const { parents } = useRecurrenceLookups(projectId);
  const parentTitles = new Map(parents.map((p) => [p.value, p.label]));
  const [editing, setEditing] = useState<Recurrence | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Recurrence | null>(null);

  const openForm = (recurrence: Recurrence | null) => {
    setEditing(recurrence);
    setFormOpen(true);
  };
  const toggle = (recurrence: Recurrence, enabled: boolean) =>
    update.mutate(
      { id: recurrence.id, json: { enabled } },
      { onError: () => toast.error(t("settings:recurrences.saveError")) },
    );
  const confirmDelete = () => {
    if (!deleting) return;
    remove.mutate(
      { id: deleting.id },
      {
        onSuccess: () => {
          toast.success(t("settings:recurrences.deleted"));
          setDeleting(null);
        },
        onError: () => toast.error(t("settings:recurrences.deleteError")),
      },
    );
  };

  return (
    <div className="space-y-4">
      {permissions.canCreateTasks() && (
        <Button type="button" onClick={() => openForm(null)}>
          <Plus aria-hidden="true" className="size-4" />
          {t("settings:recurrences.new")}
        </Button>
      )}
      {query.isLoading && (
        <p className="text-sm text-muted-foreground">
          {t("common:empty.loading")}
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t("settings:recurrences.loadError")}
        </p>
      )}
      {query.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t("settings:recurrences.empty")}
        </p>
      )}
      {SECTIONS.map((kind) => {
        const rows = (query.data ?? []).filter(
          (recurrence) => kindOf(recurrence.template) === kind,
        );
        if (rows.length === 0) return null;
        return (
          <section key={kind} className="space-y-2">
            <h2 className="flex items-baseline gap-2 text-sm font-semibold">
              {t(`settings:recurrences.kind.${kind}.title`)}
              <span className="text-xs font-normal text-muted-foreground">
                {rows.length}
              </span>
            </h2>
            <ul className="space-y-3">
              {rows.map((recurrence) => (
                <RecurrenceRow
                  key={recurrence.id}
                  recurrence={recurrence}
                  parentTitle={
                    recurrence.template.parentTaskId
                      ? parentTitles.get(recurrence.template.parentTaskId)
                      : undefined
                  }
                  canEdit={permissions.canUpdateTasks()}
                  canDelete={permissions.canDeleteTasks()}
                  busy={update.isPending}
                  onToggle={(enabled) => toggle(recurrence, enabled)}
                  onEdit={() => openForm(recurrence)}
                  onDelete={() => setDeleting(recurrence)}
                />
              ))}
            </ul>
          </section>
        );
      })}

      <RecurrenceDialog
        projectId={projectId}
        recurrence={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
      />

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && !remove.isPending && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("settings:recurrences.deleteTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("settings:recurrences.deleteDescription", {
                title: deleting?.template.title ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>
              {t("common:actions.cancel")}
            </AlertDialogClose>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={confirmDelete}
            >
              {t("settings:recurrences.deleteConfirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
