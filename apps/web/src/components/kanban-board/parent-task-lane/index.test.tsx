import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type Task from "@/types/task";
import { colorForTask, type ParentTaskGroup } from "../task-groups";
import { ParentTaskLane } from ".";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const parent = {
  id: "parent-1",
  title: "Create the API",
  number: 12,
  description: null,
  status: "in-progress",
  priority: null,
  startDate: null,
  dueDate: null,
  position: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  userId: null,
  assigneeId: null,
  assigneeName: null,
  projectId: "project-1",
  subtaskCounts: { completed: 1, total: 3 },
} satisfies Task;

const group: ParentTaskGroup = {
  parent,
  children: [],
  color: colorForTask(parent.id),
  completed: 1,
  total: 3,
};

const statuses = [{ slug: "in-progress", name: "In progress", isFinal: false }];

afterEach(cleanup);

describe("ParentTaskLane", () => {
  it("selects a parent without opening its detail", () => {
    const onSelect = vi.fn();
    render(
      <ParentTaskLane
        groups={[group]}
        workspaceId="workspace-1"
        statuses={statuses}
        selectedParentId={null}
        onSelect={onSelect}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Create the API/ }));

    expect(onSelect).toHaveBeenCalledWith(parent.id);
  });

  it("clears the selection when the selected parent is clicked again", () => {
    const onSelect = vi.fn();
    render(
      <ParentTaskLane
        groups={[group]}
        workspaceId="workspace-1"
        statuses={statuses}
        selectedParentId={parent.id}
        onSelect={onSelect}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Create the API/ }));

    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it("shows an empty state when there are no parent tasks", () => {
    render(
      <ParentTaskLane
        groups={[]}
        workspaceId="workspace-1"
        statuses={statuses}
        selectedParentId={null}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText("tasks:board.taskGroups.empty")).toBeDefined();
  });
});
