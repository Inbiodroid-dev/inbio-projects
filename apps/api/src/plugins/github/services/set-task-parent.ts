import { and, eq, inArray } from "drizzle-orm";
import db from "../../../database";
import { taskRelationTable, taskTable } from "../../../database/schema";
import { publishEvent } from "../../../events";
import { assertSubtaskLink } from "../../../task-relation/assert-subtask-link";

async function refresh(projectId: string, userId: string | null) {
  await publishEvent("task-relation.refresh", {
    projectId,
    userId: userId ?? "",
  });
  await publishEvent("project.updated", { projectId });
}

/**
 * GitHub is the source of truth for the issue hierarchy: the task becomes a
 * subtask of the parent, replacing any previous parent. The `isParentTask`
 * flag set on import is cleared, because assertSubtaskLink refuses to demote a
 * task created as a parent. It throws, rolling everything back, when the task
 * already has subtasks of its own or the parent is itself a subtask.
 */
export async function attachSubtask(
  parentTaskId: string,
  childTaskId: string,
): Promise<boolean> {
  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: taskTable.id,
        projectId: taskTable.projectId,
        userId: taskTable.userId,
      })
      .from(taskTable)
      .where(inArray(taskTable.id, [parentTaskId, childTaskId]))
      .orderBy(taskTable.id)
      .for("update");
    const parent = rows.find((row) => row.id === parentTaskId);
    const child = rows.find((row) => row.id === childTaskId);
    if (!parent || !child || parent.projectId !== child.projectId) return null;

    const [current] = await tx
      .select({
        id: taskRelationTable.id,
        sourceTaskId: taskRelationTable.sourceTaskId,
      })
      .from(taskRelationTable)
      .where(
        and(
          eq(taskRelationTable.relationType, "subtask"),
          eq(taskRelationTable.targetTaskId, childTaskId),
        ),
      );
    if (current?.sourceTaskId === parentTaskId) return null;
    if (current)
      await tx
        .delete(taskRelationTable)
        .where(eq(taskRelationTable.id, current.id));

    await assertSubtaskLink(tx, {
      parentTaskId,
      childTaskId,
      childIsParentTask: false,
    });
    // A subtask always has its parent's assignee.
    await tx
      .update(taskTable)
      .set({
        isParentTask: false,
        ...(parent.userId ? { userId: parent.userId } : {}),
      })
      .where(eq(taskTable.id, childTaskId));
    await tx.insert(taskRelationTable).values({
      sourceTaskId: parentTaskId,
      targetTaskId: childTaskId,
      relationType: "subtask",
    });
    return parent;
  });
  if (!result) return false;
  await refresh(result.projectId, result.userId);
  return true;
}

/** The issue lost its parent on GitHub, so the task is top level again. */
export async function detachSubtask(childTaskId: string): Promise<boolean> {
  const result = await db.transaction(async (tx) => {
    const deleted = await tx
      .delete(taskRelationTable)
      .where(
        and(
          eq(taskRelationTable.relationType, "subtask"),
          eq(taskRelationTable.targetTaskId, childTaskId),
        ),
      )
      .returning({ id: taskRelationTable.id });
    if (!deleted.length) return null;
    const [task] = await tx
      .update(taskTable)
      .set({ isParentTask: true })
      .where(eq(taskTable.id, childTaskId))
      .returning({ projectId: taskTable.projectId, userId: taskTable.userId });
    return task ?? null;
  });
  if (!result) return false;
  await refresh(result.projectId, result.userId);
  return true;
}
