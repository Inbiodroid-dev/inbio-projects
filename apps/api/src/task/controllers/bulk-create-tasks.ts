import { executeIdempotentBulk } from "../../bulk-idempotency/execute-idempotent-bulk";
import { bulkCreateResultSchema } from "../response";
import { chunks } from "./bulk-chunks";
import db from "../../database";
import type { z } from "../../openapi";
import type { bulkCreateTasksBody } from "../schema";
import { prepareBulkTasks } from "./prepare-bulk-tasks";
import { prepareBulkResources } from "./prepare-bulk-resources";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { assertAssignableUser } from "../../utils/assert-assignable-user";
import {
  assetTable,
  columnTable,
  customFieldValueTable,
  labelTable,
  projectTable,
  taskTable,
  taskRelationTable,
  taskCollaboratorTable,
  bulkIdempotencyTable,
} from "../../database/schema";
import claimTaskNumbers from "./claim-task-numbers";
import { planBulkTaskIds, resolveBulkParentId } from "./plan-bulk-task-ids";
import { prepareBulkCollaborators } from "./prepare-bulk-collaborators";
import { resolveBulkAssignees } from "./resolve-bulk-assignees";
import { resolveBulkRepositories } from "./resolve-bulk-repositories";
import { reserveBulkTaskPositions } from "./reserve-bulk-task-positions";
import { validateBulkTaskNumbers } from "./validate-bulk-task-numbers";

type BulkCreateInput = z.output<typeof bulkCreateTasksBody>;

type BulkCreateParams = {
  projectId: string;
  currentUserId: string;
  body: BulkCreateInput;
  idempotencyKey?: string;
  parentTaskId?: string;
  expectedWorkspaceId?: string;
};

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function lockProject(tx: Transaction, projectId: string) {
  const [project] = await tx
    .select({
      id: projectTable.id,
      workspaceId: projectTable.workspaceId,
      lastTaskNumber: projectTable.lastTaskNumber,
    })
    .from(projectTable)
    .where(eq(projectTable.id, projectId))
    .for("update");

  if (!project) {
    throw new HTTPException(404, {
      message: "Project not found",
    });
  }

  return project;
}

async function loadProjectStatuses(tx: Transaction, projectId: string) {
  const columns = await tx
    .select({
      id: columnTable.id,
      slug: columnTable.slug,
    })
    .from(columnTable)
    .where(eq(columnTable.projectId, projectId));

  const columnIdByStatus = new Map<string, string | null>();

  for (const column of columns) {
    if (columnIdByStatus.has(column.slug)) {
      throw new HTTPException(409, {
        message: `Duplicate project status: ${column.slug}`,
      });
    }

    columnIdByStatus.set(column.slug, column.id);
  }

  for (const status of ["planned", "archived"]) {
    if (!columnIdByStatus.has(status)) {
      columnIdByStatus.set(status, null);
    }
  }

  return columnIdByStatus;
}

function resolveTaskStatuses(
  tasks: ReturnType<typeof prepareBulkTasks>,
  columnIdByStatus: Map<string, string | null>,
) {
  return tasks.map((task) => {
    const status = task.status || "to-do";

    if (!columnIdByStatus.has(status)) {
      throw new HTTPException(400, {
        message: `Invalid status "${status}" for task ${task.clientId}`,
      });
    }

    return {
      ...task,
      status,
      columnId: columnIdByStatus.get(status) ?? null,
    };
  });
}

