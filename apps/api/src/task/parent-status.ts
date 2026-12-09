import { and, eq, inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { taskRelationTable } from "../database/schema";
import type { DbOrTx } from "../project-access/db-or-tx";

export const PARENT_STATUS_DERIVED =
  "A parent task's status comes from its subtasks: change the subtasks instead";

/** Rejects a manual status change for any task that has subtasks. */
export async function assertNoSubtasksForStatus(
  database: DbOrTx,
  taskIds: string[],
) {
  if (taskIds.length === 0) return;
  const [parent] = await database
    .select({ id: taskRelationTable.sourceTaskId })
    .from(taskRelationTable)
    .where(
      and(
        eq(taskRelationTable.relationType, "subtask"),
        inArray(taskRelationTable.sourceTaskId, taskIds),
      ),
    )
    .limit(1);
  if (parent) throw new HTTPException(409, { message: PARENT_STATUS_DERIVED });
}
