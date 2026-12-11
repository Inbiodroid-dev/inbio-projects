import { useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, Check } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/preview-card";
import { cn } from "@/lib/cn";
import type { SubtaskSegment } from "@/lib/parent-status";
import useBulkSelectionStore from "@/store/bulk-selection";
import type { ParentTaskGroup } from "../task-groups";
import { ParentProgressPreview } from "./parent-progress-preview";
import { SubtaskStatusBar } from "./subtask-status-bar";
import { SubtaskStatusDots } from "./subtask-status-dots";

type ParentTaskCardProps = {
  group: ParentTaskGroup;
  workspaceId: string;
  segments: SubtaskSegment[];
  selected: boolean;
  onSelect: (parentId: string | null) => void;
};

export function ParentTaskCard({
  group,
  workspaceId,
  segments,
  selected,
  onSelect,
}: ParentTaskCardProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const bulkSelectionDescriptionId = useId();
  const { parent, completed, total } = group;
  const bulkSelected = useBulkSelectionStore((state) =>
    state.selectedTaskIds.has(parent.id),
  );
  const toggleSelection = useBulkSelectionStore(
    (state) => state.toggleSelection,
  );
  const selectRange = useBulkSelectionStore((state) => state.selectRange);
  const setSelectionAnchor = useBulkSelectionStore(
    (state) => state.setSelectionAnchor,
  );

  const card = (
    <div
      className={cn(
        "group relative w-60 shrink-0 overflow-hidden rounded-xl border transition-[border-color,background-color,box-shadow] duration-150 ease-out",
        bulkSelected && "ring-2 ring-inset ring-primary",
        selected
          ? "border-foreground/40 bg-accent/40 shadow-sm ring-1 ring-foreground/15"
          : "border-border/70 bg-card hover:border-border hover:bg-accent/25",
      )}
    >
      {bulkSelected && (
        <span id={bulkSelectionDescriptionId} className="sr-only">
          {t("tasks:bulk.selectedCount", { count: 1 })}
        </span>
      )}
      <button
        type="button"
        aria-pressed={selected}
        aria-describedby={bulkSelected ? bulkSelectionDescriptionId : undefined}
        className="flex w-full flex-col gap-2 p-3 text-left"
        onClick={(event) => {
          if (event.shiftKey) {
            event.preventDefault();
            selectRange(parent.id);
          } else if (event.metaKey || event.ctrlKey) {
            event.preventDefault();
            toggleSelection(parent.id);
          } else {
            setSelectionAnchor(parent.id);
            onSelect(selected ? null : parent.id);
          }
        }}
      >
        <span className="flex items-center gap-1.5 pr-7 text-[11px] text-muted-foreground">
          {parent.number !== null && <span>#{parent.number}</span>}
        </span>
        <span className="line-clamp-2 text-sm font-medium text-foreground">
          {parent.title}
        </span>
        {total === 0 ? (
          <span className="text-[11px] text-muted-foreground">
            {t("tasks:board.taskGroups.noSubtasks")}
          </span>
        ) : (
          <>
            <SubtaskStatusBar segments={segments} />
            <span className="flex items-center justify-between gap-2">
              <SubtaskStatusDots segments={segments} />
              <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                {t("tasks:board.taskGroups.progressCompact", {
                  completed,
                  total,
                })}
              </span>
            </span>
          </>
        )}
      </button>
      {bulkSelected && (
        <span
          className="absolute right-2 bottom-2 rounded-full bg-primary p-1 text-primary-foreground"
          aria-hidden="true"
        >
          <Check className="size-3" />
        </span>
      )}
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

  // Without subtasks there is no breakdown to show.
  if (total === 0) return card;

  return (
    <HoverCard openDelay={250} closeDelay={80}>
      <HoverCardTrigger asChild>{card}</HoverCardTrigger>
      <HoverCardContent side="bottom" align="start" className="w-fit p-2.5">
        <ParentProgressPreview group={group} segments={segments} />
      </HoverCardContent>
    </HoverCard>
  );
}
