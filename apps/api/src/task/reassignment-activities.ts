import { inArray } from "drizzle-orm";
import type db from "../database";
import { type activityTable, userTable } from "../database/schema";

type NewActivity = typeof activityTable.$inferInsert;

/**
 * History rows for tasks that were handed to someone else because their
 * assignee lost access. A null target is a task of a project without a lead,
 * which can only be left unassigned.
 */
export async function reassignmentActivities(
  database: Pick<typeof db, "select">,
  reassigned: { taskId: string; newAssigneeId: string | null }[],
  actorId: string | null,
): Promise<NewActivity[]> {
  const targetIds = [
    ...new Set(
      reassigned.flatMap((row) =>
        row.newAssigneeId ? [row.newAssigneeId] : [],
      ),
    ),
  ];
  const names = new Map<string, string>();
  if (targetIds.length > 0) {
    for (const user of await database
      .select({ id: userTable.id, name: userTable.name })
      .from(userTable)
      .where(inArray(userTable.id, targetIds))) {
      names.set(user.id, user.name);
    }
  }

  return reassigned.map(({ taskId, newAssigneeId }) =>
    newAssigneeId
      ? {
          taskId,
          type: "assignee_changed",
          userId: actorId,
          content: null,
          eventData: {
            newAssigneeId,
            newAssignee: names.get(newAssigneeId) ?? null,
            isSelfAssigned: newAssigneeId === actorId,
          },
        }
      : {
          taskId,
          type: "unassigned",
          userId: actorId,
          content: null,
          eventData: {},
        },
  );
}
