import { describe, expect, it } from "vite-plus/test";
import { bulkCreateTasksBody } from "../schema";
import { planBulkTaskIds, resolveBulkParentId } from "./plan-bulk-task-ids";
import { prepareBulkTasks } from "./prepare-bulk-tasks";

function prepare(
  items: Array<{
    clientId: string;
    parent?: { clientId: string } | { taskId: string };
  }>,
) {
  return prepareBulkTasks(
    bulkCreateTasksBody.parse({
      tasks: items.map((item) => ({
        ...item,
        title: item.clientId,
        description: "",
        status: "to-do",
        priority: "low",
      })),
    }).tasks,
  );
}

describe("bulk task ID planning", () => {
  it("resolves a temporary parent declared after its child", () => {
    const tasks = prepare([
      { clientId: "child", parent: { clientId: "parent" } },
      { clientId: "parent" },
    ]);
    const ids = planBulkTaskIds(tasks);
    expect(resolveBulkParentId(tasks[0]!, ids)).toBe(ids.get("parent"));
    expect(ids.get("parent")).toBeTruthy();
  });
  it("preserves persisted parent IDs and returns null for independent tasks", () => {
    const tasks = prepare([
      { clientId: "child", parent: { taskId: "existing" } },
      { clientId: "independent" },
    ]);
    const ids = planBulkTaskIds(tasks);
    expect(resolveBulkParentId(tasks[0]!, ids)).toBe("existing");
    expect(resolveBulkParentId(tasks[1]!, ids)).toBeNull();
  });
  it("generates a distinct nonempty ID for each task", () => {
    const tasks = prepare(
      Array.from({ length: 500 }, (_, i) => ({ clientId: `task-${i}` })),
    );
    const ids = planBulkTaskIds(tasks);
    expect(ids.size).toBe(tasks.length);
    expect(new Set(ids.values()).size).toBe(tasks.length);
    expect([...ids.values()].every((id) => id.length > 0)).toBe(true);
  });
  it("rejects a missing planned temporary parent", () => {
    const tasks = prepare([
      { clientId: "child", parent: { clientId: "parent" } },
      { clientId: "parent" },
    ]);
    expect(() => resolveBulkParentId(tasks[0]!, new Map())).toThrow(
      "Missing planned parent ID: parent",
    );
  });
});
