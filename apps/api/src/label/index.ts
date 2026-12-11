import {
  apiRouter,
  createRoute,
  errorResponse,
  jsonResponse,
} from "../openapi";
import { requireWorkspacePermission } from "../utils/require-workspace-permission";
import { workspaceAccess } from "../utils/workspace-access-middleware";
import assignLabelToTask from "./controllers/assign-label-to-task";
import createProjectLabel from "./controllers/create-project-label";
import createWorkspaceLabel from "./controllers/create-workspace-label";
import deleteLabel from "./controllers/delete-label";
import getLabel from "./controllers/get-label";
import getLabelsByProjectId from "./controllers/get-labels-by-project-id";
import getLabelsByTaskId from "./controllers/get-labels-by-task-id";
import getLabelsByWorkspaceId from "./controllers/get-labels-by-workspace-id";
import moveProjectLabelToWorkspace from "./controllers/move-project-label-to-workspace";
import unassignLabelFromTask from "./controllers/unassign-label-from-task";
import updateLabel from "./controllers/update-label";
import { requireLabelPermission } from "./require-label-permission";
import {
  pendingLabelDeletionSchema,
  labelSchema,
  scopedLabelsSchema,
  workspaceLabelsSchema,
} from "./response";
import {
  attachLabelBody,
  createProjectLabelBody,
  createWorkspaceLabelBody,
  labelParam,
  labelScopeQuery,
  projectIdParam,
  taskIdParam,
  updateLabelBody,
  workspaceIdParam,
} from "./schema";

const getTaskLabelsRoute = createRoute({
  method: "get",
  operationId: "getTaskLabels",
  path: "/task/{taskId}",
  tags: ["Labels"],
  summary: "Get task labels",
  description:
    "Get the labels assigned to a task, split into the labels owned by its project and the labels shared by the workspace.",
  middleware: [workspaceAccess.fromTaskId()] as const,
  request: { params: taskIdParam },
  responses: {
    200: jsonResponse("Labels of the task by scope", scopedLabelsSchema),
    403: errorResponse("No access to the project"),
    404: errorResponse("Task not found"),
  },
});

const getWorkspaceLabelsRoute = createRoute({
  method: "get",
  operationId: "getWorkspaceLabels",
  path: "/workspace/{workspaceId}",
  tags: ["Labels"],
  summary: "Get workspace labels",
  description:
    "Get the label catalog of a workspace: the workspace's own labels and the labels of every project the caller can open. Use scope to return only one of them.",
  middleware: [workspaceAccess.fromParam()] as const,
  request: { params: workspaceIdParam, query: labelScopeQuery },
  responses: {
    200: jsonResponse(
      "Workspace labels and project labels keyed by project",
      workspaceLabelsSchema,
    ),
    404: errorResponse("Workspace not found"),
  },
});

const getProjectLabelsRoute = createRoute({
  method: "get",
  operationId: "getProjectLabels",
  path: "/project/{projectId}",
  tags: ["Labels"],
  summary: "Get project labels",
  description:
    "Get the labels a project can use: its own labels and the labels shared by its workspace.",
  middleware: [workspaceAccess.fromProject("projectId")] as const,
  request: { params: projectIdParam },
  responses: {
    200: jsonResponse("Labels of the project by scope", scopedLabelsSchema),
    403: errorResponse("No access to the project"),
    404: errorResponse("Project not found"),
  },
});

const createWorkspaceLabelRoute = createRoute({
  method: "post",
  operationId: "createWorkspaceLabel",
  path: "/workspace",
  tags: ["Labels"],
  summary: "Create workspace label",
  description:
    "Create a label shared by every project of a workspace. Creating a name that already exists returns the existing label. If projects already have a label with that name the request fails with LABEL_NAME_CONFLICT and lists them, so one can be moved to the workspace instead.",
  middleware: [
    workspaceAccess.fromBody(),
    requireWorkspacePermission({ label: ["create"] }),
  ] as const,
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: createWorkspaceLabelBody } },
    },
  },
  responses: {
    200: jsonResponse("Label created successfully", labelSchema),
    400: errorResponse("Invalid body, or workspace ID could not be determined"),
    403: errorResponse("Missing label:create permission"),
    404: errorResponse("Workspace or task not found"),
    409: errorResponse(
      "The label is being deleted, or projects already use this name",
    ),
  },
});

