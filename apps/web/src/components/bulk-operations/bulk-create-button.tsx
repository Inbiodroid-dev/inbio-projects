import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import BulkCreateDialog from "./bulk-create-dialog";

export default function BulkCreateButton({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const {
    canCreateTasks,
    canUpdateTasks,
    canUpdateLabels,
    isCheckingPermissions,
  } = useWorkspacePermission();
  const [open, setOpen] = useState(false);
  if (isCheckingPermissions || !canCreateTasks()) return null;
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        {t("common:bulkCreate.heading")}
      </Button>
      {open && (
        <BulkCreateDialog
          projectId={projectId}
          canEditFields={canUpdateTasks()}
          canEditLabels={canUpdateLabels()}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
