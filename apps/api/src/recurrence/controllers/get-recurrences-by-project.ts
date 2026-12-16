import { asc, eq } from "drizzle-orm";
import db from "../../database";
import { taskRecurrenceTable } from "../../database/schema";

async function getRecurrencesByProject(projectId: string) {
  return db
    .select()
    .from(taskRecurrenceTable)
    .where(eq(taskRecurrenceTable.projectId, projectId))
    .orderBy(asc(taskRecurrenceTable.nextRunAt));
}

export default getRecurrencesByProject;
