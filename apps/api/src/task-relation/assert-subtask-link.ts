import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type db from "../database";
import { taskRelationTable } from "../database/schema";

type Tx = Pick<typeof db, "select">;

async function hasSubtaskRelation(
  tx: Tx,
  column: "sourceTaskId" | "targetTaskId",
  taskId: string,
  ignoreRelationId?: string,
) {
  const rows = await tx
    .select({ id: taskRelationTable.id })
    .from(taskRelationTable)
    .where(
      and(
        eq(taskRelationTable.relationType, "subtask"),
        eq(taskRelationTable[column], taskId),
      ),
    );
  return rows.some((row) => row.id !== ignoreRelationId);
}

/**
 * Enforces the one-level, one-parent hierarchy before a subtask relation is
 * written. Callers must hold row locks on both tasks so the checks stay valid
 * until the relation is inserted. `replacing` is the relation about to be
 * swapped out when a subtask changes parent.
 */
export async function assertSubtaskLink(
  tx: Tx,
  {
    parentTaskId,
    childTaskId,
    childIsParentTask,
    replacing,
  }: {
    parentTaskId: string;
    childTaskId: string;
    childIsParentTask: boolean;
    replacing?: string;
  },
) {
  if (childIsParentTask) {
    throw new HTTPException(400, {
      message:
        "Cannot make a task created as a parent task into a subtask of another task",
    });
  }

  if (await hasSubtaskRelation(tx, "targetTaskId", childTaskId, replacing)) {
    throw new HTTPException(400, {
      message: "A subtask can only have one parent",
    });
  }

  if (await hasSubtaskRelation(tx, "targetTaskId", parentTaskId)) {
    throw new HTTPException(400, {
      message: "Cannot make a subtask the parent of another task",
    });
  }

  if (await hasSubtaskRelation(tx, "sourceTaskId", childTaskId)) {
    throw new HTTPException(400, {
      message: "Cannot make a task with subtasks into a subtask",
    });
  }
}
