import type { z } from "zod";
import db from "../../database";
import { taskRecurrenceTable } from "../../database/schema";
import { getProjectWorkspaceId } from "../../utils/assert-assignable-user";
import type { createRecurrenceBody } from "../schema";
import { toRule } from "../to-rule";
import {
  assertValidTemplate,
  assertWeekdays,
  firstOccurrence,
  parseDates,
  parseEndsAt,
  startTimeOf,
} from "./validate-recurrence";

type Body = z.output<typeof createRecurrenceBody>;

async function createRecurrence(body: Body, userId: string) {
  const { start, durationMinutes } = parseDates(body.startDate, body.dueDate);
  const startTime = startTimeOf(start, body.timeZone);
  const rule = toRule({
    frequency: body.frequency,
    interval: body.interval,
    weekdays: [...new Set(body.weekdays)].sort(),
    monthDay: body.monthDay,
    timeZone: body.timeZone,
    startTime,
    anchorAt: start,
  });
  assertWeekdays(rule);
  const endsAt = parseEndsAt(body.endsAt);
  const workspaceId = await getProjectWorkspaceId(body.projectId);
  await assertValidTemplate(body.projectId, workspaceId, body.template);

  const [created] = await db
    .insert(taskRecurrenceTable)
    .values({
      projectId: body.projectId,
      createdBy: userId,
      frequency: rule.frequency,
      interval: rule.interval,
      weekdays: rule.weekdays,
      monthDay: rule.monthDay,
      timeZone: rule.timeZone,
      startTime,
      anchorAt: start,
      durationMinutes,
      template: body.template,
      nextRunAt: firstOccurrence(rule),
      endsAt,
      enabled: body.enabled,
    })
    .returning();
  return created;
}

export default createRecurrence;
