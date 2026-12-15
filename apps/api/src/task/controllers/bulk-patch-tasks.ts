import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  activityTable,
  columnTable,
  customFieldDefinitionTable,
  customFieldValueTable,
  integrationTable,
  labelTable,
  projectTable,
  taskReminderSentTable,
  taskTable,
} from "../../database/schema";
import { executeIdempotentBulk } from "../../bulk-idempotency/execute-idempotent-bulk";
import { bulkPatchResponseSchema } from "../response";
import { assertAssignableUser } from "../../utils/assert-assignable-user";
import {
  assertNoSubtasks,
  cascadeAssigneeToSubtasks,
  type ReassignedSubtask,
} from "../subtask-assignment";
import { assertNoSubtasksForStatus } from "../parent-status";
import { removeAssigneeFromCollaborators } from "./collaborator-rules";
import { bulkPatchTasksBody } from "../schema";
import type { z } from "../../openapi";
import { chunks } from "./bulk-chunks";
import { detachTaskRepository } from "../detach-task-repository";
import { planBulkPatch } from "./plan-bulk-patch";
import { reserveBulkTaskPositions } from "./reserve-bulk-task-positions";

type Params = {
  projectId: string;
  currentUserId: string;
  body: z.input<typeof bulkPatchTasksBody>;
  idempotencyKey?: string;
};
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Authorization is the caller's responsibility; publish returned effects only after commit. */
export async function prepareBulkPatchTransaction(params: Params) {
  return db.transaction((tx) => executeBulkPatchInTransaction(tx, params));
}

export default async function bulkPatchTasks(params: Params) {
  const outcome = await prepareBulkPatchTransaction(params);
  return outcome.result;
}

export async function executeBulkPatchInTransaction(
  tx: Transaction,
  params: Params,
) {
  const input = bulkPatchTasksBody.parse(params.body);
  const [project] = await tx
    .select({ workspaceId: projectTable.workspaceId })
    .from(projectTable)
    .where(eq(projectTable.id, params.projectId))
    .for("update");
  if (!project) throw new HTTPException(404, { message: "Project not found" });
  if (input.dryRun) {
    const outcome = await patchInTransaction(
      tx,
      params,
      input,
      project.workspaceId,
    );
    return { result: outcome.result, events: null, replayed: false };
  }
  return executeIdempotentBulk(
    tx,
    {
      workspaceId: project.workspaceId,
      projectId: params.projectId,
      userId: params.currentUserId,
      operation: "bulk-update",
      key: params.idempotencyKey,
    },
    input.tasks,
    (value) => bulkPatchResponseSchema.parse(value),
    () => patchInTransaction(tx, params, input, project.workspaceId),
  );
}

