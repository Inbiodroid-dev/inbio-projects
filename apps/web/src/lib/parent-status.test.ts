import { describe, expect, it } from "vite-plus/test";
import type Task from "@/types/task";
import {
  getFilterStatus,
  getParentStatus,
  getSubtaskSegments,
} from "./parent-status";

const columns = [
  { slug: "to-do", name: "To do", isFinal: false },
  { slug: "in-progress", name: "In progress", isFinal: false },
  { slug: "done", name: "Done", isFinal: true },
];

const parent = (byStatus: Record<string, number>, status = "to-do") => {
  const total = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
  return {
    status,
    subtaskCounts: { completed: byStatus.done ?? 0, total, byStatus },
  } as unknown as Task;
};

describe("getSubtaskSegments", () => {
  it("returns percentages in workflow order", () => {
    const segments = getSubtaskSegments(
      parent({ done: 3, "to-do": 5, "in-progress": 2 }).subtaskCounts,
      columns,
    );
    expect(segments.map((s) => [s.slug, s.count, s.percent])).toEqual([
      ["to-do", 5, 50],
      ["in-progress", 2, 20],
      ["done", 3, 30],
    ]);
  });

  it("marks only the first workflow status as the initial one", () => {
    const segments = getSubtaskSegments(
      parent({ "to-do": 1, done: 1 }).subtaskCounts,
      columns,
    );
    expect(segments.map((s) => [s.slug, s.isInitial])).toEqual([
      ["to-do", true],
      ["done", false],
    ]);
  });

  it("keeps statuses missing from the workflow and skips empty ones", () => {
    const segments = getSubtaskSegments(
      parent({ other: 1, done: 1 }).subtaskCounts,
      columns,
    );
    expect(segments.map((s) => s.slug)).toEqual(["done", "other"]);
  });

  it("is empty without subtasks", () => {
    expect(getSubtaskSegments(undefined, columns)).toEqual([]);
  });
});

describe("getParentStatus", () => {
  it("uses the shared status of its subtasks", () => {
    expect(getParentStatus(parent({ done: 4 }))).toBe("done");
  });

  it("has no single status when subtasks are mixed", () => {
    expect(getParentStatus(parent({ done: 1, "to-do": 1 }))).toBeNull();
  });

  it("keeps its own status while it has no subtasks", () => {
    expect(getParentStatus(parent({}, "in-progress"))).toBe("in-progress");
  });
});

describe("getFilterStatus", () => {
  it("counts a mixed parent as in progress", () => {
    expect(getFilterStatus(parent({ done: 1, "to-do": 1 }), columns)).toBe(
      "in-progress",
    );
  });

  it("falls back to the earliest open status without a middle stage", () => {
    const two = [columns[0], columns[2]];
    expect(getFilterStatus(parent({ done: 1, "to-do": 1 }), two)).toBe("to-do");
  });

  it("returns the shared status when there is one", () => {
    expect(getFilterStatus(parent({ done: 2 }), columns)).toBe("done");
  });
});
