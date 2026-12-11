import { Globe } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import labelColors from "@/constants/label-colors";
import useCreateProjectLabel from "@/hooks/mutations/label/use-create-project-label";
import { useGetLabelGroupsByProject } from "@/hooks/queries/label/use-get-labels-by-project";
import { cn } from "@/lib/cn";
import { resolveLabelColor } from "@/lib/label-color";
import { toast } from "@/lib/toast";

type CreateProjectLabelsStepProps = {
  projectId: string;
  onDone: () => void;
};

function CreateProjectLabelsStep({
  projectId,
  onDone,
}: CreateProjectLabelsStepProps) {
  const { t } = useTranslation();
  const { data: groups } = useGetLabelGroupsByProject(projectId);
  const { mutateAsync: createLabel, isPending } = useCreateProjectLabel();
  const [name, setName] = useState("");
  const [color, setColor] = useState("gray");

  const projectLabels = groups?.project ?? [];
  const workspaceLabels = groups?.workspace ?? [];
  // A project label cannot reuse a workspace label's name (ignoring case).
  const typed = name.trim().toLowerCase();
  const clashId =
    typed === ""
      ? null
      : (workspaceLabels.find((label) => label.name.toLowerCase() === typed)
          ?.id ?? null);
  const hasLabels = projectLabels.length > 0;

  const add = async () => {
    const trimmed = name.trim();
    if (!trimmed || isPending || clashId !== null) return;
    try {
      await createLabel({ projectId, name: trimmed, color });
      setName("");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("common:modals.createProject.labelsStepAddError"),
      );
    }
  };

  return (
    <>
      <DialogHeader className="px-3 pt-4 pb-1 gap-1.5">
        <DialogTitle>
          {t("common:modals.createProject.labelsStepTitle")}
        </DialogTitle>
        <DialogDescription>
          {t("common:modals.createProject.labelsStepDescription")}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3 px-3 pb-2">
        <div className="space-y-3 rounded-xl border border-border bg-muted/50 p-3">
          <div className="flex items-center gap-2">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void add();
                }
              }}
              maxLength={100}
              autoFocus
              aria-label={t("common:modals.createProject.labelsStepName")}
              placeholder={t("common:modals.createProject.labelsStepName")}
              className="h-8 flex-1 bg-background text-sm"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => void add()}
              disabled={!name.trim() || isPending || clashId !== null}
            >
              {t("common:modals.createProject.labelsStepAdd")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {labelColors.map((option) => (
              <button
                key={option.value}
                type="button"
                title={option.label}
                aria-label={option.label}
                aria-pressed={color === option.value}
                className={cn(
                  "size-6 rounded-full border-2 transition-[scale,border-color]",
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

        {hasLabels ? (
          <ul className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
            {projectLabels.map((label) => (
              <li
                key={label.id}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs"
              >
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: resolveLabelColor(label.color) }}
                />
                <span className="truncate">{label.name}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("common:modals.createProject.labelsStepEmpty")}
          </p>
        )}

        {workspaceLabels.length > 0 && (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Globe aria-hidden="true" className="size-3 shrink-0" />
              {t("common:modals.createProject.labelsStepExisting", {
                count: workspaceLabels.length,
              })}
            </p>
            <ul className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
              {workspaceLabels.map((label) => (
                <li
                  key={label.id}
                  className={cn(
                    "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs",
                    clashId === label.id
                      ? "border-destructive bg-destructive/10 text-destructive"
                      : "border-border bg-muted/50 text-muted-foreground",
                  )}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: resolveLabelColor(label.color) }}
                  />
                  <span className="truncate">{label.name}</span>
                </li>
              ))}
            </ul>
            {clashId && (
              <p role="alert" className="text-xs text-destructive">
                {t("common:modals.createProject.labelsStepClash")}
              </p>
            )}
          </div>
        )}
      </div>

      <DialogFooter>
        <Button
          type="button"
          size="sm"
          variant={hasLabels ? "default" : "outline"}
          onClick={onDone}
        >
          {hasLabels
            ? t("common:modals.createProject.labelsStepDone")
            : t("common:modals.createProject.labelsStepSkip")}
        </Button>
      </DialogFooter>
    </>
  );
}

export default CreateProjectLabelsStep;
