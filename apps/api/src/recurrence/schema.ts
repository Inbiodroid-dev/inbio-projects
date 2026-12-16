import { z } from "../openapi";
import {
  recurrenceTemplateSchema,
  recurrenceTemplateUpdateSchema,
} from "./template";

export const projectIdParam = z.object({ projectId: z.string() });
export const recurrenceIdParam = z.object({ id: z.string() });
export const applyParams = z.object({ id: z.string(), taskId: z.string() });

const schedule = {
  frequency: z.enum(["daily", "weekly", "monthly", "yearly"]).openapi({
    description: "The unit of the rule: every N days, weeks, months or years.",
  }),
  interval: z.number().int().min(1).max(1000).default(1).openapi({
    description:
      "Every N units, counted from the start date. 2 with `weekly` is every other week.",
  }),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).default([]).openapi({
    description:
      "Weekly rules: ISO weekdays, 1 Monday to 7 Sunday. Empty uses the start date's weekday.",
  }),
  monthDay: z.number().int().min(-1).max(31).nullable().default(null).openapi({
    description:
      "Monthly and yearly rules: the day of the month, 1 to 31 (short months use their last day), or -1 for the last day. Null uses the start date's day.",
  }),
  timeZone: z.string().default("UTC").openapi({
    description:
      "IANA time zone the rule is evaluated in, such as America/Mexico_City.",
  }),
  startDate: z.string().openapi({
    description:
      "ISO 8601 start of the first occurrence. Required: every occurrence starts at this local time of day.",
  }),
  dueDate: z.string().openapi({
    description:
      "ISO 8601 end of the first occurrence. Required and after `startDate`: it sets how long each generated task lasts.",
  }),
  endsAt: z.string().nullable().default(null).openapi({
    description: "ISO 8601 moment after which no more tasks are generated.",
  }),
};

export const createRecurrenceBody = z.object({
  projectId: z.string(),
  ...schedule,
  template: recurrenceTemplateSchema.openapi({
    description:
      "The task each occurrence creates. `title` may use {YYYY}, {MM}, {DD}, {WW} and {n}. Fields listed in `required` that are empty create the task flagged as pending setup.",
  }),
  enabled: z.boolean().default(true),
});

export const updateRecurrenceBody = z
  .object({
    frequency: schedule.frequency,
    interval: schedule.interval,
    weekdays: schedule.weekdays,
    monthDay: schedule.monthDay,
    timeZone: schedule.timeZone,
    startDate: schedule.startDate,
    dueDate: schedule.dueDate,
    endsAt: schedule.endsAt,
    template: recurrenceTemplateUpdateSchema,
    enabled: z.boolean(),
  })
  .partial()
  .refine(
    (body) => (body.startDate === undefined) === (body.dueDate === undefined),
    {
      message: "startDate and dueDate must be changed together",
    },
  );

export const titlePreviewQuery = z.object({
  title: z.string().max(500),
  date: z.string().openapi({
    description:
      "ISO 8601 moment of the occurrence to preview, usually the start date.",
  }),
  timeZone: z.string().default("UTC"),
  count: z.coerce.number().int().min(1).max(100_000).default(1).openapi({
    description: "The value {n} takes.",
  }),
});
