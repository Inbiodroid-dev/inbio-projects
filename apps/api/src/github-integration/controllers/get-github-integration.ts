import { and, asc, eq } from "drizzle-orm";
import db from "../../database";
import { integrationTable } from "../../database/schema";
import { describeGithubIntegration } from "./describe-github-integration";

/**
 * One GitHub integration of the project. Without an ID this is the first
 * repository connected, so clients built for a single repository keep working.
 */
async function getGithubIntegration(projectId: string, integrationId?: string) {
  const integration = await db.query.integrationTable.findFirst({
    where: and(
      eq(integrationTable.projectId, projectId),
      eq(integrationTable.type, "github"),
      ...(integrationId ? [eq(integrationTable.id, integrationId)] : []),
    ),
    orderBy: [asc(integrationTable.createdAt), asc(integrationTable.id)],
  });

  return integration ? describeGithubIntegration(integration) : null;
}

export default getGithubIntegration;
