import { and, asc, eq } from "drizzle-orm";
import db from "../database";
import { projectTable, taskRelationTable, taskTable } from "../database/schema";
import { projectAccessCondition } from "../project-access/project-access-condition";

const MAX_SUBTASKS = 200;

export type TaskRef = {
  id: string;
  title: string;
  number: number | null;
  projectId: string;
  status: string;
};

const refColumns = {
  id: taskTable.id,
  title: taskTable.title,
  number: taskTable.number,
  projectId: taskTable.projectId,
  status: taskTable.status,
};

/**
 * The task's parent and direct subtasks. Only tasks in the same workspace and in
 * projects the caller can open are returned, so the lists never reveal hidden work.
 */
export async function getTaskHierarchy(
  taskId: string,
  workspaceId: string,
  userId: string,
): Promise<{ parentTask: TaskRef | null; subtasks: TaskRef[] }> {
  const visible = (projectId: typeof taskTable.projectId) =>
    and(
      eq(projectTable.workspaceId, workspaceId),
      projectAccessCondition(userId, projectId),
    );

  const [parentRows, subtasks] = await Promise.all([
    db
      .select(refColumns)
      .from(taskRelationTable)
      .innerJoin(taskTable, eq(taskRelationTable.sourceTaskId, taskTable.id))
      .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
      .where(
        and(
          eq(taskRelationTable.relationType, "subtask"),
          eq(taskRelationTable.targetTaskId, taskId),
          visible(taskTable.projectId),
        ),
      )
      .limit(1),
    db
      .select(refColumns)
      .from(taskRelationTable)
      .innerJoin(taskTable, eq(taskRelationTable.targetTaskId, taskTable.id))
      .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
      .where(
        and(
          eq(taskRelationTable.relationType, "subtask"),
          eq(taskRelationTable.sourceTaskId, taskId),
          visible(taskTable.projectId),
        ),
      )
      .orderBy(asc(taskTable.number))
      .limit(MAX_SUBTASKS),
  ]);

  return { parentTask: parentRows[0] ?? null, subtasks };
}
