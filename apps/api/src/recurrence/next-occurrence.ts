import { daysInMonth, localParts, localToUtc } from "./zoned-time";

export type RecurrenceRule = {
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  /** Weekly: 1 (Monday) to 7 (Sunday). Empty uses the anchor's weekday. */
  weekdays: number[];
  /** Monthly and yearly: 1 to 31, or -1 for the last day. Null uses the anchor's day. */
  monthDay: number | null;
  timeZone: string;
  /** Local time of day, HH:mm. */
  startTime: string;
  /** The first occurrence; intervals count from it. */
  anchorAt: Date;
};

type LocalDate = { year: number; month: number; day: number; weekday: number };

const DAY = 86_400_000;
const epochDay = (date: { year: number; month: number; day: number }) =>
  Math.floor(Date.UTC(date.year, date.month - 1, date.day) / DAY);

function fromEpochDay(day: number): LocalDate {
  const date = new Date(day * DAY);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: date.getUTCDay() === 0 ? 7 : date.getUTCDay(),
  };
}

/** Whether a local calendar date is one of the rule's occurrence days. */
function occursOn(rule: RecurrenceRule, anchor: LocalDate, date: LocalDate) {
  const since = epochDay(date) - epochDay(anchor);
  if (since < 0) return false;
  if (rule.frequency === "daily") return since % rule.interval === 0;
  if (rule.frequency === "weekly") {
    const anchorWeek = epochDay(anchor) - (anchor.weekday - 1);
    const weeks = Math.floor((epochDay(date) - anchorWeek) / 7);
    const days = rule.weekdays.length ? rule.weekdays : [anchor.weekday];
    return weeks % rule.interval === 0 && days.includes(date.weekday);
  }
  const wanted = rule.monthDay ?? anchor.day;
  const last = daysInMonth(date.year, date.month);
  const day = wanted === -1 ? last : Math.min(wanted, last);
  if (date.day !== day) return false;
  if (rule.frequency === "monthly") {
    const months = (date.year - anchor.year) * 12 + (date.month - anchor.month);
    return months % rule.interval === 0;
  }
  return (
    date.month === anchor.month &&
    (date.year - anchor.year) % rule.interval === 0
  );
}

/**
 * The first occurrence strictly after a moment, or null when the rule has no
 * further occurrence within a generous search window.
 */
export function nextOccurrence(rule: RecurrenceRule, after: Date): Date | null {
  const [hour = 0, minute = 0] = rule.startTime.split(":").map(Number);
  const anchor = localParts(rule.anchorAt, rule.timeZone);
  const from = localParts(
    new Date(Math.max(after.getTime(), rule.anchorAt.getTime())),
    rule.timeZone,
  );
  const first = epochDay(from) - 1;
  // A yearly rule every N years can be N years away; the other kinds are closer.
  const limit = 366 * rule.interval + 366;
  for (let offset = 0; offset <= limit; offset += 1) {
    const date = fromEpochDay(first + offset);
    if (!occursOn(rule, anchor, date)) continue;
    const at = localToUtc(
      date.year,
      date.month,
      date.day,
      hour,
      minute,
      rule.timeZone,
    );
    if (at > after && at >= rule.anchorAt) return at;
  }
  return null;
}
