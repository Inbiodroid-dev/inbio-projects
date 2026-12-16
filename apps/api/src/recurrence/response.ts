import { nullableResponseTimestamp, responseTimestamp, z } from "../openapi";
import { recurrenceTemplateSchema } from "./template";

export const recurrenceSchema = z
  .object({
    id: z.string(),
    projectId: z.string(),
    createdBy: z.string().nullable(),
    frequency: z.enum(["daily", "weekly", "monthly", "yearly"]),
    interval: z.number(),
    weekdays: z.array(z.number()),
    monthDay: z.number().nullable(),
    timeZone: z.string(),
    startTime: z.string(),
    anchorAt: responseTimestamp,
    durationMinutes: z.number(),
    template: recurrenceTemplateSchema,
    nextRunAt: responseTimestamp,
    lastRunAt: nullableResponseTimestamp,
    endsAt: nullableResponseTimestamp,
    enabled: z.boolean(),
    createdAt: responseTimestamp,
    updatedAt: responseTimestamp,
  })
  .openapi("Recurrence");

export const recurrenceListSchema = z.array(recurrenceSchema);

export const applyResultSchema = z
  .object({
    id: z.string(),
    pendingSetup: z.array(z.string()),
  })
  .openapi("RecurrenceApplyResult");

export const titlePreviewSchema = z
  .object({
    title: z.string(),
    unknownPlaceholders: z.array(z.string()),
  })
  .openapi("RecurrenceTitlePreview");
