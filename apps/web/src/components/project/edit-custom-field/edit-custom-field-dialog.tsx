import { useState } from "react";
import type { CustomFieldDefinition } from "@/components/project/custom-field-editor";
import { Dialog, DialogPopup } from "@/components/ui/dialog";
import EditCustomFieldForm from "./edit-custom-field-form";

type EditCustomFieldDialogProps = {
  field: CustomFieldDefinition | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function EditCustomFieldDialog({
  field,
  open,
  onOpenChange,
}: EditCustomFieldDialogProps) {
  // Every opening starts from the saved field, not from an abandoned draft.
  const [wasOpen, setWasOpen] = useState(open);
  const [session, setSession] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((current) => current + 1);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="sm:max-w-md">
        {field && (
          <EditCustomFieldForm
            // A newer version of the field replaces the form, so an edit is
            // never built on top of a definition that has since changed.
            key={`${field.id}:${field.updatedAt}:${session}`}
            field={field}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogPopup>
    </Dialog>
  );
}

export default EditCustomFieldDialog;
