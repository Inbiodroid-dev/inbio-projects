import { and, eq } from "drizzle-orm";
import db from "../database";
import { columnTable, workflowRuleTable } from "../database/schema";

type Database = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * The column slug a project's saved rule assigns to an integration event, or
 * null when the project has no rule for it. No rule means the event does not
 * move tasks: there is no hidden default.
 */
export async function resolveWorkflowStatus(
  projectId: string,
  integrationType: string,
  eventType: string,
  database: Database = db,
): Promise<string | null> {
  const [rule] = await database
    .select({ slug: columnTable.slug })
    .from(workflowRuleTable)
    .innerJoin(columnTable, eq(columnTable.id, workflowRuleTable.columnId))
    .where(
      and(
        eq(workflowRuleTable.projectId, projectId),
        eq(workflowRuleTable.integrationType, integrationType),
        eq(workflowRuleTable.eventType, eventType),
        eq(columnTable.projectId, projectId),
      ),
    )
    .limit(1);
  return rule?.slug ?? null;
}
