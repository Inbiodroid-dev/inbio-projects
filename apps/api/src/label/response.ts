import { responseTimestamp, z } from "../openapi";

export const labelSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    color: z.string(),
    createdAt: responseTimestamp,
    updatedAt: responseTimestamp,
    deletionStartedAt: responseTimestamp.nullable().optional(),
    taskId: z.string().nullable(),
    workspaceId: z.string().nullable(),
    projectId: z
      .string()
      .nullable()
      .describe("The project that owns the label; null for a workspace label."),
  })
  .openapi("Label");

export const labelListSchema = z.array(labelSchema);

export const pendingLabelDeletionSchema = labelSchema
  .extend({ pendingDeletion: z.literal(true) })
  .openapi("PendingLabelDeletion");

export const scopedLabelsSchema = z
  .object({
    project: labelListSchema.describe("Labels that belong to the project."),
    workspace: labelListSchema.describe("Labels shared by the workspace."),
  })
  .openapi("ScopedLabels");

export const workspaceLabelsSchema = z
  .object({
    workspace: labelListSchema.describe("Labels shared by the workspace."),
    projects: z
      .record(z.string(), labelListSchema)
      .describe("Project labels keyed by project ID, for accessible projects."),
  })
  .openapi("WorkspaceLabels");
