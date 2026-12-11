import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ManagedLabel } from "./label-row";

type LabelDeleteDialogProps = {
  label: ManagedLabel;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export function LabelDeleteDialog({
  label,
  pending,
  onConfirm,
  onClose,
}: LabelDeleteDialogProps) {
  const { t } = useTranslation();
  const action = label.deletionStartedAt
    ? t("settings:workspaceLabels.resumeDeletion")
    : t("settings:workspaceLabels.deleteLabel", { defaultValue: "Delete" });

  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("settings:workspaceLabels.deleteConfirmTitle", {
              defaultValue: "Delete this label?",
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("settings:workspaceLabels.deleteConfirmDescription", {
              defaultValue:
                "Any tasks using this label will have it removed. This action cannot be undone.",
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common:actions.cancel", { defaultValue: "Cancel" })}
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            {pending ? t("common:actions.deleting") : action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
