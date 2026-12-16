import { describe, expect, it } from "vite-plus/test";
import { dueOccurrences } from "./due-occurrences";
import type { RecurrenceRule } from "./next-occurrence";

const daily: RecurrenceRule = {
  frequency: "daily",
  interval: 1,
  weekdays: [],
  monthDay: null,
  timeZone: "UTC",
  startTime: "00:00",
  anchorAt: new Date("2026-01-01T00:00:00Z"),
};
const DAY = 86_400_000;
const days = (list: Date[]) =>
  list.map((date) => date.toISOString().slice(0, 10));

describe("due occurrences", () => {
  it("creates nothing before the next occurrence starts", () => {
    expect(
      dueOccurrences(daily, {
        after: new Date("2026-01-10T00:00:00Z"),
        now: new Date("2026-01-10T12:00:00Z"),
        durationMs: DAY,
      }),
    ).toEqual([]);
  });
  it("creates the occurrence that has just started", () => {
    expect(
      days(
        dueOccurrences(daily, {
          after: new Date("2026-01-10T00:00:00Z"),
          now: new Date("2026-01-11T00:00:01Z"),
          durationMs: DAY,
        }),
      ),
    ).toEqual(["2026-01-11"]);
  });
  it("skips missed occurrences that already ended after downtime", () => {
    expect(
      days(
        dueOccurrences(daily, {
          after: new Date("2026-01-10T00:00:00Z"),
          now: new Date("2026-01-31T12:00:00Z"),
          durationMs: DAY,
        }),
      ),
    ).toEqual(["2026-01-31"]);
  });
  it("keeps every missed occurrence that is still running", () => {
    expect(
      days(
        dueOccurrences(daily, {
          after: new Date("2026-01-10T00:00:00Z"),
          now: new Date("2026-01-14T12:00:00Z"),
          durationMs: 3 * DAY,
        }),
      ),
    ).toEqual(["2026-01-12", "2026-01-13", "2026-01-14"]);
  });
  it("stops at the end date and caps one pass", () => {
    expect(
      days(
        dueOccurrences(daily, {
          after: new Date("2026-01-10T00:00:00Z"),
          now: new Date("2026-01-20T12:00:00Z"),
          durationMs: 30 * DAY,
          endsAt: new Date("2026-01-12T00:00:00Z"),
        }),
      ),
    ).toEqual(["2026-01-11", "2026-01-12"]);
    expect(
      dueOccurrences(daily, {
        after: new Date("2026-01-01T00:00:00Z"),
        now: new Date("2026-06-01T00:00:00Z"),
        durationMs: 365 * DAY,
      }),
    ).toHaveLength(50);
  });
});
