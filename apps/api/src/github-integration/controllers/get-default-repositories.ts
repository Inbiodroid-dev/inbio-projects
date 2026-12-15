import { and, eq } from "drizzle-orm";
import db from "../../database";
import { integrationTable } from "../../database/schema";

/**
 * The repository a new task starts in: none for a task, and for a subtask the
 * project's repository only when it has exactly one. The web form preselects
 * this and the API clients can read it, so the rule lives in one place.
 */
export function defaultRepositories(repositoryIds: string[]) {
  return {
    task: null,
    subtask: repositoryIds.length === 1 ? repositoryIds[0]! : null,
  };
}

async function getDefaultRepositories(projectId: string) {
  const repositories = await db
    .select({ id: integrationTable.id })
    .from(integrationTable)
    .where(
      and(
        eq(integrationTable.projectId, projectId),
        eq(integrationTable.type, "github"),
      ),
    );
  return defaultRepositories(repositories.map(({ id }) => id));
}

export default getDefaultRepositories;
