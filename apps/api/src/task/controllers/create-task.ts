import { extractAssetIds } from "../../storage/cleanup-assets";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  assetTable,
  columnTable,
  customFieldDefinitionTable,
  customFieldValueTable,
  taskCollaboratorTable,
  taskTable,
  projectTable,
  userTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import {
  assertAssignableUser,
  getProjectWorkspaceId,
} from "../../utils/assert-assignable-user";
import {
  assertRequiredCustomFields,
  assertValidTaskStatus,
  isCustomFieldValueEmpty,
} from "../validate-task-fields";
import { assertCollaboratorsOfParent } from "../subtask-collaborators";
import { claimTaskNumber } from "./claim-task-numbers";
import {
  assertValidCollaborators,
  normalizeCollaboratorIds,
} from "./collaborator-rules";
import { inheritedAssigneeId } from "./inherit-parent-assignee";
import { linkNewSubtask, resolveParentTask } from "./link-new-subtask";
import { resolveTaskRepository } from "../resolve-task-repository";
import { nextTaskPosition } from "./next-task-position";

type CustomFieldInput = {
  fieldId: string;
  value: string;
};

function deduplicateCustomFields(
  customFields?: CustomFieldInput[],
): CustomFieldInput[] | undefined {
  if (!customFields) {
    return undefined;
  }

  const fieldsById = new Map<string, CustomFieldInput>();

  for (const customField of customFields) {
    fieldsById.set(customField.fieldId, customField);
  }

  return Array.from(fieldsById.values());
}

