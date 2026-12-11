import { eq } from "drizzle-orm";
import db from "../../database";
import { labelTable } from "../../database/schema";
import { splitByScope } from "./split-by-scope";

async function getLabelsByTaskId(taskId: string) {
  const labels = await db
    .select()
    .from(labelTable)
    .where(eq(labelTable.taskId, taskId));
  return splitByScope(labels);
}

export default getLabelsByTaskId;
