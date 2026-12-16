import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { taskRecurrenceTable } from "../../database/schema";

/** Tasks already generated stay; they just stop being linked to the rule. */
async function deleteRecurrence(id: string) {
  const [deleted] = await db
    .delete(taskRecurrenceTable)
    .where(eq(taskRecurrenceTable.id, id))
    .returning();
  if (!deleted)
    throw new HTTPException(404, { message: "Recurrence not found" });
  return deleted;
}

export default deleteRecurrence;
