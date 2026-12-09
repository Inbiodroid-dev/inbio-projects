import type Task from "@/types/task";
import { getColumnColor } from "./column-color";

export type StatusColumn = {
  slug: string;
  name: string;
  isFinal: boolean;
  color?: string | null;
};

export type SubtaskSegment = {
  slug: string;
  name: string;
  isFinal: boolean;
  color: string;
  isInitial: boolean;
  count: number;
  percent: number;
};

type Counts = NonNullable<Task["subtaskCounts"]>;

/** Subtask counts per status, in workflow order; statuses outside it come last. */
export function getSubtaskSegments(
  counts: Counts | undefined,
  columns: StatusColumn[],
): SubtaskSegment[] {
  const byStatus = counts?.byStatus ?? {};
  const total = counts?.total ?? 0;
  if (total === 0) return [];

  const known = new Set(columns.map((column) => column.slug));
  const ordered = [
    ...columns,
    ...Object.keys(byStatus)
      .filter((slug) => !known.has(slug))
      .map((slug) => ({ slug, name: slug, isFinal: false, color: null })),
  ];

  return ordered.flatMap((column, index) => {
    const count = byStatus[column.slug] ?? 0;
    return count > 0
      ? [
          {
            ...column,
            color: getColumnColor(column, columns),
            isInitial: index === 0 && known.has(column.slug),
            count,
            percent: (count / total) * 100,
          },
        ]
      : [];
  });
}

/**
 * A parent's status comes from its subtasks and is never stored. It is the
 * subtasks' shared status, `null` when they are mixed, and the parent's own
 * status while it has no subtasks.
 */
export function getParentStatus(task: Task): string | null {
  const counts = task.subtaskCounts;
  if (!counts || counts.total === 0) return task.status;
  const slugs = Object.keys(counts.byStatus ?? {});
  return slugs.length === 1 ? slugs[0] : null;
}

/** Status used by filters; a mixed parent counts as in progress there. */
export function getFilterStatus(task: Task, columns: StatusColumn[]): string {
  const status = getParentStatus(task);
  if (status !== null) return status;

  // The first workflow stage that is neither the start nor a final one; with
  // no such stage, the earliest open status among the subtasks.
  const present = new Set(Object.keys(task.subtaskCounts?.byStatus ?? {}));
  const inProgress = columns.find((column, i) => i > 0 && !column.isFinal);
  const fallback = columns.find(
    (column) => !column.isFinal && present.has(column.slug),
  );
  return (inProgress ?? fallback)?.slug ?? task.status;
}
