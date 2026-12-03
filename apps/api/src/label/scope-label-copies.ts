import { and, inArray, isNull } from "drizzle-orm";
import type db from "../database";
import { labelTable, taskTable } from "../database/schema";
import { labelNameKey } from "./name";

type CopyRow = {
  name: string;
  color: string;
  taskId: string;
  workspaceId: string;
};

/**
 * Integrations add labels to tasks by name. When the task's project owns a
 * label with that name, the copy belongs to the project label, so renames and
 * scope grouping stay consistent. Any other name stays a workspace copy.
 */
export async function scopeLabelCopies<T extends CopyRow>(
  database: Pick<typeof db, "select">,
  rows: T[],
): Promise<(T & { projectId: string | null })[]> {
  if (rows.length === 0) return [];
  const tasks = await database
    .select({ id: taskTable.id, projectId: taskTable.projectId })
    .from(taskTable)
    .where(inArray(taskTable.id, [...new Set(rows.map((row) => row.taskId))]));
  const projectByTask = new Map(tasks.map((task) => [task.id, task.projectId]));
  const projectIds = [...new Set(tasks.map((task) => task.projectId))];
  const catalog =
    projectIds.length > 0
      ? await database
          .select()
          .from(labelTable)
          .where(
            and(
              isNull(labelTable.taskId),
              inArray(labelTable.projectId, projectIds),
            ),
          )
      : [];
  const byKey = new Map(
    catalog.map((label) => [
      `${label.projectId}:${labelNameKey(label.name)}`,
      label,
    ]),
  );
  return rows.map((row) => {
    const projectId = projectByTask.get(row.taskId);
    const own = projectId
      ? byKey.get(`${projectId}:${labelNameKey(row.name)}`)
      : undefined;
    return own
      ? { ...row, name: own.name, color: own.color, projectId: own.projectId }
      : { ...row, projectId: null };
  });
}
