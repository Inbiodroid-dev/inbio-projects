import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import useGetCustomFieldsByProject from "@/hooks/queries/custom-field/use-get-custom-fields-by-project";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import ManageCustomFieldsDialog from "./manage-custom-fields-dialog";

type CustomFieldsSetupHintProps = {
  projectId: string;
  className?: string;
};

/**
 * Where tasks are made and read, a project without custom fields shows nothing
 * about them. This tells whoever can edit the project that they exist, and lets
 * them set them up without leaving the task they were working on.
 */
function CustomFieldsSetupHint({
  projectId,
  className,
}: CustomFieldsSetupHintProps) {
  const { t } = useTranslation();
  const { canUpdateProjects } = useWorkspacePermission();
  const { data: fields, isSuccess } = useGetCustomFieldsByProject(projectId);
  const [open, setOpen] = useState(false);

  if (!projectId || !canUpdateProjects()) return null;

  // Wait for the list, so the row does not flash for a project that has fields.
  const showRow = isSuccess && fields.length === 0;

  return (
    <>
      {showRow && (
        <div
          className={cn(
            "flex items-center gap-3 rounded-lg border border-dashed border-border px-4 py-3",
            className,
          )}
        >
          <SlidersHorizontal
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground">
              {t("tasks:customFieldsSetup.title")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("tasks:customFieldsSetup.description")}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => setOpen(true)}
          >
            {t("tasks:customFieldsSetup.action")}
          </Button>
        </div>
      )}
      {/* Kept mounted after the first field exists, or adding it would close the dialog. */}
      <ManageCustomFieldsDialog
        projectId={projectId}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}

export default CustomFieldsSetupHint;