async function createBulkTasksInTransaction(
  tx: Transaction,
  { projectId, currentUserId, body }: BulkCreateParams,
  project: Awaited<ReturnType<typeof lockProject>>,
  preparedTasks: ReturnType<typeof prepareBulkTasks>,
) {
  const columnIdByStatus = await loadProjectStatuses(tx, projectId);

  const resolvedTasks = resolveTaskStatuses(preparedTasks, columnIdByStatus);

  const withResources = await prepareBulkResources(
    tx,
    resolvedTasks,
    projectId,
    project.workspaceId,
    currentUserId,
  );
  // Every task has an assignee: named for a task, inherited for a subtask.
  const preparedResources = resolveBulkAssignees(withResources);
  await validateBulkAssignees(
    tx,
    preparedResources,
    project.workspaceId,
    projectId,
  );

  const collaborators = await prepareBulkCollaborators(
    tx,
    preparedResources,
    project.workspaceId,
    projectId,
  );

  await validateBulkTaskNumbers(
    tx,
    projectId,
    project.lastTaskNumber,
    preparedResources.length,
  );
  const repositories = await resolveBulkRepositories(
    tx,
    projectId,
    preparedResources,
  );
  const positions = await reserveBulkTaskPositions(
    tx,
    projectId,
    preparedResources,
    { dryRun: body.dryRun },
  );

  if (body.dryRun) {
    return {
      success: true as const,
      dryRun: true as const,
      validatedCount: preparedResources.length,
      tasks: preparedResources.map((task) => ({
        clientId: task.clientId,
        valid: true as const,
      })),
    };
  }

  const taskIdByClientId = planBulkTaskIds(preparedResources);

  const firstTaskNumber = await claimTaskNumbers(
    projectId,
    preparedResources.length,
    tx,
  );

  const taskRows = preparedResources.map((task, index) => {
    const taskId = taskIdByClientId.get(task.clientId);

    if (!taskId) {
      throw new Error(`Missing planned task ID: ${task.clientId}`);
    }

    return {
      id: taskId,
      projectId,
      title: task.title,
      description: task.description,
      number: firstTaskNumber + index,
      position: positions[index],
      status: task.status,
      columnId: task.columnId,
      priority: task.priority,
      userId: task.userId,
      startDate: task.startDate ?? null,
      dueDate: task.dueDate ?? null,
      isParentTask: task.isParentTask ?? false,
      integrationId: repositories.get(task.clientId) ?? null,
    };
  });

  // Keep each statement comfortably below PostgreSQL's parameter limit.
  const createdTasks: (typeof taskTable.$inferSelect)[] = [];
  for (const chunk of chunks(taskRows)) {
    createdTasks.push(
      ...(await tx.insert(taskTable).values(chunk).returning()),
    );
  }
  const relationRows = preparedResources.flatMap((task) => {
    const parentId = resolveBulkParentId(task, taskIdByClientId);
    return parentId
      ? [
          {
            sourceTaskId: parentId,
            targetTaskId: taskIdByClientId.get(task.clientId)!,
            relationType: "subtask",
          },
        ]
      : [];
  });
  const relations: (typeof taskRelationTable.$inferSelect)[] = [];
  for (const chunk of chunks(relationRows)) {
    relations.push(
      ...(await tx.insert(taskRelationTable).values(chunk).returning()),
    );
  }
  const collaboratorRows = preparedResources.flatMap((task) =>
    collaborators.get(task.clientId)!.map((userId) => ({
      taskId: taskIdByClientId.get(task.clientId)!,
      userId,
    })),
  );
  for (const chunk of chunks(collaboratorRows))
    await tx.insert(taskCollaboratorTable).values(chunk);
  const labelRows = preparedResources.flatMap((task) =>
    task.labels.map((label) => ({
      taskId: taskIdByClientId.get(task.clientId)!,
      workspaceId: project.workspaceId,
      name: label.name,
      color: label.color,
      projectId: label.projectId,
    })),
  );
  const labels: (typeof labelTable.$inferSelect)[] = [];
  for (const chunk of chunks(labelRows))
    labels.push(...(await tx.insert(labelTable).values(chunk).returning()));
  const fieldRows = preparedResources.flatMap((task) =>
    task.customFields.map((field) => ({
      taskId: taskIdByClientId.get(task.clientId)!,
      ...field,
    })),
  );
  for (const chunk of chunks(fieldRows))
    await tx.insert(customFieldValueTable).values(chunk);
  const assets = preparedResources.flatMap((task) =>
    task.draftAssetIds.map((id) => ({
      id,
      taskId: taskIdByClientId.get(task.clientId)!,
    })),
  );
  for (const chunk of chunks(assets)) {
    const cases = sql.join(
      chunk.map((asset) => sql`when ${asset.id} then ${asset.taskId}`),
      sql` `,
    );
    const claimed = await tx
      .update(assetTable)
      .set({
        taskId: sql`case ${assetTable.id} ${cases} end`,
        surface: "description",
        workspaceId: project.workspaceId,
      })
      .where(
        and(
          inArray(
            assetTable.id,
            chunk.map((asset) => asset.id),
          ),
          eq(assetTable.projectId, projectId),
          eq(assetTable.createdBy, currentUserId),
          eq(assetTable.surface, "draft"),
          isNull(assetTable.taskId),
        ),
      )
      .returning({ id: assetTable.id });
    if (claimed.length !== chunk.length)
      throw new HTTPException(400, {
        message:
          "Some staged uploads are unavailable or belong to another owner/project",
      });
  }
  const result = {
    success: true as const,
    dryRun: false as const,
    createdCount: taskRows.length,
    tasks: preparedResources.map((task, index) => ({
      clientId: task.clientId,
      taskId: taskRows[index]!.id,
      number: taskRows[index]!.number,
    })),
  };
  // Retain database-generated fields for the later post-commit event publisher.
  return {
    result,
    events: {
      tasks: createdTasks,
      relations,
      labels,
      collaborators: collaboratorRows,
      workspaceId: project.workspaceId,
      currentUserId,
      projectId,
    },
  };
}

