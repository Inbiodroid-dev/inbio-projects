import { Check, CircleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import type Task from "@/types/task";

const groupColors = [
  "#60a5fa",
  "#c084fc",
  "#34d399",
  "#fbbf24",
  "#fb7185",
  "#22d3ee",
];

function colorForTask(id: string) {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return groupColors[Math.abs(hash) % groupColors.length];
}

export type TaskGroup = {
  parent: Task;
  children: Task[];
  color: string;
};

export type TaskBoardView = "all" | "parents";

export function getTaskGroups(tasks: Task[]): TaskGroup[] {
  const childrenByParent = new Map<string, Task[]>();

  for (const task of tasks) {
    const parentId = task.parentTask?.id;
    if (!parentId) continue;
    const children = childrenByParent.get(parentId) ?? [];
    children.push(task);
    childrenByParent.set(parentId, children);
  }

  return [...childrenByParent.entries()].map(([parentId, children]) => ({
    parent: {
      id: parentId,
      title: children[0].parentTask?.title ?? "",
      number: children[0].parentTask?.number ?? null,
      projectId: children[0].parentTask?.projectId ?? "",
    },
    children,
    color: colorForTask(parentId),
  }));
}

type TaskGroupSummaryProps = {
  groups: TaskGroup[];
  view: TaskBoardView;
  onViewChange: (view: TaskBoardView) => void;
  selectedParentId: string | null;
  onSelect: (parentId: string | null) => void;
};

export function TaskGroupSummary({
  groups,
  view,
  onViewChange,
  selectedParentId,
  onSelect,
}: TaskGroupSummaryProps) {
  const { t } = useTranslation();

  return (
    <section className="shrink-0 border-b border-border/60 bg-background/80 px-4 py-3 backdrop-blur-sm md:px-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-medium text-foreground">
            {t("tasks:board.taskGroups.title")}
          </h2>
          {view === "all" && groups.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {t("tasks:board.taskGroups.description")}
            </p>
          )}
        </div>
        <div className="flex shrink-0 rounded-full bg-muted/70 p-0.5">
          {(["all", "parents"] as const).map((option) => (
            <button
              key={option}
              type="button"
              className={cn(
                "rounded-full px-3 py-1.5 text-xs transition-colors",
                view === option
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => onViewChange(option)}
            >
              {t(`tasks:board.taskGroups.views.${option}`)}
            </button>
          ))}
        </div>
      </div>
      {view === "all" && groups.length > 0 && (
        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-0.5">
          {selectedParentId && (
            <button
              type="button"
              className="shrink-0 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              onClick={() => onSelect(null)}
            >
              {t("tasks:board.taskGroups.clear")}
            </button>
          )}
          {groups.map(({ parent, children, color }) => {
            const completed = children.filter(
              (child) => child.status === "done",
            ).length;
            const allComplete =
              completed === children.length && children.length > 0;
            const selected = selectedParentId === parent.id;
            return (
              <button
                key={parent.id}
                type="button"
                aria-pressed={selected}
                className={cn(
                  "flex min-w-56 max-w-72 shrink-0 items-center gap-2 rounded-lg border bg-card/70 px-3 py-2 text-left transition-colors",
                  selected
                    ? "border-ring bg-accent/60"
                    : "border-border/70 hover:bg-accent/30",
                )}
                onClick={() => onSelect(selected ? null : parent.id)}
              >
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-foreground">
                    {parent.number !== null ? `#${parent.number} ` : ""}
                    {parent.title}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    {allComplete ? (
                      <Check className="size-3 text-success-foreground" />
                    ) : null}
                    {allComplete
                      ? t("tasks:board.taskGroups.reviewPending", {
                          completed,
                          total: children.length,
                        })
                      : t("tasks:board.taskGroups.progress", {
                          completed,
                          total: children.length,
                        })}
                  </span>
                </span>
                {allComplete && parent.status !== "done" ? (
                  <CircleAlert className="size-3.5 shrink-0 text-warning-foreground" />
                ) : (
                  <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/50" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function getTaskGroupColor(task: Task, groups: TaskGroup[]) {
  const parentId = task.parentTask?.id ?? task.id;
  return (
    groups.find((group) => group.parent.id === parentId)?.color ??
    colorForTask(parentId)
  );
}

export { colorForTask };
