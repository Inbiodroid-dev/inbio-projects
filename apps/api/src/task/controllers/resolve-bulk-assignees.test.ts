import { describe, expect, it } from "vite-plus/test";
import { resolveBulkAssignees } from "./resolve-bulk-assignees";

describe("resolveBulkAssignees", () => {
  it("requires an assignee on a task without a parent", () => {
    expect(() => resolveBulkAssignees([{ clientId: "a" }])).toThrow(
      "userId is required",
    );
  });

  it("gives a subtask the assignee of a parent in the same batch", () => {
    const [parent, child] = resolveBulkAssignees([
      { clientId: "child", parent: { clientId: "parent" } },
      { clientId: "parent", userId: "u1" },
    ]);
    expect(parent!.userId).toBe("u1");
    expect(child!.userId).toBe("u1");
  });

  it("gives a subtask the assignee of an existing parent", () => {
    const [child] = resolveBulkAssignees([
      {
        clientId: "child",
        parent: { taskId: "t" },
        persistentParent: { userId: "u2" },
      },
    ]);
    expect(child!.userId).toBe("u2");
  });

  it("accepts a subtask that names its parent's assignee", () => {
    const [, child] = resolveBulkAssignees([
      { clientId: "parent", userId: "u1" },
      { clientId: "child", userId: "u1", parent: { clientId: "parent" } },
    ]);
    expect(child!.userId).toBe("u1");
  });

  it("rejects a subtask that names someone else", () => {
    expect(() =>
      resolveBulkAssignees([
        { clientId: "parent", userId: "u1" },
        { clientId: "child", userId: "u2", parent: { clientId: "parent" } },
      ]),
    ).toThrow("takes its parent's assignee");
  });

  it("rejects a subtask whose existing parent has no assignee", () => {
    expect(() =>
      resolveBulkAssignees([
        {
          clientId: "child",
          parent: { taskId: "t" },
          persistentParent: { userId: null },
        },
      ]),
    ).toThrow("no assignee to inherit");
  });
});
