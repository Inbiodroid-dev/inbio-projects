import { useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, CircleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import type { ParentTaskGroup } from "../task-groups";

type ParentTaskCardProps = {
  group: ParentTaskGroup;
  workspaceId: string;
  statusName: string;
  selected: boolean;
  isReviewPending: boolean;
  onSelect: (parentId: string | null) => void;
};

export function ParentTaskCard({
  group,
  workspaceId,
  statusName,
  selected,
  isReviewPending,
  onSelect,
}: ParentTaskCardProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { parent, color, completed, total } = group;
  const percentage = total > 0 ? (completed / total) * 100 : 0;

  return (
    <div
      className={cn(
        "group relative w-72 shrink-0 overflow-hidden rounded-xl border transition-[border-color,background-color,box-shadow] duration-150 ease-out",
        selected
          ? "bg-accent/40 shadow-sm"
          : "border-border/70 bg-card hover:border-border hover:bg-accent/25",
      )}
      style={
        selected
          ? {
              borderColor: color,
              boxShadow: `inset 0 0 0 1px ${color}`,
            }
          : undefined
      }
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-2 left-0 w-1 rounded-full"
        style={{ backgroundColor: color }}
      />
      <button
        type="button"
        aria-pressed={selected}
        className="flex w-full flex-col gap-2 p-3 pl-4 text-left"
        onClick={() => onSelect(selected ? null : parent.id)}
      >
        <span className="flex items-center gap-1.5 pr-7 text-[11px] text-muted-foreground">
          {parent.number !== null && <span>#{parent.number}</span>}
          <span className="truncate">{statusName}</span>
        </span>
        <span className="line-clamp-2 text-sm font-medium text-foreground">
          {parent.title}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              className="block h-full rounded-full transition-[width]"
              style={{ width: `${percentage}%`, backgroundColor: color }}
            />
          </span>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {t("tasks:board.taskGroups.progressCompact", {
              completed,
              total,
            })}
          </span>
        </span>
        {isReviewPending && (
          <span className="flex items-center gap-1 text-[10px] font-medium text-warning-foreground">
            <CircleAlert className="size-3 shrink-0" aria-hidden="true" />
            {t("tasks:board.taskGroups.reviewPendingShort")}
          </span>
        )}
      </button>
      <button
        type="button"
        aria-label={t("tasks:board.taskGroups.open")}
        className="absolute top-2 right-2 rounded-md p-1 text-muted-foreground opacity-100 transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
        onClick={() =>
          navigate({
            to: "/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId",
            params: {
              workspaceId,
              projectId: parent.projectId,
              taskId: parent.id,
            },
          })
        }
      >
        <ArrowUpRight className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
