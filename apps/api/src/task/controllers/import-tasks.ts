import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { resolveTaskRepository } from "../resolve-task-repository";
import {
  columnTable,
  projectTable,
  taskCollaboratorTable,
  taskTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import { filterUsersWithProjectAccess } from "../../project-access/filter-users-with-project-access";
import {
  filterAssignableUsers,
  NO_PROJECT_ACCESS,
  NOT_ASSIGNABLE,
} from "../../utils/assert-assignable-user";
import {
  coercePriority,
  coerceStatus,
  getValidTaskStatuses,
} from "../validate-task-fields";
import { notifyCollaboratorAdded } from "../../notification/controllers/notify-collaborator-added";
import { getProjectLeadId } from "../../project/get-project-lead-id";
import { claimTaskNumber } from "./claim-task-numbers";
import { normalizeCollaboratorIds } from "./collaborator-rules";

export type ImportTask = {
  title: string;
  description?: string;
  status: string;
  priority?: string;
  startDate?: string | null;
  dueDate?: string | null;
  userId?: string | null;
  collaboratorIds?: string[];
};

async function importTasks(
  projectId: string,
  tasksToImport: ImportTask[],
  currentUserId?: string,
) {
  const project = await db.query.projectTable.findFirst({
    where: eq(projectTable.id, projectId),
  });

  if (!project) {
    throw new HTTPException(404, {
      message: "Project not found",
    });
  }

  const assigneeIds = [
    ...new Set(
      tasksToImport
        .map((task) => task.userId?.trim())
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const memberIds = await filterAssignableUsers(
    assigneeIds,
    project.workspaceId,
  );
  const assignableIds = await filterUsersWithProjectAccess(
    memberIds,
    projectId,
  );

  const requestedCollaboratorIds = [
    ...new Set(
      tasksToImport.flatMap((task) =>
        normalizeCollaboratorIds(task.collaboratorIds),
      ),
    ),
  ];
  const collaboratorMembers = await filterAssignableUsers(
    requestedCollaboratorIds,
    project.workspaceId,
  );
  const assignableCollaboratorIds = await filterUsersWithProjectAccess(
    [...collaboratorMembers],
    projectId,
  );

  const validStatuses = await getValidTaskStatuses(projectId);

  const results = [];
  const collaborationsByUser = new Map<
    string,
    { count: number; taskId: string; title: string }
  >();

  const projectLeadId = await getProjectLeadId(projectId);

  for (const taskData of tasksToImport) {
    const requestedAssigneeId = taskData.userId?.trim() || null;

    if (requestedAssigneeId && !assignableIds.has(requestedAssigneeId)) {
      results.push({
        success: false,
        error: memberIds.has(requestedAssigneeId)
          ? NO_PROJECT_ACCESS
          : NOT_ASSIGNABLE,
        task: taskData,
      });
      continue;
    }

    // A task always has an assignee: without one in the file, it goes to the
    // project lead.
    const assigneeId = requestedAssigneeId ?? projectLeadId;
    if (!assigneeId) {
      results.push({
        success: false,
        error:
          "The task has no assignee and the project has no lead to default to",
        task: taskData,
      });
      continue;
    }

    try {
      const { status, warning: statusWarning } = coerceStatus(
        taskData.status,
        validStatuses,
      );
      const { priority, warning: priorityWarning } = coercePriority(
        taskData.priority || "low",
      );
      const warnings = [statusWarning, priorityWarning].filter(Boolean);
      if (!requestedAssigneeId)
        warnings.push("No assignee given: assigned to the project lead");

      // Unlike the assignee, an unusable collaborator does not fail the task:
      // it is skipped and reported, so a file exported elsewhere still loads.
      const collaboratorIds: string[] = [];
      for (const collaboratorId of normalizeCollaboratorIds(
        taskData.collaboratorIds,
      )) {
        if (collaboratorId === assigneeId) {
          warnings.push(
            `Collaborator ${collaboratorId} skipped: already the assignee`,
          );
        } else if (!assignableCollaboratorIds.has(collaboratorId)) {
          warnings.push(
            `Collaborator ${collaboratorId} skipped: ${
              collaboratorMembers.has(collaboratorId)
                ? NO_PROJECT_ACCESS
                : NOT_ASSIGNABLE
            }`,
          );
        } else {
          collaboratorIds.push(collaboratorId);
        }
      }

      const column = await db.query.columnTable.findFirst({
        where: and(
          eq(columnTable.projectId, projectId),
          eq(columnTable.slug, status),
        ),
      });

      const createdTask = await db.transaction(async (tx) => {
        const taskNumber = await claimTaskNumber(projectId, tx);

        const [task] = await tx
          .insert(taskTable)
          .values({
            projectId,
            userId: assigneeId,
            isParentTask: true,
            title: taskData.title,
            status,
            columnId: column?.id ?? null,
            startDate: taskData.startDate ? new Date(taskData.startDate) : null,
            dueDate: taskData.dueDate ? new Date(taskData.dueDate) : null,
            description: taskData.description || "",
            priority,
            number: taskNumber,
            integrationId: await resolveTaskRepository(
              projectId,
              undefined,
              undefined,
              tx,
            ),
          })
          .returning();

        if (task && collaboratorIds.length > 0) {
          await tx
            .insert(taskCollaboratorTable)
            .values(
              collaboratorIds.map((userId) => ({ taskId: task.id, userId })),
            );
        }

        return task;
      });

      if (createdTask) {
        await publishEvent("task.created", {
          ...createdTask,
          taskId: createdTask.id,
          userId: createdTask.userId ?? "",
          currentUserId: currentUserId ?? "",
          type: "create",
          content: "imported the task",
        });

        for (const collaboratorId of collaboratorIds) {
          await publishEvent("task.collaborator_added", {
            taskId: createdTask.id,
            projectId: createdTask.projectId,
            userId: currentUserId ?? "",
            title: createdTask.title,
            collaboratorId,
            type: "collaborator_added",
            // Imports notify each collaborator once, after the whole batch.
            skipNotification: true,
          });
          const entry = collaborationsByUser.get(collaboratorId);
          if (entry) entry.count += 1;
          else
            collaborationsByUser.set(collaboratorId, {
              count: 1,
              taskId: createdTask.id,
              title: createdTask.title,
            });
        }

        results.push({
          success: true,
          task: createdTask,
          ...(warnings.length > 0 && { warnings }),
        });
      } else {
        results.push({
          success: false,
          error: "Failed to create task",
          task: taskData,
        });
      }
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      results.push({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
        task: taskData,
      });
    }
  }

  for (const [collaboratorId, entry] of collaborationsByUser) {
    if (collaboratorId === currentUserId) continue;
    await notifyCollaboratorAdded({
      collaboratorId,
      taskId: entry.taskId,
      taskTitle: entry.title,
      projectId,
      taskCount: entry.count,
    });
  }

  return {
    importedAt: new Date().toISOString(),
    project: {
      id: project.id,
      name: project.name,
      slug: project.slug,
    },
    results: {
      total: tasksToImport.length,
      successful: results.filter((r) => r.success).length,
      failed: results.filter((r) => !r.success).length,
      tasks: results,
    },
  };
}

export default importTasks;
