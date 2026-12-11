import { and, eq, isNotNull, isNull, or } from "drizzle-orm";
import db from "../../database";
import { labelTable } from "../../database/schema";
import { projectAccessCondition } from "../../project-access/project-access-condition";

export type LabelScope = "workspace" | "project";

// Only catalog labels: copies on tasks travel with the tasks themselves.
async function getLabelsByWorkspaceId(
  workspaceId: string,
  userId: string,
  scope?: LabelScope,
) {
  const labels = await db
    .select()
    .from(labelTable)
    .where(
      and(
        eq(labelTable.workspaceId, workspaceId),
        isNull(labelTable.taskId),
        scope === "workspace"
          ? isNull(labelTable.projectId)
          : scope === "project"
            ? and(
                isNotNull(labelTable.projectId),
                projectAccessCondition(userId, labelTable.projectId),
              )
            : or(
                isNull(labelTable.projectId),
                projectAccessCondition(userId, labelTable.projectId),
              ),
      ),
    );
  const projects: Record<string, typeof labels> = {};
  for (const label of labels) {
    if (!label.projectId) continue;
    (projects[label.projectId] ??= []).push(label);
  }
  return {
    workspace: labels.filter((label) => label.projectId === null),
    projects,
  };
}

export default getLabelsByWorkspaceId;
