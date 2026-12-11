import { and, eq, inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type db from "../../database";
import { taskCollaboratorTable } from "../../database/schema";
import {
  assertAssignableUser,
  getProjectWorkspaceId,
} from "../../utils/assert-assignable-user";

type Database = Pick<typeof db, "select">;
type Writer = Pick<typeof db, "delete">;

export function normalizeCollaboratorIds(userIds: string[] | undefined) {
  return [...new Set((userIds ?? []).map((userId) => userId.trim()))].filter(
    Boolean,
  );
}

/** Collaborators must be assignable in the project and not be its assignee. */
export async function assertValidCollaborators(
  database: Database,
  {
    userIds,
    assigneeId,
    projectId,
  }: { userIds: string[]; assigneeId: string | null; projectId: string },
) {
  if (assigneeId && userIds.includes(assigneeId)) {
    throw new HTTPException(400, {
      message: "The task assignee cannot also be a collaborator",
    });
  }
  if (userIds.length === 0) return;
  const workspaceId = await getProjectWorkspaceId(projectId, database);
  for (const userId of userIds) {
    await assertAssignableUser(userId, workspaceId, projectId, database);
  }
}

/** Someone who becomes the assignee stops being a collaborator on the task. */
export async function removeAssigneeFromCollaborators(
  tx: Writer,
  taskIds: string[],
  assigneeId: string,
) {
  if (taskIds.length === 0) return;
  await tx
    .delete(taskCollaboratorTable)
    .where(
      and(
        inArray(taskCollaboratorTable.taskId, taskIds),
        eq(taskCollaboratorTable.userId, assigneeId),
      ),
    );
}
