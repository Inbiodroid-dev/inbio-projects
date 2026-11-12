import { and, eq, inArray } from "drizzle-orm";
import db, { schema } from "../database";
import { projectAccessCondition } from "../project-access/project-access-condition";

export type BoardParentTask = {
  id: string;
  title: string;
  number: number | null;
  projectId: string;
};

export async function getBoardParentTasks(
  taskIds: string[],
  workspaceId: string,
  userId?: string,
): Promise<Map<string, BoardParentTask>> {
  if (taskIds.length === 0) return new Map();

  const relations = await db
    .select({
      parentTaskId: schema.taskRelationTable.sourceTaskId,
      subtaskId: schema.taskRelationTable.targetTaskId,
    })
    .from(schema.taskRelationTable)
    .where(
      and(
        eq(schema.taskRelationTable.relationType, "subtask"),
        inArray(schema.taskRelationTable.targetTaskId, taskIds),
      ),
    );

  const parentIds = [
    ...new Set(relations.map((relation) => relation.parentTaskId)),
  ];
  if (parentIds.length === 0) return new Map();

  const parents = await db
    .select({
      id: schema.taskTable.id,
      title: schema.taskTable.title,
      number: schema.taskTable.number,
      projectId: schema.taskTable.projectId,
    })
    .from(schema.taskTable)
    .innerJoin(
      schema.projectTable,
      eq(schema.taskTable.projectId, schema.projectTable.id),
    )
    .where(
      and(
        inArray(schema.taskTable.id, parentIds),
        eq(schema.projectTable.workspaceId, workspaceId),
        userId
          ? projectAccessCondition(userId, schema.projectTable.id)
          : undefined,
      ),
    );

  const parentsById = new Map(parents.map((parent) => [parent.id, parent]));
  const parentBySubtask = new Map<string, BoardParentTask>();

  for (const relation of relations) {
    const parent = parentsById.get(relation.parentTaskId);
    if (parent) parentBySubtask.set(relation.subtaskId, parent);
  }

  return parentBySubtask;
}
