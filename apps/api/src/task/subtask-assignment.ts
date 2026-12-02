import { and, eq, inArray, ne, or, isNull } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import createActivities from "../activity/controllers/create-activities";
import { schema } from "../database";
import { publishEvent } from "../events";
import type { DbOrTx } from "../project-access/db-or-tx";
import { filterUsersWithProjectAccess } from "../project-access/filter-users-with-project-access";
import { removeAssigneeFromCollaborators } from "./controllers/collaborator-rules";
import { reassignmentActivities } from "./reassignment-activities";
import { promoteSubtaskCollaboratorsToParents } from "./subtask-collaborators";

export const SUBTASK_ASSIGNEE_LOCKED =
  "A subtask takes its parent's assignee: change the parent's assignee instead";

export type ReassignedSubtask = {
  id: string;
  projectId: string;
  title: string;
  previousUserId: string | null;
};

// A statement is capped at 65535 bind parameters.
const CHUNK = 5000;

/** The parent of a subtask, or null for a task that is not one. */
export async function getParentOfSubtask(database: DbOrTx, taskId: string) {
  const [parent] = await database
    .select({ id: schema.taskTable.id, userId: schema.taskTable.userId })
    .from(schema.taskRelationTable)
    .innerJoin(
      schema.taskTable,
      eq(schema.taskRelationTable.sourceTaskId, schema.taskTable.id),
    )
    .where(
      and(
        eq(schema.taskRelationTable.relationType, "subtask"),
        eq(schema.taskRelationTable.targetTaskId, taskId),
      ),
    )
    .limit(1);
  return parent ?? null;
}

/** Rejects the request if any of the tasks is a subtask. */
export async function assertNoSubtasks(database: DbOrTx, taskIds: string[]) {
  if (taskIds.length === 0) return;
  const [subtask] = await database
    .select({ id: schema.taskRelationTable.targetTaskId })
    .from(schema.taskRelationTable)
    .where(
      and(
        eq(schema.taskRelationTable.relationType, "subtask"),
        inArray(schema.taskRelationTable.targetTaskId, taskIds),
      ),
    )
    .limit(1);
  if (subtask) {
    throw new HTTPException(409, { message: SUBTASK_ASSIGNEE_LOCKED });
  }
}

/**
 * Gives every subtask of the parents the assignee, because a subtask always has
 * its parent's. Whoever held a subtask before stays on it as a collaborator.
 * Runs in the caller's transaction, so the parent and its subtasks change
 * together or not at all; callers publish the result with
 * `publishSubtaskReassignment` once it has committed.
 */
export async function cascadeAssigneeToSubtasks(
  database: DbOrTx,
  {
    parentIds,
    assigneeId,
    actorId,
  }: { parentIds: string[]; assigneeId: string; actorId: string },
): Promise<ReassignedSubtask[]> {
  if (parentIds.length === 0) return [];

  const stale: ReassignedSubtask[] = [];
  for (let index = 0; index < parentIds.length; index += CHUNK) {
    stale.push(
      ...(await database
        .select({
          id: schema.taskTable.id,
          projectId: schema.taskTable.projectId,
          title: schema.taskTable.title,
          previousUserId: schema.taskTable.userId,
        })
        .from(schema.taskRelationTable)
        .innerJoin(
          schema.taskTable,
          eq(schema.taskRelationTable.targetTaskId, schema.taskTable.id),
        )
        .where(
          and(
            eq(schema.taskRelationTable.relationType, "subtask"),
            inArray(
              schema.taskRelationTable.sourceTaskId,
              parentIds.slice(index, index + CHUNK),
            ),
            or(
              isNull(schema.taskTable.userId),
              ne(schema.taskTable.userId, assigneeId),
            ),
          ),
        )),
    );
  }
  if (stale.length === 0) return [];

  await assertAssigneeReachesSubtasks(database, assigneeId, stale);

  for (let index = 0; index < stale.length; index += CHUNK) {
    const chunk = stale.slice(index, index + CHUNK);
    const ids = chunk.map((subtask) => subtask.id);
    await database
      .update(schema.taskTable)
      .set({ userId: assigneeId })
      .where(inArray(schema.taskTable.id, ids));
    await removeAssigneeFromCollaborators(database, ids, assigneeId);
    const previous = chunk.flatMap((subtask) =>
      subtask.previousUserId
        ? [{ taskId: subtask.id, userId: subtask.previousUserId }]
        : [],
    );
    if (previous.length > 0) {
      await database
        .insert(schema.taskCollaboratorTable)
        .values(previous)
        .onConflictDoNothing();
    }
  }

  // Whoever held a subtask stays on it, so they must also collaborate on the
  // parent for the subtask rule to keep holding.
  await promoteSubtaskCollaboratorsToParents(database, { parentIds, actorId });

  await createActivities(
    await reassignmentActivities(
      database,
      stale.map((subtask) => ({
        taskId: subtask.id,
        newAssigneeId: assigneeId,
      })),
      actorId,
    ),
    database,
  );

  return stale;
}

async function assertAssigneeReachesSubtasks(
  database: DbOrTx,
  assigneeId: string,
  subtasks: ReassignedSubtask[],
) {
  const projectIds = [...new Set(subtasks.map((subtask) => subtask.projectId))];
  for (const projectId of projectIds) {
    const reachable = await filterUsersWithProjectAccess(
      [assigneeId],
      projectId,
      database,
    );
    if (reachable.has(assigneeId)) continue;
    const [project] = await database
      .select({ name: schema.projectTable.name })
      .from(schema.projectTable)
      .where(eq(schema.projectTable.id, projectId))
      .limit(1);
    throw new HTTPException(409, {
      message: `The new assignee cannot access the project "${project?.name ?? projectId}", which has subtasks of this task`,
    });
  }
}

/** Tells open boards about subtasks reassigned by a parent's new assignee. */
export async function publishSubtaskReassignment(
  subtasks: ReassignedSubtask[],
  actorId: string,
) {
  for (const projectId of new Set(subtasks.map((task) => task.projectId))) {
    await publishEvent("task.bulk_reassigned", { projectId, userId: actorId });
  }
}
