import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type db from "../database";
import { labelTable } from "../database/schema";
import { labelNameKey } from "./name";
import { findCatalogLabelsByName, lockLabelName } from "./name-conflicts";
import { remapLabelReferences } from "./remap-label-references";

type Transaction = Pick<typeof db, "select" | "update" | "delete" | "execute">;

/**
 * A project's labels travel with it to its new workspace. A workspace label
 * there with the same name wins: the project's tasks keep that label instead.
 */
export async function reconcileMovedProjectLabels(
  tx: Transaction,
  projectId: string,
  targetWorkspaceId: string,
) {
  await tx
    .update(labelTable)
    .set({ workspaceId: targetWorkspaceId })
    .where(and(eq(labelTable.projectId, projectId), isNull(labelTable.taskId)));
  const owned = await tx
    .select()
    .from(labelTable)
    .where(and(eq(labelTable.projectId, projectId), isNull(labelTable.taskId)));

  for (const label of owned) {
    await lockLabelName(tx, targetWorkspaceId, label.name);
    const workspaceLabel = (
      await findCatalogLabelsByName(tx, targetWorkspaceId, label.name)
    ).find((match) => match.projectId === null);
    if (!workspaceLabel) continue;

    const key = labelNameKey(label.name);
    // Keep a single copy when a task already holds the workspace label.
    await tx.execute(sql`
      delete from label as project_copy
      where project_copy.project_id = ${projectId}
        and project_copy.task_id is not null
        and lower(btrim(project_copy.name)) = ${key}
        and exists (
          select 1 from label as workspace_copy
          where workspace_copy.task_id = project_copy.task_id
            and workspace_copy.project_id is null
            and lower(btrim(workspace_copy.name)) = ${key}
        )`);
    await tx
      .update(labelTable)
      .set({
        projectId: null,
        name: workspaceLabel.name,
        color: workspaceLabel.color,
      })
      .where(
        and(
          eq(labelTable.projectId, projectId),
          isNotNull(labelTable.taskId),
          sql`lower(btrim(${labelTable.name})) = ${key}`,
        ),
      );
    await remapLabelReferences(
      tx,
      targetWorkspaceId,
      [label.id],
      workspaceLabel.id,
    );
    await tx.delete(labelTable).where(eq(labelTable.id, label.id));
  }
}
