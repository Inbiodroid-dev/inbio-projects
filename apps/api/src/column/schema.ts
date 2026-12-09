import { z } from "../openapi";

export const projectIdParam = z.object({ projectId: z.string() });

export const columnParam = z.object({ id: z.string() });

const columnColor = z
  .string()
  .trim()
  .min(1, "Column color cannot be empty")
  .max(50, "Column color must be at most 50 characters");

export const createColumnBody = z.object({
  name: z.string(),
  icon: z.string().optional(),
  color: columnColor.optional(),
  isFinal: z.boolean().optional(),
});

export const updateColumnBody = z.object({
  name: z.string().optional(),
  icon: z.string().nullable().optional(),
  color: columnColor.nullable().optional(),
  isFinal: z.boolean().optional(),
});

export const reorderColumnsBody = z.object({
  columns: z.array(z.object({ id: z.string(), position: z.number() })).openapi({
    description:
      "Every column keeps its new position. Columns from another project are rejected.",
  }),
});
