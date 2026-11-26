import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { run } from "../utils/mcp-result.js";

type ToolClient = {
  json<T = unknown>(path: string, init?: RequestInit): Promise<T>;
};

type RegisterTool = <S extends z.ZodObject>(
  name: string,
  config: { description: string; inputSchema: S },
  callback: (args: z.output<S>) => Promise<CallToolResult>,
) => unknown;

const nonEmptyString = z.string().trim().min(1);

const VALUE_FORMAT =
  "Values are always strings: numbers as '2.5', booleans as 'true' or 'false', dates as ISO 8601, a dropdown as one of its options, and a multiselect as a JSON array string such as '[\"a\",\"b\"]'. An empty string clears an optional field.";

export const customFieldValuesSchema = z
  .array(z.object({ fieldId: nonEmptyString, value: z.string() }))
  .optional()
  .describe(
    `Custom field values to set on the new task (see list_custom_fields for the field IDs). ${VALUE_FORMAT}`,
  );

export function registerCustomFieldTools(
  registerTool: RegisterTool,
  client: ToolClient,
): void {
  registerTool(
    "list_custom_fields",
    {
      description:
        "List a project's custom field definitions: id, name, type (text, number, date, dropdown, boolean, multiselect), required, defaultValue and options.",
      inputSchema: z.object({ projectId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/custom-field/project/${encodeURIComponent(args.projectId)}`,
          { method: "GET" },
        ),
      ),
  );

  registerTool(
    "create_custom_field",
    {
      description:
        "Create a custom field in a project. dropdown needs at least one option and multiselect at least two. A required field needs a defaultValue, which is also applied to the project's existing tasks.",
      inputSchema: z.object({
        projectId: nonEmptyString,
        name: nonEmptyString,
        type: z.enum([
          "text",
          "number",
          "date",
          "dropdown",
          "boolean",
          "multiselect",
        ]),
        required: z.boolean().optional(),
        defaultValue: z.string().optional(),
        options: z
          .array(nonEmptyString)
          .optional()
          .describe("The allowed values of a dropdown or multiselect."),
      }),
    },
    async (args) =>
      run(() =>
        client.json("/api/custom-field", {
          method: "POST",
          body: JSON.stringify(args),
        }),
      ),
  );

  registerTool(
    "update_custom_field",
    {
      description:
        "Rename a custom field and/or edit the options of a dropdown or multiselect. Read the field with list_custom_fields first and send the COMPLETE option list: give each existing option its originalValue (its current text) so a rename carries over the values saved on tasks, and omit originalValue to add a new option. Options left out are removed, which fails while a task or the default value still uses them. The type and the required setting cannot be changed. Pass updatedAt from list_custom_fields to refuse the edit if someone changed the field meanwhile.",
      inputSchema: z.object({
        id: nonEmptyString,
        name: nonEmptyString.optional(),
        options: z
          .array(
            z.object({
              originalValue: z.string().optional(),
              value: nonEmptyString,
            }),
          )
          .optional(),
        updatedAt: z.string().datetime().optional(),
      }),
    },
    async ({ id, ...body }) =>
      run(() =>
        client.json(`/api/custom-field/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        }),
      ),
  );

  registerTool(
    "delete_custom_field",
    {
      description:
        "DESTRUCTIVE. Permanently delete a custom field and the value it holds on EVERY task of the project; this cannot be undone. Only call it after the user has explicitly approved deleting this specific field in the conversation, and only then pass confirm: true. The API also requires the project:update permission.",
      inputSchema: z.object({
        id: nonEmptyString,
        confirm: z.literal(
          true,
          "Deleting a custom field erases its values on every task. Ask the user to approve it explicitly, then pass confirm: true.",
        ),
      }),
    },
    async (args) =>
      run(() =>
        client.json(`/api/custom-field/${encodeURIComponent(args.id)}`, {
          method: "DELETE",
        }),
      ),
  );

  registerTool(
    "get_task_custom_fields",
    {
      description:
        "Get a task's custom field values together with their field definitions.",
      inputSchema: z.object({ taskId: nonEmptyString }),
    },
    async (args) =>
      run(() =>
        client.json(
          `/api/custom-field/task/${encodeURIComponent(args.taskId)}`,
          { method: "GET" },
        ),
      ),
  );

  registerTool(
    "set_task_custom_field",
    {
      description: `Set one custom field value on a task, replacing any previous value. ${VALUE_FORMAT}`,
      inputSchema: z.object({
        taskId: nonEmptyString,
        fieldId: nonEmptyString,
        value: z.string(),
      }),
    },
    async (args) =>
      run(() =>
        client.json("/api/custom-field/value", {
          method: "PUT",
          body: JSON.stringify(args),
        }),
      ),
  );
}
