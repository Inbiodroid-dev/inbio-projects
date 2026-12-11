import { inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type db from "../../database";
import { taskCollaboratorTable } from "../../database/schema";
import { filterUsersWithProjectAccess } from "../../project-access/filter-users-with-project-access";
import {
  filterAssignableUsers,
  NO_PROJECT_ACCESS,
  NOT_ASSIGNABLE,
} from "../../utils/assert-assignable-user";
import { normalizeCollaboratorIds } from "./collaborator-rules";
import { SUBTASK_COLLABORATOR_RULE } from "../subtask-collaborators";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Task = {
  clientId: string;
  userId: string;
  collaboratorIds?: string[];
  parent?: { taskId: string } | { clientId: string };
};

export async function prepareBulkCollaborators(
  tx: Transaction,
  tasks: Task[],
  workspaceId: string,
  projectId: string,
) {
  const collaborators = new Map(
    tasks.map((task) => [
      task.clientId,
      normalizeCollaboratorIds(task.collaboratorIds),
    ]),
  );
  const users = [...new Set([...collaborators.values()].flat())];
  const members = await filterAssignableUsers(users, workspaceId, tx);
  const permitted = await filterUsersWithProjectAccess(users, projectId, tx);
  for (const task of tasks) {
    const ids = collaborators.get(task.clientId)!;
    if (ids.includes(task.userId))
      throw new HTTPException(400, {
        message: "The task assignee cannot also be a collaborator",
      });
    for (const id of ids) {
      if (!members.has(id))
        throw new HTTPException(403, { message: NOT_ASSIGNABLE });
      if (!permitted.has(id))
        throw new HTTPException(403, { message: NO_PROJECT_ACCESS });
    }
  }
  const parentIds = [
    ...new Set(
      tasks.flatMap((task) =>
        task.parent && "taskId" in task.parent ? [task.parent.taskId] : [],
      ),
    ),
  ];
  const rows = parentIds.length
    ? await tx
        .select({
          taskId: taskCollaboratorTable.taskId,
          userId: taskCollaboratorTable.userId,
        })
        .from(taskCollaboratorTable)
        .where(inArray(taskCollaboratorTable.taskId, parentIds))
    : [];
  const byParent = new Map<string, Set<string>>();
  for (const row of rows) {
    const ids = byParent.get(row.taskId) ?? new Set<string>();
    ids.add(row.userId);
    byParent.set(row.taskId, ids);
  }
  for (const task of tasks) {
    if (!task.parent) continue;
    const allowed =
      "clientId" in task.parent
        ? new Set(collaborators.get(task.parent.clientId) ?? [])
        : (byParent.get(task.parent.taskId) ?? new Set<string>());
    if (collaborators.get(task.clientId)!.some((id) => !allowed.has(id)))
      throw new HTTPException(400, { message: SUBTASK_COLLABORATOR_RULE });
  }
  return collaborators;
}
