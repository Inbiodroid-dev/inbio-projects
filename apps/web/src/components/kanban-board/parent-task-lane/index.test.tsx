import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type Task from "@/types/task";
import useBulkSelectionStore from "@/store/bulk-selection";
import { colorForTask, type ParentTaskGroup } from "../task-groups";
import { ParentTaskLane } from ".";

const m = vi.hoisted(() => ({
  createTaskModal: {} as { open?: boolean; isParentTask?: boolean },
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({ canCreateTasks: () => true }),
}));

vi.mock("@/components/shared/modals/create-task-modal", () => ({
  default: (props: typeof m.createTaskModal) => {
    m.createTaskModal = props;
    return null;
  },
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

afterEach(() => {
  cleanup();
  useBulkSelectionStore.setState(useBulkSelectionStore.getInitialState());
});

describe("ParentTaskLane", () => {
  it("selects a parent without opening its detail", () => {
    const onSelect = vi.fn();
    render(
      <ParentTaskLane
        groups={[group]}
        workspaceId="workspace-1"
        projectId="project-1"
        statuses={statuses}
        selectedParentId={null}
        onSelect={onSelect}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Create the API/ }));

    expect(onSelect).toHaveBeenCalledWith(parent.id);
  });

  it("supports bulk selection on parent cards without changing the parent filter", () => {
    const onSelect = vi.fn();
    useBulkSelectionStore.getState().setAvailableTasks([parent.id, "child"]);
    render(
      <ParentTaskLane
        groups={[group]}
        workspaceId="workspace-1"
        projectId="project-1"
        statuses={statuses}
        selectedParentId={null}
        onSelect={onSelect}
      />,
    );
    const card = screen.getByRole("button", { name: /Create the API/ });
    fireEvent.click(card, { ctrlKey: true });
    expect(
      useBulkSelectionStore.getState().selectedTaskIds.has(parent.id),
    ).toBe(true);
    expect(card).toHaveAccessibleDescription("tasks:bulk.selectedCount");
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(card, { metaKey: true });
    expect(useBulkSelectionStore.getState().selectedTaskIds.size).toBe(0);
    expect(onSelect).not.toHaveBeenCalled();
  });
  it("clears the selection when the selected parent is clicked again", () => {
    const onSelect = vi.fn();
    render(
      <ParentTaskLane
        groups={[group]}
        workspaceId="workspace-1"
        projectId="project-1"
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
        projectId="project-1"
        statuses={statuses}
        selectedParentId={null}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText("tasks:board.taskGroups.empty")).toBeDefined();
  });

  it("opens the create-task modal as a parent task when the add button is clicked", () => {
    render(
      <ParentTaskLane
        groups={[group]}
        workspaceId="workspace-1"
        projectId="project-1"
        statuses={statuses}
        selectedParentId={null}
        onSelect={vi.fn()}
      />,
    );

    expect(m.createTaskModal.open).toBe(false);

    fireEvent.click(
      screen.getByRole("button", {
        name: "tasks:board.taskGroups.addParentTask",
      }),
    );

    expect(m.createTaskModal.open).toBe(true);
    expect(m.createTaskModal.isParentTask).toBe(true);
  });
});
