import { produce } from "immer";
import { Archive } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useUpdateTask } from "@/hooks/mutations/task/use-update-task";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { getColumnIcon } from "@/lib/column";
import { getColumnColor } from "@/lib/column-color";
import { toast } from "@/lib/toast";
import useProjectStore from "@/store/project";
import type Task from "@/types/task";
import type { ProjectWithTasks } from "@/types/project";
import { ArchiveTasksModal } from "../../shared/modals/archive-tasks-modal";

type ColumnHeaderProps = {
  column: ProjectWithTasks["columns"][number];
  tasks?: Task[];
  disableCollectionActions?: boolean;
};

export function ColumnHeader({
  column,
  tasks = column.tasks,
  disableCollectionActions = false,
}: ColumnHeaderProps) {
  const { t } = useTranslation();
  const { project, setProject } = useProjectStore();
  const { mutate: updateTask } = useUpdateTask();
  const { canUpdateTasks } = useWorkspacePermission();
  const canTask = canUpdateTasks();

  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);

  const handleConfirmArchive = () => {
    if (disableCollectionActions || !column.isFinal || !project) return;

    const updatedProject = produce(project, (draft) => {
      const archivedColumn = draft?.columns?.find(
        (col) => col.id === column.id,
      );
      if (!archivedColumn) return;

      const archivedTaskIds = new Set(tasks.map((task) => task.id));

      for (const task of tasks) {
        updateTask({
          ...task,
          status: "archived",
        });
      }

      archivedColumn.tasks = archivedColumn.tasks.filter(
        (task) => !archivedTaskIds.has(task.id),
      );
    });

    setProject(updatedProject);
    toast.success(t("tasks:archive.success", { count: tasks.length }));
    setIsArchiveModalOpen(false);
  };

  return (
    <div className="flex h-7 items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-muted-foreground">
          {getColumnIcon(
            column.id,
            column.isFinal,
            column.icon,
            getColumnColor(column, project?.columns ?? []),
          )}
        </span>
        <span className="truncate text-sm font-medium text-foreground/95">
          {column.name}
        </span>
        <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
          {tasks.length}
        </span>
      </div>

      <div className="flex items-center">
        {canTask && column.isFinal && tasks.length > 0 && (
          <button
            type="button"
            disabled={disableCollectionActions}
            onClick={() => setIsArchiveModalOpen(true)}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent/50"
            title={t("tasks:listView.archiveAllTooltip")}
          >
            <Archive className="w-4 h-4 text-muted-foreground" />
          </button>
        )}
      </div>

      <ArchiveTasksModal
        open={isArchiveModalOpen}
        onClose={() => setIsArchiveModalOpen(false)}
        disabled={disableCollectionActions}
        onConfirm={handleConfirmArchive}
        taskCount={tasks.length}
      />
    </div>
  );
}
