import { HTTPException } from "hono/http-exception";
import {
  apiRouter,
  createRoute,
  errorResponse,
  jsonResponse,
} from "../openapi";
import { requireWorkspacePermission } from "../utils/require-workspace-permission";
import { workspaceAccess } from "../utils/workspace-access-middleware";
import applyRecurrenceToTask from "./controllers/apply-recurrence-to-task";
import createRecurrence from "./controllers/create-recurrence";
import deleteRecurrence from "./controllers/delete-recurrence";
import getRecurrencesByProject from "./controllers/get-recurrences-by-project";
import updateRecurrence from "./controllers/update-recurrence";
import { renderTitle, unknownPlaceholders } from "./title-template";
import { isValidTimeZone } from "./zoned-time";
import {
  applyResultSchema,
  recurrenceListSchema,
  recurrenceSchema,
  titlePreviewSchema,
} from "./response";
import {
  applyParams,
  createRecurrenceBody,
  projectIdParam,
  recurrenceIdParam,
  titlePreviewQuery,
  updateRecurrenceBody,
} from "./schema";

const listRoute = createRoute({
  method: "get",
  operationId: "getRecurrencesByProject",
  path: "/project/{projectId}",
  tags: ["Recurrences"],
  summary: "List recurring tasks",
  description:
    "The recurring task rules of a project, soonest next occurrence first. The template of a rule is not a task: it never appears on the board.",
  middleware: [
    workspaceAccess.fromProject("projectId"),
    requireWorkspacePermission({ task: ["read"] }),
  ] as const,
  request: { params: projectIdParam },
  responses: {
    200: jsonResponse("The project's recurrences", recurrenceListSchema),
    403: errorResponse("No access to the project, or missing task:read"),
    404: errorResponse("Project not found"),
  },
});

const titlePreviewRoute = createRoute({
  method: "get",
  operationId: "previewRecurrenceTitle",
  path: "/project/{projectId}/title-preview",
  tags: ["Recurrences"],
  summary: "Preview a recurring task's title",
  description:
    "Fills a title template for one occurrence, and lists the placeholders it does not know. The same rendering creates the real tasks, so the preview is what will be created.",
  middleware: [
    workspaceAccess.fromProject("projectId"),
    requireWorkspacePermission({ task: ["read"] }),
  ] as const,
  request: { params: projectIdParam, query: titlePreviewQuery },
  responses: {
    200: jsonResponse("The rendered title", titlePreviewSchema),
    400: errorResponse("Invalid date or time zone"),
    403: errorResponse("No access to the project, or missing task:read"),
    404: errorResponse("Project not found"),
  },
});

const createRoute_ = createRoute({
  method: "post",
  operationId: "createRecurrence",
  path: "/",
  tags: ["Recurrences"],
  summary: "Create a recurring task",
  description:
    "Schedules a task to be created again on every occurrence of a rule. `startDate` and `dueDate` are required and set when the first occurrence starts and how long each lasts. The assignee, column, collaborators, labels, custom fields and repository are validated against the project.",
  middleware: [
    workspaceAccess.fromProject("projectId"),
    requireWorkspacePermission({ task: ["create"] }),
  ] as const,
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: createRecurrenceBody } },
    },
  },
  responses: {
    200: jsonResponse("The created recurrence", recurrenceSchema),
    400: errorResponse(
      "Invalid dates, rule, title placeholder or template reference",
    ),
    403: errorResponse("No access to the project, or missing task:create"),
    404: errorResponse("Project not found"),
  },
});

const updateRoute = createRoute({
  method: "patch",
  operationId: "updateRecurrence",
  path: "/{id}",
  tags: ["Recurrences"],
  summary: "Edit or pause a recurring task",
  description:
    "Changes the rule, the template or `enabled`. Changing the rule, or resuming a paused one, looks forward from now: occurrences in between are not created. Send `startDate` and `dueDate` together.",
  middleware: [
    workspaceAccess.fromRecurrence("id"),
    requireWorkspacePermission({ task: ["update"] }),
  ] as const,
  request: {
    params: recurrenceIdParam,
    body: {
      required: true,
      content: { "application/json": { schema: updateRecurrenceBody } },
    },
  },
  responses: {
    200: jsonResponse("The updated recurrence", recurrenceSchema),
    400: errorResponse("Invalid dates, rule or template"),
    403: errorResponse("No access to the project, or missing task:update"),
    404: errorResponse("Recurrence not found"),
  },
});

const applyRoute = createRoute({
  method: "post",
  operationId: "applyRecurrenceToTask",
  path: "/{id}/apply/{taskId}",
  tags: ["Recurrences"],
  summary: "Complete a generated task from its recurrence",
  description:
    "Fills the details a generated task was created without (the ones listed in its `pendingSetup`) from the recurrence as it is now: collaborators, labels, custom fields or repository. Edit the recurrence first, then call this for the task already created. Details that are still empty stay pending.",
  middleware: [
    workspaceAccess.fromRecurrence("id"),
    requireWorkspacePermission({ task: ["update"] }),
  ] as const,
  request: { params: applyParams },
  responses: {
    200: jsonResponse("What is still pending on the task", applyResultSchema),
    403: errorResponse("No access to the project, or missing task:update"),
    404: errorResponse("Recurrence or task not found"),
  },
});

const deleteRoute = createRoute({
  method: "delete",
  operationId: "deleteRecurrence",
  path: "/{id}",
  tags: ["Recurrences"],
  summary: "Delete a recurring task",
  description:
    "Stops the rule. Tasks it already generated stay, no longer linked to it.",
  middleware: [
    workspaceAccess.fromRecurrence("id"),
    requireWorkspacePermission({ task: ["delete"] }),
  ] as const,
  request: { params: recurrenceIdParam },
  responses: {
    200: jsonResponse("The deleted recurrence", recurrenceSchema),
    403: errorResponse("No access to the project, or missing task:delete"),
    404: errorResponse("Recurrence not found"),
  },
});

const recurrence = apiRouter()
  .openapi(titlePreviewRoute, async (c) => {
    const { title, date, timeZone, count } = c.req.valid("query");
    const at = new Date(date);
    if (Number.isNaN(at.getTime()) || !isValidTimeZone(timeZone))
      throw new HTTPException(400, { message: "Invalid date or time zone" });
    return c.json(
      {
        title: renderTitle(title, at, timeZone, count),
        unknownPlaceholders: unknownPlaceholders(title),
      },
      200,
    );
  })
  .openapi(listRoute, async (c) =>
    c.json(await getRecurrencesByProject(c.req.valid("param").projectId), 200),
  )
  .openapi(createRoute_, async (c) =>
    c.json(await createRecurrence(c.req.valid("json"), c.get("userId")), 200),
  )
  .openapi(updateRoute, async (c) =>
    c.json(
      await updateRecurrence(c.req.valid("param").id, c.req.valid("json")),
      200,
    ),
  )
  .openapi(applyRoute, async (c) => {
    const { id, taskId } = c.req.valid("param");
    return c.json(
      await applyRecurrenceToTask(id, taskId, c.get("userId")),
      200,
    );
  })
  .openapi(deleteRoute, async (c) =>
    c.json(await deleteRecurrence(c.req.valid("param").id), 200),
  );

export default recurrence;
