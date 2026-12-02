import { and, eq, inArray, not } from "drizzle-orm";
import createActivities from "../activity/controllers/create-activities";
import { schema } from "../database";
import type { DbOrTx } from "./db-or-tx";
import { projectAccessCondition } from "./project-access-condition";

export async function unassignInaccessibleTasks(
  database: DbOrTx,
  change: { workspaceId: string; userId: string; actorId: string },
): Promise<{ id: string; projectId: string }[]> {
  const unassigned = await database
    .update(schema.taskTable)
    .set({ userId: null })
    .where(
      and(
        eq(schema.taskTable.userId, change.userId),
        inArray(
          schema.taskTable.projectId,
          database
            .select({ id: schema.projectTable.id })
            .from(schema.projectTable)
            .where(
              and(
                eq(schema.projectTable.workspaceId, change.workspaceId),
                not(
                  projectAccessCondition(change.userId, schema.projectTable.id),
                ),
              ),
            ),
        ),
      ),
    )
    .returning({
      id: schema.taskTable.id,
      projectId: schema.taskTable.projectId,
    });

  await createActivities(
    unassigned.map((task) => ({
      taskId: task.id,
      type: "unassigned",
      userId: change.actorId,
      content: null,
      eventData: {},
    })),
    database,
  );

  // Collaborators lose their place on tasks they can no longer open too.
  const removedCollaborations = await database
    .delete(schema.taskCollaboratorTable)
    .where(
      and(
        eq(schema.taskCollaboratorTable.userId, change.userId),
        inArray(
          schema.taskCollaboratorTable.taskId,
          database
            .select({ id: schema.taskTable.id })
            .from(schema.taskTable)
            .where(
              inArray(
                schema.taskTable.projectId,
                database
                  .select({ id: schema.projectTable.id })
                  .from(schema.projectTable)
                  .where(
                    and(
                      eq(schema.projectTable.workspaceId, change.workspaceId),
                      not(
                        projectAccessCondition(
                          change.userId,
                          schema.projectTable.id,
                        ),
                      ),
                    ),
                  ),
              ),
            ),
        ),
      ),
    )
    .returning({ taskId: schema.taskCollaboratorTable.taskId });

  await createActivities(
    removedCollaborations.map((row) => ({
      taskId: row.taskId,
      type: "collaborator_removed",
      userId: change.actorId,
      content: null,
      eventData: { collaboratorId: change.userId },
    })),
    database,
  );

  // Callers use the result to refresh the affected boards.
  const affected = new Map(unassigned.map((task) => [task.id, task]));
  if (removedCollaborations.length > 0) {
    // Chunked: a statement is capped at 65535 bind parameters.
    const taskIds = removedCollaborations.map((row) => row.taskId);
    for (let index = 0; index < taskIds.length; index += 5000) {
      const tasks = await database
        .select({
          id: schema.taskTable.id,
          projectId: schema.taskTable.projectId,
        })
        .from(schema.taskTable)
        .where(
          inArray(schema.taskTable.id, taskIds.slice(index, index + 5000)),
        );
      for (const task of tasks) affected.set(task.id, task);
    }
  }
  return [...affected.values()];
}