const createProjectLabelRoute = createRoute({
  method: "post",
  operationId: "createProjectLabel",
  path: "/project/{projectId}",
  tags: ["Labels"],
  summary: "Create project label",
  description:
    "Create a label that belongs to one project. Requires permission to update the project. Creating a name the project already has returns the existing label. A workspace label with the same name wins: the request fails with LABEL_NAME_CONFLICT.",
  middleware: [
    workspaceAccess.fromProject("projectId"),
    requireWorkspacePermission({ project: ["update"] }),
  ] as const,
  request: {
    params: projectIdParam,
    body: {
      required: true,
      content: { "application/json": { schema: createProjectLabelBody } },
    },
  },
  responses: {
    200: jsonResponse("Label created successfully", labelSchema),
    400: errorResponse("Invalid body, or the task is not in the project"),
    403: errorResponse(
      "No access to the project, or missing project:update permission",
    ),
    404: errorResponse("Project or task not found"),
    409: errorResponse(
      "The label is being deleted, or a workspace label uses this name",
    ),
  },
});

const getLabelRoute = createRoute({
  method: "get",
  operationId: "getLabel",
  path: "/{id}",
  tags: ["Labels"],
  summary: "Get label",
  description: "Get a specific label by ID",
  middleware: [workspaceAccess.fromLabel()] as const,
  request: { params: labelParam },
  responses: {
    200: jsonResponse("Label details", labelSchema),
    403: errorResponse("No access to the project"),
    404: errorResponse("Label not found"),
  },
});

const attachLabelToTaskRoute = createRoute({
  method: "put",
  operationId: "attachLabelToTask",
  path: "/{id}/task",
  tags: ["Labels"],
  summary: "Attach label to task",
  description:
    "Attach an existing label to a task. A project label can only be attached to tasks of its project.",
  middleware: [
    workspaceAccess.fromLabel(),
    requireWorkspacePermission({ label: ["update"] }),
  ] as const,
  request: {
    params: labelParam,
    body: {
      required: true,
      content: { "application/json": { schema: attachLabelBody } },
    },
  },
  responses: {
    200: jsonResponse("Label attached to task successfully", labelSchema),
    400: errorResponse(
      "Label and task belong to different workspaces, or a project label and a task of another project",
    ),
    403: errorResponse(
      "No access to the project, or missing label:update permission",
    ),
    404: errorResponse("Label or task not found"),
    409: errorResponse("The workspace label is being deleted"),
  },
});

const detachLabelFromTaskRoute = createRoute({
  method: "delete",
  operationId: "detachLabelFromTask",
  path: "/{id}/task",
  tags: ["Labels"],
  summary: "Detach label from task",
  description: "Detach a label from its current task",
  middleware: [
    workspaceAccess.fromLabel(),
    requireWorkspacePermission({ label: ["update"] }),
  ] as const,
  request: { params: labelParam },
  responses: {
    200: jsonResponse("Label detached from task successfully", labelSchema),
    400: errorResponse("Label is not assigned to a task"),
    403: errorResponse(
      "No access to the project, or missing label:update permission",
    ),
    404: errorResponse("Label or task not found"),
  },
});

const updateLabelRoute = createRoute({
  method: "put",
  operationId: "updateLabel",
  path: "/{id}",
  tags: ["Labels"],
  summary: "Update label",
  description:
    "Rename or recolor a label. Workspace labels need label:update; project labels need permission to update the project. A name already used in the same scope, or across scopes, fails with LABEL_NAME_CONFLICT.",
  middleware: [
    workspaceAccess.fromLabel(),
    requireLabelPermission("update"),
  ] as const,
  request: {
    params: labelParam,
    body: {
      required: true,
      content: { "application/json": { schema: updateLabelBody } },
    },
  },
  responses: {
    200: jsonResponse("Label updated successfully", labelSchema),
    409: errorResponse("The label is being deleted, or its new name is taken"),
    400: errorResponse("Invalid body"),
    403: errorResponse(
      "No access to the project, or missing label:update permission",
    ),
    404: errorResponse("Label not found"),
  },
});

