import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type Task from "@/types/task";
import TaskAssigneePopover from "./task-assignee-popover";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/mutations/task/use-update-task-assignee", () => ({
  useUpdateTaskAssignee: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/queries/workspace-users/use-get-project-members", () => ({
  default: () => ({ data: [] }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({ canAssignTasks: () => true }),
}));
vi.mock("@/hooks/use-numbered-shortcuts", () => ({
  useNumberedShortcuts: () => undefined,
}));
vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn() } }));

const task = (overrides: Partial<Task> = {}) =>
  ({ id: "t1", projectId: "p1", userId: "u1", ...overrides }) as Task;

afterEach(cleanup);

describe("TaskAssigneePopover", () => {
  it("only shows the assignee of a subtask, which comes from its parent", () => {
    render(
      <TaskAssigneePopover
        task={task({
          parentTask: {
            id: "parent",
            title: "Parent",
            number: 1,
            projectId: "p1",
          },
        })}
        workspaceId="w1"
      >
        <button type="button">assignee</button>
      </TaskAssigneePopover>,
    );

    expect(
      screen.getByTitle("tasks:popover.assignee.inheritedFromParent"),
    ).toBeTruthy();
  });

  it("lets a regular task pick its assignee", () => {
    render(
      <TaskAssigneePopover task={task()} workspaceId="w1">
        <button type="button">assignee</button>
      </TaskAssigneePopover>,
    );

    expect(
      screen.queryByTitle("tasks:popover.assignee.inheritedFromParent"),
    ).toBeNull();
    expect(screen.getByText("assignee")).toBeTruthy();
  });
});
