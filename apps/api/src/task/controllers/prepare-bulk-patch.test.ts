import { describe, expect, it } from "vite-plus/test";
import { bulkPatchTasksBody } from "../schema";
import {
  bulkPatchPermissionRequirements,
  resolveBulkPatchDates,
} from "./prepare-bulk-patch";

describe("bulk patch preparation", () => {
  const current = {
    startDate: new Date("2026-01-01"),
    dueDate: new Date("2026-01-10"),
  };
  it("preserves omitted dates and clears explicitly null dates", () => {
    expect(resolveBulkPatchDates({ title: "x" }, current)).toEqual(current);
    expect(resolveBulkPatchDates({ startDate: null }, current)).toEqual({
      ...current,
      startDate: null,
    });
  });
  it("validates the final date range against preserved values", () => {
    expect(() =>
      resolveBulkPatchDates({ startDate: "2026-01-11" }, current),
    ).toThrow();
    expect(() =>
      resolveBulkPatchDates({ dueDate: "invalid" }, current),
    ).toThrow();
    expect(
      resolveBulkPatchDates({ dueDate: null, startDate: "2026-01-11" }, current)
        .dueDate,
    ).toBeNull();
  });
  it("derives permissions from requested assignment and label changes", () => {
    const { tasks } = bulkPatchTasksBody.parse({
      tasks: [
        { taskId: "1", changes: { userId: null } },
        { taskId: "2", changes: { labels: { remove: ["label"] } } },
      ],
    });
    expect(bulkPatchPermissionRequirements(tasks)).toEqual({
      update: true,
      assign: true,
      labels: true,
    });
  });
});
