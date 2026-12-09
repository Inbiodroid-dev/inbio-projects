import { and, eq, inArray, or } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  assetTable,
  projectTable,
  taskRelationTable,
  taskTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import { assertProjectAccess } from "../../project-access/assert-project-access";
import { queueStorageCleanup } from "../../storage/cleanup-queue";
import getTask from "./get-task";

type Database = Pick<typeof db, "select">;

/** Direct subtasks of a task, limited to the task's own workspace. */
function selectSubtasks(
  database: Database,
  taskId: string,
  workspaceId: string,
) {
  return database
    .select({
      id: taskTable.id,
      title: taskTable.title,
      projectId: taskTable.projectId,
    })
    .from(taskRelationTable)
    .innerJoin(taskTable, eq(taskRelationTable.targetTaskId, taskTable.id))
    .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
    .where(
      and(
        eq(taskRelationTable.relationType, "subtask"),
        eq(taskRelationTable.sourceTaskId, taskId),
        eq(projectTable.workspaceId, workspaceId),
      ),
    );
}

/** Deleting a parent task always deletes its direct subtasks with it. */
async function deleteTask(taskId: string, currentUserId: string) {
  const task = await getTask(taskId);
  const [project] = await db
    .select({ workspaceId: projectTable.workspaceId })
    .from(projectTable)
    .where(eq(projectTable.id, task.projectId));
  if (!project) throw new HTTPException(404, { message: "Task not found" });
  const subtasks = await selectSubtasks(db, taskId, project.workspaceId);
  await assertProjectAccess(
    currentUserId,
    subtasks.map((subtask) => subtask.projectId),
  );
  const ids = [taskId, ...subtasks.map((subtask) => subtask.id)];

  const relations = await db
    .select()
    .from(taskRelationTable)
    .where(
      or(
        inArray(taskRelationTable.sourceTaskId, ids),
        inArray(taskRelationTable.targetTaskId, ids),
      ),
    )
    .execute();

  const deletedTask = await db.transaction(async (tx) => {
    const locked = await tx
      .select({ id: taskTable.id, projectId: taskTable.projectId })
      .from(taskTable)
      .where(inArray(taskTable.id, ids))
      .orderBy(taskTable.id)
      .for("update");
    const lockedTask = locked.find((row) => row.id === taskId);
    if (!lockedTask)
      throw new HTTPException(404, { message: "Task not found" });
    if (lockedTask.projectId !== task.projectId)
      throw new HTTPException(409, {
        message: "Task changed projects; retry the operation",
      });
    if (locked.length !== ids.length)
      throw new HTTPException(409, {
        message: "Subtasks changed; retry the operation",
      });
    const assets = await tx
      .select({ objectKey: assetTable.objectKey })
      .from(assetTable)
      .where(inArray(assetTable.taskId, ids));
    await queueStorageCleanup(
      tx,
      assets.map((asset) => asset.objectKey),
    );
    // The subtask set was read before locking; a subtask added or moved since
    // then must not be left behind or deleted by surprise.
    const current = await selectSubtasks(tx, taskId, project.workspaceId);
    const known = new Set(ids);
    if (current.some((row) => !known.has(row.id)))
      throw new HTTPException(409, {
        message: "Subtasks changed; retry the operation",
      });
    await tx.delete(taskTable).where(inArray(taskTable.id, ids));
    return true;
  });

  if (!deletedTask) {
    throw new HTTPException(404, {
      message: "Task not found",
    });
  }

  for (const subtask of subtasks) {
    await publishEvent("task.deleted", {
      taskId: subtask.id,
      projectId: subtask.projectId,
      userId: currentUserId,
      title: subtask.title,
    });
  }

  await publishEvent("task.deleted", {
    taskId: task.id,
    projectId: task.projectId,
    userId: currentUserId,
    title: task.title,
  });

  for (const relation of relations) {
    await publishEvent("task-relation.deleted", {
      projectId: task.projectId,
      userId: currentUserId,
      taskId: taskId,
      sourceTaskId: relation.sourceTaskId,
      targetTaskId: relation.targetTaskId,
    });
  }

  return task;
}

export default deleteTask;
