import { pagingNumber, z } from "../openapi";
import { MAX_TASK_POSITION } from "./controllers/next-task-position";
import { TICKET_ID_PATTERN } from "./ticket-id";
import { VALID_PRIORITIES } from "./validate-task-fields";

export const taskParam = z.object({ id: z.string() });

/** A connected GitHub repository's integration ID; null means no repository. */
export const taskRepository = z.string().min(1).max(128).nullable();

export const ticketIdParam = z.object({
  ticketId: z
    .string()
    .max(128)
    .refine((value) => TICKET_ID_PATTERN.test(value), "Invalid task ticket ID")
    .openapi({
      description: "Project key and task number, e.g. KAN-12.",
    }),
});

export const ticketIdQuery = z.object({
  workspaceId: z.string().min(1).optional().openapi({
    description: "Select a workspace if the ticket ID exists in more than one.",
  }),
  workspaceSlug: z.string().min(1).max(128).optional().openapi({
    description: "Select a workspace by its slug instead of its ID.",
  }),
  projectId: z.string().min(1).optional().openapi({
    description: "Select a project if the ticket ID exists more than once.",
  }),
});

export const projectIdParam = z.object({ projectId: z.string() });

export const assignedTasksQuery = z.object({
  workspaceId: z.string().min(1),
  countOnly: z.enum(["true", "false"]).optional().openapi({
    description:
      "Return only the total, with an empty tasks array, without loading task rows or labels.",
  }),
  role: z.enum(["assignee", "collaborator"]).optional().openapi({
    description:
      "Which tasks to return: those where the caller is the assignee (default) or a collaborator.",
  }),
});

const priority = z.enum(VALID_PRIORITIES);

export const MAX_BULK_TASKS = 500;

// Required object of optional filters: a RouteParameter cannot itself be optional.
export const listTasksQuery = z.object({
  status: z.string().optional(),
  priority: z.string().optional(),
  assigneeId: z.string().optional(),
  collaboratorId: z.string().optional().openapi({
    description: "Only tasks where this user is a collaborator.",
  }),
  // Number("abc") is NaN, which used to reach the limit/offset clause unchecked.
  page: pagingNumber(1, 1_000_000).optional(),
  relatedPage: pagingNumber(1, 1_000_000).optional(),
  limit: pagingNumber(1, 100).optional(),
  sortBy: z
    .enum(["createdAt", "priority", "dueDate", "position", "title", "number"])
    .optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
  dueBefore: z.string().optional(),
  dueAfter: z.string().optional(),
  parentTaskId: z.string().optional().openapi({
    description: "Only the direct subtasks of this parent task.",
  }),
  isParentTask: z.enum(["true", "false"]).optional().openapi({
    description:
      "`true` for parent tasks only (flagged as parent or with subtasks); `false` for tasks that are not parents.",
  }),
});

export const bulkUpdateBody = z.object({
  taskIds: z.array(z.string()).min(1),
  operation: z.enum([
    "updateStatus",
    "updatePriority",
    "updateAssignee",
    "delete",
    "addLabel",
    "removeLabel",
    "updateDueDate",
  ]),
  value: z.string().nullable().optional().openapi({
    description:
      "The new value for the chosen operation. Unused by `delete`; null clears a due date. `updateAssignee` needs a user id (a task cannot be left unassigned) and rejects subtasks, which take their parent's assignee.",
  }),
});

export const createTaskBody = z.object({
  title: z.string(),
  description: z.string(),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  priority,
  status: z.string().openapi({ description: "The target column's slug." }),
  userId: z.string().optional().openapi({
    description:
      "The assignee, who must be a workspace member with access to the project. Required, except for a subtask (`parentTaskId`), which takes its parent's assignee when omitted; the request fails if that is not possible.",
  }),
  collaboratorIds: z.array(z.string().min(1)).max(50).optional().openapi({
    description:
      "Workspace members to add as collaborators. The assignee cannot also be a collaborator. For a subtask (`parentTaskId`), only people who already collaborate on the parent task.",
  }),
  draftAssetIds: z.array(z.string()).max(100).optional(),
  customFields: z
    .array(z.object({ fieldId: z.string(), value: z.string() }))
    .optional(),
  isParentTask: z.boolean().optional().openapi({
    description:
      "Marks the task as an explicit parent task, shown in the board's parent lane even with no subtasks yet.",
  }),
  parentTaskId: z.string().optional().openapi({
    description:
      "Creates the task as a subtask of this parent, atomically. The parent must not itself be a subtask, and cannot be combined with `isParentTask`.",
  }),
  integrationId: taskRepository.optional().openapi({
    description:
      "The connected GitHub repository (its integration ID) that receives this task's issue; null keeps the task out of GitHub, so it gets no issue, branch links or pull requests. When omitted, a subtask uses its parent's repository, and otherwise a project with exactly one GitHub repository uses that one.",
  }),
});

