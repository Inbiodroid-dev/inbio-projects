import { describe, expect, it } from "vite-plus/test";
import { bulkCreateTaskItem } from "./schema";
import { validateBulkTaskReferences } from "./validate-bulk-task-references";

function makeTask(
  clientId: string,
  extra: Partial<Parameters<typeof validateBulkTaskReferences>[0][number]> = {},
) {
  return bulkCreateTaskItem.parse({
    title: clientId,
    description: "",
    priority: "no-priority",
    status: "to-do",
    ...extra,
    clientId,
  });
}

describe("validateBulkTaskReferences", () => {
  it("accepts independent tasks", () => {
    const tasks = [makeTask("a"), makeTask("b")];

    const result = validateBulkTaskReferences(tasks);

    expect(result.size).toBe(2);
    expect(result.get("a")).toEqual(tasks[0]);
  });

  it("accepts a parent with multiple subtasks", () => {
    const tasks = [
      makeTask("parent", { isParentTask: true }),
      makeTask("child-1", {
        parent: { clientId: "parent" },
      }),
      makeTask("child-2", {
        parent: { clientId: "parent" },
      }),
    ];

    expect(() => validateBulkTaskReferences(tasks)).not.toThrow();
  });

  it("accepts a child declared before its parent", () => {
    const tasks = [
      makeTask("child", {
        parent: { clientId: "parent" },
      }),
      makeTask("parent"),
    ];

    expect(() => validateBulkTaskReferences(tasks)).not.toThrow();
  });

  it("accepts references to existing task IDs", () => {
    const tasks = [
      makeTask("child", {
        parent: { taskId: "existing-task-id" },
      }),
    ];

    expect(() => validateBulkTaskReferences(tasks)).not.toThrow();
  });

  it("rejects duplicate client IDs", () => {
    const tasks = [makeTask("a"), makeTask("a")];

    expect(() => validateBulkTaskReferences(tasks)).toThrow(
      "Duplicate clientId",
    );
  });

  it("rejects missing temporary parents", () => {
    const tasks = [
      makeTask("child", {
        parent: { clientId: "missing" },
      }),
    ];

    expect(() => validateBulkTaskReferences(tasks)).toThrow(
      "not found in batch",
    );
  });

  it("rejects self references", () => {
    const tasks = [
      makeTask("a", {
        parent: { clientId: "a" },
      }),
    ];

    expect(() => validateBulkTaskReferences(tasks)).toThrow(
      "cannot be its own parent",
    );
  });

  it("rejects circular references", () => {
    const tasks = [
      makeTask("a", {
        parent: { clientId: "b" },
      }),
      makeTask("b", {
        parent: { clientId: "a" },
      }),
    ];

    expect(() => validateBulkTaskReferences(tasks)).toThrow(
      "cannot be a parent",
    );
  });

  it("rejects nested subtasks", () => {
    const tasks = [
      makeTask("parent"),
      makeTask("child", {
        parent: { clientId: "parent" },
      }),
      makeTask("grandchild", {
        parent: { clientId: "child" },
      }),
    ];

    expect(() => validateBulkTaskReferences(tasks)).toThrow(
      "cannot be a parent",
    );
  });

  it("rejects subtasks marked as parents", () => {
    const tasks = [
      makeTask("parent"),
      makeTask("child", {
        isParentTask: true,
        parent: { clientId: "parent" },
      }),
    ];

    expect(() => validateBulkTaskReferences(tasks)).toThrow(
      "cannot be both a parent and a subtask",
    );
  });

  it("rejects client IDs that collide after parsing", () => {
    expect(() =>
      validateBulkTaskReferences([makeTask("a"), makeTask(" a ")]),
    ).toThrow("Duplicate clientId: a");
  });

  it("rejects a subtask marked as a parent when its parent is persisted", () => {
    expect(() =>
      validateBulkTaskReferences([
        makeTask("child", {
          isParentTask: true,
          parent: { taskId: "existing" },
        }),
      ]),
    ).toThrow("cannot be both a parent and a subtask");
  });

  it("rejects a temporary parent that has a persisted parent", () => {
    expect(() =>
      validateBulkTaskReferences([
        makeTask("child", { parent: { clientId: "parent" } }),
        makeTask("parent", { parent: { taskId: "existing" } }),
      ]),
    ).toThrow("Subtask parent cannot be a parent");
  });
});
