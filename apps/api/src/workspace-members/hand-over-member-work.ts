import { and, eq, ne, sql } from "drizzle-orm";
import { schema } from "../database";
import type { DbOrTx } from "../project-access/db-or-tx";
import { reassignHeldTasksToLeads } from "../task/reassign-held-tasks-to-leads";

/**
 * When a member leaves a workspace, the projects they lead go to another owner
 * and the tasks they hold go to each project's lead, so nothing is left without
 * someone accountable. A workspace whose only owner is leaving is left as it is
 * (that case is blocked elsewhere).
 */
export async function handOverMemberWork(
  database: DbOrTx,
  { workspaceId, userId }: { workspaceId: string; userId: string },
) {
  const [owner] = await database
    .select({ userId: schema.workspaceUserTable.userId })
    .from(schema.workspaceUserTable)
    .where(
      and(
        eq(schema.workspaceUserTable.workspaceId, workspaceId),
        ne(schema.workspaceUserTable.userId, userId),
        sql`'owner' = ANY(string_to_array(replace(${schema.workspaceUserTable.role}, ' ', ''), ','))`,
      ),
    )
    .orderBy(schema.workspaceUserTable.joinedAt, schema.workspaceUserTable.id)
    .limit(1);
  if (!owner) return;

  await database
    .update(schema.projectTable)
    .set({ leadId: owner.userId })
    .where(
      and(
        eq(schema.projectTable.workspaceId, workspaceId),
        eq(schema.projectTable.leadId, userId),
      ),
    );

  await reassignHeldTasksToLeads(database, {
    userId,
    actorId: null,
    projectScope: eq(schema.projectTable.workspaceId, workspaceId),
  });
}
