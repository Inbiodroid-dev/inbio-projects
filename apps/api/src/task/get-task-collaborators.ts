import { asc, eq, inArray } from "drizzle-orm";
import { taskCollaboratorTable, userTable } from "../database/schema";
import type { TaskReadDatabase } from "./bounded-read";

export type TaskCollaborator = {
  id: string;
  name: string;
  image: string | null;
};

/** Collaborators for a page of tasks in one query, keyed by task id. */
export async function getTaskCollaborators(
  db: Pick<TaskReadDatabase, "select">,
  taskIds: string[],
  limit?: number,
) {
  const byTask = new Map<string, TaskCollaborator[]>();
  if (taskIds.length === 0) return byTask;

  const query = db
    .select({
      taskId: taskCollaboratorTable.taskId,
      id: userTable.id,
      name: userTable.name,
      image: userTable.image,
    })
    .from(taskCollaboratorTable)
    .innerJoin(userTable, eq(taskCollaboratorTable.userId, userTable.id))
    .where(inArray(taskCollaboratorTable.taskId, taskIds))
    .orderBy(
      asc(taskCollaboratorTable.taskId),
      asc(taskCollaboratorTable.createdAt),
      asc(userTable.id),
    )
    .$dynamic();
  const rows = await (limit ? query.limit(limit) : query);

  for (const { taskId, ...collaborator } of rows) {
    const list = byTask.get(taskId) ?? [];
    list.push(collaborator);
    byTask.set(taskId, list);
  }
  return byTask;
}
