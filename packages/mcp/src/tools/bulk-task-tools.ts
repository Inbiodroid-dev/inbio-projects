import { z } from "zod";
import { errorResult, run } from "../utils/mcp-result.js";
import type { ToolClient, ToolRegistrar } from "./register.js";
import { taskRepositorySchema } from "./task-repository.js";

const id = z.string().trim().min(1);
const priority = z.enum(["no-priority", "low", "medium", "high", "urgent"]);
const customFields = z.array(
  z.strictObject({ fieldId: id, value: z.string() }),
);
const createTask = z.strictObject({
  clientId: id.max(128),
  title: z.string(),
  description: z.string(),
  status: z.string(),
  priority,
  userId: id.optional(),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  isParentTask: z.boolean().optional(),
  draftAssetIds: z.array(id).max(100).optional(),
  customFields: customFields.optional(),
  labelIds: z.array(id).optional(),
  integrationId: taskRepositorySchema,
  parent: z
    .union([
      z.strictObject({ clientId: id.max(128) }),
      z.strictObject({ taskId: id }),
    ])
    .optional(),
});
const changes = z.strictObject({
  title: z.string().optional(),
  description: z.string().optional(),
  status: z.string().min(1).optional(),
  priority: priority.optional(),
  userId: id.optional(),
  startDate: id.nullable().optional(),
  dueDate: id.nullable().optional(),
  customFields: customFields.optional(),
  integrationId: taskRepositorySchema.describe(
    "The integration ID (see list_project_repositories) of the connected GitHub repository, from the task's own project, that receives the task's issue; null takes the task out of GitHub. Changing it closes the issue the task had in its old repository and removes that repository's branch and pull request links; if GitHub cannot close one, the whole batch fails and nothing changes. Omit to keep the task's repository.",
  ),
  labels: z
    .strictObject({
      add: z.array(id).optional(),
      remove: z.array(id).optional(),
    })
    .optional(),
});
const common = {
  projectId: id,
  dryRun: z.boolean().optional(),
  idempotencyKey: id
    .max(128)
    .optional()
    .describe(
      "Required for execution; reuse exactly the same key and payload for retries. Dry runs do not consume a key.",
    ),
};
const createSchema = z.object({
  ...common,
  tasks: z.array(createTask).min(1).max(500),
});
const updateSchema = z.object({
  ...common,
  tasks: z
    .array(z.strictObject({ taskId: id, changes }))
    .min(1)
    .max(500),
});

export function registerBulkTaskTools(
  server: ToolRegistrar,
  client: ToolClient,
) {
  for (const [name, method, schema, description] of [
    [
      "bulk_create_tasks",
      "POST",
      createSchema,
      "Atomically create up to 500 tasks in one project. Refer to a batch parent with parent.clientId or an existing parent with parent.taskId; subtasks are one level. Use dryRun to validate, and reuse the idempotency key on retry.",
    ],
    [
      "bulk_update_tasks",
      "PATCH",
      updateSchema,
      "Atomically update up to 500 tasks in one project with independent changes. Omitted properties are preserved; null clears nullable fields. Use dryRun to validate and reuse the idempotency key on retry.",
    ],
  ] as const) {
    server.registerTool(
      name,
      { description, inputSchema: schema },
      async (raw) => {
        const parsed = schema.safeParse(raw);
        if (!parsed.success) return errorResult(z.prettifyError(parsed.error));
        const { projectId, idempotencyKey, ...body } = parsed.data;
        return run(() =>
          client.json(`/api/task/bulk/${encodeURIComponent(projectId)}`, {
            method,
            ...(idempotencyKey
              ? { headers: { "Idempotency-Key": idempotencyKey } }
              : {}),
            body: JSON.stringify(body),
          }),
        );
      },
    );
  }
}
