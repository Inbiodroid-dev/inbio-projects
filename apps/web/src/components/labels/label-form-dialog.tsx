import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import labelColors from "@/constants/label-colors";
import { cn } from "@/lib/cn";

type LabelFormDialogProps = {
  mode: "create" | "edit";
  initial?: { name: string; color: string };
  pending: boolean;
  onSubmit: (values: { name: string; color: string }) => void;
  onClose: () => void;
};

// Mounted only while open, so each opening starts from `initial`.
export function LabelFormDialog({
  mode,
  initial,
  pending,
  onSubmit,
  onClose,
}: LabelFormDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? "");
  const [color, setColor] = useState(initial?.color ?? "gray");
  const [error, setError] = useState("");

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(
        t("settings:workspaceLabels.nameRequired", {
          defaultValue: "Label name is required",
        }),
      );
      return;
    }
    onSubmit({ name: trimmed, color });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? t("settings:workspaceLabels.createLabel", {
                  defaultValue: "Create Label",
                })
              : t("settings:workspaceLabels.editLabel", {
                  defaultValue: "Edit Label",
                })}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? t("settings:workspaceLabels.createDescription", {
                  defaultValue:
                    "Create a new label that can be used across tasks in this workspace.",
                })
              : t("settings:workspaceLabels.editDescription", {
                  defaultValue: "Update the name or color of this label.",
                })}
          </DialogDescription>
        </DialogHeader>

        <div className="p-6 pt-1 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="label-name">
              {t("settings:workspaceLabels.nameLabel", {
                defaultValue: "Label name",
              })}
            </Label>
            <Input
              id="label-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError("");
              }}
              placeholder={t("settings:workspaceLabels.namePlaceholder", {
                defaultValue: "Enter label name",
              })}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !pending) submit();
              }}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>

          <div className="space-y-2">
            <Label>
              {t("settings:workspaceLabels.colorLabel", {
                defaultValue: "Color",
              })}
            </Label>
            <div className="flex flex-wrap gap-2">
              {labelColors.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  title={option.label}
                  className={cn(
                    "w-8 h-8 rounded-full border-2 transition-[scale,border-color]",
                    color === option.value
                      ? "border-foreground scale-110"
                      : "border-transparent hover:scale-110",
                  )}
                  style={{ backgroundColor: option.color }}
                  onClick={() => setColor(option.value)}
                />
              ))}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common:actions.cancel", { defaultValue: "Cancel" })}
          </Button>
          <Button onClick={submit} disabled={pending}>
            {mode === "create"
              ? t("settings:workspaceLabels.createLabel", {
                  defaultValue: "Create Label",
                })
              : t("settings:workspaceLabels.saveLabel", {
                  defaultValue: "Save",
                })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
