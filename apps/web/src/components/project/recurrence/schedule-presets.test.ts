import { describe, expect, it } from "vite-plus/test";
import {
  fieldsToPreset,
  presetToFields,
  SCHEDULE_PRESETS,
  sameSchedule,
} from "./schedule-presets";

describe("schedule presets", () => {
  it("maps every shortcut onto rule fields and back", () => {
    for (const preset of SCHEDULE_PRESETS)
      expect(fieldsToPreset(presetToFields(preset, 1))).toBe(preset);
  });

  it("uses the last day of the month for 'end of month'", () => {
    expect(presetToFields("monthEnd", 1)).toMatchObject({
      frequency: "monthly",
      monthDay: -1,
    });
  });

  it("treats the weekend as Saturday and Sunday", () => {
    expect(presetToFields("weekEnd", 1).weekdays).toEqual([6, 7]);
  });

  it("keeps the interval and never lets it fall below 1", () => {
    expect(presetToFields("everyNDays", 10).interval).toBe(10);
    expect(presetToFields("everyNDays", 0).interval).toBe(1);
    expect(presetToFields("everyNDays", Number.NaN).interval).toBe(1);
  });

  it("returns null for a rule the shortcuts do not cover", () => {
    expect(
      fieldsToPreset({ frequency: "weekly", weekdays: [2, 4], monthDay: null }),
    ).toBeNull();
    expect(
      fieldsToPreset({ frequency: "monthly", weekdays: [], monthDay: 15 }),
    ).toBeNull();
  });

  it("compares schedules ignoring weekday order", () => {
    const a = { ...presetToFields("weekEnd", 1), weekdays: [7, 6] };
    expect(sameSchedule(a, presetToFields("weekEnd", 1))).toBe(true);
    expect(sameSchedule(a, presetToFields("weekStart", 1))).toBe(false);
  });
});
