import db from "../../database";
import type { z } from "../../openapi";
import type { bulkCreateTasksBody } from "../schema";
import { prepareBulkTasks } from "./prepare-bulk-tasks";
import { prepareBulkResources } from "./prepare-bulk-resources";
import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { assertAssignableUser } from "../../utils/assert-assignable-user";
import { columnTable, projectTable } from "../../database/schema";

type BulkCreateInput = z.output<typeof bulkCreateTasksBody>;

type BulkCreateParams = {
  projectId: string;
  currentUserId: string;
  body: BulkCreateInput;
};

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function lockProject(tx: Transaction, projectId: string) {
  const [project] = await tx
    .select({
      id: projectTable.id,
      workspaceId: projectTable.workspaceId,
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

export default async function bulkCreateTasks({
  projectId,
  currentUserId,
  body,
}: BulkCreateParams) {
  const preparedTasks = prepareBulkTasks(body.tasks);

  return db.transaction(async (tx) => {
    const project = await lockProject(tx, projectId);

    const columnIdByStatus = await loadProjectStatuses(tx, projectId);

    const resolvedTasks = resolveTaskStatuses(preparedTasks, columnIdByStatus);

    await validateBulkAssignees(
      tx,
      resolvedTasks,
      project.workspaceId,
      projectId,
    );

    return prepareBulkResources(
      tx,
      resolvedTasks,
      projectId,
      project.workspaceId,
      currentUserId,
    );
  });
}

async function validateBulkAssignees(
  tx: Transaction,
  tasks: ReturnType<typeof prepareBulkTasks>,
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