export async function executeBulkCreateInTransaction(
  tx: Transaction,
  params: BulkCreateParams,
) {
  if (
    !params.parentTaskId &&
    params.body.tasks.some((t) => !t.isParentTask && !t.parent)
  )
    throw new HTTPException(400, {
      message:
        "A task must be a parent task or a subtask: pass isParentTask on each task or a parent task",
    });
  const preparedTasks = prepareBulkTasks(params.body.tasks);
  const project = await lockProject(tx, params.projectId);
  if (
    params.expectedWorkspaceId &&
    project.workspaceId !== params.expectedWorkspaceId
  )
    throw new HTTPException(404, { message: "Parent task not found" });
  if (params.parentTaskId) {
    const [parent] = await tx
      .select({ id: taskTable.id })
      .from(taskTable)
      .where(
        and(
          eq(taskTable.id, params.parentTaskId),
          eq(taskTable.projectId, params.projectId),
        ),
      )
      .for("update");
    if (!parent)
      throw new HTTPException(404, {
        message: "Parent task not found in project",
      });
    if (!params.body.dryRun && params.idempotencyKey) {
      const [previous] = await tx
        .select({ projectId: bulkIdempotencyTable.projectId })
        .from(bulkIdempotencyTable)
        .where(
          and(
            eq(bulkIdempotencyTable.workspaceId, project.workspaceId),
            eq(bulkIdempotencyTable.userId, params.currentUserId),
            eq(
              bulkIdempotencyTable.operation,
              `bulk-subtasks:${params.parentTaskId}`,
            ),
            eq(bulkIdempotencyTable.key, params.idempotencyKey.trim()),
          ),
        )
        .limit(1);
      if (previous && previous.projectId !== params.projectId)
        throw new HTTPException(409, {
          message: "Parent project changed since this idempotency key was used",
        });
    }
  }
  if (params.body.dryRun)
    return createBulkTasksInTransaction(tx, params, project, preparedTasks);
  return executeIdempotentBulk(
    tx,
    {
      workspaceId: project.workspaceId,
      projectId: params.projectId,
      userId: params.currentUserId,
      operation: params.parentTaskId
        ? `bulk-subtasks:${params.parentTaskId}`
        : "bulk-create",
      key: params.idempotencyKey,
    },
    preparedTasks.map((task) => ({
      ...task,
      status: task.status || "to-do",
    })),
    (value) => bulkCreateResultSchema.parse(value),
    async () => {
      const outcome = await createBulkTasksInTransaction(
        tx,
        params,
        project,
        preparedTasks,
      );
      if (!outcome.result || !outcome.events)
        throw new Error("Expected bulk create result");
      return { result: outcome.result, events: outcome.events };
    },
  );
}

export async function prepareBulkCreateTransaction(params: BulkCreateParams) {
  return db.transaction((tx) => executeBulkCreateInTransaction(tx, params));
}

export default async function bulkCreateTasks(params: BulkCreateParams) {
  const outcome = await prepareBulkCreateTransaction(params);
  return outcome.result ?? outcome;
}

async function validateBulkAssignees(
  tx: Transaction,
  tasks: { userId: string }[],
  workspaceId: string,
  projectId: string,
) {
  const userIds = new Set<string>();

  for (const task of tasks) {
    if (task.userId) {
      userIds.add(task.userId);
    }
  }

  for (const userId of userIds) {
    await assertAssignableUser(userId, workspaceId, [projectId], tx);
  }
}
