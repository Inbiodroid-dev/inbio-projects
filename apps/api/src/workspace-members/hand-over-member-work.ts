import { and, eq, inArray, ne, sql } from "drizzle-orm";
import createActivities from "../activity/controllers/create-activities";
import { schema } from "../database";
import type { DbOrTx } from "../project-access/db-or-tx";
import { reassignHeldTasksToLeads } from "../task/reassign-held-tasks-to-leads";

/**
 * When a member leaves a workspace, the projects they lead go to another owner
 * and the tasks they hold go to each project's lead, so nothing is left without
 * someone accountable, and they stop collaborating on tasks. A workspace whose
 * only owner is leaving keeps its leads and tasks as they are (that case is
 * blocked elsewhere).
 */
export async function handOverMemberWork(
  database: DbOrTx,
  { workspaceId, userId }: { workspaceId: string; userId: string },
) {
  // They no longer collaborate on anything in the workspace.
  const removed = await database
    .delete(schema.taskCollaboratorTable)
    .where(
      and(
        eq(schema.taskCollaboratorTable.userId, userId),
        inArray(
          schema.taskCollaboratorTable.taskId,
          database
            .select({ id: schema.taskTable.id })
            .from(schema.taskTable)
            .innerJoin(
              schema.projectTable,
              eq(schema.taskTable.projectId, schema.projectTable.id),
            )
            .where(eq(schema.projectTable.workspaceId, workspaceId)),
        ),
      ),
    )
    .returning({ taskId: schema.taskCollaboratorTable.taskId });
  await createActivities(
    removed.map((row) => ({
      taskId: row.taskId,
      type: "collaborator_removed",
      userId: null,
      content: null,
      eventData: { collaboratorId: userId, isSelf: true },
    })),
    database,
  );

  const [owner] = await database
    .select({ userId: schema.workspaceUserTable.userId })
    .from(schema.workspaceUserTable)
    .where(
      and(
        eq(schema.workspaceUserTable.workspaceId, workspaceId),
        ne(schema.workspaceUserTable.userId, userId),
        sql`'owner' = ANY(string_to_array(replace(${schema.workspaceUserTable.role}, ' ', ''), ','))`,
      ),
    )
    .orderBy(schema.workspaceUserTable.joinedAt, schema.workspaceUserTable.id)
    .limit(1);
  if (!owner) return;

  await database
    .update(schema.projectTable)
    .set({ leadId: owner.userId })
    .where(
      and(
        eq(schema.projectTable.workspaceId, workspaceId),
        eq(schema.projectTable.leadId, userId),
      ),
    );

  await reassignHeldTasksToLeads(database, {
    userId,
    actorId: null,
    projectScope: eq(schema.projectTable.workspaceId, workspaceId),
  });
}
