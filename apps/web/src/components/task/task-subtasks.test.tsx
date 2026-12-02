import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import type SubtaskRow from "./subtask-row";
import { TaskProgressBadges } from "./task-progress-badges";
import TaskSubtasks from "./task-subtasks";

const mocks = vi.hoisted(() => ({
  canCreateTasks: vi.fn(),
  canUpdateTasks: vi.fn(),
  createTask: vi.fn(),
  createRelation: vi.fn(),
  getColumns: vi.fn(),
  customFields: vi.fn(),
  getRelations: vi.fn(),
  fetchColumns: vi.fn(),
  updateStatus: vi.fn(),
  navigate: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
}));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: unknown }) => children,
}));
// Partial: the select and combobox primitives pull in the real i18n setup.
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/mutations/task/use-create-task", () => ({
  default: () => ({ mutateAsync: mocks.createTask, isPending: false }),
}));
vi.mock("@/hooks/mutations/task-relation/use-create-task-relation", () => ({
  default: () => ({ mutateAsync: mocks.createRelation }),
}));
vi.mock("@/hooks/mutations/task/use-delete-task", () => ({
  useDeleteTask: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/mutations/task/use-update-task-status", () => ({
  useUpdateTaskStatus: () => ({ mutateAsync: mocks.updateStatus }),
}));
vi.mock("@/hooks/queries/column/use-get-columns", () => ({
  useGetColumns: () => mocks.getColumns(),
}));
vi.mock(
  "@/hooks/queries/custom-field/use-get-custom-fields-by-project",
  () => ({ default: () => ({ data: mocks.customFields() }) }),
);
vi.mock("@/hooks/queries/task-relation/use-get-task-relations", () => ({
  default: () => mocks.getRelations(),
}));
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { id: "workspace-1" } }),
}));
vi.mock(
  "@/hooks/queries/workspace-users/use-get-active-workspace-users",
  () => ({
    useGetActiveWorkspaceUsers: () => ({ data: { members: [] } }),
  }),
);
vi.mock("@/hooks/queries/workspace-users/use-get-project-members", () => ({
  default: () => ({
    data: [
      { id: "user-2", name: "Sam", email: "sam@example.com", image: null },
      { id: "assignee", name: "Ada", email: "ada@example.com", image: null },
    ],
  }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canCreateTasks: mocks.canCreateTasks,
    canUpdateTasks: mocks.canUpdateTasks,
  }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { error: mocks.toastError, success: vi.fn() },
}));

