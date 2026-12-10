import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { integrationTable } from "../../database/schema";
import { findProjectIntegration } from "../../integrations/find-project-integration";

/** Disconnect one repository; the project's other repositories stay connected. */
async function deleteGithubIntegration(
  projectId: string,
  integrationId?: string,
) {
  const existingIntegration = await findProjectIntegration(
    projectId,
    "github",
    integrationId,
  );

  if (!existingIntegration) {
    throw new HTTPException(404, { message: "GitHub integration not found" });
  }

  await db
    .delete(integrationTable)
    .where(eq(integrationTable.id, existingIntegration.id));

  return { success: true, message: "GitHub integration deleted" };
}

export default deleteGithubIntegration;
