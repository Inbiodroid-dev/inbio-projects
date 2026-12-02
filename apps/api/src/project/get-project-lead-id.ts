import { eq } from "drizzle-orm";
import db from "../database";
import { projectTable } from "../database/schema";

/**
 * The lead is who tasks fall back to when nobody chose an assignee, such as an
 * issue opened on GitHub. Null only for projects that never had a lead.
 */
export async function getProjectLeadId(
  projectId: string,
  database: Pick<typeof db, "select"> = db,
): Promise<string | null> {
  const [project] = await database
    .select({ leadId: projectTable.leadId })
    .from(projectTable)
    .where(eq(projectTable.id, projectId))
    .limit(1);
  return project?.leadId ?? null;
}
