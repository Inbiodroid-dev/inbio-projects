import { HTTPException } from "hono/http-exception";

type Resolvable = {
  clientId: string;
  userId?: string;
  parent?: { clientId: string } | { taskId: string };
  persistentParent?: { userId: string | null };
};

/**
 * Every task has an assignee. A task without a parent must name one; a subtask
 * takes its parent's and may only name that same person. Whether each person
 * can hold the task is checked afterwards, once all assignees are known.
 */
export function resolveBulkAssignees<T extends Resolvable>(
  tasks: T[],
): (T & { userId: string })[] {
  const roots = new Map<string, string>();
  for (const task of tasks) {
    if (task.parent) continue;
    if (!task.userId)
      throw new HTTPException(400, {
        message: `Task ${task.clientId}: userId is required, a task must be created with an assignee`,
      });
    roots.set(task.clientId, task.userId);
  }

  return tasks.map((task) => {
    if (!task.parent) return { ...task, userId: task.userId! };
    const parentUserId =
      "taskId" in task.parent
        ? (task.persistentParent?.userId ?? null)
        : (roots.get(task.parent.clientId) ?? null);
    if (!parentUserId)
      throw new HTTPException(400, {
        message: `Task ${task.clientId}: its parent has no assignee to inherit`,
      });
    if (task.userId && task.userId !== parentUserId)
      throw new HTTPException(400, {
        message: `Task ${task.clientId}: a subtask takes its parent's assignee; do not pass another userId`,
      });
    return { ...task, userId: parentUserId };
  });
}