beforeEach(() => {
  mocks.customFields.mockReturnValue([]);
  mocks.getRelations.mockReturnValue({ data: [] });
  mocks.canCreateTasks.mockReturnValue(true);
  mocks.canUpdateTasks.mockReturnValue(true);
  mocks.getColumns.mockReturnValue({
    data: [
      { id: "todo", slug: "to-do", name: "To Do", isFinal: false },
      { id: "done", slug: "done", name: "Done", isFinal: true },
    ],
    isLoading: false,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("TaskSubtasks", () => {
  it("creates a subtask with the chosen collaborators, never the assignee", async () => {
    mocks.createTask.mockResolvedValue({ id: "subtask-1" });
    mocks.createRelation.mockResolvedValue({});

    render(
      <TaskSubtasks
        taskId="parent-1"
        projectId="project-1"
        workspaceId="workspace-1"
        parentStatus="planned"
        assigneeId="assignee"
      />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "tasks:subtasks.addAction tasks:subtasks.title",
      }),
    );
    fireEvent.change(
      screen.getByPlaceholderText("tasks:subtasks.inputPlaceholder"),
      { target: { value: "Write the copy" } },
    );
    fireEvent.click(screen.getByText("tasks:properties.collaborators"));
    // The parent's assignee is not offered as a collaborator.
    expect(screen.queryByText("Ada")).toBeNull();
    fireEvent.click(await screen.findByText("Sam"));
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:subtasks.addAction" }),
    );

    await waitFor(() => expect(mocks.createTask).toHaveBeenCalledTimes(1));
    expect(mocks.createTask).toHaveBeenCalledWith(
      expect.objectContaining({ collaboratorIds: ["user-2"] }),
    );
  });

  it("creates a subtask as planned when its parent is planned", async () => {
    mocks.createTask.mockResolvedValue({ id: "subtask-1" });
    mocks.createRelation.mockResolvedValue({});

    render(
      <TaskSubtasks
        taskId="parent-1"
        projectId="project-1"
        workspaceId="workspace-1"
        parentStatus="planned"
      />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "tasks:subtasks.addAction tasks:subtasks.title",
      }),
    );
    fireEvent.change(
      screen.getByPlaceholderText("tasks:subtasks.inputPlaceholder"),
      {
        target: { value: "Design login form" },
      },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:subtasks.addAction" }),
    );

    await waitFor(() => expect(mocks.createTask).toHaveBeenCalledTimes(1));
    expect(mocks.createTask).toHaveBeenCalledWith(
      expect.objectContaining({ status: "planned" }),
    );
  });

  it("uses the project's first active column for an active parent", async () => {
    mocks.createTask.mockResolvedValue({ id: "subtask-2" });
    mocks.createRelation.mockResolvedValue({});

    render(
      <TaskSubtasks
        taskId="parent-2"
        projectId="project-1"
        workspaceId="workspace-1"
        parentStatus="in-progress"
      />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "tasks:subtasks.addAction tasks:subtasks.title",
      }),
    );
    fireEvent.change(
      screen.getByPlaceholderText("tasks:subtasks.inputPlaceholder"),
      {
        target: { value: "Implement login form" },
      },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:subtasks.addAction" }),
    );

    await waitFor(() => expect(mocks.createTask).toHaveBeenCalledTimes(1));
    expect(mocks.createTask).toHaveBeenCalledWith(
      expect.objectContaining({ status: "to-do" }),
    );
  });

  it("blocks active-parent creation until project columns are available", () => {
    mocks.getColumns.mockReturnValue({ data: [], isLoading: true });

    render(
      <TaskSubtasks
        taskId="parent-3"
        projectId="project-1"
        workspaceId="workspace-1"
        parentStatus="in-progress"
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "tasks:subtasks.addAction tasks:subtasks.title",
      }),
    ).toBeDisabled();
  });

  it("hides subtask creation without task-create permission", () => {
    mocks.canCreateTasks.mockReturnValue(false);

    render(
      <TaskSubtasks
        taskId="parent-4"
        projectId="project-1"
        workspaceId="workspace-1"
        parentStatus="planned"
      />,
    );

    expect(
      screen.queryByRole("button", {
        name: "tasks:subtasks.addAction tasks:subtasks.title",
      }),
    ).not.toBeInTheDocument();
  });

  it("hides subtask creation when the task already has a parent", () => {
    mocks.getRelations.mockReturnValue({
      data: [
        {
          id: "relation-1",
          relationType: "subtask",
          sourceTaskId: "grandparent",
          targetTaskId: "child-5",
          targetTask: null,
        },
      ],
    });

    render(
      <TaskSubtasks
        taskId="child-5"
        projectId="project-1"
        workspaceId="workspace-1"
        parentStatus="planned"
      />,
    );

    expect(
      screen.queryByRole("button", {
        name: "tasks:subtasks.addAction tasks:subtasks.title",
      }),
    ).not.toBeInTheDocument();
  });
});

vi.mock("@/fetchers/column/get-columns", () => ({
  default: (projectId: string) => mocks.fetchColumns(projectId),
}));
vi.mock("./subtask-row", () => ({
  default: ({
    isCompleted,
    onToggleComplete,
    onNavigate,
  }: ComponentProps<typeof SubtaskRow>) => (
    <>
      <button
        type="button"
        aria-label="Toggle child"
        aria-pressed={isCompleted}
        onClick={onToggleComplete}
      >
        Toggle
      </button>
      <button type="button" onClick={onNavigate}>
        Open child
      </button>
    </>
  ),
}));
function renderCrossProjectChild(isCompleted: boolean) {
  mocks.getRelations.mockReturnValue({
    data: [
      {
        id: "relation",
        relationType: "subtask",
        sourceTaskId: "parent",
        targetTaskId: "child",
        targetTask: {
          id: "child",
          projectId: "child-project",
          title: "Child",
          status: isCompleted ? "shipped" : "queued",
          isCompleted,
        },
      },
    ],
  });
  return render(
    <>
      <TaskProgressBadges
        task={{
          description: null,
          subtaskCounts: { completed: isCompleted ? 1 : 0, total: 1 },
        }}
        asText
      />
      <TaskSubtasks
        taskId="parent"
        projectId="parent-project"
        workspaceId="workspace-1"
        parentStatus="to-do"
      />
    </>,
  );
}
describe("cross-project subtask progress", () => {
  it.each([true, false])(
    "agrees with the board for completion=%s in a different workflow",
    (completed) => {
      renderCrossProjectChild(completed);
      expect(screen.getAllByText(completed ? "1/1" : "0/1")).toHaveLength(2);
      expect(
        screen.getByRole("button", { name: "Toggle child" }),
      ).toHaveAttribute("aria-pressed", String(completed));
    },
  );
  it.each([true, false])(
    "toggles completion=%s using the child's columns",
    async (completed) => {
      mocks.fetchColumns.mockResolvedValue([
        { slug: "queued", isFinal: false },
        { slug: "shipped", isFinal: true },
      ]);
      renderCrossProjectChild(completed);
      fireEvent.click(screen.getByRole("button", { name: "Toggle child" }));
      await waitFor(() =>
        expect(mocks.updateStatus).toHaveBeenCalledWith(
          expect.objectContaining({
            id: "child",
            projectId: "child-project",
            status: completed ? "queued" : "shipped",
          }),
        ),
      );
      expect(mocks.fetchColumns).toHaveBeenCalledWith("child-project");
    },
  );
  it("does not invent a status when the workflow has no final column", async () => {
    mocks.fetchColumns.mockResolvedValue([{ slug: "queued", isFinal: false }]);
    renderCrossProjectChild(false);
    fireEvent.click(screen.getByRole("button", { name: "Toggle child" }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "tasks:subtasks.noCompletionColumn",
      ),
    );
    expect(mocks.updateStatus).not.toHaveBeenCalled();
  });
  it("opens the child in its own project", () => {
    renderCrossProjectChild(true);
    fireEvent.click(screen.getByRole("button", { name: "Open child" }));
    expect(mocks.navigate).toHaveBeenCalledWith(
      expect.objectContaining({
        params: {
          workspaceId: "workspace-1",
          projectId: "child-project",
          taskId: "child",
        },
      }),
    );
  });
});

