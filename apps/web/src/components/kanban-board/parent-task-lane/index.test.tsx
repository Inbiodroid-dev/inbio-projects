import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type Task from "@/types/task";
import type { ParentTaskGroup } from "../task-groups";
import useBulkSelectionStore from "@/store/bulk-selection";
import { ParentTaskLane } from ".";

const m = vi.hoisted(() => ({
  createTaskModal: {} as { open?: boolean; isParentTask?: boolean },
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

// Exit animations keep removed cards in the DOM; the tests check the result.
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  motion: {
    div: ({
      children,
      className,
    }: {
      children: React.ReactNode;
      className?: string;
    }) => <div className={className}>{children}</div>,
  },
  useReducedMotion: () => false,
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
  subtaskCounts: {
    completed: 1,
    total: 3,
    byStatus: { "in-progress": 2, done: 1 },
  },
} satisfies Task;

const group: ParentTaskGroup = {
  parent,
  children: [],
  completed: 1,
  total: 3,
};

const statuses = [
  { slug: "in-progress", name: "In progress", isFinal: false },
  { slug: "done", name: "Done", isFinal: true },
];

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

  it("shows one dot and count per status, with the name in a tooltip", () => {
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

    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "tasks:board.taskGroups.segment, tasks:board.taskGroups.segment",
    );
    expect(screen.getByText("In progress")).toBeDefined();
    expect(screen.getByText("Done")).toBeDefined();
  });

  it("shows a single dot when every subtask is in the same status", () => {
    render(
      <ParentTaskLane
        groups={[
          {
            ...group,
            parent: {
              ...parent,
              subtaskCounts: {
                completed: 3,
                total: 3,
                byStatus: { done: 3 },
              },
            },
          },
        ]}
        workspaceId="workspace-1"
        projectId="project-1"
        statuses={statuses}
        selectedParentId={null}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText("Done")).toBeDefined();
    expect(screen.queryByText("In progress")).toBeNull();
  });

  it("shows an empty state for a parent without subtasks", () => {
    render(
      <ParentTaskLane
        groups={[
          {
            ...group,
            total: 0,
            completed: 0,
            parent: {
              ...parent,
              subtaskCounts: { completed: 0, total: 0, byStatus: {} },
            },
          },
        ]}
        workspaceId="workspace-1"
        projectId="project-1"
        statuses={statuses}
        selectedParentId={null}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText("tasks:board.taskGroups.noSubtasks")).toBeDefined();
    expect(screen.queryByRole("img")).toBeNull();
  });

  describe("search", () => {
    const many = ["Alpha", "Bravo", "Charlie", "Delta"].map((title, index) => ({
      ...group,
      parent: { ...parent, id: `p${index}`, number: index + 1, title },
    }));
    const placeholder = "tasks:board.taskGroups.searchPlaceholder";

    const renderMany = (groups = many) =>
      render(
        <ParentTaskLane
          groups={groups}
          workspaceId="workspace-1"
          projectId="project-1"
          statuses={statuses}
          selectedParentId={null}
          onSelect={vi.fn()}
        />,
      );

    it("is hidden while there are few parents", () => {
      renderMany(many.slice(0, 3));
      expect(screen.queryByPlaceholderText(placeholder)).toBeNull();
    });

    it("filters after a short pause, not on every keystroke", () => {
      vi.useFakeTimers();
      try {
        renderMany();
        fireEvent.change(screen.getByPlaceholderText(placeholder), {
          target: { value: "brav" },
        });
        expect(screen.getByText("Alpha")).toBeDefined();

        act(() => {
          vi.advanceTimersByTime(200);
        });

        expect(screen.queryByText("Alpha")).toBeNull();
        expect(screen.getByText("Bravo")).toBeDefined();
      } finally {
        vi.useRealTimers();
      }
    });

    it("says so when nothing matches and clears with Escape", () => {
      vi.useFakeTimers();
      try {
        renderMany();
        const input = screen.getByPlaceholderText(placeholder);
        fireEvent.change(input, { target: { value: "zzz" } });
        act(() => {
          vi.advanceTimersByTime(200);
        });
        expect(
          screen.getByText("tasks:board.taskGroups.noResults"),
        ).toBeDefined();

        fireEvent.keyDown(input, { key: "Escape" });
        act(() => {
          vi.advanceTimersByTime(200);
        });
        expect(screen.getByText("Alpha")).toBeDefined();
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
