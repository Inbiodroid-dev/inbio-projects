import { z } from "../openapi";

export const projectIdParam = z.object({
  projectId: z.string(),
});

export const taskIdParam = z.object({
  taskId: z.string(),
});

export const customFieldIdParam = z.object({
  id: z.string(),
});

export const createCustomFieldBody = z.object({
  projectId: z.string(),
  name: z.string(),
  type: z.enum([
    "text",
    "number",
    "date",
    "dropdown",
    "boolean",
    "multiselect",
  ]),
  required: z.boolean().optional().default(false),
  defaultValue: z.string().optional(),
  options: z.array(z.string()).optional(),
});

export const reorderCustomFieldsBody = z.object({
  fields: z.array(
    z.object({
      id: z.string(),
      position: z.number(),
    }),
  ),
});

export const setCustomFieldValueBody = z.object({
  taskId: z.string(),
  fieldId: z.string(),
  value: z.string(),
});

export const updateCustomFieldBody = z
  .object({
    name: z.string().trim().min(1).optional().openapi({
      description: "The new name of the field.",
    }),
    options: z
      .array(
        z.object({
          originalValue: z.string().optional().openapi({
            description:
              "The option's current text. Set it to rename or keep an option, so task selections carry over. Omit it to add a new option.",
          }),
          value: z.string().trim().min(1).openapi({
            description: "The option's text after the edit.",
          }),
        }),
      )
      .optional()
      .openapi({
        description:
          "The complete list of options after the edit, in order. Existing options left out are removed, which fails while a task or the default value still uses them.",
      }),
    updatedAt: z.iso.datetime().optional().openapi({
      description:
        "The `updatedAt` of the definition you last read. The edit is rejected with 409 if the field has changed since.",
    }),
  })
  .strict()
  .refine((body) => body.name !== undefined || body.options !== undefined, {
    message: "Provide a name, options, or both",
  });