async function createTask({
  projectId,
  currentUserId,
  userId,
  collaboratorIds,
  title,
  status,
  startDate,
  dueDate,
  description,
  priority,
  customFields,
  draftAssetIds,
  isParentTask,
  parentTaskId,
  integrationId,
  recurrence,
}: {
  projectId: string;
  currentUserId: string;
  userId?: string;
  collaboratorIds?: string[];
  title: string;
  status: string;
  startDate?: Date;
  dueDate?: Date;
  description?: string;
  priority?: string;
  customFields?: CustomFieldInput[];
  draftAssetIds?: string[];
  isParentTask?: boolean;
  parentTaskId?: string;
  integrationId?: string | null;
  /** Set by the recurrence generator: which rule and occurrence this task is. */
  recurrence?: { id: string; occurrence: Date; pendingSetup: string[] };
}) {
  const resolvedStatus = status || "to-do";
  const resolvedPriority = priority || "no-priority";
  const normalizedCustomFields = deduplicateCustomFields(customFields);

  const normalizedUserId = userId?.trim() || undefined;

  await assertValidTaskStatus(resolvedStatus, projectId);

  const allFields = await db
    .select()
    .from(customFieldDefinitionTable)
    .where(eq(customFieldDefinitionTable.projectId, projectId));

  const mergedCustomFields: CustomFieldInput[] = normalizedCustomFields ?? [];
  const providedFieldIds = new Set(mergedCustomFields.map((f) => f.fieldId));

  for (const field of allFields) {
    if (
      !providedFieldIds.has(field.id) &&
      field.required &&
      field.defaultValue != null &&
      !isCustomFieldValueEmpty(
        field.defaultValue,
        field.type as
          | "number"
          | "boolean"
          | "date"
          | "dropdown"
          | "multiselect",
      )
    ) {
      mergedCustomFields.push({
        fieldId: field.id,
        value: field.defaultValue,
      });
    }
  }

  await assertRequiredCustomFields(projectId, mergedCustomFields);

  if (parentTaskId && isParentTask) {
    throw new HTTPException(400, {
      message: "A subtask cannot also be created as a parent task",
    });
  }
  if (!parentTaskId && !isParentTask) {
    throw new HTTPException(400, {
      message:
        "A task must be a parent task or a subtask: pass isParentTask or parentTaskId",
    });
  }
  const parent = parentTaskId
    ? await resolveParentTask(
        parentTaskId,
        await getProjectWorkspaceId(projectId),
        currentUserId,
      )
    : undefined;

  // A subtask always has its parent's assignee; naming someone else is an error.
  if (parent && normalizedUserId && normalizedUserId !== parent.userId) {
    throw new HTTPException(400, {
      message:
        "A subtask takes its parent's assignee; do not pass another userId",
    });
  }

  // A task always has an assignee: explicit, or for a subtask the parent's.
  if (!normalizedUserId && !parent) {
    throw new HTTPException(400, {
      message: "userId is required: a task must be created with an assignee",
    });
  }
  let assigneeId: string;
  if (normalizedUserId) {
    await assertAssignableUser(
      normalizedUserId,
      await getProjectWorkspaceId(projectId),
      projectId,
    );
    assigneeId = normalizedUserId;
  } else {
    assigneeId = await inheritedAssigneeId(
      parent?.userId ?? null,
      await getProjectWorkspaceId(projectId),
      projectId,
    );
  }

  const collaboratorUserIds = normalizeCollaboratorIds(collaboratorIds);
  await assertValidCollaborators(db, {
    userIds: collaboratorUserIds,
    assigneeId,
    projectId,
  });
  // A subtask can only be helped by the parent's collaborators.
  if (parent) {
    await assertCollaboratorsOfParent(db, parent.id, collaboratorUserIds);
  }

  const [assignee] = await db
    .select({ name: userTable.name })
    .from(userTable)
    .where(eq(userTable.id, assigneeId));

  const column = await db.query.columnTable.findFirst({
    where: and(
      eq(columnTable.projectId, projectId),
      eq(columnTable.slug, resolvedStatus),
    ),
  });

  let subtaskRelation: Awaited<ReturnType<typeof linkNewSubtask>> | undefined;
  const createdTask = await db.transaction(async (tx) => {
    const taskNumber = await claimTaskNumber(projectId, tx);
    const repository = await resolveTaskRepository(
      projectId,
      integrationId,
      parent,
      tx,
    );
    const nextPosition = await nextTaskPosition(
      tx,
      projectId,
      resolvedStatus,
      column?.id ?? null,
    );

    const [task] = await tx
      .insert(taskTable)
      .values({
        projectId,
        userId: assigneeId,
        title: title || "",
        status: resolvedStatus,
        columnId: column?.id ?? null,
        startDate: startDate || null,
        dueDate: dueDate || null,
        description: description || "",
        priority: resolvedPriority,
        number: taskNumber,
        position: nextPosition,
        isParentTask: isParentTask ?? false,
        integrationId: repository,
        recurrenceId: recurrence?.id ?? null,
        recurrenceOccurrence: recurrence?.occurrence ?? null,
        pendingSetup: recurrence?.pendingSetup ?? [],
      })
      .returning();

    if (task && draftAssetIds?.length) {
      const referenced = extractAssetIds(description);
      const ids = [...new Set(draftAssetIds)].filter((id) =>
        referenced.has(id),
      );
      if (ids.length) {
        // claimTaskNumber already holds the project row lock in this transaction.
        const project = await tx.query.projectTable.findFirst({
          columns: { workspaceId: true },
          where: eq(projectTable.id, projectId),
        });
        if (!project)
          throw new HTTPException(404, { message: "Project not found" });
        const claimed = await tx
          .update(assetTable)
          .set({
            taskId: task.id,
            surface: "description",
            workspaceId: project.workspaceId,
          })
          .where(
            and(
              inArray(assetTable.id, ids),
              eq(assetTable.projectId, projectId),
              eq(assetTable.createdBy, currentUserId),
              eq(assetTable.surface, "draft"),
              isNull(assetTable.taskId),
            ),
          )
          .returning({ id: assetTable.id });
        if (claimed.length !== ids.length)
          throw new HTTPException(400, {
            message:
              "Some staged uploads are unavailable or belong to another owner/project",
          });
      }
    }

    if (task && parent) {
      subtaskRelation = await linkNewSubtask(tx, parent, task.id);
    }

    if (task && collaboratorUserIds.length) {
      await tx.insert(taskCollaboratorTable).values(
        collaboratorUserIds.map((collaboratorId) => ({
          taskId: task.id,
          userId: collaboratorId,
        })),
      );
    }

    if (task && mergedCustomFields.length) {
      await tx.insert(customFieldValueTable).values(
        mergedCustomFields.map(({ fieldId, value }) => ({
          taskId: task.id,
          fieldId,
          value: value.trim(),
        })),
      );
    }

    return task;
  });

  if (!createdTask) {
    throw new HTTPException(500, {
      message: "Failed to create task",
    });
  }

  await publishEvent("task.created", {
    ...createdTask,
    taskId: createdTask.id,
    userId: createdTask.userId ?? "",
    currentUserId: currentUserId,
    type: "created",
    content: null,
  });

  for (const collaboratorId of collaboratorUserIds) {
    await publishEvent("task.collaborator_added", {
      taskId: createdTask.id,
      projectId: createdTask.projectId,
      userId: currentUserId,
      title: createdTask.title,
      collaboratorId,
      type: "collaborator_added",
    });
  }

  if (subtaskRelation && parent) {
    await publishEvent("task-relation.created", {
      ...subtaskRelation,
      taskId: parent.id,
      projectId: parent.projectId,
      userId: currentUserId,
    });
  }

  return {
    ...createdTask,
    assigneeName: assignee?.name,
  };
}

export default createTask;
