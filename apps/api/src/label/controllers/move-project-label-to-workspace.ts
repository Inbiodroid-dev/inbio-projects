import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { labelTable } from "../../database/schema";
import { publishEvent } from "../../events";
import { notifySyncWorkspaceLabelChanged } from "../../plugins/sync/workspace-label-changed";
import { labelNameKey } from "../name";
import { findCatalogLabelsByName, lockLabelName } from "../name-conflicts";
import { remapLabelReferences } from "../remap-label-references";

/**
 * Promotes a project label to the workspace. Same-named labels of other
 * projects merge into it, and an existing workspace label wins over all of
 * them. Their tasks keep a label, now the workspace one.
 */
async function moveProjectLabelToWorkspace(id: string) {
  const result = await db.transaction(async (tx) => {
    const label = await tx.query.labelTable.findFirst({
      where: eq(labelTable.id, id),
    });
    if (!label || !label.workspaceId)
      throw new HTTPException(404, { message: "Label not found" });
    if (label.taskId || !label.projectId)
      throw new HTTPException(400, {
        message: "Only project labels can be moved to the workspace",
      });
    if (label.deletionStartedAt)
      throw new HTTPException(409, { message: "This label is being deleted" });

    const { workspaceId } = label;
    await lockLabelName(tx, workspaceId, label.name);
    const matches = await findCatalogLabelsByName(tx, workspaceId, label.name);
    if (matches.some((match) => match.deletionStartedAt))
      throw new HTTPException(409, { message: "A label is being deleted" });

    const existing = matches.find((match) => match.projectId === null);
    const merged = matches.filter(
      (match) => match.projectId !== null && match.id !== label.id,
    );
    // An existing workspace label survives; otherwise the moved label does.
    const losers = existing ? [label, ...merged] : merged;
    const affectedProjects = new Set(
      [label, ...merged].map((match) => match.projectId as string),
    );

    let survivor = existing;
    if (!survivor) {
      // The row is the same, so references to its ID keep working.
      const [moved] = await tx
        .update(labelTable)
        .set({ projectId: null, name: label.name.trim() })
        .where(eq(labelTable.id, label.id))
        .returning();
      survivor = moved;
    }
    if (!survivor) throw new HTTPException(404, { message: "Label not found" });

    const loserProjects = [
      ...new Set([label, ...merged].map((match) => match.projectId as string)),
    ];
    // A task may hold the same label twice once scopes merge; keep one copy.
    const key = labelNameKey(label.name);
    await tx.execute(sql`
      delete from label where id in (
        select id from (
          select id, row_number() over (
            partition by task_id order by (project_id is not null), created_at, id
          ) as position
          from label
          where workspace_id = ${workspaceId}
            and task_id is not null
            and lower(btrim(name)) = ${key}
            and (project_id is null or project_id in (${sql.join(
              loserProjects.map((projectId) => sql`${projectId}`),
              sql`, `,
            )}))
        ) duplicates where position > 1
      )`);
    // Copies on tasks follow: they become workspace copies of the survivor.
    await tx
      .update(labelTable)
      .set({ projectId: null, name: survivor.name, color: survivor.color })
      .where(
        and(
          eq(labelTable.workspaceId, workspaceId),
          isNotNull(labelTable.taskId),
          inArray(labelTable.projectId, loserProjects),
          sql`lower(btrim(${labelTable.name})) = ${key}`,
        ),
      );
    await remapLabelReferences(
      tx,
      workspaceId,
      losers.map((loser) => loser.id),
      survivor.id,
    );
    if (losers.length > 0)
      await tx.delete(labelTable).where(
        inArray(
          labelTable.id,
          losers.map((loser) => loser.id),
        ),
      );
    return { survivor, workspaceId, affectedProjects: [...affectedProjects] };
  });

  for (const projectId of result.affectedProjects)
    await publishEvent("project.updated", { projectId });
  await notifySyncWorkspaceLabelChanged(result.workspaceId, result.survivor.id);
  return result.survivor;
}

export default moveProjectLabelToWorkspace;
