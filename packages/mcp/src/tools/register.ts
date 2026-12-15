import { registerBulkTaskTools } from "./bulk-task-tools.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { buildFullTaskUpdateBody } from "../kaneo/task-helpers.js";
import { errorResult, run } from "../utils/mcp-result.js";
import {
  customFieldValuesSchema,
  registerCustomFieldTools,
} from "./custom-field-tools.js";
import { registerProjectRepositoryTools } from "./project-repository-tools.js";
import { taskRepositorySchema } from "./task-repository.js";

export type ToolClient = {
  readonly usingApiKey?: boolean;
  json<T = unknown>(path: string, init?: RequestInit): Promise<T>;
};
export type ToolRegistrar = {
  registerTool(
    name: string,
    config: { description: string; inputSchema: z.ZodObject },
    callback: (args: unknown) => Promise<CallToolResult>,
  ): unknown;
};

const prioritySchema = z.enum([
  "no-priority",
  "low",
  "medium",
  "high",
  "urgent",
]);

const nonEmptyString = z.string().trim().min(1);
const optionalNonEmptyString = nonEmptyString.optional();
const isoDateTimeSchema = z.string().datetime({ offset: true });
const optionalIsoDateTimeSchema = isoDateTimeSchema.optional();
const nullableOptionalIsoDateTimeSchema = isoDateTimeSchema
  .nullable()
  .optional();
const hexColorSchema = z
  .string()
  .regex(
    /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/,
    "Expected a hex color like #FF6600",
  );

