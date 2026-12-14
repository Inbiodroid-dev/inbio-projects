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

type Props = {
  open: boolean;
  issueNumbers: string[];
  repository?: string;
  target?: string;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export default function TaskRepositoryDetachDialog({
  open,
  issueNumbers,
  repository,
  target,
  pending,
  onConfirm,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const issues = issueNumbers.map((number) => `#${number}`).join(", ");

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {target
              ? t("tasks:properties.repositoryMoveTitle")
              : t("tasks:properties.repositoryDetachTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("tasks:properties.repositoryDetachDescription", {
              issues,
              repository,
            })}
            {target && (
              <>
                {" "}
                {t("tasks:properties.repositoryMoveDescription", {
                  target,
                })}
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {t("common:actions.cancel")}
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            {pending
              ? t("tasks:properties.repositoryChanging")
              : target
                ? t("tasks:properties.repositoryMove")
                : t("tasks:properties.repositoryDetach")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