const moveProjectLabelToWorkspaceRoute = createRoute({
  method: "post",
  operationId: "moveProjectLabelToWorkspace",
  path: "/{id}/move-to-workspace",
  tags: ["Labels"],
  summary: "Move project label to workspace",
  description:
    "Turn a project label into a workspace label. Labels with the same name in other projects are merged into it and their tasks keep the label. If the workspace already has a label with that name, it wins and the project labels are merged into it. Requires permission to update projects and to create labels.",
  middleware: [
    workspaceAccess.fromLabel(),
    requireWorkspacePermission({ project: ["update"], label: ["create"] }),
  ] as const,
  request: { params: labelParam },
  responses: {
    200: jsonResponse("The workspace label", labelSchema),
    400: errorResponse("Only project labels can be moved"),
    403: errorResponse("No access to the project, or missing permissions"),
    404: errorResponse("Label not found"),
    409: errorResponse("A label with this name is being deleted"),
  },
});

const deleteLabelRoute = createRoute({
  method: "delete",
  operationId: "deleteLabel",
  path: "/{id}",
  tags: ["Labels"],
  summary: "Delete label",
  description:
    "Delete a label by ID. Large workspace cascades remove at most 25 task copies per request. Repeat DELETE with the same ID after HTTP 202 until HTTP 200 completes the operation. The persisted start boundary allows safe resumption after a disconnect. HTTP 429 asks the caller to retry later.",
  middleware: [
    workspaceAccess.fromLabel(),
    requireLabelPermission("delete"),
  ] as const,
  request: { params: labelParam },
  responses: {
    200: jsonResponse("Label deleted successfully", labelSchema),
    202: jsonResponse(
      "Deletion has more batches; repeat the same request",
      pendingLabelDeletionSchema,
    ),
    429: errorResponse("Deletion capacity is busy; retry after Retry-After"),
    403: errorResponse(
      "No access to the project, or missing label:delete permission",
    ),
    404: errorResponse("Label not found, or the label's task no longer exists"),
  },
});

const label = apiRouter()
  .openapi(getTaskLabelsRoute, async (c) => {
    const { taskId } = c.req.valid("param");
    return c.json(await getLabelsByTaskId(taskId), 200);
  })
  .openapi(getWorkspaceLabelsRoute, async (c) => {
    const { workspaceId } = c.req.valid("param");
    const { scope } = c.req.valid("query");
    return c.json(
      await getLabelsByWorkspaceId(workspaceId, c.get("userId"), scope),
      200,
    );
  })
  .openapi(getProjectLabelsRoute, async (c) => {
    const { projectId } = c.req.valid("param");
    return c.json(
      await getLabelsByProjectId(c.get("workspaceId"), projectId),
      200,
    );
  })
  .openapi(createWorkspaceLabelRoute, async (c) => {
    const { name, color, workspaceId, taskId } = c.req.valid("json");
    const userId = c.get("userId");
    return c.json(
      await createWorkspaceLabel(name, color, taskId, workspaceId, userId),
      200,
    );
  })
  .openapi(createProjectLabelRoute, async (c) => {
    const { projectId } = c.req.valid("param");
    const { name, color, taskId } = c.req.valid("json");
    const userId = c.get("userId");
    return c.json(
      await createProjectLabel(projectId, name, color, taskId, userId),
      200,
    );
  })
  .openapi(getLabelRoute, async (c) => {
    const { id } = c.req.valid("param");
    return c.json(await getLabel(id), 200);
  })
  .openapi(attachLabelToTaskRoute, async (c) => {
    const { id } = c.req.valid("param");
    const { taskId } = c.req.valid("json");
    const userId = c.get("userId");
    return c.json(await assignLabelToTask(id, taskId, userId), 200);
  })
  .openapi(detachLabelFromTaskRoute, async (c) => {
    const { id } = c.req.valid("param");
    const userId = c.get("userId");
    return c.json(await unassignLabelFromTask(id, userId), 200);
  })
  .openapi(updateLabelRoute, async (c) => {
    const { id } = c.req.valid("param");
    const { name, color } = c.req.valid("json");
    return c.json(await updateLabel(id, name, color), 200);
  })
  .openapi(moveProjectLabelToWorkspaceRoute, async (c) => {
    const { id } = c.req.valid("param");
    return c.json(await moveProjectLabelToWorkspace(id), 200);
  })
  .openapi(deleteLabelRoute, async (c) => {
    const { id } = c.req.valid("param");
    const userId = c.get("userId");
    const result = await deleteLabel(id, userId);
    if (result.pendingDeletion)
      return c.json({ ...result, pendingDeletion: true as const }, 202);
    return c.json(result, 200);
  });

export default label;
