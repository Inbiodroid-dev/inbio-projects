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

type DeleteTaskOptions = {
  /** Also delete the task's direct subtasks. */
  deleteSubtasks?: boolean;
  workspaceId?: string;
};

async function findSubtasks(
  taskId: string,
  workspaceId: string | undefined,
  currentUserId: string,
) {
  if (!workspaceId) return [];
  const subtasks = await db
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
  await assertProjectAccess(
    currentUserId,
    subtasks.map((subtask) => subtask.projectId),
  );
  return subtasks;
}

async function deleteTask(
  taskId: string,
  currentUserId: string,
  { deleteSubtasks = false, workspaceId }: DeleteTaskOptions = {},
) {
  const task = await getTask(taskId);
  const subtasks = deleteSubtasks
    ? await findSubtasks(taskId, workspaceId, currentUserId)
    : [];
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
    if (deleteSubtasks) {
      const current = await tx
        .select({ id: taskRelationTable.targetTaskId })
        .from(taskRelationTable)
        .where(
          and(
            eq(taskRelationTable.relationType, "subtask"),
            eq(taskRelationTable.sourceTaskId, taskId),
          ),
        );
      const known = new Set(ids);
      if (current.some((row) => !known.has(row.id)))
        throw new HTTPException(409, {
          message: "Subtasks changed; retry the operation",
        });
    }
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
