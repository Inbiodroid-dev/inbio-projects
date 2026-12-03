import { z } from "../openapi";

export const labelParam = z.object({ id: z.string() });

export const taskIdParam = z.object({ taskId: z.string() });

export const workspaceIdParam = z.object({ workspaceId: z.string() });

export const projectIdParam = z.object({ projectId: z.string() });

export const labelScopeQuery = z.object({
  scope: z
    .enum(["workspace", "project"])
    .optional()
    .describe(
      "Return only workspace labels or only project labels. Omit it to get both.",
    ),
});

export const labelName = z
  .string()
  .trim()
  .min(1, "Label name is required")
  .max(100, "Label name must be at most 100 characters");

const labelColor = z
  .string()
  .trim()
  .min(1, "Label color is required")
  .max(50, "Label color must be at most 50 characters");

export const createWorkspaceLabelBody = z.object({
  name: labelName,
  color: labelColor,
  workspaceId: z.string(),
  taskId: z
    .string()
    .optional()
    .describe("Create the label directly on this task."),
});

export const createProjectLabelBody = z.object({
  name: labelName,
  color: labelColor,
  taskId: z
    .string()
    .optional()
    .describe("Create the label directly on this task of the project."),
});

export const updateLabelBody = z.object({
  name: labelName,
  color: labelColor,
});

export const attachLabelBody = z.object({ taskId: z.string() });
