import { describe, expect, it } from "vite-plus/test";
import type Task from "@/types/task";
import { colorForTask, getParentTaskGroups, isParentTask } from "./task-groups";

function makeTask(overrides: Partial<Task> & Pick<Task, "id">): Task {
  return {
    title: overrides.id,
    number: null,
    description: null,
    status: "todo",
    priority: null,
    startDate: null,
    dueDate: null,
    position: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    userId: null,
    assigneeId: null,
    assigneeName: null,
    projectId: "project-1",
    ...overrides,
  };
}

describe("isParentTask", () => {
  it("requires at least one direct subtask", () => {
    expect(
      isParentTask(
        makeTask({ id: "parent", subtaskCounts: { completed: 0, total: 0 } }),
      ),
    ).toBe(false);
    expect(
      isParentTask(
        makeTask({ id: "parent", subtaskCounts: { completed: 0, total: 2 } }),
      ),
    ).toBe(true);
    expect(
      isParentTask(
        makeTask({ id: "leaf", subtaskCounts: { completed: 0, total: 0 } }),
      ),
    ).toBe(false);
  });
});

describe("getParentTaskGroups", () => {
  it("keeps parents without visible children in the lane", () => {
    const parent = makeTask({
      id: "parent",
      subtaskCounts: { completed: 1, total: 3 },
    });

    const [group] = getParentTaskGroups([parent]);

    expect(group.parent).toBe(parent);
    expect(group.children).toEqual([]);
    expect(group.completed).toBe(1);
    expect(group.total).toBe(3);
    expect(group.color).toBe(colorForTask(parent.id));
  });

  it("links loaded subtasks to their parent", () => {
    const parent = makeTask({
      id: "parent",
      subtaskCounts: { completed: 1, total: 2 },
    });
    const child = makeTask({
      id: "child",
      parentTask: {
        id: parent.id,
        title: parent.title,
        number: parent.number,
        projectId: parent.projectId,
      },
    });

    const [group] = getParentTaskGroups([parent, child]);

    expect(group.children).toEqual([child]);
  });

  it("ignores leaf tasks", () => {
    const leaf = makeTask({ id: "leaf" });

    expect(getParentTaskGroups([leaf])).toEqual([]);
  });
});
