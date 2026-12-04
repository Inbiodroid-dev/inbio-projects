import { and, eq } from "drizzle-orm";
import db from "../database";
import {
  accountTable,
  projectTable,
  workspaceUserTable,
} from "../database/schema";
import { getProjectLeadId } from "./get-project-lead-id";

/**
 * The issue author owns the task when their linked GitHub account belongs to a
 * member of the project's workspace; otherwise it falls back to the lead.
 */
export async function resolveGithubIssueAssigneeId(
  projectId: string,
  githubUserId: number | string | null | undefined,
  database: Pick<typeof db, "select"> = db,
): Promise<string | null> {
  if (githubUserId !== null && githubUserId !== undefined) {
    const [member] = await database
      .select({ userId: accountTable.userId })
      .from(accountTable)
      .innerJoin(projectTable, eq(projectTable.id, projectId))
      .innerJoin(
        workspaceUserTable,
        and(
          eq(workspaceUserTable.userId, accountTable.userId),
          eq(workspaceUserTable.workspaceId, projectTable.workspaceId),
        ),
      )
      .where(
        and(
          eq(accountTable.providerId, "github"),
          eq(accountTable.accountId, String(githubUserId)),
        ),
      )
      .limit(1);
    if (member) return member.userId;
  }
  return getProjectLeadId(projectId, database);
}
