import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import CreateTaskModal from "@/components/shared/modals/create-task-modal";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { getSubtaskSegments, type StatusColumn } from "@/lib/parent-status";
import type { ParentTaskGroup } from "../task-groups";
import { FadingScroller } from "./fading-scroller";
import { ParentTaskCard } from "./parent-task-card";

type ParentTaskLaneProps = {
  groups: ParentTaskGroup[];
  workspaceId: string;
  projectId: string;
  statuses: StatusColumn[];
  selectedParentId: string | null;
  onSelect: (parentId: string | null) => void;
};

export function ParentTaskLane({
  groups,
  workspaceId,
  projectId,
  statuses,
  selectedParentId,
  onSelect,
}: ParentTaskLaneProps) {
  const { t } = useTranslation();
  const { canCreateTasks } = useWorkspacePermission();
  const canCreate = canCreateTasks();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  return (
    <section className="shrink-0 border-b border-border/60 bg-background/80 px-4 py-3 backdrop-blur-sm md:px-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className="truncate text-sm font-medium text-foreground">
            {t("tasks:board.taskGroups.title")}
          </h2>
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
            {groups.length}
          </span>
          {canCreate && (
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent/50"
              title={t("tasks:board.taskGroups.addParentTask")}
              aria-label={t("tasks:board.taskGroups.addParentTask")}
            >
              <Plus className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <CreateTaskModal
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        projectId={projectId}
        isParentTask
      />
      {groups.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {t("tasks:board.taskGroups.empty")}
        </p>
      ) : (
        <FadingScroller
          watch={groups.length}
          className="mt-2 flex items-stretch gap-2 overflow-x-auto pb-1"
        >
          {groups.map((group) => (
            <ParentTaskCard
              key={group.parent.id}
              group={group}
              workspaceId={workspaceId}
              segments={getSubtaskSegments(
                group.parent.subtaskCounts,
                statuses,
              )}
              selected={selectedParentId === group.parent.id}
              onSelect={onSelect}
            />
          ))}
        </FadingScroller>
      )}
    </section>
  );
}
