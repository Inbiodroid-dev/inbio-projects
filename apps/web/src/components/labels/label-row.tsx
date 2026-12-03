import { ArrowUpToLine, Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { resolveLabelColor } from "@/lib/label-color";

export type ManagedLabel = {
  id: string;
  name: string;
  color: string;
  deletionStartedAt?: string | null;
};

type LabelRowProps = {
  label: ManagedLabel;
  canEdit: boolean;
  canDelete: boolean;
  canMove?: boolean;
  busy: boolean;
  onEdit: (label: ManagedLabel) => void;
  onDelete: (label: ManagedLabel) => void;
  onMove?: (label: ManagedLabel) => void;
};

export function LabelRow({
  label,
  canEdit,
  canDelete,
  canMove = false,
  busy,
  onEdit,
  onDelete,
  onMove,
}: LabelRowProps) {
  const { t } = useTranslation();
  const deleting = Boolean(label.deletionStartedAt);

  return (
    <div className="flex items-center justify-between py-2.5 px-1">
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className="w-3 h-3 rounded-full flex-shrink-0"
          style={{ backgroundColor: resolveLabelColor(label.color) }}
        />
        <span className="text-sm truncate">{label.name}</span>
        {deleting && (
          <span className="text-xs text-muted-foreground">
            {t("settings:workspaceLabels.deletionPending")}
          </span>
        )}
      </div>
      {(canEdit || canDelete || canMove) && (
        <div className="flex items-center gap-1 flex-shrink-0">
          {canMove && onMove && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("settings:workspaceLabels.moveToWorkspace")}
              title={t("settings:workspaceLabels.moveToWorkspace")}
              className="h-8 w-8"
              disabled={deleting || busy}
              onClick={() => onMove(label)}
            >
              <ArrowUpToLine className="size-3.5" />
            </Button>
          )}
          {canEdit && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("settings:workspaceLabels.editLabel", {
                defaultValue: "Edit Label",
              })}
              className="h-8 w-8"
              disabled={deleting || busy}
              onClick={() => onEdit(label)}
            >
              <Pencil className="size-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={
                deleting
                  ? t("settings:workspaceLabels.resumeDeletion")
                  : t("settings:workspaceLabels.deleteLabel", {
                      defaultValue: "Delete",
                    })
              }
              disabled={busy}
              className="h-8 w-8 text-destructive hover:text-destructive"
              onClick={() => onDelete(label)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
