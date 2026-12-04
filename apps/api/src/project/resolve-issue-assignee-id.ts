import { eq } from "drizzle-orm";
import db from "../database";
import { integrationTable, projectTable } from "../database/schema";
import { filterUsersWithProjectAccess } from "../project-access/filter-users-with-project-access";
import { filterAssignableUsers } from "../utils/assert-assignable-user";
import { getProjectLeadId } from "./get-project-lead-id";

type Database = Pick<typeof db, "select">;

/** Whether the user can own tasks of this project: a member with access to it. */
export async function canOwnProjectTasks(
  userId: string,
  projectId: string,
  database: Database = db,
): Promise<boolean> {
  const [project] = await database
    .select({ workspaceId: projectTable.workspaceId })
    .from(projectTable)
    .where(eq(projectTable.id, projectId))
    .limit(1);
  if (!project) return false;
  const assignable = await filterAssignableUsers(
    [userId],
    project.workspaceId,
    database,
  );
  if (!assignable.has(userId)) return false;
  return (
    await filterUsersWithProjectAccess([userId], projectId, database)
  ).has(userId);
}

/**
 * Who owns a task created from an issue: the integration's default assignee
 * while they can still own tasks of the project, otherwise the project lead.
 */
export async function resolveIssueAssigneeId(
  projectId: string,
  integrationId: string,
  database: Database = db,
): Promise<string | null> {
  const [integration] = await database
    .select({ config: integrationTable.config })
    .from(integrationTable)
    .where(eq(integrationTable.id, integrationId))
    .limit(1);
  let preferred: unknown;
  try {
    preferred = (
      JSON.parse(integration?.config ?? "{}") as Record<string, unknown>
    ).defaultAssigneeId;
  } catch {
    preferred = undefined;
  }
  if (
    typeof preferred === "string" &&
    (await canOwnProjectTasks(preferred, projectId, database))
  )
    return preferred;
  return getProjectLeadId(projectId, database);
}
