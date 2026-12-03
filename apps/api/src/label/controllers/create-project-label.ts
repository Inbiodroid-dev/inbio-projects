import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { labelTable, projectTable } from "../../database/schema";
import { publishEvent } from "../../events";
import {
  findCatalogLabelsByName,
  lockLabelName,
  resolveCreateName,
} from "../name-conflicts";
import createTaskLabelCopy from "./create-task-label-copy";

async function createProjectLabel(
  projectId: string,
  name: string,
  color: string,
  taskId: string | undefined,
  userId: string,
) {
  const [project] = await db
    .select({ workspaceId: projectTable.workspaceId })
    .from(projectTable)
    .where(eq(projectTable.id, projectId))
    .limit(1);
  if (!project) throw new HTTPException(404, { message: "Project not found" });
  const { workspaceId } = project;

  if (taskId)
    return createTaskLabelCopy({
      name,
      color,
      taskId,
      workspaceId,
      projectId,
      userId,
    });

  const { label, inserted } = await db.transaction(async (tx) => {
    await lockLabelName(tx, workspaceId, name);
    const existing = resolveCreateName(
      await findCatalogLabelsByName(tx, workspaceId, name),
      projectId,
    );
    if (existing?.deletionStartedAt)
      throw new HTTPException(409, { message: "This label is being deleted" });
    if (existing) return { label: existing, inserted: false };
    const [row] = await tx
      .insert(labelTable)
      .values({ name, color, taskId: null, workspaceId, projectId })
      .returning();
    if (!row) throw new Error("Failed to create label");
    return { label: row, inserted: true };
  });
  if (inserted) await publishEvent("project.updated", { projectId });
  return label;
}

export default createProjectLabel;
