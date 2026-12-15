import { GitBranch, Trash2, TriangleAlert } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export type Prompt =
  | { kind: "discard" }
  | { kind: "uncertain" }
  | { kind: "repository"; count: number };

type Props = {
  prompt: Prompt | null;
  onConfirm: () => void;
  onCancel: () => void;
};

const icons = {
  discard: Trash2,
  uncertain: TriangleAlert,
  repository: GitBranch,
};

/** Asks before leaving the editor with unsaved work, or before a save that closes issues. */
export default function ConfirmDialog({ prompt, onConfirm, onCancel }: Props) {
  const { t } = useTranslation();
  // Keep the last prompt so the copy doesn't vanish while the dialog fades out.
  const last = useRef<Prompt>({ kind: "discard" });
  if (prompt) last.current = prompt;
  const current = last.current;
  const Icon = icons[current.kind];
  const destructive = current.kind !== "repository";
  return (
    <AlertDialog
      open={prompt !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogPopup>
        <AlertDialogHeader>
          <div
            aria-hidden="true"
            className={
              destructive
                ? "mb-1 flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive"
                : "mb-1 flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary"
            }
          >
            <Icon className="size-5" />
          </div>
          <AlertDialogTitle>
            {t(`tasks:advancedEdit.confirm.${current.kind}.title`)}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {current.kind === "repository"
              ? t("tasks:advancedEdit.repositoryConfirm", {
                  count: current.count,
                })
              : t(`tasks:advancedEdit.confirm.${current.kind}.body`)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button type="button" variant="outline" />}>
            {t(
              current.kind === "repository"
                ? "common:actions.cancel"
                : "tasks:advancedEdit.confirm.keepEditing",
            )}
          </AlertDialogClose>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            onClick={onConfirm}
          >
            {t(`tasks:advancedEdit.confirm.${current.kind}.action`)}
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}
