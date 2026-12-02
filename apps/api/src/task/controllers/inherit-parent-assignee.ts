import { HTTPException } from "hono/http-exception";
import { filterUsersWithProjectAccess } from "../../project-access/filter-users-with-project-access";
import { filterAssignableUsers } from "../../utils/assert-assignable-user";

/**
 * A subtask without an explicit assignee takes its parent's. If that is not
 * possible the request is rejected rather than leaving the subtask unassigned,
 * because a task must always have an assignee.
 */
export async function inheritedAssigneeId(
  parentAssigneeId: string | null,
  workspaceId: string,
  projectId: string,
): Promise<string> {
  if (!parentAssigneeId) {
    throw new HTTPException(400, {
      message: "The parent task has no assignee; pass userId for the subtask",
    });
  }
  const members = await filterAssignableUsers([parentAssigneeId], workspaceId);
  const permitted = members.has(parentAssigneeId)
    ? await filterUsersWithProjectAccess([parentAssigneeId], projectId)
    : new Set<string>();
  if (!permitted.has(parentAssigneeId)) {
    throw new HTTPException(400, {
      message:
        "The parent task's assignee cannot be assigned in this project; pass userId for the subtask",
    });
  }
  return parentAssigneeId;
}
