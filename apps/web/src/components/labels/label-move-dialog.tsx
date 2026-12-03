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

type LabelMoveDialogProps = {
  label: ManagedLabel;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export function LabelMoveDialog({
  label,
  pending,
  onConfirm,
  onClose,
}: LabelMoveDialogProps) {
  const { t } = useTranslation();

  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("settings:workspaceLabels.moveConfirmTitle", {
              name: label.name,
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("settings:workspaceLabels.moveConfirmDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common:actions.cancel", { defaultValue: "Cancel" })}
          </Button>
          <Button onClick={onConfirm} disabled={pending}>
            {t("settings:workspaceLabels.moveToWorkspace")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
