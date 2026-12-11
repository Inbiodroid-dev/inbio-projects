import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import type { CreatedTask } from "./create-task-types";
import { pagerItems } from "./pager-items";

type CreatedTasksPagerProps = {
  tasks: CreatedTask[];
  current: number;
  withSubtasks: ReadonlySet<string>;
  onSelect: (index: number) => void;
};

const pageButton =
  "relative inline-flex size-8 shrink-0 items-center justify-center rounded-md border text-sm tabular-nums transition-[background-color,border-color,color,scale] duration-150 ease-out active:scale-95 disabled:pointer-events-none disabled:opacity-40";

export function CreatedTasksPager({
  tasks,
  current,
  withSubtasks,
  onSelect,
}: CreatedTasksPagerProps) {
  const { t } = useTranslation();
  if (tasks.length < 2) return null;

  return (
    <nav
      aria-label={t("common:modals.createTask.subtasksPagerLabel")}
      className="flex flex-wrap items-center justify-center gap-1.5 px-6"
    >
      <button
        type="button"
        className={cn(pageButton, "border-border hover:bg-accent")}
        aria-label={t("common:pagination.previousPage")}
        disabled={current === 0}
        onClick={() => onSelect(current - 1)}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
      {pagerItems(tasks.length, current + 1).map((item, position, items) => {
        if (item === "gap") {
          return (
            <span
              key={`gap-after-${items[position - 1]}`}
              aria-hidden="true"
              className="px-1 text-sm text-muted-foreground"
            >
              …
            </span>
          );
        }
        const index = item - 1;
        const task = tasks[index];
        const done = withSubtasks.has(task.id);
        const active = index === current;
        return (
          <button
            key={task.id}
            type="button"
            title={task.title}
            aria-current={active ? "page" : undefined}
            aria-label={`${t("common:modals.createTask.subtasksPage", {
              page: item,
              total: tasks.length,
            })}${done ? ` · ${t("common:modals.createTask.subtasksAdded")}` : ""}`}
            className={cn(
              pageButton,
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border hover:bg-accent",
            )}
            onClick={() => onSelect(index)}
          >
            {item}
            {done && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 flex size-3.5 items-center justify-center rounded-full bg-success text-success-foreground ring-2 ring-background"
              >
                <Check className="size-2.5" strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
      <button
        type="button"
        className={cn(pageButton, "border-border hover:bg-accent")}
        aria-label={t("common:pagination.nextPage")}
        disabled={current === tasks.length - 1}
        onClick={() => onSelect(current + 1)}
      >
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
