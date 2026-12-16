import type { taskRecurrenceTable } from "../database/schema";
import type { RecurrenceRule } from "./next-occurrence";

/** The scheduling fields of a stored recurrence, as the rule the helpers take. */
export function toRule(
  row: Pick<
    typeof taskRecurrenceTable.$inferSelect,
    | "frequency"
    | "interval"
    | "weekdays"
    | "monthDay"
    | "timeZone"
    | "startTime"
    | "anchorAt"
  >,
): RecurrenceRule {
  return {
    frequency: row.frequency,
    interval: row.interval,
    weekdays: row.weekdays,
    monthDay: row.monthDay,
    timeZone: row.timeZone,
    startTime: row.startTime,
    anchorAt: row.anchorAt,
  };
}
