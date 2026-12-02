import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type Task from "@/types/task";
import TaskCollaboratorsPopover from "./task-collaborators-popover";

const mocks = vi.hoisted(() => ({
  projectMembers: vi.fn(),
  parent: undefined as
    | { collaborators: Array<{ id: string; name: string; image: null }> }
    | undefined,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/mutations/task/use-add-task-collaborators", () => ({
  useAddTaskCollaborators: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/mutations/task/use-remove-task-collaborator", () => ({
  useRemoveTaskCollaborator: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));
vi.mock("@/hooks/queries/workspace-users/use-get-project-members", () => ({
  default: (args: { projectId: string }) => {
    mocks.projectMembers(args);
    return {
      data: args.projectId
        ? [{ id: "bob", name: "Bob", email: "bob@x.test", image: null }]
        : undefined,
    };
  },
}));
vi.mock("@/hooks/queries/task/use-get-task", () => ({
  default: () => ({ data: mocks.parent }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({ canAssignTasks: () => true }),
}));
vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn() } }));

const subtask = {
  id: "s1",
  projectId: "p1",
  userId: "owner",
  collaborators: [{ id: "cy", name: "Cy", image: null }],
  parentTask: { id: "parent", title: "Parent", number: 1, projectId: "p1" },
} as unknown as Task;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const open = () =>
  fireEvent.click(screen.getByRole("button", { name: "open" }));

describe("TaskCollaboratorsPopover", () => {
  it("offers a subtask only the parent's collaborators and its own", () => {
    mocks.parent = {
      collaborators: [
        { id: "sam", name: "Sam", image: null },
        { id: "owner", name: "Owner", image: null },
      ],
    };
    render(
      <TaskCollaboratorsPopover task={subtask} workspaceId="w1">
        <button type="button">open</button>
      </TaskCollaboratorsPopover>,
    );
    open();

    expect(screen.getByText("Sam")).toBeTruthy();
    // Already on the subtask, so it can still be removed.
    expect(screen.getByText("Cy")).toBeTruthy();
    // A project member who does not collaborate on the parent, and the assignee.
    expect(screen.queryByText("Bob")).toBeNull();
    expect(screen.queryByText("Owner")).toBeNull();
    // Project members are not requested for a subtask.
    expect(mocks.projectMembers).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "" }),
    );
  });

  it("still offers every project member on a regular task", () => {
    mocks.parent = undefined;
    render(
      <TaskCollaboratorsPopover
        task={{ ...subtask, parentTask: null } as Task}
        workspaceId="w1"
      >
        <button type="button">open</button>
      </TaskCollaboratorsPopover>,
    );
    open();

    expect(screen.getByText("Bob")).toBeTruthy();
  });
});
