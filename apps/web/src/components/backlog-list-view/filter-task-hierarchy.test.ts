import { describe, expect, it } from "vite-plus/test";
import type Task from "@/types/task";
import { filterTaskHierarchy } from "./filter-task-hierarchy";

const parent = { id: "parent" } as Task;
const child = (id: string) => ({ id, parentTask: { id: "parent" } }) as Task;
const tasks = [parent, child("a"), child("b")];

describe("backlog hierarchy filtering", () => {
  it.each([
    [["parent"], ["parent"]],
    [["a"], ["parent", "a"]],
    [
      ["parent", "a"],
      ["parent", "a"],
    ],
    [[], []],
    [
      ["a", "b"],
      ["parent", "a", "b"],
    ],
  ])("keeps context for %j", (selected, expected) => {
    const [result] = filterTaskHierarchy([tasks], (group) =>
      group.filter((task) => selected.includes(task.id)),
    );
    expect(result.map((task) => task.id)).toEqual(expected);
  });
});
