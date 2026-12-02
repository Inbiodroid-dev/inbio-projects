import { and, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { HTTPException } from "hono/http-exception";
import createActivities from "../activity/controllers/create-activities";
import { schema } from "../database";
import { publishEvent } from "../events";
import type { DbOrTx } from "../project-access/db-or-tx";
import { filterUsersWithProjectAccess } from "../project-access/filter-users-with-project-access";

// A statement is capped at 65535 bind parameters.
const CHUNK = 5000;

export const SUBTASK_COLLABORATOR_RULE =
  "Only collaborators of the parent task can help with a subtask";

async function namesOf(database: DbOrTx, userIds: string[]) {
  const names = new Map<string, string>();
  if (userIds.length === 0) return names;
  for (const user of await database
    .select({ id: schema.userTable.id, name: schema.userTable.name })
    .from(schema.userTable)
    .where(inArray(schema.userTable.id, userIds))) {
    names.set(user.id, user.name);
  }
  return names;
}

/**
 * A subtask can only be helped by people who already collaborate on its
 * parent. Anyone else has to be added to the parent first.
 */
export async function assertCollaboratorsOfParent(
  database: DbOrTx,
  parentId: string,
  userIds: string[],
) {
  if (userIds.length === 0) return;
  const onParent = new Set(
    (
      await database
        .select({ userId: schema.taskCollaboratorTable.userId })
        .from(schema.taskCollaboratorTable)
        .where(
          and(
            eq(schema.taskCollaboratorTable.taskId, parentId),
            inArray(schema.taskCollaboratorTable.userId, userIds),
          ),
        )
    ).map((row) => row.userId),
  );
  const missing = userIds.filter((userId) => !onParent.has(userId));
  if (missing.length === 0) return;

  const names = await namesOf(database, missing);
  throw new HTTPException(400, {
    message: `${SUBTASK_COLLABORATOR_RULE}; add them to the parent task first (${missing
      .map((userId) => names.get(userId) ?? userId)
      .join(", ")})`,
  });
}

/**
 * Keeps the rule true after a change the user did not spell out, such as the
 * previous holder of a subtask staying on it as a collaborator: everyone who
 * collaborates on a subtask also collaborates on its parent. People who cannot
 * open the parent's project are left alone.
 */
export async function promoteSubtaskCollaboratorsToParents(
  database: DbOrTx,
  { parentIds, actorId }: { parentIds: string[]; actorId: string },
) {
  const subtaskTask = alias(schema.taskTable, "subtask_child");
  const parentTask = alias(schema.taskTable, "subtask_parent");
  const subtaskCollaborator = alias(
    schema.taskCollaboratorTable,
    "subtask_collaborator",
  );

  for (let index = 0; index < parentIds.length; index += CHUNK) {
    const chunk = parentIds.slice(index, index + CHUNK);
    const helping = await database
      .selectDistinct({
        parentId: schema.taskRelationTable.sourceTaskId,
        userId: subtaskCollaborator.userId,
        parentProjectId: parentTask.projectId,
        parentAssigneeId: parentTask.userId,
      })
      .from(schema.taskRelationTable)
      .innerJoin(
        subtaskTask,
        eq(schema.taskRelationTable.targetTaskId, subtaskTask.id),
      )
      .innerJoin(
        parentTask,
        eq(schema.taskRelationTable.sourceTaskId, parentTask.id),
      )
      .innerJoin(
        subtaskCollaborator,
        eq(subtaskCollaborator.taskId, subtaskTask.id),
      )
      .where(
        and(
          eq(schema.taskRelationTable.relationType, "subtask"),
          inArray(schema.taskRelationTable.sourceTaskId, chunk),
        ),
      );
    if (helping.length === 0) continue;

    const already = new Set(
      (
        await database
          .select({
            taskId: schema.taskCollaboratorTable.taskId,
            userId: schema.taskCollaboratorTable.userId,
          })
          .from(schema.taskCollaboratorTable)
          .where(inArray(schema.taskCollaboratorTable.taskId, chunk))
      ).map((row) => `${row.taskId}:${row.userId}`),
    );
    const missing = helping.filter(
      (row) =>
        row.userId !== row.parentAssigneeId &&
        !already.has(`${row.parentId}:${row.userId}`),
    );
    if (missing.length === 0) continue;

    const usersByProject = new Map<string, Set<string>>();
    for (const row of missing) {
      const users = usersByProject.get(row.parentProjectId) ?? new Set();
      users.add(row.userId);
      usersByProject.set(row.parentProjectId, users);
    }
    const permitted = new Set<string>();
    for (const [projectId, users] of usersByProject) {
      for (const userId of await filterUsersWithProjectAccess(
        [...users],
        projectId,
        database,
      )) {
        permitted.add(`${projectId}:${userId}`);
      }
    }
    const promoted = missing.filter((row) =>
      permitted.has(`${row.parentProjectId}:${row.userId}`),
    );
    if (promoted.length === 0) continue;

    await database
      .insert(schema.taskCollaboratorTable)
      .values(
        promoted.map((row) => ({ taskId: row.parentId, userId: row.userId })),
      )
      .onConflictDoNothing();
    const names = await namesOf(database, [
      ...new Set(promoted.map((row) => row.userId)),
    ]);
    await createActivities(
      promoted.map((row) => ({
        taskId: row.parentId,
        type: "collaborator_added",
        userId: actorId,
        content: null,
        eventData: {
          collaboratorId: row.userId,
          collaboratorName: names.get(row.userId) ?? null,
          isSelf: false,
        },
      })),
      database,
    );
  }
}

/**
 * Someone who stops collaborating on a parent stops collaborating on its
 * subtasks too. Returns the subtasks that changed, to refresh their boards.
 */
export async function removeCollaboratorFromSubtasks(
  database: DbOrTx,
  {
    parentId,
    userId,
    actorId,
  }: { parentId: string; userId: string; actorId: string },
): Promise<{ id: string; projectId: string }[]> {
  const subtasks = await database
    .select({ id: schema.taskTable.id, projectId: schema.taskTable.projectId })
    .from(schema.taskRelationTable)
    .innerJoin(
      schema.taskTable,
      eq(schema.taskRelationTable.targetTaskId, schema.taskTable.id),
    )
    .where(
      and(
        eq(schema.taskRelationTable.relationType, "subtask"),
        eq(schema.taskRelationTable.sourceTaskId, parentId),
      ),
    );

  const removedFrom = new Set<string>();
  for (let index = 0; index < subtasks.length; index += CHUNK) {
    const chunk = subtasks.slice(index, index + CHUNK).map((task) => task.id);
    const deleted = await database
      .delete(schema.taskCollaboratorTable)
      .where(
        and(
          eq(schema.taskCollaboratorTable.userId, userId),
          inArray(schema.taskCollaboratorTable.taskId, chunk),
        ),
      )
      .returning({ taskId: schema.taskCollaboratorTable.taskId });
    for (const row of deleted) removedFrom.add(row.taskId);
  }
  const affected = subtasks.filter((task) => removedFrom.has(task.id));
  if (affected.length === 0) return [];

  const names = await namesOf(database, [userId]);
  await createActivities(
    affected.map((task) => ({
      taskId: task.id,
      type: "collaborator_removed",
      userId: actorId,
      content: null,
      eventData: {
        collaboratorId: userId,
        collaboratorName: names.get(userId) ?? null,
        isSelf: false,
      },
    })),
    database,
  );
  return affected;
}

/** Tells open boards that tasks in these projects changed. */
export async function publishProjectsRefresh(
  projectIds: Iterable<string>,
  actorId: string,
) {
  for (const projectId of new Set(projectIds)) {
    await publishEvent("task.bulk_reassigned", { projectId, userId: actorId });
  }
}
