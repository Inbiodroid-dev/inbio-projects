import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../database";
import { integrationTable } from "../database/schema";
import type { IntegrationDatabase } from "../plugins/github/services/integration-task-scope";

/** The project's GitHub integration with this ID, if it has one. */
export async function findProjectRepository(
  projectId: string,
  integrationId: string,
  database: IntegrationDatabase = db,
) {
  const integration = await database.query.integrationTable.findFirst({
    where: and(
      eq(integrationTable.id, integrationId),
      eq(integrationTable.projectId, projectId),
      eq(integrationTable.type, "github"),
    ),
    columns: { id: true },
  });
  return integration?.id ?? null;
}

/**
 * The GitHub repository a new task's issue goes to. An explicit value wins
 * (null keeps the task out of GitHub); a subtask inherits its parent's; and
 * otherwise a project with a single repository uses it, as before several
 * repositories could be connected.
 */
export async function resolveTaskRepository(
  projectId: string,
  requested: string | null | undefined,
  inherited?: { projectId: string; integrationId: string | null },
  database: IntegrationDatabase = db,
) {
  if (requested === null) return null;
  if (requested !== undefined) {
    const repository = await findProjectRepository(
      projectId,
      requested,
      database,
    );
    if (!repository)
      throw new HTTPException(400, {
        message:
          "integrationId must be a GitHub repository connected to this project",
      });
    return repository;
  }
  if (inherited?.projectId === projectId) return inherited.integrationId;
  const repositories = await database.query.integrationTable.findMany({
    where: and(
      eq(integrationTable.projectId, projectId),
      eq(integrationTable.type, "github"),
    ),
    columns: { id: true },
    limit: 2,
  });
  return repositories.length === 1 ? repositories[0]!.id : null;
}
