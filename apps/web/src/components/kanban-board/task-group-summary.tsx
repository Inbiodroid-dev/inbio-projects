import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  CircleDot,
  Eye,
  ListChecks,
} from "lucide-react";
import { useState } from "react";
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
  statuses: Array<{ id: string; name: string }>;
  view: TaskBoardView;
  onViewChange: (view: TaskBoardView) => void;
  onParentSelect: (parentId: string) => void;
  selectedParentId: string | null;
  onSelect: (parentId: string | null) => void;
};

type ParentStatusFilter = string;

export function TaskGroupSummary({
  groups,
  statuses,
  view,
  onViewChange,
  onParentSelect,
  selectedParentId,
  onSelect,
}: TaskGroupSummaryProps) {
  const { t } = useTranslation();
  const [statusFilter, setStatusFilter] = useState<ParentStatusFilter>(
    statuses.at(-1)?.id ?? "",
  );

  if (view === "parents") {
    const selectedStatus = statuses.find(({ id }) => id === statusFilter);
    return (
      <section className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0 border-b border-border/60 bg-background/80 px-4 py-3 backdrop-blur-sm md:px-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="truncate text-sm font-medium text-foreground">
              {t("tasks:board.taskGroups.title")}
            </h2>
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
        </div>
        <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-border/60 px-4 py-3 md:px-5">
          {statuses.map(({ id }, index) => {
            const icons = [CircleDot, ListChecks, Eye, CheckCircle2] as const;
            const Icon = icons[index] ?? CircleDot;
            const accents = [
              "text-sky-400",
              "text-amber-400",
              "text-violet-400",
              "text-emerald-400",
            ] as const;
            const accent = accents[index] ?? accents[0];
            const selected = statusFilter === id;
            return (
              <button
                key={id}
                type="button"
                className={cn(
                  "group relative inline-flex h-9 shrink-0 items-center gap-2 overflow-hidden rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97]",
                  selected
                    ? "border-border bg-card text-foreground shadow-sm ring-1 ring-inset ring-border/60"
                    : "border-transparent bg-muted/45 text-muted-foreground hover:border-border/70 hover:bg-muted/80 hover:text-foreground",
                )}
                onClick={() => setStatusFilter(id)}
              >
                <span
                  className={cn(
                    "absolute inset-y-2 left-0.5 w-0.5 rounded-full transition-opacity duration-150",
                    accent,
                    selected
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-60",
                  )}
                />
                <Icon
                  className={cn(
                    "size-3.5 transition-colors duration-150",
                    selected ? accent : "text-muted-foreground",
                  )}
                  aria-hidden="true"
                />
                {
                  [
                    t("tasks:board.taskGroups.statuses.todo"),
                    t("tasks:board.taskGroups.statuses.inProgress"),
                    t("tasks:board.taskGroups.statuses.inReview"),
                    t("tasks:board.taskGroups.statuses.done"),
                  ][index]
                }
              </button>
            );
          })}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-5">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
            {groups.map(({ parent, children, color }) => {
              const completed = children.filter(
                (child) => child.status === statusFilter,
              ).length;
              const total = children.length;
              const percentage = total ? (completed / total) * 100 : 0;
              return (
                <button
                  key={parent.id}
                  type="button"
                  className="group rounded-xl bg-card px-4 py-4 text-left shadow-xs/5 transition-colors hover:bg-accent/40"
                  onClick={() => onParentSelect(parent.id)}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="h-8 w-1 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-medium text-foreground">
                        {parent.title}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {selectedStatus?.name} · {completed}/{total}
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-[width]"
                      style={{
                        width: `${percentage}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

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
