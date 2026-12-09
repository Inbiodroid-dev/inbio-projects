import { useDroppable } from "@dnd-kit/core";
import { cva } from "class-variance-authority";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { useBackgroundStore } from "@/store/background";
import type { ProjectWithTasks } from "@/types/project";
import { isParentTask } from "../task-groups";
import { ColumnDropzone } from "./column-dropzone";
import { ColumnHeader } from "./column-header";
import { ColumnSortHint } from "./column-sort-hint";

type ColumnProps = {
  column: ProjectWithTasks["columns"][number];
  activeTaskId: string | null;
  sortHint?: string;
  disableDragDrop?: boolean;
  disableSorting?: boolean;
  disableCollectionActions?: boolean;
  selectedParentId?: string | null;
  onSelectParent: (parentId: string | null) => void;
};

export const columnVariants = cva(
  "group relative flex h-full min-h-0 w-full flex-col rounded-xl transition-colors duration-150",
  {
    defaultVariants: {
      isDropzoneOver: false,
      backgroundImage: false,
    },
    variants: {
      isDropzoneOver: {
        true: "shadow-md",
        false: "border-border/70 hover:border-border/90",
      },
      backgroundImage: {
        true: "before:content-[''] before:absolute before:inset-0 before:rounded-[calc(var(--radius-xl)-1px)] before:pointer-events-none",
        false: "",
      },
    },
    compoundVariants: [
      {
        isDropzoneOver: false,
        backgroundImage: false,
        class: "border bg-muted/40 shadow-xs/5 dark:bg-card/90",
      },
      {
        isDropzoneOver: true,
        backgroundImage: false,
        class: "border bg-accent/60 border-ring/40 ring-2 ring-ring/30",
      },
      {
        isDropzoneOver: false,
        backgroundImage: true,
        class: "bg-background before:bg-muted before:dark:bg-card shadow-md",
      },
      {
        isDropzoneOver: true,
        backgroundImage: true,
        class: "bg-background ring-2 ring-focus/60 before:bg-accent/60",
      },
    ],
  },
);

function Column({
  column,
  activeTaskId,
  sortHint,
  disableDragDrop = false,
  disableSorting = false,
  disableCollectionActions = false,
  selectedParentId = null,
  onSelectParent,
}: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: "column", column },
  });
  const { background } = useBackgroundStore();
  const { t } = useTranslation();
  const allTasks = column.tasks.filter((task) => !isParentTask(task));
  // Choosing a parent shows only its subtasks; the rest are one line, so the
  // counts always match what is on screen.
  const tasks = selectedParentId
    ? allTasks.filter((task) => task.parentTask?.id === selectedParentId)
    : allTasks;
  const otherParentsCount = allTasks.length - tasks.length;

  return (
    <div
      ref={setNodeRef}
      className={columnVariants({
        isDropzoneOver: isOver,
        backgroundImage: !!background,
      })}
    >
      <div className="shrink-0 border-b border-border/60 px-3 py-2">
        <ColumnHeader
          column={column}
          tasks={tasks}
          disableCollectionActions={disableCollectionActions}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-2 [-webkit-overflow-scrolling:touch]">
        <ColumnDropzone
          column={column}
          tasks={tasks}
          activeTaskId={activeTaskId}
          hideParentContext={selectedParentId !== null}
          disableDragDrop={disableDragDrop}
          disableSorting={disableSorting}
          onSelectParent={onSelectParent}
        />
        {tasks.length === 0 && otherParentsCount === 0 && (
          <p className="select-none rounded-lg border border-dashed border-border/60 px-3 py-6 text-center text-xs text-muted-foreground/70">
            {t("tasks:kanban.emptyColumn")}
          </p>
        )}
        {otherParentsCount > 0 && (
          <p className="px-1 pt-2 text-center text-xs text-muted-foreground/80">
            {t("tasks:kanban.otherParents", { count: otherParentsCount })}
          </p>
        )}
      </div>
      {sortHint && <ColumnSortHint label={sortHint} />}
    </div>
  );
}

export default memo(Column);
