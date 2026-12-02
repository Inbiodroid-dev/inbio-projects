import { and, eq, inArray, type SQL } from "drizzle-orm";
import createActivities from "../activity/controllers/create-activities";
import { schema } from "../database";
import type { DbOrTx } from "../project-access/db-or-tx";
import { reassignmentActivities } from "./reassignment-activities";

/**
 * Hands the tasks a user holds to the lead of each task's project, because a
 * task always has an assignee. Only a project that never had a lead (or whose
 * lead is that same user) leaves its tasks unassigned.
 *
 * `projectScope` picks which of the user's projects are affected. Callers
 * reassign the user's leads first, so the new lead is someone else.
 */
export async function reassignHeldTasksToLeads(
  database: DbOrTx,
  {
    userId,
    projectScope,
    actorId,
  }: { userId: string; projectScope: SQL | undefined; actorId: string | null },
): Promise<{ id: string; projectId: string }[]> {
  const held = await database
    .select({
      id: schema.taskTable.id,
      projectId: schema.taskTable.projectId,
      leadId: schema.projectTable.leadId,
    })
    .from(schema.taskTable)
    .innerJoin(
      schema.projectTable,
      eq(schema.taskTable.projectId, schema.projectTable.id),
    )
    .where(and(eq(schema.taskTable.userId, userId), projectScope));

  const idsByLead = new Map<string | null, string[]>();
  for (const task of held) {
    const lead = task.leadId === userId ? null : task.leadId;
    idsByLead.set(lead, [...(idsByLead.get(lead) ?? []), task.id]);
  }

  for (const [leadId, ids] of idsByLead) {
    // Chunked: a statement is capped at 65535 bind parameters.
    for (let index = 0; index < ids.length; index += 5000) {
      const chunk = ids.slice(index, index + 5000);
      await database
        .update(schema.taskTable)
        .set({ userId: leadId })
        .where(inArray(schema.taskTable.id, chunk));
      if (leadId) {
        // The lead cannot also be a collaborator on a task they now hold.
        await database
          .delete(schema.taskCollaboratorTable)
          .where(
            and(
              inArray(schema.taskCollaboratorTable.taskId, chunk),
              eq(schema.taskCollaboratorTable.userId, leadId),
            ),
          );
      }
    }
  }

  const newAssigneeByTask = new Map<string, string | null>();
  for (const [leadId, ids] of idsByLead)
    for (const id of ids) newAssigneeByTask.set(id, leadId);

  await createActivities(
    await reassignmentActivities(
      database,
      held.map((task) => ({
        taskId: task.id,
        newAssigneeId: newAssigneeByTask.get(task.id) ?? null,
      })),
      actorId,
    ),
    database,
  );

  return held.map(({ id, projectId }) => ({ id, projectId }));
}
