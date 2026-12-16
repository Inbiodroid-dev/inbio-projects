import { Link } from "@tanstack/react-router";
import { Repeat } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import useApplyRecurrenceToTask from "@/hooks/mutations/recurrence/use-apply-recurrence-to-task";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";

type Props = {
  taskId: string;
  projectId: string;
  recurrenceId: string | null | undefined;
  pendingSetup: string[] | undefined;
  className?: string;
};

/**
 * A task a recurrence generated can come up short of what the recurrence asked
 * for. This says which details are missing and brings the task up to date once
 * the recurrence has them, so the fix is made in one place.
 */
export default function RecurrencePendingSetup({
  taskId,
  projectId,
  recurrenceId,
  pendingSetup,
  className,
}: Props) {
  const { t } = useTranslation();
  const { canUpdateTasks } = useWorkspacePermission();
  const apply = useApplyRecurrenceToTask();
  if (!recurrenceId || !pendingSetup?.length || !canUpdateTasks()) return null;

  const missing = pendingSetup
    .map((field) => t(`tasks:recurrencePending.fields.${field}`))
    .join(", ");

  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-lg border border-dashed border-border px-4 py-3",
        className,
      )}
    >
      <Repeat
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">
          {t("tasks:recurrencePending.title")}
        </p>
        <p className="text-xs text-muted-foreground">
          {t("tasks:recurrencePending.description", { fields: missing })}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          render={
            <Link
              to="/dashboard/settings/projects/$projectId/recurrences"
              params={{ projectId }}
            />
          }
        >
          {t("tasks:recurrencePending.openRecurrence")}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={apply.isPending}
          onClick={() =>
            apply.mutate(
              { id: recurrenceId, taskId },
              {
                onSuccess: (result) =>
                  result.pendingSetup.length === 0
                    ? toast.success(t("tasks:recurrencePending.applied"))
                    : toast.info(
                        t("tasks:recurrencePending.stillMissing", {
                          fields: result.pendingSetup
                            .map((field) =>
                              t(`tasks:recurrencePending.fields.${field}`),
                            )
                            .join(", "),
                        }),
                      ),
                onError: () => toast.error(t("tasks:recurrencePending.error")),
              },
            )
          }
        >
          {t("tasks:recurrencePending.apply")}
        </Button>
      </div>
    </div>
  );
}
