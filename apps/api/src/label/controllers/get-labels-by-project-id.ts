import { and, eq, isNull, or } from "drizzle-orm";
import db from "../../database";
import { labelTable } from "../../database/schema";
import { splitByScope } from "./split-by-scope";

// The caller has already been checked against the project's access rules.
async function getLabelsByProjectId(workspaceId: string, projectId: string) {
  const labels = await db
    .select()
    .from(labelTable)
    .where(
      and(
        eq(labelTable.workspaceId, workspaceId),
        isNull(labelTable.taskId),
        or(isNull(labelTable.projectId), eq(labelTable.projectId, projectId)),
      ),
    );
  return splitByScope(labels);
}

export default getLabelsByProjectId;