describe("creating a subtask with custom fields", () => {
  const fields = [
    {
      id: "rigor",
      projectId: "project-1",
      name: "Rigor",
      type: "text",
      required: true,
      defaultValue: "standard",
      options: null,
    },
    {
      id: "estimate",
      projectId: "project-1",
      name: "Estimate",
      type: "number",
      required: false,
      defaultValue: null,
      options: null,
    },
  ];

  function openAddForm() {
    render(
      <TaskSubtasks
        taskId="parent-1"
        projectId="project-1"
        workspaceId="workspace-1"
        parentStatus="in-progress"
      />,
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "tasks:subtasks.addAction tasks:subtasks.title",
      }),
    );
    fireEvent.change(
      screen.getByPlaceholderText("tasks:subtasks.inputPlaceholder"),
      { target: { value: "Write the report" } },
    );
  }

  const add = () =>
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:subtasks.addAction" }),
    );
  const toggleFields = () =>
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:subtasks.customFields" }),
    );

  it("creates the task under its parent in a single request", async () => {
    mocks.createTask.mockResolvedValue({ id: "subtask-1" });
    openAddForm();

    add();

    await waitFor(() => expect(mocks.createTask).toHaveBeenCalledTimes(1));
    expect(mocks.createTask).toHaveBeenCalledWith(
      expect.objectContaining({ parentTaskId: "parent-1", status: "to-do" }),
    );
    expect(mocks.createRelation).not.toHaveBeenCalled();
  });

  it("offers no custom fields button when the project has none", () => {
    openAddForm();

    expect(
      screen.queryByRole("button", { name: "tasks:subtasks.customFields" }),
    ).toBeNull();
  });

  it("sends defaults and edited values together with the subtask", async () => {
    mocks.customFields.mockReturnValue(fields);
    mocks.createTask.mockResolvedValue({ id: "subtask-1" });
    openAddForm();

    toggleFields();
    fireEvent.change(screen.getByLabelText("Estimate"), {
      target: { value: "3" },
    });
    add();

    await waitFor(() => expect(mocks.createTask).toHaveBeenCalledTimes(1));
    expect(mocks.createTask).toHaveBeenCalledWith(
      expect.objectContaining({
        parentTaskId: "parent-1",
        customFields: [
          { fieldId: "rigor", value: "standard" },
          { fieldId: "estimate", value: "3" },
        ],
      }),
    );
  });

  it("does not create the subtask while a required field is empty", () => {
    mocks.customFields.mockReturnValue(fields);
    openAddForm();

    toggleFields();
    fireEvent.change(screen.getByLabelText(/^Rigor/), {
      target: { value: "" },
    });
    add();

    expect(mocks.createTask).not.toHaveBeenCalled();
    expect(screen.getByText("tasks:subtasks.fieldsRequired")).toBeTruthy();
  });

  it("starts the next subtask from the defaults again", async () => {
    mocks.customFields.mockReturnValue(fields);
    mocks.createTask.mockResolvedValue({ id: "subtask-1" });
    openAddForm();
    toggleFields();
    fireEvent.change(screen.getByLabelText("Estimate"), {
      target: { value: "3" },
    });
    add();
    await waitFor(() => expect(mocks.createTask).toHaveBeenCalledTimes(1));

    fireEvent.click(
      screen.getByRole("button", {
        name: "tasks:subtasks.addAction tasks:subtasks.title",
      }),
    );
    fireEvent.change(
      screen.getByPlaceholderText("tasks:subtasks.inputPlaceholder"),
      { target: { value: "Second" } },
    );
    add();

    await waitFor(() => expect(mocks.createTask).toHaveBeenCalledTimes(2));
    expect(mocks.createTask.mock.calls[1]?.[0].customFields).toEqual([
      { fieldId: "rigor", value: "standard" },
    ]);
  });

  it("reports a failed creation", async () => {
    mocks.createTask.mockRejectedValue(new Error("nope"));
    openAddForm();

    add();

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "tasks:subtasks.createError",
      ),
    );
  });
});
