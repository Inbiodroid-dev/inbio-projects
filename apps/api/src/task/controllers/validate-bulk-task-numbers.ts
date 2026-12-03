import { and, between, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type db from "../../database";
import { taskTable } from "../../database/schema";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const MAX_TASK_NUMBER = 2_147_483_647;

/** The project row must remain locked until the caller finishes its transaction. */
export async function validateBulkTaskNumbers(
  tx: Transaction,
  projectId: string,
  lastTaskNumber: number,
  count: number,
) {
  const first = lastTaskNumber + 1;
  const last = lastTaskNumber + count;
  if (first < 1 || last > MAX_TASK_NUMBER) {
    throw new HTTPException(409, {
      message: "Project has reached its task number capacity",
    });
  }
  const existing = await tx
    .select({ id: taskTable.id })
    .from(taskTable)
    .where(
      and(
        eq(taskTable.projectId, projectId),
        between(taskTable.number, first, last),
      ),
    )
    .limit(1);
  if (existing.length) {
    throw new HTTPException(409, {
      message: "Project task number counter conflicts with existing tasks",
    });
  }
}
