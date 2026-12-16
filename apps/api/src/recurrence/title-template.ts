import { localParts } from "./zoned-time";

export const TITLE_PLACEHOLDERS = ["YYYY", "MM", "DD", "WW", "n"] as const;
const KNOWN = new Set<string>(TITLE_PLACEHOLDERS);

/** The placeholders in a title that the template does not know, in order. */
export function unknownPlaceholders(template: string) {
  return [...template.matchAll(/\{([^{}]*)\}/g)]
    .map((match) => match[1] ?? "")
    .filter((name) => !KNOWN.has(name));
}

/** ISO 8601 week number of a calendar date. */
function isoWeek(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7);
}

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * The title of one generated task. Date placeholders use the occurrence's
 * local date; {n} is the 1-based count of occurrences.
 */
export function renderTitle(
  template: string,
  occurrence: Date,
  timeZone: string,
  count: number,
) {
  const { year, month, day } = localParts(occurrence, timeZone);
  const values: Record<string, string> = {
    YYYY: String(year),
    MM: pad(month),
    DD: pad(day),
    WW: pad(isoWeek(year, month, day)),
    n: String(count),
  };
  return template.replace(
    /\{([^{}]*)\}/g,
    (whole, name: string) => values[name] ?? whole,
  );
}