async function patchInTransaction(
  tx: Transaction,
  { projectId, currentUserId }: Params,
  input: z.output<typeof bulkPatchTasksBody>,
  workspaceId: string,
) {
  const ids = input.tasks.map((item) => item.taskId);
  const tasks = await tx
    .select()
    .from(taskTable)
    .where(and(eq(taskTable.projectId, projectId), inArray(taskTable.id, ids)))
    .orderBy(asc(taskTable.id))
    .for("update");
  if (tasks.length !== ids.length)
    throw new HTTPException(404, {
      message: "Some tasks were not found in this project",
    });
  const columns = await tx
    .select({ id: columnTable.id, slug: columnTable.slug })
    .from(columnTable)
    .where(eq(columnTable.projectId, projectId));
  const statuses = new Map<string, string | null>();
  for (const column of columns) {
    if (statuses.has(column.slug))
      throw new HTTPException(409, {
        message: `Duplicate project status: ${column.slug}`,
      });
    statuses.set(column.slug, column.id);
  }
  for (const status of ["planned", "archived"])
    if (!statuses.has(status)) statuses.set(status, null);
  const assignees = [
    ...new Set(
      input.tasks.flatMap(({ changes }) =>
        changes.userId ? [changes.userId] : [],
      ),
    ),
  ].sort();
  for (const userId of assignees)
    await assertAssignableUser(userId, workspaceId, projectId, tx);
  const labelIds = [
    ...new Set(
      input.tasks.flatMap(({ changes }) => [
        ...(changes.labels?.add ?? []),
        ...(changes.labels?.remove ?? []),
      ]),
    ),
  ].sort();
  const labels: (typeof labelTable.$inferSelect)[] = [];
  for (const batch of chunks(labelIds)) {
    labels.push(
      ...(await tx
        .select()
        .from(labelTable)
        .where(inArray(labelTable.id, batch))
        .orderBy(asc(labelTable.id))
        .for("share")),
    );
  }
  const assignments = labelIds.length
    ? await tx.select().from(labelTable).where(inArray(labelTable.taskId, ids))
    : [];
  const hasFields = input.tasks.some(
    ({ changes }) => changes.customFields?.length,
  );
  const definitions = hasFields
    ? await tx
        .select()
        .from(customFieldDefinitionTable)
        .where(eq(customFieldDefinitionTable.projectId, projectId))
        .orderBy(asc(customFieldDefinitionTable.id))
        .for("share")
    : [];
  const values = hasFields
    ? await tx
        .select()
        .from(customFieldValueTable)
        .where(inArray(customFieldValueTable.taskId, ids))
    : [];
  const repositories = new Set<string>();
  if (input.tasks.some(({ changes }) => changes.integrationId))
    for (const row of await tx
      .select({ id: integrationTable.id })
      .from(integrationTable)
      .where(
        and(
          eq(integrationTable.projectId, projectId),
          eq(integrationTable.type, "github"),
        ),
      ))
      repositories.add(row.id);
  const plan = planBulkPatch(
    input.tasks,
    tasks,
    labels,
    assignments,
    definitions,
    values,
    statuses,
    workspaceId,
    repositories,
  );
  // A subtask takes its parent's assignee, so only other tasks can be reassigned.
  const reassigned = plan.filter(
    ({ before, after }) => before.userId !== after.userId,
  );
  await assertNoSubtasks(
    tx,
    reassigned.map(({ before }) => before.id),
  );
  await assertNoSubtasksForStatus(
    tx,
    plan
      .filter(({ before, after }) => before.status !== after.status)
      .map(({ before }) => before.id),
  );
  const moved = plan.filter(
    ({ before, after }) =>
      before.status !== after.status || before.columnId !== after.columnId,
  );
  const positions = await reserveBulkTaskPositions(
    tx,
    projectId,
    moved.map(({ after }) => after),
    { dryRun: input.dryRun },
  );
  moved.forEach((entry, index) => {
    entry.after.position = positions[index]!;
  });
  const result = bulkPatchResponseSchema.parse({
    success: true,
    dryRun: input.dryRun,
    updatedCount: plan.filter(({ changed }) => changed).length,
    tasks: plan.map(({ before, changed }) => ({ taskId: before.id, changed })),
  });
  if (input.dryRun) return { result, events: null };
  const scalar = plan.filter((entry) => entry.scalarChanged);
  for (const batch of chunks(scalar, 200)) {
    const rows = sql.join(
      batch.map(
        ({ before, after }) =>
          sql`(${after.id}, ${after.title}, ${after.description}, ${after.status}, ${after.columnId}, ${after.priority}, ${after.userId}, ${after.startDate?.toISOString() ?? null}::timestamp, ${after.dueDate?.toISOString() ?? null}::timestamp, ${before.status !== after.status || before.columnId !== after.columnId ? after.position : null}::integer)`,
      ),
      sql`, `,
    );
    await tx.execute(
      sql`UPDATE ${taskTable} AS target SET title = source.title, description = source.description, status = source.status, column_id = source.column_id, priority = source.priority, assignee_id = source.assignee_id, start_date = source.start_date, due_date = source.due_date, position = coalesce(source.position, target.position), updated_at = now() FROM (VALUES ${rows}) AS source(id, title, description, status, column_id, priority, assignee_id, start_date, due_date, position) WHERE target.id = source.id`,
    );
  }
  // Leaving a repository closes the task's issue there; a GitHub failure
  // fails the whole batch, so no task is left half moved.
  for (const { before, after, repositoryChanged } of plan) {
    if (!repositoryChanged) continue;
    if (before.integrationId)
      await detachTaskRepository(tx, before.id, before.integrationId);
    await tx
      .update(taskTable)
      .set({ integrationId: after.integrationId, updatedAt: new Date() })
      .where(eq(taskTable.id, before.id));
  }
  // The new assignee stops being a collaborator, and the subtasks of a
  // reassigned parent follow it, in the same transaction.
  const taskIdsByAssignee = new Map<string, string[]>();
  for (const { before, after } of reassigned) {
    if (!after.userId) continue;
    const ids = taskIdsByAssignee.get(after.userId) ?? [];
    ids.push(before.id);
    taskIdsByAssignee.set(after.userId, ids);
  }
  const reassignedSubtasks: ReassignedSubtask[] = [];
  for (const [assigneeId, taskIds] of taskIdsByAssignee) {
    await removeAssigneeFromCollaborators(tx, taskIds, assigneeId);
    reassignedSubtasks.push(
      ...(await cascadeAssigneeToSubtasks(tx, {
        parentIds: taskIds,
        assigneeId,
        actorId: currentUserId,
      })),
    );
  }
  const activities = plan
    .filter(({ before, after }) => before.title !== after.title)
    .map(({ before, after }) => ({
      taskId: before.id,
      type: "title_changed",
      userId: currentUserId,
      content: null,
      eventData: { oldTitle: before.title, newTitle: after.title },
    }));
  for (const batch of chunks(activities))
    await tx.insert(activityTable).values(batch);
  const reminderIds = plan
    .filter(
      ({ before, after }) =>
        before.dueDate?.getTime() !== after.dueDate?.getTime(),
    )
    .map(({ before }) => before.id);
  if (reminderIds.length)
    await tx
      .delete(taskReminderSentTable)
      .where(inArray(taskReminderSentTable.taskId, reminderIds));
  const removedIds = plan.flatMap(({ removed }) =>
    removed.map((label) => label.id),
  );
  for (const batch of chunks(removedIds))
    await tx.delete(labelTable).where(inArray(labelTable.id, batch));
  const additions = plan.flatMap(({ before, added }) =>
    added.map((label) => ({
      taskId: before.id,
      workspaceId,
      name: label.name,
      color: label.color,
      projectId: label.projectId,
    })),
  );
  const addedLabels: (typeof labelTable.$inferSelect)[] = [];
  for (const batch of chunks(additions))
    addedLabels.push(
      ...(await tx.insert(labelTable).values(batch).returning()),
    );
  const fields = plan.flatMap(({ before, fieldChanges }) =>
    fieldChanges.map((field) => ({ taskId: before.id, ...field })),
  );
  for (const batch of chunks(fields))
    await tx
      .insert(customFieldValueTable)
      .values(batch)
      .onConflictDoUpdate({
        target: [customFieldValueTable.taskId, customFieldValueTable.fieldId],
        set: { value: sql`excluded.value`, updatedAt: new Date() },
      });
  return {
    result,
    events: {
      projectId,
      currentUserId,
      workspaceId,
      addedLabels,
      reassignedSubtasks,
      tasks: plan.filter(({ changed }) => changed),
    },
  };
}
