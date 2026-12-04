import { createId } from "@paralleldrive/cuid2";
import type { prepareBulkTasks } from "./prepare-bulk-tasks";

type PreparedTask = ReturnType<typeof prepareBulkTasks>[number];

export function planBulkTaskIds(tasks: PreparedTask[]) {
  const taskIdByClientId = new Map<string, string>();

  for (const task of tasks) {
    taskIdByClientId.set(task.clientId, createId());
  }

  return taskIdByClientId;
}

export function resolveBulkParentId(
  task: PreparedTask,
  taskIdByClientId: Map<string, string>,
): string | null {
  if (!task.parent) {
    return null;
  }

  if ("taskId" in task.parent) {
    return task.parent.taskId;
  }

  const parentId = taskIdByClientId.get(task.parent.clientId);

  if (!parentId) {
    throw new Error(`Missing planned parent ID: ${task.parent.clientId}`);
  }

  return parentId;
}
