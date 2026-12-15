import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type db from "../database";
import { externalLinkTable, integrationTable } from "../database/schema";
import { closeGitHubIssues } from "../plugins/github/services/close-task-issues";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const closeFailed = () =>
  new HTTPException(502, {
    message:
      "The GitHub issue could not be closed, so the repository was not changed",
  });

/**
 * Take a task out of the repository it is in: close its issue there and drop
 * its issue, branch and pull request links. The task row must already be
 * locked. Closing happens before commit, so a GitHub failure rolls the
 * detachment back, and the locked task keeps the resulting webhook waiting
 * until its link is gone.
 */
export async function detachTaskRepository(
  tx: Transaction,
  taskId: string,
  integrationId: string,
) {
  const scope = and(
    eq(externalLinkTable.taskId, taskId),
    eq(externalLinkTable.integrationId, integrationId),
  );
  const links = await tx
    .select({
      resourceType: externalLinkTable.resourceType,
      externalId: externalLinkTable.externalId,
    })
    .from(externalLinkTable)
    .where(scope)
    .for("update");
  if (!links.length) return;

  await tx.delete(externalLinkTable).where(scope);

  const issueNumbers = links
    .filter((link) => link.resourceType === "issue")
    .map((link) => link.externalId);
  if (!issueNumbers.length) return;
  const integration = await tx.query.integrationTable.findFirst({
    where: and(
      eq(integrationTable.id, integrationId),
      eq(integrationTable.type, "github"),
    ),
    columns: { config: true },
  });
  if (!integration?.config) throw closeFailed();
  try {
    await closeGitHubIssues(integration.config, issueNumbers);
  } catch {
    throw closeFailed();
  }
}
