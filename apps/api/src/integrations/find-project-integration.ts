import { and, asc, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../database";
import { integrationTable } from "../database/schema";
import type { IntegrationDatabase } from "../plugins/github/services/integration-task-scope";

/**
 * The project's integration of a type. Without an ID it resolves only when the
 * choice is unambiguous: GitHub projects may bind several repositories, and
 * acting on an arbitrary one would change or remove the wrong repository.
 */
export async function findProjectIntegration(
  projectId: string,
  type: string,
  integrationId?: string,
  database: IntegrationDatabase = db,
) {
  const rows = await database.query.integrationTable.findMany({
    where: and(
      eq(integrationTable.projectId, projectId),
      eq(integrationTable.type, type),
      ...(integrationId ? [eq(integrationTable.id, integrationId)] : []),
    ),
    orderBy: [asc(integrationTable.createdAt), asc(integrationTable.id)],
    limit: 2,
  });
  if (rows.length > 1)
    throw new HTTPException(409, {
      message: "Several repositories are connected; pass integrationId",
    });
  return rows[0] ?? null;
}
