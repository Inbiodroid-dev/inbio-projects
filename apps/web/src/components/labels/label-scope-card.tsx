import { Plus, Tag } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardPanel,
  CardTitle,
} from "@/components/ui/card";
import { type ManagedLabel, LabelRow } from "./label-row";

type LabelScopeCardProps = {
  title: string;
  description: string;
  labels: ManagedLabel[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canMove?: boolean;
  busy: boolean;
  onCreate: () => void;
  onEdit: (label: ManagedLabel) => void;
  onDelete: (label: ManagedLabel) => void;
  onMove?: (label: ManagedLabel) => void;
};

// One group of labels (the workspace's, or a single project's) with its actions.
export function LabelScopeCard({
  title,
  description,
  labels,
  canCreate,
  canEdit,
  canDelete,
  canMove,
  busy,
  onCreate,
  onEdit,
  onDelete,
  onMove,
}: LabelScopeCardProps) {
  const { t } = useTranslation();

  return (
    <Card className="!rounded-none">
      <CardHeader>
        <CardTitle className="inline-flex items-center gap-2 text-base">
          <Tag className="size-4" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
        {canCreate && (
          <CardAction>
            <Button onClick={onCreate} className="gap-2">
              <Plus className="size-4" />
              {t("settings:workspaceLabels.createLabel", {
                defaultValue: "Create Label",
              })}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardPanel className="p-4">
        {labels.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("settings:workspaceLabels.empty", {
              defaultValue:
                "No labels yet. Create your first label to get started.",
            })}
          </p>
        ) : (
          <div className="divide-y divide-border">
            {labels.map((label) => (
              <LabelRow
                key={label.id}
                label={label}
                canEdit={canEdit}
                canDelete={canDelete}
                canMove={canMove}
                busy={busy}
                onEdit={onEdit}
                onDelete={onDelete}
                onMove={onMove}
              />
            ))}
          </div>
        )}
      </CardPanel>
    </Card>
  );
}
