import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { externalLinkTable, integrationTable } from "../../database/schema";
import { findProjectIntegration } from "../../integrations/find-project-integration";
import { readSyncRules } from "../../plugins/sync/rules";
import type { IntegrationDatabase } from "../../plugins/github/services/integration-task-scope";

/** Picks the integration by ID, or by the integration a link belongs to. */
export type SyncIntegrationTarget = { integrationId?: string; linkId?: string };

export async function getSyncIntegration(
  projectId: string,
  provider: string,
  database: IntegrationDatabase = db,
  target: SyncIntegrationTarget = {},
) {
  let { integrationId } = target;
  if (target.linkId) {
    const link = await database.query.externalLinkTable.findFirst({
      where: eq(externalLinkTable.id, target.linkId),
      columns: { integrationId: true },
    });
    if (!link?.integrationId)
      throw new HTTPException(404, { message: "Linked task not found" });
    integrationId = link.integrationId;
  }
  const found = await findProjectIntegration(
    projectId,
    provider,
    integrationId,
    database,
  );
  const integration =
    found &&
    (await database.query.integrationTable.findFirst({
      where: eq(integrationTable.id, found.id),
      with: { project: true },
    }));
  if (!integration)
    throw new HTTPException(404, { message: "Integration not found" });
  if (!readSyncRules(integration.config))
    throw new HTTPException(409, {
      message: "Invalid sync rules; repair the integration configuration",
    });
  return integration;
}
