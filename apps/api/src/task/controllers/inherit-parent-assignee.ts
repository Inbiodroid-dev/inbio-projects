import { filterUsersWithProjectAccess } from "../../project-access/filter-users-with-project-access";
import { filterAssignableUsers } from "../../utils/assert-assignable-user";

/**
 * A subtask inherits its parent's assignee only when that person can be
 * assigned in the subtask's project; otherwise it starts unassigned.
 */
export async function inheritableAssigneeId(
  parentAssigneeId: string | null,
  workspaceId: string,
  projectId: string,
): Promise<string | null> {
  if (!parentAssigneeId) return null;
  const members = await filterAssignableUsers([parentAssigneeId], workspaceId);
  if (!members.has(parentAssigneeId)) return null;
  const permitted = await filterUsersWithProjectAccess(
    [parentAssigneeId],
    projectId,
  );
  return permitted.has(parentAssigneeId) ? parentAssigneeId : null;
}
