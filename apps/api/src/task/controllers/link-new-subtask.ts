import { and, eq, inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  projectTable,
  taskRelationTable,
  taskTable,
} from "../../database/schema";
import { assertProjectAccess } from "../../project-access/assert-project-access";
import { assertSubtaskLink } from "../../task-relation/assert-subtask-link";

export type ParentTaskRef = {
  id: string;
  projectId: string;
  userId: string | null;
  integrationId: string | null;
};

/**
 * Resolves the parent a new subtask will hang from. The parent must live in the
 * same workspace as the new task and be visible to the caller.
 */
export async function resolveParentTask(
  parentTaskId: string,
  workspaceId: string,
  userId: string,
): Promise<ParentTaskRef> {
  const [parent] = await db
    .select({
      id: taskTable.id,
      projectId: taskTable.projectId,
      userId: taskTable.userId,
      integrationId: taskTable.integrationId,
    })
    .from(taskTable)
    .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
    .where(
      and(
        eq(taskTable.id, parentTaskId),
        eq(projectTable.workspaceId, workspaceId),
      ),
    )
    .limit(1);
  if (!parent) {
    throw new HTTPException(404, { message: "Parent task not found" });
  }
  await assertProjectAccess(userId, parent.projectId);
  return parent;
}

/** Links a task created in this transaction under its parent. */
export async function linkNewSubtask(
  tx: Pick<typeof db, "select" | "insert">,
  parent: ParentTaskRef,
  childTaskId: string,
) {
  // Lock both rows (ordered by id) so a concurrent relation write cannot
  // invalidate the hierarchy checks below.
  await tx
    .select({ id: taskTable.id })
    .from(taskTable)
    .where(inArray(taskTable.id, [parent.id, childTaskId]))
    .orderBy(taskTable.id)
    .for("update");
  await assertSubtaskLink(tx, {
    parentTaskId: parent.id,
    childTaskId,
    childIsParentTask: false,
  });
  const [relation] = await tx
    .insert(taskRelationTable)
    .values({
      sourceTaskId: parent.id,
      targetTaskId: childTaskId,
      relationType: "subtask",
    })
    .returning();
  if (!relation) {
    throw new HTTPException(500, { message: "Failed to create subtask" });
  }
  return relation;
}
