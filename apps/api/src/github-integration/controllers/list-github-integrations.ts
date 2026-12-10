import { and, asc, eq } from "drizzle-orm";
import db from "../../database";
import { integrationTable } from "../../database/schema";
import { describeGithubIntegration } from "./describe-github-integration";

/** Every repository connected to the project, oldest first. */
async function listGithubIntegrations(projectId: string) {
  const integrations = await db.query.integrationTable.findMany({
    where: and(
      eq(integrationTable.projectId, projectId),
      eq(integrationTable.type, "github"),
    ),
    orderBy: [asc(integrationTable.createdAt), asc(integrationTable.id)],
  });
  return Promise.all(integrations.map(describeGithubIntegration));
}

export default listGithubIntegrations;
