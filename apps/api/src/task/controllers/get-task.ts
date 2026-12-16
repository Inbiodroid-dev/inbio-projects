import { boundedTaskRead } from "../bounded-read";
import { alias } from "drizzle-orm/pg-core";
import { boardDescription, descriptionDeferred } from "../description-pages";
import { emptySubtaskCounts, getSubtaskCounts } from "../get-subtask-counts";
import { getTaskCollaborators } from "../get-task-collaborators";
import { getTaskHierarchy } from "../get-task-hierarchy";
import { and, eq, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  taskTable,
  userTable,
  projectTable,
  taskRelationTable,
} from "../../database/schema";

async function getTask(taskId: string, board = false, userId?: string) {
  const task = await db
    .select({
      id: taskTable.id,
      title: taskTable.title,
      number: taskTable.number,
      description: board ? boardDescription : taskTable.description,
      ...(board
        ? {
            descriptionDeferred,
          }
        : {}),
      status: taskTable.status,
      columnId: taskTable.columnId,
      priority: taskTable.priority,
      startDate: taskTable.startDate,
      dueDate: taskTable.dueDate,
      position: taskTable.position,
      createdAt: taskTable.createdAt,
      userId: taskTable.userId,
      assigneeName: userTable.name,
      assigneeId: userTable.id,
      projectId: taskTable.projectId,
      isParentTask: taskTable.isParentTask,
      integrationId: taskTable.integrationId,
      recurrenceId: taskTable.recurrenceId,
      pendingSetup: taskTable.pendingSetup,
      workspaceId: sql<string>`(select ${projectTable.workspaceId} from ${projectTable} where ${projectTable.id} = ${taskTable.projectId})`,
    })
    .from(taskTable)
    .leftJoin(userTable, eq(taskTable.userId, userTable.id))
    .where(eq(taskTable.id, taskId))
    .limit(1);

  if (!task.length || !task[0]) {
    throw new HTTPException(404, {
      message: "Task not found",
    });
  }

  const { workspaceId, ...taskRow } = task[0];
  const collaborators =
    (await getTaskCollaborators(db, [taskId])).get(taskId) ?? [];
  const baseResult = { ...taskRow, collaborators };
  if (!workspaceId) return baseResult;

  // Without a caller there is no way to filter by project access, so the
  // hierarchy is only included for authenticated reads.
  const result = userId
    ? {
        ...baseResult,
        ...(await getTaskHierarchy(taskId, workspaceId, userId)),
      }
    : baseResult;

  if (!board) {
    const counts = await boundedTaskRead((tx) =>
      getSubtaskCounts(tx, [taskId], workspaceId, false, userId),
    );
    return {
      ...result,
      subtaskCounts: counts.get(taskId) ?? emptySubtaskCounts(),
    };
  }

  const parent = alias(taskTable, "parent");
  const parents = await db
    .selectDistinct({ id: parent.id })
    .from(taskRelationTable)
    .innerJoin(parent, eq(taskRelationTable.sourceTaskId, parent.id))
    .where(
      and(
        eq(taskRelationTable.targetTaskId, taskId),
        eq(taskRelationTable.relationType, "subtask"),
        eq(parent.projectId, result.projectId),
      ),
    );
  const counts = await boundedTaskRead((tx) =>
    getSubtaskCounts(
      tx,
      [taskId, ...parents.map((task) => task.id)],
      workspaceId,
      false,
      userId,
    ),
  );
  return {
    ...result,
    subtaskCounts: counts.get(taskId) ?? emptySubtaskCounts(),
    parentSubtaskCounts: parents.map(({ id }) => ({
      taskId: id,
      ...(counts.get(id) ?? emptySubtaskCounts()),
    })),
  };
}

export default getTask;
