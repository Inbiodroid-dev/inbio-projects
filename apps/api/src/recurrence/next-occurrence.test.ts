import { describe, expect, it } from "vite-plus/test";
import { nextOccurrence, type RecurrenceRule } from "./next-occurrence";

const rule = (overrides: Partial<RecurrenceRule>): RecurrenceRule => ({
  frequency: "monthly",
  interval: 1,
  weekdays: [],
  monthDay: null,
  timeZone: "UTC",
  startTime: "00:00",
  anchorAt: new Date("2026-01-01T00:00:00Z"),
  ...overrides,
});
const iso = (date: Date | null) => date?.toISOString();

describe("next occurrence", () => {
  it("runs on the first day of every month", () => {
    const monthly = rule({ monthDay: 1 });
    expect(iso(nextOccurrence(monthly, new Date("2026-01-01T00:00:00Z")))).toBe(
      "2026-02-01T00:00:00.000Z",
    );
    expect(iso(nextOccurrence(monthly, new Date("2026-12-15T10:00:00Z")))).toBe(
      "2027-01-01T00:00:00.000Z",
    );
  });
  it("uses -1 for the last day, in every month length", () => {
    const monthly = rule({ monthDay: -1 });
    const after = (day: string) => iso(nextOccurrence(monthly, new Date(day)));
    expect(after("2026-01-31T00:00:00Z")).toBe("2026-02-28T00:00:00.000Z");
    expect(after("2028-02-01T00:00:00Z")).toBe("2028-02-29T00:00:00.000Z");
    expect(after("2026-04-30T00:00:00Z")).toBe("2026-05-31T00:00:00.000Z");
  });
  it("clamps day 31 to short months and counts every N months from the anchor", () => {
    const quarterly = rule({ monthDay: 31, interval: 3 });
    expect(
      iso(nextOccurrence(quarterly, new Date("2026-01-31T00:00:00Z"))),
    ).toBe("2026-04-30T00:00:00.000Z");
  });
  it("runs weekly on chosen weekdays and skips weeks for an interval", () => {
    const weekend = rule({
      frequency: "weekly",
      weekdays: [6, 7],
      anchorAt: new Date("2026-01-05T00:00:00Z"),
    });
    expect(iso(nextOccurrence(weekend, new Date("2026-01-05T00:00:00Z")))).toBe(
      "2026-01-10T00:00:00.000Z",
    );
    expect(iso(nextOccurrence(weekend, new Date("2026-01-10T00:00:00Z")))).toBe(
      "2026-01-11T00:00:00.000Z",
    );
    const biweekly = rule({
      frequency: "weekly",
      interval: 2,
      weekdays: [1],
      anchorAt: new Date("2026-01-05T00:00:00Z"),
    });
    expect(
      iso(nextOccurrence(biweekly, new Date("2026-01-05T00:00:00Z"))),
    ).toBe("2026-01-19T00:00:00.000Z");
  });
  it("defaults a weekly rule to the anchor's weekday", () => {
    const weekly = rule({
      frequency: "weekly",
      anchorAt: new Date("2026-01-07T00:00:00Z"),
    });
    expect(iso(nextOccurrence(weekly, new Date("2026-01-07T00:00:00Z")))).toBe(
      "2026-01-14T00:00:00.000Z",
    );
  });
  it("runs every N days from the anchor", () => {
    const every = rule({ frequency: "daily", interval: 10 });
    expect(iso(nextOccurrence(every, new Date("2026-01-11T00:00:00Z")))).toBe(
      "2026-01-21T00:00:00.000Z",
    );
  });
  it("runs yearly and moves February 29 to the 28th in common years", () => {
    const yearly = rule({
      frequency: "yearly",
      anchorAt: new Date("2024-02-29T00:00:00Z"),
    });
    expect(iso(nextOccurrence(yearly, new Date("2024-02-29T00:00:00Z")))).toBe(
      "2025-02-28T00:00:00.000Z",
    );
  });
  it("follows the local time zone, including daylight saving", () => {
    const local = rule({
      frequency: "daily",
      timeZone: "America/New_York",
      startTime: "09:00",
      anchorAt: new Date("2026-03-07T14:00:00Z"),
    });
    expect(iso(nextOccurrence(local, new Date("2026-03-07T14:00:00Z")))).toBe(
      "2026-03-08T13:00:00.000Z",
    );
    expect(iso(nextOccurrence(local, new Date("2026-03-08T13:00:00Z")))).toBe(
      "2026-03-09T13:00:00.000Z",
    );
  });
  it("never returns a moment before the anchor", () => {
    const monthly = rule({
      monthDay: 1,
      anchorAt: new Date("2026-06-15T00:00:00Z"),
    });
    expect(iso(nextOccurrence(monthly, new Date("2026-01-01T00:00:00Z")))).toBe(
      "2026-07-01T00:00:00.000Z",
    );
  });
});
