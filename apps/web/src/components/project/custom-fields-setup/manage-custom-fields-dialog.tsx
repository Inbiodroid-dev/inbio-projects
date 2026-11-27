import { useTranslation } from "react-i18next";
import CustomFieldEditor from "@/components/project/custom-field-editor";
import { Button } from "@/components/ui/button";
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

type ManageCustomFieldsDialogProps = {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function ManageCustomFieldsDialog({
  projectId,
  open,
  onOpenChange,
}: ManageCustomFieldsDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup
        className="sm:max-w-xl"
        // The popup is portaled out of the task form, but React still bubbles
        // its events into that form: editing a field must not submit the task.
        onSubmit={(event) => event.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle>{t("tasks:customFieldsSetup.dialogTitle")}</DialogTitle>
          <DialogDescription>
            {t("tasks:customFieldsSetup.dialogDescription")}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <CustomFieldEditor projectId={projectId} />
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            {t("common:actions.close")}
          </DialogClose>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

export default ManageCustomFieldsDialog;
