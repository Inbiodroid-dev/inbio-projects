import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { labelTable } from "../../database/schema";
import {
  findCatalogLabelsByName,
  lockLabelName,
  resolveCreateName,
} from "../name-conflicts";
import createTaskLabelCopy from "./create-task-label-copy";

async function createWorkspaceLabel(
  name: string,
  color: string,
  taskId: string | undefined,
  workspaceId: string,
  userId: string,
) {
  if (taskId)
    return createTaskLabelCopy({
      name,
      color,
      taskId,
      workspaceId,
      projectId: null,
      userId,
    });

  return db.transaction(async (tx) => {
    await lockLabelName(tx, workspaceId, name);
    const existing = resolveCreateName(
      await findCatalogLabelsByName(tx, workspaceId, name),
      null,
    );
    if (existing?.deletionStartedAt)
      throw new HTTPException(409, { message: "This label is being deleted" });
    if (existing) return existing;
    const [inserted] = await tx
      .insert(labelTable)
      .values({ name, color, taskId: null, workspaceId, projectId: null })
      .returning();
    if (!inserted) throw new Error("Failed to create label");
    return inserted;
  });
}

export default createWorkspaceLabel;