// A clientId refers to this batch; a taskId refers to a persisted task.
const bulkParentReference = z.union([
  z.strictObject({
    clientId: z.string().trim().min(1).max(128),
  }),
  z.strictObject({
    taskId: z.string().trim().min(1),
  }),
]);

export const bulkCreateTaskItem = createTaskBody
  .omit({
    parentTaskId: true,
  })
  .extend({
    clientId: z.string().trim().min(1).max(128),
    parent: bulkParentReference.optional(),
    labelIds: z
      .array(z.string().trim().min(1))
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "Duplicate label IDs are not allowed",
      })
      .optional(),
    customFields: z
      .array(
        z.strictObject({
          fieldId: z.string().trim().min(1),
          value: z.string(),
        }),
      )
      .refine(
        (fields) =>
          new Set(fields.map((field) => field.fieldId)).size === fields.length,
        { message: "Duplicate custom field IDs are not allowed" },
      )
      .optional(),
    userId: z.string().trim().min(1).optional(),
    draftAssetIds: z
      .array(z.string().trim().min(1))
      .max(100)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "Duplicate draft asset IDs are not allowed",
      })
      .optional(),
  })
  .strict();

export const bulkCreateTasksBody = z
  .object({
    dryRun: z.boolean().default(false),
    tasks: z.array(bulkCreateTaskItem).min(1).max(MAX_BULK_TASKS),
  })
  .strict();

export const bulkCreateSubtasksBody = z
  .object({
    dryRun: z.boolean().default(false),
    tasks: z
      .array(
        bulkCreateTaskItem.omit({
          parent: true,
          userId: true,
          isParentTask: true,
        }),
      )
      .min(1)
      .max(MAX_BULK_TASKS),
  })
  .strict();

const bulkLabelChanges = z
  .strictObject({
    add: z.array(z.string().trim().min(1)).min(1).optional(),
    remove: z.array(z.string().trim().min(1)).min(1).optional(),
  })
  .refine((labels) => labels.add !== undefined || labels.remove !== undefined, {
    message: "At least one label change is required",
  })
  .refine(
    (labels) => {
      const add = labels.add ?? [];
      const remove = labels.remove ?? [];

      return (
        new Set(add).size === add.length &&
        new Set(remove).size === remove.length
      );
    },
    { message: "Duplicate label IDs are not allowed" },
  )
  .refine(
    (labels) => {
      const remove = new Set(labels.remove ?? []);
      return !(labels.add ?? []).some((id) => remove.has(id));
    },
    { message: "A label cannot be added and removed simultaneously" },
  );

// Patch consumers must preserve omitted fields and clear nullable fields on null.
export const bulkTaskChanges = z
  .strictObject({
    title: z.string().optional(),
    description: z.string().optional(),
    status: z.string().min(1).optional(),
    priority: priority.optional(),
    // A task always has an assignee: it can be changed but never cleared.
    userId: z.string().trim().min(1).optional(),
    startDate: z.string().trim().min(1).nullable().optional(),
    dueDate: z.string().trim().min(1).nullable().optional(),
    customFields: z
      .array(
        z.strictObject({
          fieldId: z.string().trim().min(1),
          value: z.string(),
        }),
      )
      .min(1)
      .refine(
        (fields) =>
          new Set(fields.map((field) => field.fieldId)).size === fields.length,
        { message: "Duplicate custom field IDs are not allowed" },
      )
      .optional(),
    labels: bulkLabelChanges.optional(),
    integrationId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .nullable()
      .optional()
      .openapi({
        description:
          "The connected GitHub repository of the task's project that receives its issue, or null for none. Changing it closes the issue the task had in its old repository and removes that repository's branch and pull request links.",
      }),
  })
  .refine((changes) => Object.keys(changes).length > 0, {
    message: "At least one change is required",
  });

export const bulkUpdateTaskItem = z.strictObject({
  taskId: z.string().trim().min(1),
  changes: bulkTaskChanges,
});

