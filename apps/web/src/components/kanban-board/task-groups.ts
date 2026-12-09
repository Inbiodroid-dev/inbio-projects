import { type SortConfig, sortTasks } from "@/lib/sort-tasks";
import type Task from "@/types/task";

const groupColors = [
  "#60a5fa",
  "#c084fc",
  "#34d399",
  "#fbbf24",
  "#fb7185",
  "#22d3ee",
];

export function colorForTask(id: string) {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return groupColors[Math.abs(hash) % groupColors.length];
}

export type ParentTaskGroup = {
  parent: Task;
  children: Task[];
  color: string;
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
    color: colorForTask(parent.id),
    completed: parent.subtaskCounts?.completed ?? 0,
    total: parent.subtaskCounts?.total ?? 0,
  }));
}
