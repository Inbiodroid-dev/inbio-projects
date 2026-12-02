import { and, asc, count, eq, isNull, ne, sql } from "drizzle-orm";
import db from "../../database";
import { columnTable, projectTable, taskTable } from "../../database/schema";
import { projectAccessCondition } from "../../project-access/project-access-condition";
import { taskIsCompleted } from "../../task/task-is-completed";

// The dialog only needs enough names to show the problem exists.
const MAX_PROJECTS = 50;

/**
 * What still has no lead or assignee in the projects the caller can open.
 * Tasks and projects created before leads were required can be in this state;
 * nothing created since can.
 */
async function getOwnershipGaps(workspaceId: string, userId: string) {
  const visible = and(
    eq(projectTable.workspaceId, workspaceId),
    isNull(projectTable.archivedAt),
    projectAccessCondition(userId, projectTable.id),
  );

  const [projects, [tasks]] = await Promise.all([
    db
      .select({ id: projectTable.id, name: projectTable.name })
      .from(projectTable)
      .where(and(visible, isNull(projectTable.leadId)))
      .orderBy(asc(projectTable.position), asc(projectTable.id))
      .limit(MAX_PROJECTS),
    db
      .select({ total: count() })
      .from(taskTable)
      .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
      .where(
        and(
          visible,
          isNull(taskTable.userId),
          ne(taskTable.status, "archived"),
          sql`not coalesce((
            select ${columnTable.isFinal} from ${columnTable}
            where ${columnTable.id} = ${taskTable.columnId}
              and ${columnTable.projectId} = ${taskTable.projectId}
          ), ${taskIsCompleted})`,
        ),
      ),
  ]);

  return {
    projectsWithoutLead: projects,
    tasksWithoutAssignee: Number(tasks?.total ?? 0),
  };
}

export default getOwnershipGaps;
