import { and, count, eq, max, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type db from "../../database";
import { taskTable } from "../../database/schema";
import { MAX_TASK_POSITION } from "./next-task-position";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type BulkPositionTask = { status: string; columnId: string | null };
type Group = { status: string; columnId: string | null; indexes: number[] };

/** Groups by the same column-or-status scope used by nextTaskPosition. */
export function groupBulkPositionTasks(
  tasks: readonly BulkPositionTask[],
): Group[] {
  const columns = new Map<string, Group>();
  const statuses = new Map<string, Group>();
  const groups: Group[] = [];
  tasks.forEach((task, index) => {
    const map = task.columnId ? columns : statuses;
    const key = task.columnId || task.status;
    let group = map.get(key);
    if (!group) {
      group = { status: task.status, columnId: task.columnId, indexes: [] };
      map.set(key, group);
      groups.push(group);
    }
    group.indexes.push(index);
  });
  return groups;
}

/**
 * Plans positions in input order. The caller must already hold the project row
 * lock and insert the tasks before releasing it; positions are not persisted here.
 * Dry runs check capacity without repairing positions. Execution repairs within
 * the caller’s transaction when necessary.
 */
export async function reserveBulkTaskPositions(
  tx: Transaction,
  projectId: string,
  tasks: readonly BulkPositionTask[],
  options: { dryRun: boolean } = { dryRun: false },
): Promise<number[]> {
  const positions = new Array<number>(tasks.length);
  for (const group of groupBulkPositionTasks(tasks)) {
    const scope = and(
      eq(taskTable.projectId, projectId),
      group.columnId
        ? eq(taskTable.columnId, group.columnId)
        : eq(taskTable.status, group.status),
    );
    const [range] = await tx
      .select({ maximum: max(taskTable.position), total: count() })
      .from(taskTable)
      .where(scope);
    let maximum = Math.max(0, range?.maximum ?? 0);
    if (maximum + group.indexes.length > MAX_TASK_POSITION) {
      const total = range?.total ?? 0;
      if (total + group.indexes.length > MAX_TASK_POSITION) {
        throw new HTTPException(409, {
          message: "Task column has reached its capacity",
        });
      }
      // Match the single-task repair ordering, including legacy null positions.
      if (!options.dryRun)
        await tx.execute(sql`
        WITH ranked AS (
          SELECT ${taskTable.id} AS id,
            row_number() OVER (ORDER BY ${taskTable.position}, ${taskTable.createdAt}, ${taskTable.id}) AS position
          FROM ${taskTable}
          WHERE ${scope}
        )
        UPDATE ${taskTable} SET position = ranked.position::integer
        FROM ranked WHERE ${taskTable.id} = ranked.id
      `);
      maximum = total;
    }
    group.indexes.forEach((index, offset) => {
      positions[index] = maximum + offset + 1;
    });
  }
  return positions;
}
