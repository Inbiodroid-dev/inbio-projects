import type Task from "@/types/task";

/** Keep matching tasks and their parents as context, without including siblings. */
export function filterTaskHierarchy(
  groups: Task[][],
  matches: (tasks: Task[]) => Task[],
): Task[][] {
  const matched = groups.map(matches);
  const matchedIds = new Set(matched.flat().map((task) => task.id));
  const parentIds = new Set(
    matched
      .flat()
      .flatMap((task) => (task.parentTask ? [task.parentTask.id] : [])),
  );
  return groups.map((tasks) =>
    tasks.filter((task) => matchedIds.has(task.id) || parentIds.has(task.id)),
  );
}
