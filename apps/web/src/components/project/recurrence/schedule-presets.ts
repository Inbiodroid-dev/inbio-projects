export const SCHEDULE_PRESETS = [
  "everyNDays",
  "weekly",
  "weekStart",
  "weekEnd",
  "monthStart",
  "monthEnd",
  "monthly",
  "yearly",
] as const;

export type SchedulePreset = (typeof SCHEDULE_PRESETS)[number];

export type ScheduleFields = {
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  weekdays: number[];
  monthDay: number | null;
};

/** The rule fields behind a shortcut such as "start of the month". */
export function presetToFields(
  preset: SchedulePreset,
  interval: number,
): ScheduleFields {
  const every = Math.max(1, Math.floor(interval) || 1);
  switch (preset) {
    case "everyNDays":
      return {
        frequency: "daily",
        interval: every,
        weekdays: [],
        monthDay: null,
      };
    case "weekly":
      return {
        frequency: "weekly",
        interval: every,
        weekdays: [],
        monthDay: null,
      };
    case "weekStart":
      return {
        frequency: "weekly",
        interval: every,
        weekdays: [1],
        monthDay: null,
      };
    case "weekEnd":
      return {
        frequency: "weekly",
        interval: every,
        weekdays: [6, 7],
        monthDay: null,
      };
    case "monthStart":
      return {
        frequency: "monthly",
        interval: every,
        weekdays: [],
        monthDay: 1,
      };
    case "monthEnd":
      return {
        frequency: "monthly",
        interval: every,
        weekdays: [],
        monthDay: -1,
      };
    case "monthly":
      return {
        frequency: "monthly",
        interval: every,
        weekdays: [],
        monthDay: null,
      };
    case "yearly":
      return {
        frequency: "yearly",
        interval: every,
        weekdays: [],
        monthDay: null,
      };
  }
}

/** The shortcut a stored rule corresponds to; rules made through the API can fall outside them. */
export function fieldsToPreset(
  fields: Pick<ScheduleFields, "frequency" | "weekdays" | "monthDay">,
): SchedulePreset | null {
  const weekdays = [...fields.weekdays].sort((a, b) => a - b).join(",");
  if (fields.frequency === "daily") return "everyNDays";
  if (fields.frequency === "yearly")
    return fields.monthDay === null && weekdays === "" ? "yearly" : null;
  if (fields.frequency === "weekly") {
    if (weekdays === "") return "weekly";
    if (weekdays === "1") return "weekStart";
    if (weekdays === "6,7") return "weekEnd";
    return null;
  }
  if (fields.monthDay === 1) return "monthStart";
  if (fields.monthDay === -1) return "monthEnd";
  return fields.monthDay === null ? "monthly" : null;
}

export function sameSchedule(a: ScheduleFields, b: ScheduleFields) {
  return (
    a.frequency === b.frequency &&
    a.interval === b.interval &&
    a.monthDay === b.monthDay &&
    [...a.weekdays].sort().join() === [...b.weekdays].sort().join()
  );
}
