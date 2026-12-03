import { and, eq, inArray, sql } from "drizzle-orm";
import type db from "../database";
import {
  calendarFeedTable,
  integrationTable,
  projectTable,
} from "../database/schema";
import { readSyncRules, syncProviders } from "../plugins/sync/rules";

type Transaction = Pick<typeof db, "select" | "update">;

function replaceIds(ids: string[], from: Set<string>, to: string) {
  return [...new Set(ids.map((id) => (from.has(id) ? to : id)))];
}

/**
 * Feeds and sync rules point at label IDs. When labels are merged, the removed
 * IDs must follow the surviving one or those references silently break.
 */
export async function remapLabelReferences(
  tx: Transaction,
  workspaceId: string,
  removedIds: string[],
  survivingId: string,
) {
  if (removedIds.length === 0) return;
  const removed = new Set(removedIds);
  const projects = tx
    .select({ id: projectTable.id })
    .from(projectTable)
    .where(eq(projectTable.workspaceId, workspaceId));

  const feeds = await tx
    .select({ id: calendarFeedTable.id, labelIds: calendarFeedTable.labelIds })
    .from(calendarFeedTable)
    .where(
      and(
        inArray(calendarFeedTable.projectId, projects),
        sql`${calendarFeedTable.labelIds} ?| array[${sql.join(
          removedIds.map((id) => sql`${id}`),
          sql`, `,
        )}]::text[]`,
      ),
    );
  for (const feed of feeds)
    await tx
      .update(calendarFeedTable)
      .set({ labelIds: replaceIds(feed.labelIds, removed, survivingId) })
      .where(eq(calendarFeedTable.id, feed.id));

  const integrations = await tx
    .select({ id: integrationTable.id, config: integrationTable.config })
    .from(integrationTable)
    .where(
      and(
        inArray(integrationTable.projectId, projects),
        inArray(integrationTable.type, [...syncProviders]),
      ),
    );
  for (const integration of integrations) {
    const rules = readSyncRules(integration.config);
    if (
      rules?.outgoing.mode !== "labels" ||
      !rules.outgoing.labels.some((id) => removed.has(id))
    )
      continue;
    const config = JSON.parse(integration.config);
    config.syncRules = {
      ...rules,
      outgoing: {
        ...rules.outgoing,
        labels: replaceIds(rules.outgoing.labels, removed, survivingId),
      },
    };
    await tx
      .update(integrationTable)
      .set({ config: JSON.stringify(config) })
      .where(eq(integrationTable.id, integration.id));
  }
}
