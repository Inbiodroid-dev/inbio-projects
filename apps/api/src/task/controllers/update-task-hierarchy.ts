import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { taskRelationTable, taskTable } from "../../database/schema";
import { publishEvent } from "../../events";

async function hasSubtaskRelation(
  tx: Pick<typeof db, "select">,
  column: "sourceTaskId" | "targetTaskId",
  taskId: string,
) {
  const rows = await tx
    .select({ id: taskRelationTable.id })
    .from(taskRelationTable)
    .where(
      and(
        eq(taskRelationTable.relationType, "subtask"),
        eq(taskRelationTable[column], taskId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Marks a task as a parent task, or clears the mark. Subtasks are linked only
 * through task creation or relations, never by updating a task.
 */
async function updateTaskHierarchy({
  id,
  isParentTask,
  currentUserId,
}: {
  id: string;
  isParentTask: boolean;
  currentUserId: string;
}) {
  const result = await db.transaction(async (tx) => {
    const [task] = await tx
      .select({
        id: taskTable.id,
        projectId: taskTable.projectId,
        isParentTask: taskTable.isParentTask,
      })
      .from(taskTable)
      .where(eq(taskTable.id, id))
      .for("update");
    if (!task) throw new HTTPException(404, { message: "Task not found" });

    if (isParentTask && (await hasSubtaskRelation(tx, "targetTaskId", id))) {
      throw new HTTPException(400, {
        message: "A subtask cannot be a parent task",
      });
    }
    if (!isParentTask && (await hasSubtaskRelation(tx, "sourceTaskId", id))) {
      throw new HTTPException(400, {
        message: "A task with subtasks must stay a parent task",
      });
    }

    if (!isParentTask && !(await hasSubtaskRelation(tx, "targetTaskId", id))) {
      throw new HTTPException(400, {
        message: "A task must be a parent task or a subtask",
      });
    }

    const [updated] = await tx
      .update(taskTable)
      .set({ isParentTask })
      .where(eq(taskTable.id, id))
      .returning();
    if (!updated) {
      throw new HTTPException(500, { message: "Failed to update task" });
    }
    return { task: updated, changed: task.isParentTask !== isParentTask };
  });

  if (result.changed) {
    await publishEvent("task.updated", {
      taskId: result.task.id,
      projectId: result.task.projectId,
      userId: currentUserId,
    });
  }

  return result.task;
}

export default updateTaskHierarchy;
