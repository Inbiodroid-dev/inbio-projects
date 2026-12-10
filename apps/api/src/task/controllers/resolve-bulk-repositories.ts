import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type db from "../../database";
import { integrationTable } from "../../database/schema";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type BulkTask = {
  clientId: string;
  integrationId?: string | null;
  parent?: { clientId: string } | { taskId: string };
  persistentParent?: { integrationId: string | null };
};

/**
 * Each new task's GitHub repository, by client ID, with the same rules as a
 * single create: explicit, else the parent's, else the project's only one.
 */
export async function resolveBulkRepositories(
  tx: Transaction,
  projectId: string,
  tasks: BulkTask[],
) {
  const connected = new Set(
    (
      await tx
        .select({ id: integrationTable.id })
        .from(integrationTable)
        .where(
          and(
            eq(integrationTable.projectId, projectId),
            eq(integrationTable.type, "github"),
          ),
        )
    ).map((row) => row.id),
  );
  const fallback = connected.size === 1 ? [...connected][0]! : null;
  const byClientId = new Map(tasks.map((task) => [task.clientId, task]));
  const own = (task: BulkTask) => {
    if (task.integrationId === undefined) return undefined;
    if (task.integrationId !== null && !connected.has(task.integrationId))
      throw new HTTPException(400, {
        message: `Task ${task.clientId}: integrationId must be a GitHub repository connected to this project`,
      });
    return task.integrationId;
  };
  const repositories = new Map<string, string | null>();
  for (const task of tasks) {
    const explicit = own(task);
    if (explicit !== undefined) {
      repositories.set(task.clientId, explicit);
      continue;
    }
    if (task.persistentParent) {
      repositories.set(task.clientId, task.persistentParent.integrationId);
      continue;
    }
    // A parent in this batch is never a subtask, so one step up is enough.
    const batchParent =
      task.parent && "clientId" in task.parent
        ? byClientId.get(task.parent.clientId)
        : undefined;
    const inherited = batchParent ? own(batchParent) : undefined;
    repositories.set(
      task.clientId,
      inherited !== undefined ? inherited : fallback,
    );
  }
  return repositories;
}