export const bulkPatchTasksBody = z
  .strictObject({
    dryRun: z.boolean().default(false),
    tasks: z.array(bulkUpdateTaskItem).min(1).max(MAX_BULK_TASKS),
  })
  .refine(
    (body) =>
      new Set(body.tasks.map((task) => task.taskId)).size === body.tasks.length,
    { message: "Duplicate task IDs are not allowed" },
  );

// The route must decide when the key is required; header validation is unconditional.
export const bulkIdempotencyHeaders = z.object({
  "idempotency-key": z.string().trim().min(1).max(128).optional(),
});

export const updateTaskBody = z.object({
  title: z.string(),
  description: z.string().optional().openapi({
    description:
      "Omit to preserve the existing description when updating a list summary.",
  }),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  priority,
  status: z.string(),
  projectId: z.string(),
  position: z.number().int().min(0).max(MAX_TASK_POSITION),
  userId: z.string().optional(),
});

export const updateTaskHierarchyBody = z.object({
  isParentTask: z.boolean().openapi({
    description:
      "Turn the task into a parent task, or back into a regular task. A subtask cannot be a parent task, and a task with subtasks cannot stop being one.",
  }),
});

export const moveTaskBody = z.object({
  destinationProjectId: z.string(),
  destinationStatus: z.string().optional().openapi({
    description: "Defaults to the destination project's first column.",
  }),
});

export const importTasksBody = z.object({
  tasks: z.array(
    z.object({
      title: z.string(),
      description: z.string().optional(),
      status: z.string(),
      priority: z.string().optional(),
      startDate: z.string().nullable().optional(),
      dueDate: z.string().nullable().optional(),
      userId: z.string().nullable().optional(),
      collaboratorIds: z.array(z.string()).optional().openapi({
        description:
          "Collaborator user ids. Ones that cannot be assigned in the project, or that match the assignee, are skipped with a warning.",
      }),
    }),
  ),
});

export const updateStatusBody = z.object({ status: z.string() });
export const updatePriorityBody = z.object({ priority });
export const updateAssigneeBody = z.object({
  userId: z.string().min(1).openapi({
    description:
      "The new assignee. A task always has one, so it cannot be cleared.",
  }),
});
export const addCollaboratorsBody = z.object({
  userIds: z.array(z.string().min(1)).min(1).max(50).openapi({
    description:
      "Workspace members to add as collaborators. Already-added members are ignored.",
  }),
});
export const collaboratorParam = z.object({
  id: z.string(),
  userId: z.string(),
});
export const updateDueDateBody = z.object({ dueDate: z.string().optional() });
export const updateTitleBody = z.object({ title: z.string() });
export const updateDescriptionBody = z.object({ description: z.string() });

const surface = z.enum(["description", "comment"]).openapi({
  description: "Where the image is used, which decides how it is scoped.",
});

export const imageUploadBody = z.object({
  filename: z.string(),
  contentType: z.string(),
  size: z.number(),
  surface,
});

export const finalizeImageUploadBody = z.object({
  key: z
    .string()
    .openapi({ description: "The key returned when the URL was issued." }),
  filename: z.string(),
  contentType: z.string(),
  size: z.number(),
  surface,
});

export const descriptionPageQuery = z.object({
  offset: pagingNumber(0, 2_000_000_000, 0),
  version: z
    .string()
    .regex(/^[0-9]{1,10}$/)
    .optional(),
});
export const descriptionMatchesQuery = z.object({
  query: z.string().trim().min(1).max(256),
  after: z.string().min(1).max(128).optional(),
});

export const duplicateTaskBody = z.object({ title: z.string().optional() });

export const stagedImageUploadBody = imageUploadBody.extend({
  surface: z.literal("description"),
});
export const finalizeStagedImageUploadBody = finalizeImageUploadBody.extend({
  surface: z.literal("description"),
});

export const reorderTasksBody = z.object({
  projectId: z.string(),
  expectedTasks: z
    .array(
      z.object({
        id: z.string(),
        position: z.number().int().min(0).max(MAX_TASK_POSITION).nullable(),
        status: z.string(),
      }),
    )
    .optional()
    .describe(
      "Previous complete contents of the affected columns; stale snapshots return 409",
    ),
  tasks: z
    .array(
      z.object({
        id: z.string(),
        position: z.number().int().min(0).max(MAX_TASK_POSITION),
        status: z.string().optional(),
      }),
    )
    .min(1),
});

export const updateRepositoryBody = z.object({
  integrationId: taskRepository.openapi({
    description:
      "The connected GitHub repository (its integration ID) that receives the task's issue, or null to disconnect it: no issue, branch links or pull requests.",
  }),
});
