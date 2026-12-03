import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { labelTable, projectTable, taskTable } from "../../database/schema";
import { publishEvent } from "../../events";
import { syncLabelToGitea } from "../../plugins/gitea/utils/sync-label-to-gitea";
import { syncLabelToGitHub } from "../../plugins/github/utils/sync-label-to-github";
import { syncLabelToGitlab } from "../../plugins/gitlab/utils/sync-label-to-gitlab";
import { assertProjectAccess } from "../../project-access/assert-project-access";
import {
  assertNoScopeConflict,
  findCatalogLabelsByName,
  lockLabelName,
} from "../name-conflicts";

type TaskLabelCopy = {
  name: string;
  color: string;
  taskId: string;
  workspaceId: string;
  /** null for a workspace label; otherwise the project that owns the label. */
  projectId: string | null;
  userId: string;
};

/** Creates a label directly on a task, without a catalog entry. */
async function createTaskLabelCopy({
  name,
  color,
  taskId,
  workspaceId,
  projectId,
  userId,
}: TaskLabelCopy) {
  const [task] = await db
    .select({
      id: taskTable.id,
      projectId: taskTable.projectId,
      workspaceId: projectTable.workspaceId,
    })
    .from(taskTable)
    .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
    .where(eq(taskTable.id, taskId))
    .limit(1);

  if (!task || task.workspaceId !== workspaceId)
    throw new HTTPException(404, { message: "Task not found" });
  if (projectId !== null && task.projectId !== projectId)
    throw new HTTPException(400, {
      message: "The task does not belong to this project",
    });

  await assertProjectAccess(userId, task.projectId);

  const { label, inserted } = await db.transaction(async (tx) => {
    await lockLabelName(tx, workspaceId, name);
    assertNoScopeConflict(
      await findCatalogLabelsByName(tx, workspaceId, name),
      projectId,
    );
    const [row] = await tx
      .insert(labelTable)
      .values({ name, color, taskId, workspaceId, projectId })
      .onConflictDoNothing({ target: [labelTable.taskId, labelTable.name] })
      .returning();
    if (row) return { label: row, inserted: true };
    const existing = await tx.query.labelTable.findFirst({
      where: and(eq(labelTable.taskId, taskId), eq(labelTable.name, name)),
    });
    if (!existing) throw new Error("Failed to create or resolve label");
    return { label: existing, inserted: false };
  });

  if (inserted) {
    syncLabelToGitHub(taskId, name, color).catch((error) => {
      console.error("Failed to sync label to GitHub:", error);
    });
    syncLabelToGitea(taskId, name, color).catch((error) => {
      console.error("Failed to sync label to Gitea:", error);
    });
    syncLabelToGitlab(taskId, name, color).catch((error) => {
      console.error("Failed to sync label to GitLab:", error);
    });
    await publishEvent("task.label_created", {
      projectId: task.projectId,
      taskId: task.id,
      userId,
      type: "label_created",
    });
  }
  return label;
}

export default createTaskLabelCopy;
