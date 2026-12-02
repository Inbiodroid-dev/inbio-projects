import { and, eq, sql } from "drizzle-orm";
import { schema } from "../database";
import type { DbOrTx } from "./db-or-tx";
import { projectAccessCondition } from "./project-access-condition";

/**
 * A project always has a lead, so when its lead loses access to it the lead
 * passes to the workspace owner (or, failing that, to whoever made the change).
 */
export async function reassignInaccessibleProjectLeads(
  database: DbOrTx,
  change: { workspaceId: string; userId: string; actorId: string },
): Promise<{ id: string; name: string; newLeadId: string }[]> {
  const [owner] = await database
    .select({ userId: schema.workspaceUserTable.userId })
    .from(schema.workspaceUserTable)
    .where(
      and(
        eq(schema.workspaceUserTable.workspaceId, change.workspaceId),
        sql`'owner' = ANY(string_to_array(replace(${schema.workspaceUserTable.role}, ' ', ''), ','))`,
      ),
    )
    .orderBy(schema.workspaceUserTable.joinedAt, schema.workspaceUserTable.id)
    .limit(1);
  const newLeadId =
    owner && owner.userId !== change.userId ? owner.userId : change.actorId;

  const reassigned = await database
    .update(schema.projectTable)
    .set({ leadId: newLeadId })
    .where(
      and(
        eq(schema.projectTable.workspaceId, change.workspaceId),
        eq(schema.projectTable.leadId, change.userId),
        sql`not ${projectAccessCondition(change.userId, schema.projectTable.id)}`,
      ),
    )
    .returning({
      id: schema.projectTable.id,
      name: schema.projectTable.name,
    });

  return reassigned.map((project) => ({ ...project, newLeadId }));
}
