import { type SortConfig, sortTasks } from "@/lib/sort-tasks";
import type Task from "@/types/task";

export type ParentTaskGroup = {
  parent: Task;
  children: Task[];
  completed: number;
  total: number;
};

export function isParentTask(task: Task) {
  return task.isParentTask === true || (task.subtaskCounts?.total ?? 0) > 0;
}

export function getParentTaskGroups(
  tasks: Task[],
  sort?: SortConfig,
): ParentTaskGroup[] {
  const parents: Task[] = [];
  const seenParentIds = new Set<string>();
  const childrenByParent = new Map<string, Task[]>();

  for (const task of tasks) {
    if (isParentTask(task) && !seenParentIds.has(task.id)) {
      seenParentIds.add(task.id);
      parents.push(task);
    }

    const parentId = task.parentTask?.id;
    if (!parentId) continue;

    const children = childrenByParent.get(parentId) ?? [];
    children.push(task);
    childrenByParent.set(parentId, children);
  }

  const orderedParents = sort ? sortTasks(parents, sort) : parents;

  return orderedParents.map((parent) => ({
    parent,
    children: childrenByParent.get(parent.id) ?? [],
    completed: parent.subtaskCounts?.completed ?? 0,
    total: parent.subtaskCounts?.total ?? 0,
  }));
}
