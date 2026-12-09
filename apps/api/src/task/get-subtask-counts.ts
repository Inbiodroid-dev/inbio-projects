import { and, eq, inArray, sql } from "drizzle-orm";
import { projectTable, taskRelationTable, taskTable } from "../database/schema";
import { projectAccessCondition } from "../project-access/project-access-condition";
import type { TaskReadDatabase } from "./bounded-read";
import { taskIsCompleted } from "./task-is-completed";

export type SubtaskCounts = {
  completed: number;
  total: number;
  byStatus: Record<string, number>;
};

export const emptySubtaskCounts = (): SubtaskCounts => ({
  completed: 0,
  total: 0,
  byStatus: {},
});

/** Load direct-child progress for the entire page, independent of board filters. */
export async function getSubtaskCounts(
  db: TaskReadDatabase,
  taskIds: string[],
  workspaceId: string,
  publicOnly: boolean,
  userId?: string,
) {
  if (taskIds.length === 0) {
    return new Map<string, SubtaskCounts>();
  }

  const rows = await db
    .select({
      taskId: taskRelationTable.sourceTaskId,
      total: sql<number>`count(distinct ${taskTable.id})`.mapWith(Number),
      completed:
        sql<number>`count(distinct ${taskTable.id}) filter (where ${taskIsCompleted})`.mapWith(
          Number,
        ),
    })
    .from(taskRelationTable)
    .innerJoin(taskTable, eq(taskRelationTable.targetTaskId, taskTable.id))
    .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
    .where(
      and(
        inArray(taskRelationTable.sourceTaskId, taskIds),
        eq(taskRelationTable.relationType, "subtask"),
        eq(projectTable.workspaceId, workspaceId),
        publicOnly ? eq(projectTable.isPublic, true) : undefined,
        userId ? projectAccessCondition(userId, projectTable.id) : undefined,
      ),
    )
    .groupBy(taskRelationTable.sourceTaskId);

  const statusRows = await db
    .select({
      taskId: taskRelationTable.sourceTaskId,
      status: taskTable.status,
      count: sql<number>`count(distinct ${taskTable.id})`.mapWith(Number),
    })
    .from(taskRelationTable)
    .innerJoin(taskTable, eq(taskRelationTable.targetTaskId, taskTable.id))
    .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
    .where(
      and(
        inArray(taskRelationTable.sourceTaskId, taskIds),
        eq(taskRelationTable.relationType, "subtask"),
        eq(projectTable.workspaceId, workspaceId),
        publicOnly ? eq(projectTable.isPublic, true) : undefined,
        userId ? projectAccessCondition(userId, projectTable.id) : undefined,
      ),
    )
    .groupBy(taskRelationTable.sourceTaskId, taskTable.status);

  const counts = new Map<string, SubtaskCounts>(
    rows.map(({ taskId, completed, total }) => [
      taskId,
      { completed, total, byStatus: {} },
    ]),
  );
  for (const { taskId, status, count } of statusRows) {
    const entry = counts.get(taskId);
    if (entry) entry.byStatus[status] = count;
  }
  return counts;
}
