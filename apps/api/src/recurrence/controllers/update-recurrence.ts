import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type { z } from "zod";
import db from "../../database";
import { taskRecurrenceTable } from "../../database/schema";
import { getProjectWorkspaceId } from "../../utils/assert-assignable-user";
import { nextOccurrence } from "../next-occurrence";
import type { updateRecurrenceBody } from "../schema";
import { recurrenceTemplateSchema } from "../template";
import { toRule } from "../to-rule";
import {
  assertValidTemplate,
  assertWeekdays,
  parseDates,
  parseEndsAt,
  startTimeOf,
} from "./validate-recurrence";

type Body = z.output<typeof updateRecurrenceBody>;

async function updateRecurrence(id: string, body: Body) {
  const [current] = await db
    .select()
    .from(taskRecurrenceTable)
    .where(eq(taskRecurrenceTable.id, id))
    .limit(1);
  if (!current)
    throw new HTTPException(404, { message: "Recurrence not found" });

  const dates =
    body.startDate !== undefined && body.dueDate !== undefined
      ? parseDates(body.startDate, body.dueDate)
      : null;
  const timeZone = body.timeZone ?? current.timeZone;
  const anchorAt = dates?.start ?? current.anchorAt;
  const rule = toRule({
    frequency: body.frequency ?? current.frequency,
    interval: body.interval ?? current.interval,
    weekdays: body.weekdays
      ? [...new Set(body.weekdays)].sort()
      : current.weekdays,
    monthDay: body.monthDay === undefined ? current.monthDay : body.monthDay,
    timeZone,
    startTime:
      dates || body.timeZone
        ? startTimeOf(anchorAt, timeZone)
        : current.startTime,
    anchorAt,
  });
  assertWeekdays(rule);

  const template = recurrenceTemplateSchema.parse({
    ...current.template,
    ...body.template,
  });
  if (body.template) {
    await assertValidTemplate(
      current.projectId,
      await getProjectWorkspaceId(current.projectId),
      template,
    );
  }

  const scheduleChanged =
    body.frequency !== undefined ||
    body.interval !== undefined ||
    body.weekdays !== undefined ||
    body.monthDay !== undefined ||
    body.timeZone !== undefined ||
    dates !== null;
  const resumed = body.enabled === true && !current.enabled;
  // A changed rule or a resume looks forward from now: nothing is backfilled.
  const nextRunAt =
    scheduleChanged || resumed
      ? (nextOccurrence(
          rule,
          new Date(Math.max(Date.now(), anchorAt.getTime() - 1)),
        ) ?? current.nextRunAt)
      : current.nextRunAt;

  const [updated] = await db
    .update(taskRecurrenceTable)
    .set({
      frequency: rule.frequency,
      interval: rule.interval,
      weekdays: rule.weekdays,
      monthDay: rule.monthDay,
      timeZone: rule.timeZone,
      startTime: rule.startTime,
      anchorAt,
      durationMinutes: dates?.durationMinutes ?? current.durationMinutes,
      template,
      nextRunAt,
      endsAt:
        body.endsAt === undefined ? current.endsAt : parseEndsAt(body.endsAt),
      enabled: body.enabled ?? current.enabled,
    })
    .where(eq(taskRecurrenceTable.id, id))
    .returning();
  return updated;
}

export default updateRecurrence;