export function registerTools(
  server: ToolRegistrar,
  ctx: { client: ToolClient },
): void {
  const { client } = ctx;
  registerBulkTaskTools(server, client);
  const registerTool = <S extends z.ZodObject>(
    name: string,
    config: { description: string; inputSchema: S },
    callback: (args: z.output<S>) => Promise<CallToolResult>,
  ) =>
    server.registerTool(name, config, async (args) => {
      const parsed = config.inputSchema.safeParse(args);
      if (!parsed.success) return errorResult(z.prettifyError(parsed.error));
      return callback(parsed.data);
    });

  registerTool(
    "whoami",
    {
      description:
        "Return the current Kaneo user for the configured authentication method.",
      inputSchema: z.object({}),
    },
    async () =>
      run(() =>
        client.json(
          client.usingApiKey ? "/api/user/me" : "/api/auth/get-session",
          { method: "GET" },
        ),
      ),
  );

  registerTool(
    "list_workspaces",
    {
      description:
        "List workspaces (Better Auth organizations) the signed-in user can access.",
      inputSchema: z.object({}),
    },
    async () =>
      run(() => client.json("/api/auth/organization/list", { method: "GET" })),
  );

  registerTool(
    "list_projects",
    {
      description: "List projects in a workspace.",
      inputSchema: z.object({
        workspaceId: nonEmptyString.describe("Workspace ID"),
        includeArchived: z
          .boolean()
          .optional()
          .describe("Include archived projects"),
      }),
    },
    async (args) => {
      const { workspaceId, includeArchived } = args;
      const qs = new URLSearchParams({ workspaceId });
      if (includeArchived === true) {
        qs.set("includeArchived", "true");
      }
      return run(() =>
        client.json(`/api/project?${qs.toString()}`, { method: "GET" }),
      );
    },
  );

  registerTool(
    "get_project",
    {
      description: "Get a single project by ID.",
      inputSchema: z.object({ id: nonEmptyString }),
    },
    async (args) =>
      run(() => client.json(`/api/project/${encodeURIComponent(args.id)}`)),
  );

  registerTool(
    "create_project",
    {
      description:
        "Create a project in a workspace. Only workspace owners and admins can; members get a permission error. leadId (a workspace member's user id) is required.",
      inputSchema: z.object({
        name: nonEmptyString,
        workspaceId: nonEmptyString,
        icon: nonEmptyString,
        slug: nonEmptyString,
        leadId: nonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json("/api/project", {
          method: "POST",
          body: JSON.stringify({
            name: args.name,
            workspaceId: args.workspaceId,
            icon: args.icon,
            slug: args.slug,
            leadId: args.leadId,
          }),
        }),
      ),
  );

  registerTool(
    "update_project_lead",
    {
      description:
        "Set a project's lead. Every project must have one. Only the workspace owner or the current lead can change it; for a project with no lead yet, anyone allowed to update projects can set it. leadId is a workspace member's user id (see list_workspace_members).",
      inputSchema: z.object({
        id: nonEmptyString,
        leadId: nonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/project/${encodeURIComponent(args.id)}/lead`, {
          method: "PUT",
          body: JSON.stringify({ leadId: args.leadId }),
        }),
      ),
  );

  registerTool(
    "update_project",
    {
      description:
        "Update project metadata (PATCH-style: only provided fields are changed).",
      inputSchema: z.object({
        id: nonEmptyString,
        name: optionalNonEmptyString,
        icon: z.string().optional(),
        slug: optionalNonEmptyString,
        description: z.string().optional(),
        isPublic: z.boolean().optional(),
      }),
    },
    async (args) => {
      const { id, ...patch } = args;
      return run(async () => {
        const existing = (await client.json(
          `/api/project/${encodeURIComponent(id)}`,
          { method: "GET" },
        )) as Record<string, unknown>;
        const name =
          patch.name ??
          (typeof existing.name === "string" ? existing.name : "");
        if (!name) {
          throw new Error("Cannot update project: missing name.");
        }
        const icon =
          patch.icon !== undefined
            ? patch.icon
            : typeof existing.icon === "string"
              ? existing.icon
              : "Layout";
        const slug =
          patch.slug ??
          (typeof existing.slug === "string" ? existing.slug : "");
        if (!slug) {
          throw new Error("Cannot update project: missing slug.");
        }
        const description =
          patch.description !== undefined
            ? patch.description
            : typeof existing.description === "string"
              ? existing.description
              : "";
        const isPublic =
          patch.isPublic !== undefined
            ? patch.isPublic
            : typeof existing.isPublic === "boolean"
              ? existing.isPublic
              : false;

        const body = { name, icon, slug, description, isPublic };

        return client.json(`/api/project/${encodeURIComponent(id)}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
      });
    },
  );

  const listTasksSchema = z.object({
    projectId: nonEmptyString,
    status: optionalNonEmptyString,
    priority: prioritySchema.optional(),
    assigneeId: optionalNonEmptyString,
    collaboratorId: optionalNonEmptyString.describe(
      "Only tasks where this user is a collaborator.",
    ),
    page: z.number().int().min(1).max(1_000_000).optional(),
    relatedPage: z.number().int().min(1).max(1_000_000).optional(),
    limit: z.number().int().min(1).max(100).optional(),
    sortBy: z
      .enum(["createdAt", "priority", "dueDate", "position", "title", "number"])
      .optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
    dueBefore: optionalIsoDateTimeSchema,
    dueAfter: optionalIsoDateTimeSchema,
    parentTaskId: optionalNonEmptyString.describe(
      "Only the direct subtasks of this parent task.",
    ),
    isParentTask: z
      .boolean()
      .optional()
      .describe(
        "true: only parent tasks (flagged as parent or with subtasks). false: only tasks that are not parents.",
      ),
  });

  registerTool(
    "list_tasks",
    {
      description:
        "List a bounded page of tasks for a project (50 by default, maximum 100). Use pagination.totalPages and page to retrieve the rest; filters and sorting apply before pagination. For every task page, also follow relatedPage through pagination.relatedTotalPages for complete labels, links and column metadata. Each task carries isParentTask, subtaskCounts, parentTask and its collaborators; filter with parentTaskId to list a parent's subtasks or isParentTask to list only parents.",
      inputSchema: listTasksSchema,
    },
    async (args) => {
      const { projectId, ...rest } = args;
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(rest)) {
        if (v === undefined || v === null) {
          continue;
        }
        qs.set(k, String(v));
      }
      const q = qs.toString();
      const path = `/api/task/tasks/${encodeURIComponent(projectId)}${q ? `?${q}` : ""}`;
      return run(() => client.json(path, { method: "GET" }));
    },
  );

  registerTool(
    "list_assigned_tasks",
    {
      description:
        "List the caller's open tasks across a workspace's active projects, soonest due date first (at most 100; total counts all of them). role chooses which: 'assignee' (default) for tasks the caller is responsible for, or 'collaborator' for tasks where the caller is a collaborator. Set countOnly to get just the total.",
      inputSchema: z.object({
        workspaceId: nonEmptyString.describe("Workspace ID"),
        role: z
          .enum(["assignee", "collaborator"])
          .optional()
          .describe(
            "assignee (default): tasks the caller is responsible for. collaborator: tasks the caller collaborates on.",
          ),
        countOnly: z
          .boolean()
          .optional()
          .describe("Return only the total, without loading the tasks."),
      }),
    },
    async (args) => {
      const qs = new URLSearchParams({ workspaceId: args.workspaceId });
      if (args.role !== undefined) qs.set("role", args.role);
      if (args.countOnly === true) qs.set("countOnly", "true");
      return run(() =>
        client.json(`/api/task/assigned?${qs.toString()}`, { method: "GET" }),
      );
    },
  );

  registerTool(
    "get_ownership_gaps",
    {
      description:
        "List what still has no owner in a workspace, among the projects the caller can open: projects without a lead (up to 50, with id and name) and the number of open tasks without an assignee. Only work created before leads and assignees became required can appear. Fix them with update_project_lead and update_task (userId); find the tasks with list_tasks.",
      inputSchema: z.object({
        workspaceId: nonEmptyString.describe("Workspace ID"),
      }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/project/ownership-gaps?workspaceId=${encodeURIComponent(args.workspaceId)}`,
          { method: "GET" },
        ),
      ),
  );

  registerTool(
    "get_task",
    {
      description:
        "Get a task by ID, including its parentTask (when it is a subtask) and its subtasks (when it is a parent).",
      inputSchema: z.object({ taskId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/task/${encodeURIComponent(args.taskId)}`, {
          method: "GET",
        }),
      ),
  );

  registerTool(
    "get_task_by_ticket_id",
    {
      description:
        "Get one task by its ticket ID (project key and number, e.g. KAN-12). If multiple accessible tasks share the ID, provide workspaceId or projectId.",
      inputSchema: z.object({
        ticketId: nonEmptyString,
        workspaceId: optionalNonEmptyString,
        projectId: optionalNonEmptyString,
      }),
    },
    async ({ ticketId, workspaceId, projectId }) => {
      const query = new URLSearchParams();
      if (workspaceId) query.set("workspaceId", workspaceId);
      if (projectId) query.set("projectId", projectId);
      const suffix = query.toString();
      return run(() =>
        client.json(
          `/api/task/by-ticket-id/${encodeURIComponent(ticketId)}${suffix ? `?${suffix}` : ""}`,
          { method: "GET" },
        ),
      );
    },
  );

  registerTool(
    "create_task",
    {
      description:
        "Create a task in a project. It is created as a parent task (shown in the board's parent lane). To create a subtask under an existing parent, use create_subtask instead.",
      inputSchema: z.object({
        projectId: nonEmptyString,
        title: nonEmptyString,
        description: z.string(),
        priority: prioritySchema,
        status: nonEmptyString,
        startDate: optionalIsoDateTimeSchema,
        dueDate: optionalIsoDateTimeSchema,
        userId: nonEmptyString.describe(
          "The assignee's user id. Required: every task has an assignee.",
        ),
        isParentTask: z
          .boolean()
          .optional()
          .describe(
            "Defaults to true. Set false only for a standalone task that is not marked as a parent.",
          ),
        collaboratorIds: z
          .array(nonEmptyString)
          .max(50)
          .optional()
          .describe(
            "User ids of the people helping with it, added as collaborators. The assignee cannot also be a collaborator.",
          ),
        customFields: customFieldValuesSchema,
        integrationId: taskRepositorySchema,
      }),
    },
    async (args) => {
      const body: Record<string, unknown> = {
        title: args.title,
        description: args.description,
        priority: args.priority,
        status: args.status,
        isParentTask: args.isParentTask ?? true,
      };
      if (args.startDate !== undefined) {
        body.startDate = args.startDate;
      }
      if (args.dueDate !== undefined) {
        body.dueDate = args.dueDate;
      }
      body.userId = args.userId;
      if (args.collaboratorIds?.length) {
        body.collaboratorIds = args.collaboratorIds;
      }
      if (args.customFields !== undefined) {
        body.customFields = args.customFields;
      }
      if (args.integrationId !== undefined) {
        body.integrationId = args.integrationId;
      }
      return run(() =>
        client.json(`/api/task/${encodeURIComponent(args.projectId)}`, {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
    },
  );

  registerTool(
    "create_subtask",
    {
      description:
        "Create a subtask under an existing parent task, in one step. The parent must not itself be a subtask (subtasks are one level deep). The subtask is created in the parent's project unless projectId is given; status must be a column slug of that project (see list_project_columns). A subtask always has its parent's assignee, so there is no userId: pass collaboratorIds for the people helping with it, who must already collaborate on the parent task. The call fails if the parent's assignee cannot be assigned in the subtask's project.",
      inputSchema: z.object({
        parentTaskId: nonEmptyString,
        title: nonEmptyString,
        description: z.string(),
        priority: prioritySchema,
        status: nonEmptyString,
        projectId: optionalNonEmptyString.describe(
          "Defaults to the parent task's project.",
        ),
        startDate: optionalIsoDateTimeSchema,
        dueDate: optionalIsoDateTimeSchema,
        collaboratorIds: z
          .array(nonEmptyString)
          .max(50)
          .optional()
          .describe(
            "User ids of the people helping with it, added as collaborators. The assignee cannot also be a collaborator.",
          ),
        customFields: customFieldValuesSchema,
        integrationId: taskRepositorySchema.describe(
          "The integration ID (see list_project_repositories) of the connected GitHub repository that receives this subtask's issue; null keeps it out of GitHub, so it gets no issue, branch links or pull requests. Defaults to the parent's repository.",
        ),
      }),
    },
    async (args) =>
      run(async () => {
        const projectId =
          args.projectId ??
          (
            (await client.json(
              `/api/task/${encodeURIComponent(args.parentTaskId)}`,
              { method: "GET" },
            )) as { projectId?: unknown }
          ).projectId;
        if (typeof projectId !== "string" || !projectId) {
          throw new Error("Cannot find the parent task's project.");
        }
        const body: Record<string, unknown> = {
          title: args.title,
          description: args.description,
          priority: args.priority,
          status: args.status,
          parentTaskId: args.parentTaskId,
        };
        if (args.startDate !== undefined) body.startDate = args.startDate;
        if (args.dueDate !== undefined) body.dueDate = args.dueDate;
        if (args.collaboratorIds?.length)
          body.collaboratorIds = args.collaboratorIds;
        if (args.customFields !== undefined)
          body.customFields = args.customFields;
        if (args.integrationId !== undefined)
          body.integrationId = args.integrationId;
        return client.json(`/api/task/${encodeURIComponent(projectId)}`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      }),
  );

  registerTool(
    "duplicate_task",
    {
      description:
        "Duplicate a task in the same project, copying its fields and labels. Pass title to rename the copy. A duplicated subtask keeps its parent; a duplicated parent is copied without its subtasks. The copy keeps the assignee if that person can still hold the task; otherwise it goes to the project's lead, or to you when the project has none. Collaborators who can still open the project are copied.",
      inputSchema: z.object({
        taskId: nonEmptyString,
        title: optionalNonEmptyString,
      }),
    },
    async (args) => {
      const body: Record<string, string> = {};
      if (args.title !== undefined) {
        body.title = args.title;
      }
      return run(() =>
        client.json(`/api/task/duplicate/${encodeURIComponent(args.taskId)}`, {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
    },
  );

  const updateTaskSchema = z.object({
    taskId: nonEmptyString,
    title: optionalNonEmptyString,
    description: z.string().nullable().optional(),
    status: optionalNonEmptyString,
    priority: prioritySchema.optional(),
    projectId: optionalNonEmptyString,
    position: z.number().optional(),
    startDate: nullableOptionalIsoDateTimeSchema,
    dueDate: nullableOptionalIsoDateTimeSchema,
    userId: optionalNonEmptyString,
    integrationId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .nullable()
      .optional()
      .describe(
        "The integration ID (see list_project_repositories) of the connected GitHub repository the task belongs to; it must be one of the task's own project. null takes the task out of GitHub: no issue, branch links or pull requests. Changing it closes the issue the task had in its old repository and removes that repository's branch and pull request links, and creates a new issue in the new repository when the task matches its sync rules. If GitHub cannot close the old issue, the repository is not changed. Connecting or editing repositories is done in the web app.",
      ),
    isParentTask: z
      .boolean()
      .optional()
      .describe(
        "true turns the task into a parent task; false back into a regular task. A subtask cannot be a parent, and a task with subtasks cannot stop being one.",
      ),
  });

  registerTool(
    "update_task",
    {
      description:
        "Update any task fields in one call: title, description, priority, dates, position, status (column), userId (the assignee: it can be changed but never cleared, and a subtask's cannot be changed because it is its parent's; changing a parent's assignee changes its subtasks too), dueDate (null clears), integrationId (the task's GitHub repository, or null for none) and isParentTask. A task cannot become a subtask through an update: use create_subtask to create one. Only the fields you pass change. Use move_task to change project.",
      inputSchema: updateTaskSchema,
    },
    async (args) => {
      const {
        taskId,
        isParentTask,
        status,
        userId,
        dueDate,
        integrationId,
        ...fields
      } = args;
      const id = encodeURIComponent(taskId);
      const put = (path: string, body: unknown) =>
        client.json(`/api/task/${path}${id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });

      let existing: Record<string, unknown> | undefined;
      const getExisting = async () =>
        (existing ??= (await client.json(`/api/task/${id}`, {
          method: "GET",
        })) as Record<string, unknown>);

      // Each field group goes to the narrowest API route that owns it, so
      // permissions and side effects match the dedicated endpoints.
      const steps: Array<() => Promise<unknown>> = [];
      // First, so a repository change that GitHub rejects leaves the rest of
      // the update unapplied, and a status change in the same call acts on
      // the new repository.
      if (integrationId !== undefined) {
        steps.push(() => put("repository/", { integrationId }));
      }
      if (isParentTask !== undefined) {
        steps.push(() => put("hierarchy/", { isParentTask }));
      }
      if (Object.values(fields).some((value) => value !== undefined)) {
        steps.push(async () =>
          put("", buildFullTaskUpdateBody(await getExisting(), fields)),
        );
      }
      if (status !== undefined) {
        steps.push(() => put("status/", { status }));
      }
      if (userId !== undefined) {
        // Assigning needs task:assign, so only call it when the assignee
        // actually changes; resending the current one must not require it.
        steps.push(async () => {
          const current = (await getExisting()).userId ?? null;
          if (current === userId) return undefined;
          return put("assignee/", { userId });
        });
      }
      if (dueDate !== undefined) {
        steps.push(() => put("due-date/", dueDate === null ? {} : { dueDate }));
      }
      if (steps.length === 0) {
        return errorResult("Provide at least one field to update.");
      }
      return run(async () => {
        let result: unknown;
        for (const step of steps) {
          const stepResult = await step();
          if (stepResult !== undefined) result = stepResult;
        }
        return result ?? (await getExisting());
      });
    },
  );

  registerTool(
    "move_task",
    {
      description:
        "Move a task to another project (and optional column status). If the task's assignee cannot open the destination project, the task goes to that project's lead instead (and its subtasks follow); a subtask cannot be moved this way, because its assignee is its parent's. Collaborators who cannot open the destination project are removed.",
      inputSchema: z.object({
        taskId: nonEmptyString,
        destinationProjectId: nonEmptyString,
        destinationStatus: optionalNonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/task/move/${encodeURIComponent(args.taskId)}`, {
          method: "PUT",
          body: JSON.stringify({
            destinationProjectId: args.destinationProjectId,
            ...(args.destinationStatus !== undefined
              ? { destinationStatus: args.destinationStatus }
              : {}),
          }),
        }),
      ),
  );

  registerTool(
    "list_task_comments",
    {
      description: "List comments on a task.",
      inputSchema: z.object({ taskId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/comment/${encodeURIComponent(args.taskId)}`, {
          method: "GET",
        }),
      ),
  );

  registerTool(
    "create_task_comment",
    {
      description: "Add a comment to a task.",
      inputSchema: z.object({
        taskId: nonEmptyString,
        content: nonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/comment/${encodeURIComponent(args.taskId)}`, {
          method: "POST",
          body: JSON.stringify({ content: args.content }),
        }),
      ),
  );

  registerTool(
    "create_task_resource",
    {
      description: "Add an external URL resource to a task.",
      inputSchema: z.object({
        taskId: nonEmptyString,
        url: z
          .string()
          .url()
          .refine(
            (value) => /^https?:\/\//i.test(value),
            "URL must use http or https",
          ),
        title: optionalNonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/external-link/task/${encodeURIComponent(args.taskId)}`,
          {
            method: "POST",
            body: JSON.stringify({
              url: args.url,
              ...(args.title !== undefined ? { title: args.title } : {}),
            }),
          },
        ),
      ),
  );

  registerTool(
    "list_task_resources",
    {
      description:
        "List external URL resources and integration links on a task.",
      inputSchema: z.object({ taskId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/external-link/task/${encodeURIComponent(args.taskId)}`,
          {
            method: "GET",
          },
        ),
      ),
  );

  registerTool(
    "delete_task_resource",
    {
      description: "Delete a manually added external URL resource from a task.",
      inputSchema: z.object({
        taskId: nonEmptyString,
        resourceId: nonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/external-link/task/${encodeURIComponent(args.taskId)}/${encodeURIComponent(args.resourceId)}`,
          { method: "DELETE" },
        ),
      ),
  );

  registerTool(
    "update_task_comment",
    {
      description: "Update one of your comments on a task.",
      inputSchema: z.object({
        commentId: nonEmptyString,
        content: nonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/comment/${encodeURIComponent(args.commentId)}`, {
          method: "PUT",
          body: JSON.stringify({ content: args.content }),
        }),
      ),
  );

  registerTool(
    "add_task_collaborators",
    {
      description:
        "Add people as collaborators on a task, next to its assignee. The assignee cannot also be a collaborator, and each person must be a workspace member with access to the project. On a subtask, only people who already collaborate on its parent task can be added; add them to the parent first. People who already collaborate are ignored. Returns the task's collaborators.",
      inputSchema: z.object({
        taskId: nonEmptyString,
        userIds: z
          .array(nonEmptyString)
          .min(1)
          .max(50)
          .describe(
            "User ids of the people to add (see list_workspace_members).",
          ),
      }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/task/${encodeURIComponent(args.taskId)}/collaborators`,
          { method: "POST", body: JSON.stringify({ userIds: args.userIds }) },
        ),
      ),
  );

  registerTool(
    "remove_task_collaborator",
    {
      description:
        "Remove a collaborator from a task. Removing someone who is not a collaborator changes nothing; removing one from a parent task also removes them from its subtasks. Returns the task's collaborators.",
      inputSchema: z.object({
        taskId: nonEmptyString,
        userId: nonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/task/${encodeURIComponent(args.taskId)}/collaborators/${encodeURIComponent(args.userId)}`,
          { method: "DELETE" },
        ),
      ),
  );

  registerTool(
    "delete_task_comment",
    {
      description: "Delete one of your comments from a task.",
      inputSchema: z.object({ commentId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/comment/${encodeURIComponent(args.commentId)}`, {
          method: "DELETE",
        }),
      ),
  );

  registerTool(
    "list_workspace_labels",
    {
      description:
        "List the label catalog of a workspace: { workspace: [...], projects: { [projectId]: [...] } }. Workspace labels are shared by every project; project labels belong to one project. Pass scope to return only 'workspace' labels or only 'project' labels.",
      inputSchema: z.object({
        workspaceId: nonEmptyString,
        scope: z.enum(["workspace", "project"]).optional(),
      }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/label/workspace/${encodeURIComponent(args.workspaceId)}${
            args.scope ? `?scope=${args.scope}` : ""
          }`,
          { method: "GET" },
        ),
      ),
  );

  registerTool(
    "list_project_labels",
    {
      description:
        "List the labels a project can use: { project: [...], workspace: [...] }, its own labels and the workspace's shared ones.",
      inputSchema: z.object({ projectId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/label/project/${encodeURIComponent(args.projectId)}`,
          { method: "GET" },
        ),
      ),
  );

  registerTool(
    "create_label",
    {
      description:
        "Create a workspace label, shared by every project (optionally attach to a task). Names are unique ignoring case: an existing workspace label is returned as is, and a name already used by a project label fails with LABEL_NAME_CONFLICT (use move_project_label_to_workspace instead). For a label that belongs to one project use create_project_label.",
      inputSchema: z.object({
        name: nonEmptyString,
        color: hexColorSchema,
        workspaceId: nonEmptyString,
        taskId: optionalNonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json("/api/label/workspace", {
          method: "POST",
          body: JSON.stringify({
            name: args.name,
            color: args.color,
            workspaceId: args.workspaceId,
            ...(args.taskId !== undefined ? { taskId: args.taskId } : {}),
          }),
        }),
      ),
  );

  registerTool(
    "create_project_label",
    {
      description:
        "Create a label that belongs to one project (optionally attach to one of its tasks). Requires permission to update the project, which owners and admins have. A name already used by a workspace label fails with LABEL_NAME_CONFLICT: the workspace label wins.",
      inputSchema: z.object({
        projectId: nonEmptyString,
        name: nonEmptyString,
        color: hexColorSchema,
        taskId: optionalNonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/label/project/${encodeURIComponent(args.projectId)}`,
          {
            method: "POST",
            body: JSON.stringify({
              name: args.name,
              color: args.color,
              ...(args.taskId !== undefined ? { taskId: args.taskId } : {}),
            }),
          },
        ),
      ),
  );

  registerTool(
    "move_project_label_to_workspace",
    {
      description:
        "Turn a project label into a workspace label. Labels with the same name in other projects are merged into it and their tasks keep the label; an existing workspace label with that name wins and absorbs them.",
      inputSchema: z.object({ labelId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/label/${encodeURIComponent(args.labelId)}/move-to-workspace`,
          { method: "POST" },
        ),
      ),
  );

  registerTool(
    "update_label",
    {
      description:
        "Rename or recolor a label by ID. Pass name, color or both; whatever you leave out keeps its current value. Works for workspace and project labels (project labels need permission to update the project, which owners and admins have). Renaming to a name that already exists in the same scope fails with LABEL_NAME_CONFLICT.",
      inputSchema: z
        .object({
          labelId: nonEmptyString,
          name: optionalNonEmptyString,
          color: hexColorSchema.optional(),
        })
        .refine(
          (value) => value.name !== undefined || value.color !== undefined,
          {
            message: "Pass name, color or both",
          },
        ),
    },
    async (args) =>
      run(async () => {
        const path = `/api/label/${encodeURIComponent(args.labelId)}`;
        // The API replaces both fields, so fill in the one that was not given.
        const current =
          args.name === undefined || args.color === undefined
            ? ((await client.json(path, { method: "GET" })) as {
                name: string;
                color: string;
              })
            : undefined;
        return client.json(path, {
          method: "PUT",
          body: JSON.stringify({
            name: args.name ?? current?.name,
            color: args.color ?? current?.color,
          }),
        });
      }),
  );

  registerTool(
    "attach_label_to_task",
    {
      description:
        "Attach an existing label to a task. A project label can only be attached to tasks of its project.",
      inputSchema: z.object({
        labelId: nonEmptyString,
        taskId: nonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/label/${encodeURIComponent(args.labelId)}/task`, {
          method: "PUT",
          body: JSON.stringify({ taskId: args.taskId }),
        }),
      ),
  );

  registerTool(
    "detach_label_from_task",
    {
      description: "Detach a label from its current task.",
      inputSchema: z.object({ labelId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/label/${encodeURIComponent(args.labelId)}/task`, {
          method: "DELETE",
        }),
      ),
  );

  registerTool(
    "create_task_relation",
    {
      description:
        "Create a relation between two tasks. relationType: 'subtask' (sourceTaskId is the parent, targetTaskId the child), 'blocks' (sourceTaskId blocks targetTaskId), or 'related' (bidirectional). Subtask rules: one level only (a subtask cannot have subtasks), one parent per subtask, and a task created as a parent task cannot become a subtask. To create a new subtask directly use create_subtask; a task cannot be turned into a subtask by updating it. Linking a task as a subtask gives it its parent's assignee: whoever held it before stays on it as a collaborator.",
      inputSchema: z.object({
        sourceTaskId: nonEmptyString,
        targetTaskId: nonEmptyString,
        relationType: z.enum(["subtask", "blocks", "related"]),
      }),
    },
    async (args) =>
      run(() =>
        client.json("/api/task-relation", {
          method: "POST",
          body: JSON.stringify({
            sourceTaskId: args.sourceTaskId,
            targetTaskId: args.targetTaskId,
            relationType: args.relationType,
          }),
        }),
      ),
  );

  registerTool(
    "get_task_relations",
    {
      description:
        "List all relations (subtask/blocks/related) involving a task. For 'subtask', sourceTaskId is the parent and targetTaskId the child.",
      inputSchema: z.object({ taskId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/task-relation/${encodeURIComponent(args.taskId)}`, {
          method: "GET",
        }),
      ),
  );

  registerTool(
    "delete_task_relation",
    {
      description: "Delete a task relation by its relation ID.",
      inputSchema: z.object({ id: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/task-relation/${encodeURIComponent(args.id)}`, {
          method: "DELETE",
        }),
      ),
  );

  registerTool(
    "delete_label",
    {
      description:
        "Delete a task, workspace or project label by ID. Deleting a project label needs permission to update the project. Workspace and project label cascades resume automatically; repeat the tool if pendingDeletion remains true.",
      inputSchema: z.object({ id: nonEmptyString }),
    },
    async (args) =>
      run(async () => {
        let result: unknown;
        const signal = AbortSignal.timeout(10_000);
        // Bound work per tool call. The API persists the continuation boundary.
        for (let page = 0; page < 100; page++) {
          if (page > 0 && signal.aborted) break;
          try {
            result = await client.json(
              `/api/label/${encodeURIComponent(args.id)}`,
              { method: "DELETE", signal },
            );
          } catch (error) {
            if (signal.aborted && result) break;
            throw error;
          }
          if (
            !result ||
            typeof result !== "object" ||
            !("pendingDeletion" in result) ||
            !result.pendingDeletion
          )
            break;
        }
        return result;
      }),
  );

  registerTool(
    "list_workspace_members",
    {
      description:
        "List the members of a workspace. Use this to resolve the user ID an assignee tool expects.",
      inputSchema: z.object({ workspaceId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/workspace/${encodeURIComponent(args.workspaceId)}/members`,
        ),
      ),
  );

  registerTool(
    "search",
    {
      description:
        "Search across tasks, projects, workspaces, comments, and activities.",
      inputSchema: z.object({
        q: nonEmptyString.describe("Search query"),
        type: z
          .enum([
            "all",
            "tasks",
            "projects",
            "workspaces",
            "comments",
            "activities",
          ])
          .optional()
          .describe("Restrict results to one kind. Defaults to all."),
        workspaceId: optionalNonEmptyString.describe("Limit to one workspace"),
        projectId: optionalNonEmptyString.describe("Limit to one project"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe("Maximum results, 1 to 50. Defaults to 20."),
      }),
    },
    async (args) => {
      const qs = new URLSearchParams({ q: args.q });
      if (args.type) qs.set("type", args.type);
      if (args.workspaceId) qs.set("workspaceId", args.workspaceId);
      if (args.projectId) qs.set("projectId", args.projectId);
      if (args.limit !== undefined) qs.set("limit", String(args.limit));
      return run(() => client.json(`/api/search?${qs.toString()}`));
    },
  );

  registerTool(
    "list_project_columns",
    {
      description:
        "List a project's columns. Their slugs are the values create_task and update_task accept as a status.",
      inputSchema: z.object({ projectId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/column/${encodeURIComponent(args.projectId)}`),
      ),
  );

  registerTool(
    "delete_task",
    {
      description:
        "Delete a task by ID. Deleting a parent task also deletes all of its subtasks; deleting a subtask only removes that subtask.",
      inputSchema: z.object({ taskId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        // The API now always deletes subtasks; the flag keeps older servers,
        // where it was opt-in, from orphaning them.
        client.json(
          `/api/task/${encodeURIComponent(args.taskId)}?deleteSubtasks=true`,
          { method: "DELETE" },
        ),
      ),
  );

  registerTool(
    "list_task_time_entries",
    {
      description: "List the time entries logged against a task.",
      inputSchema: z.object({ taskId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/time-entry/task/${encodeURIComponent(args.taskId)}`),
      ),
  );

  registerTool(
    "get_time_entry",
    {
      description: "Get a single time entry by ID.",
      inputSchema: z.object({ id: nonEmptyString }),
    },
    async (args) =>
      run(() => client.json(`/api/time-entry/${encodeURIComponent(args.id)}`)),
  );

  registerTool(
    "create_time_entry",
    {
      description:
        "Log time against a task. Omit endTime to leave the entry running.",
      inputSchema: z.object({
        taskId: nonEmptyString,
        startTime: isoDateTimeSchema,
        endTime: optionalIsoDateTimeSchema,
        description: optionalNonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json("/api/time-entry", {
          method: "POST",
          body: JSON.stringify({
            taskId: args.taskId,
            startTime: args.startTime,
            ...(args.endTime ? { endTime: args.endTime } : {}),
            ...(args.description ? { description: args.description } : {}),
          }),
        }),
      ),
  );

  registerTool(
    "update_time_entry",
    {
      description:
        "Update a time entry. startTime is required; omitting endTime keeps the stored one. startTime cannot be later than the end time.",
      inputSchema: z.object({
        id: nonEmptyString,
        startTime: isoDateTimeSchema,
        endTime: optionalIsoDateTimeSchema,
        description: optionalNonEmptyString,
      }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/time-entry/${encodeURIComponent(args.id)}`, {
          method: "PUT",
          body: JSON.stringify({
            startTime: args.startTime,
            ...(args.endTime ? { endTime: args.endTime } : {}),
            ...(args.description ? { description: args.description } : {}),
          }),
        }),
      ),
  );

  registerTool(
    "list_task_activity",
    {
      description: "List a task's activity history.",
      inputSchema: z.object({ taskId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/activity/${encodeURIComponent(args.taskId)}`),
      ),
  );

  registerTool(
    "list_notifications",
    {
      description: "List the signed-in user's notifications.",
      inputSchema: z.object({}),
    },
    async () => run(() => client.json("/api/notification")),
  );

  registerCustomFieldTools(registerTool, client);
  registerProjectRepositoryTools(registerTool, client);
}
