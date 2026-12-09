import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import CreateTaskModal from "./create-task-modal";
import CreateProjectModal from "./create-project-modal";
import { ParentTaskLane } from "@/components/kanban-board/parent-task-lane";

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function createWrapper() {
  const queryClient = createTestQueryClient();

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

const useLocation = vi.fn();
const deleteTask = vi.fn(async () => {});
const updateTask = vi.fn(async (input: Record<string, unknown>) => input);
const setProject = vi.fn();
let workspaceId = "workspace-1";
let projects: { id: string; name: string; slug: string }[] | undefined;
let columnsError = false;
let columnsFetching = false;
const refetchColumns = vi.fn();
let projectColumns:
  | { id: string; slug: string; name: string; isFinal: boolean }[]
  | undefined;
let storedProject: { id: string; columns: unknown[] } | null = null;
let uploadAsset: ((file: File) => Promise<unknown>) | undefined;
const stageUpload = vi.fn();
vi.mock("@/lib/upload-draft-asset", () => ({
  uploadDraftAsset: (...args: unknown[]) => stageUpload(...args),
}));

beforeEach(() => {
  workspaceId = "workspace-1";
  projects = [
    { id: "project-1", name: "Alpha", slug: "alp" },
    { id: "project-2", name: "Beta", slug: "bet" },
  ];
  storedProject = null;
  columnsError = false;
  columnsFetching = false;
  refetchColumns.mockImplementation(async () => ({
    data: projectColumns,
    isError: columnsError,
  }));
  projectColumns = [
    { id: "todo", slug: "to-do", name: "To Do", isFinal: false },
  ];
  useLocation.mockReturnValue({ pathname: "/dashboard/workspace/workspace-1" });
});
const createProjectForSetup = vi.fn();
const createBulkTasks = vi.fn();
const createTask = vi.fn(async (input: Record<string, unknown>) => ({
  id: "task-1",
  title: input.title,
  status: input.status,
  projectId: input.projectId,
  createdAt: "2026-08-05T00:00:00.000Z",
}));

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

vi.mock("@/components/kanban-board/parent-task-lane/parent-task-card", () => ({
  ParentTaskCard: () => null,
}));

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => useLocation(),
  useNavigate: () => vi.fn(),
  useParams: ({
    select,
  }: {
    select: (params: { workspaceId?: string }) => unknown;
  }) =>
    select({
      workspaceId: useLocation().pathname.match(/\/workspace\/([^/]+)/)?.[1],
    }),
}));

vi.mock("@/components/task/task-description-editor", () => ({
  default: (props: {
    taskId?: string;
    value: string;
    uploadAsset: (file: File) => Promise<unknown>;
    onChange: (value: string) => void;
  }) => {
    uploadAsset = props.uploadAsset;
    return (
      <textarea
        data-testid="description-editor"
        data-task-id={props.taskId}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    );
  },
}));

vi.mock("@/hooks/mutations/label/use-create-workspace-label", () => ({
  default: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock("@/hooks/mutations/label/use-create-project-label", () => ({
  default: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock("@/fetchers/task/bulk-create-tasks", () => ({
  default: (...args: Parameters<typeof createBulkTasks>) =>
    createBulkTasks(...args),
}));

vi.mock("@/hooks/mutations/project/use-create-project", () => ({
  default: () => ({ mutateAsync: createProjectForSetup }),
}));
vi.mock("@/components/project/project-lead-select", () => ({
  ProjectLeadSelect: ({ onChange }: { onChange: (id: string) => void }) => (
    <button type="button" onClick={() => onChange("user-1")}>
      pick-project-lead
    </button>
  ),
}));
vi.mock("./create-project-fields-step", () => ({
  default: ({ onDone }: { onDone: () => void }) => (
    <button type="button" onClick={onDone}>
      next-project-fields
    </button>
  ),
}));
vi.mock("./create-project-labels-step", () => ({
  default: ({ onDone }: { onDone: () => void }) => (
    <button type="button" onClick={onDone}>
      next-project-labels
    </button>
  ),
}));
vi.mock("@/hooks/mutations/task/use-create-task", () => ({
  default: () => ({ mutateAsync: createTask }),
}));

vi.mock("@/hooks/mutations/task/use-delete-task", () => ({
  useDeleteTask: () => ({ mutateAsync: deleteTask }),
}));

vi.mock("@/hooks/mutations/task/use-update-task", () => ({
  useUpdateTask: () => ({ mutateAsync: updateTask }),
}));

vi.mock("@/hooks/queries/label/use-get-labels-by-project", () => ({
  default: () => ({ data: [] }),
}));

vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { id: workspaceId, name: "WS" } }),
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
      { id: "user-1", name: "Sam", email: "sam@example.com", image: null },
    ],
  }),
}));

vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canCreateTasks: () => true,
    canUpdateProjects: () => true,
    canCreateLabels: () => true,
    canManageProjectLabels: () => false,
  }),
}));

// Covered on its own; here it only matters that the modal mounts it.
vi.mock(
  "@/components/project/custom-fields-setup/custom-fields-setup-hint",
  () => ({
    default: ({ projectId }: { projectId: string }) => (
      <div data-testid="custom-fields-setup-hint">{projectId}</div>
    ),
  }),
);

vi.mock("@/hooks/queries/column/use-get-columns", () => ({
  useGetColumns: () => ({
    data: projectColumns,
    isError: columnsError,
    isFetching: columnsFetching,
    refetch: refetchColumns,
  }),
}));

vi.mock("@/hooks/queries/project/use-get-projects", () => ({
  default: () => ({ data: projects }),
}));

vi.mock("@/store/project", () => ({
  default: () => ({ project: storedProject, setProject }),
}));

vi.mock("@/lib/toast", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  initReactI18next: { type: "3rdParty", init: vi.fn() },
}));

describe("CreateTaskModal", () => {
  it("keeps unsaved input while discard confirmation is open", async () => {
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1/project/project-1/board",
    });
    const onClose = vi.fn();

    render(<CreateTaskModal open onClose={onClose} />, {
      wrapper: createWrapper(),
    });

    const titleInput = screen.getByPlaceholderText(
      "common:modals.createTask.taskTitlePlaceholder",
    );
    fireEvent.change(titleInput, { target: { value: "Unsaved task" } });

    const backdrop = document.querySelector('[data-slot="dialog-backdrop"]');
    expect(backdrop).not.toBeNull();
    fireEvent.pointerDown(backdrop as Element);
    fireEvent.pointerUp(backdrop as Element);
    fireEvent.click(backdrop as Element);

    expect(onClose).not.toHaveBeenCalled();
    expect(
      await screen.findByText("common:modals.createTask.discardTitle"),
    ).toBeTruthy();
    expect(titleInput).toHaveValue("Unsaved task");

    fireEvent.keyDown(document, { key: "Enter", ctrlKey: true });

    expect(createTask).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes after the user confirms discarding unsaved input", async () => {
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1/project/project-1/board",
    });
    const onClose = vi.fn();

    render(<CreateTaskModal open onClose={onClose} />, {
      wrapper: createWrapper(),
    });

    fireEvent.change(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
      {
        target: { value: "Unsaved task" },
      },
    );
    const backdrop = document.querySelector('[data-slot="dialog-backdrop"]');
    fireEvent.pointerDown(backdrop as Element);
    fireEvent.pointerUp(backdrop as Element);
    fireEvent.click(backdrop as Element);

    await screen.findByText("common:modals.createTask.discardTitle");

    fireEvent.click(screen.getByText("common:modals.createTask.discardButton"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("treats a selected project as unsaved input", async () => {
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1",
    });

    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });

    fireEvent.click(screen.getByText("common:modals.createTask.selectProject"));
    fireEvent.click(await screen.findByText("Beta"));
    const backdrop = document.querySelector('[data-slot="dialog-backdrop"]');
    fireEvent.pointerDown(backdrop as Element);
    fireEvent.pointerUp(backdrop as Element);
    fireEvent.click(backdrop as Element);

    expect(
      await screen.findByText("common:modals.createTask.discardTitle"),
    ).toBeTruthy();
  });

  it("shows a project picker and creates the task in the chosen project", async () => {
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1",
    });

    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });

    const pickerTrigger = screen.getByText(
      "common:modals.createTask.selectProject",
    );
    fireEvent.click(pickerTrigger);
    fireEvent.click(await screen.findByText("Beta"));
    await chooseAssignee();

    fireEvent.change(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
      {
        target: { value: "Picked project task" },
      },
    );
    fireEvent.submit(document.querySelector("form") as HTMLFormElement);

    await vi.waitFor(() => {
      expect(createTask).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Picked project task",
          projectId: "project-2",
        }),
      );
    });
  });

  it("creates Home tasks in the first open custom column and shows its name", async () => {
    projectColumns = [
      { id: "done", slug: "done", name: "Finished", isFinal: true },
      {
        id: "ready",
        slug: "ready-for-work",
        name: "Ready for work",
        isFinal: false,
      },
    ];
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    expect(screen.getByText("Ready for work")).toBeInTheDocument();
    enterTitle();
    submit();
    await vi.waitFor(() =>
      expect(createTask).toHaveBeenCalledWith(
        expect.objectContaining({ status: "ready-for-work" }),
      ),
    );
  });

  it("does not create a task until an assignee is chosen", async () => {
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    fireEvent.click(screen.getByText("common:modals.createTask.selectProject"));
    fireEvent.click(await screen.findByText("Beta"));
    enterTitle();

    expect(
      screen.getByText("common:modals.createTask.createButton"),
    ).toBeDisabled();
    submit();
    expect(createTask).not.toHaveBeenCalled();

    await chooseAssignee();
    expect(
      screen.getByText("common:modals.createTask.createButton"),
    ).toBeEnabled();
  });

  it("waits for the chosen project's columns before submitting", async () => {
    projectColumns = undefined;
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    expect(
      screen.getByText("common:modals.createTask.createButton"),
    ).toBeDisabled();
    submit();
    expect(createTask).not.toHaveBeenCalled();
  });

  it("uses fresh workflow columns when a cached open column became final", async () => {
    refetchColumns.mockResolvedValue({
      data: [
        { id: "todo", slug: "to-do", name: "Completed", isFinal: true },
        { id: "ready", slug: "ready", name: "Ready", isFinal: false },
      ],
      isError: false,
    });
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    submit();
    await vi.waitFor(() =>
      expect(createTask).toHaveBeenCalledWith(
        expect.objectContaining({ status: "ready" }),
      ),
    );
  });

  it("does not create from cached columns when the submission refresh fails", async () => {
    refetchColumns.mockResolvedValue({ data: projectColumns, isError: true });
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    submit();
    await vi.waitFor(() => expect(refetchColumns).toHaveBeenCalledOnce());
    expect(createTask).not.toHaveBeenCalled();
  });

  it("waits for refreshing cached workflow columns", async () => {
    columnsFetching = true;
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    expect(
      screen.getByText("common:modals.createTask.createButton"),
    ).toBeDisabled();
    submit();
    expect(createTask).not.toHaveBeenCalled();
  });

  it("does not publish after closing during workflow verification", async () => {
    let finish!: (value: unknown) => void;
    refetchColumns.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const view = render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    submit();
    view.rerender(<CreateTaskModal open={false} onClose={vi.fn()} />);
    await act(async () => {
      finish({ data: projectColumns, isError: false });
    });
    expect(createTask).not.toHaveBeenCalled();
  });

  it("offers a retry when project statuses could not be loaded", async () => {
    projectColumns = undefined;
    columnsError = true;
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "common:modals.createTask.statusLoadError",
    );
    fireEvent.click(screen.getByText("common:error.tryAgain"));
    expect(refetchColumns).toHaveBeenCalledOnce();
    submit();
    expect(createTask).not.toHaveBeenCalled();
  });

  it("uses planned instead of an ambiguous open/final status slug", async () => {
    projectColumns = [
      { id: "done", slug: "shared", name: "Finished", isFinal: true },
      { id: "open", slug: "shared", name: "Open", isFinal: false },
    ];
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    submit();
    await vi.waitFor(() =>
      expect(createTask).toHaveBeenCalledWith(
        expect.objectContaining({ status: "planned" }),
      ),
    );
  });

  it("uses planned when every column is final", async () => {
    projectColumns = [
      { id: "done", slug: "done", name: "Finished", isFinal: true },
    ];
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    submit();
    await vi.waitFor(() =>
      expect(createTask).toHaveBeenCalledWith(
        expect.objectContaining({ status: "planned" }),
      ),
    );
  });

  it("keeps an explicit planned status even when the project has custom columns", async () => {
    projectColumns = [
      { id: "ready", slug: "ready", name: "Ready", isFinal: false },
    ];
    render(<CreateTaskModal open status="planned" onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    submit();
    await vi.waitFor(() =>
      expect(createTask).toHaveBeenCalledWith(
        expect.objectContaining({ status: "planned" }),
      ),
    );
  });

  it("hides the picker when a project is in scope from the route", () => {
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1/project/project-1/board",
    });

    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });

    expect(
      screen.queryByText("common:modals.createTask.selectProject"),
    ).toBeNull();
  });

  it("offers custom field setup for the project the task is created in", () => {
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1/project/project-1/board",
    });

    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });

    expect(screen.getByTestId("custom-fields-setup-hint").textContent).toBe(
      "project-1",
    );
  });
});

function enterTitle(title = "Private task") {
  fireEvent.change(
    screen.getByPlaceholderText(
      "common:modals.createTask.taskTitlePlaceholder",
    ),
    {
      target: { value: title },
    },
  );
}

// A task needs an assignee before it can be created.
async function chooseAssignee() {
  fireEvent.click(screen.getByText("common:modals.createTask.assign"));
  fireEvent.click(await screen.findByText("Sam"));
}

async function chooseBeta() {
  fireEvent.click(screen.getByText("common:modals.createTask.selectProject"));
  fireEvent.click(await screen.findByText("Beta"));
  await chooseAssignee();
}

function submit() {
  fireEvent.submit(document.querySelector("form") as HTMLFormElement);
}

describe("CreateTaskModal context isolation", () => {
  it("never falls back to the last globally visited project", () => {
    storedProject = { id: "foreign-project", columns: [] };
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    enterTitle();
    expect(
      screen.getByText("common:modals.createTask.createButton"),
    ).toBeDisabled();
    submit();
    expect(createTask).not.toHaveBeenCalled();
  });

  it("clears selected project and private fields after close and reopen", async () => {
    const props = { open: true, onClose: vi.fn() };
    const view = render(<CreateTaskModal {...props} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    view.rerender(<CreateTaskModal {...props} open={false} />);
    view.rerender(<CreateTaskModal {...props} />);
    expect(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
    ).toHaveValue("");
    enterTitle("New task");
    submit();
    expect(createTask).not.toHaveBeenCalled();
  });

  it("clears workspace A's selection when workspace B becomes active", async () => {
    const view = render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    workspaceId = "workspace-2";
    projects = [{ id: "project-3", name: "Gamma", slug: "gam" }];
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-2",
    });
    view.rerender(<CreateTaskModal open onClose={vi.fn()} />);
    enterTitle("Workspace B secret");
    submit();
    expect(createTask).not.toHaveBeenCalled();
    expect(
      screen.getByText("common:modals.createTask.selectProject"),
    ).toBeInTheDocument();
  });

  it("does not expose the previous workspace while the route's workspace is loading", async () => {
    const view = render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-2",
    });
    view.rerender(<CreateTaskModal open onClose={vi.fn()} />);
    expect(screen.queryByTestId("description-editor")).toBeNull();
    expect(createTask).not.toHaveBeenCalled();
  });

  it.each([undefined, []])(
    "rejects explicit project IDs until current workspace query proves membership (%s)",
    async (data) => {
      projects = data;
      render(<CreateTaskModal open projectId="project-2" onClose={vi.fn()} />, {
        wrapper: createWrapper(),
      });
      enterTitle();
      submit();
      await expect(uploadAsset?.(new File(["x"], "x.png"))).rejects.toThrow();
      expect(createTask).not.toHaveBeenCalled();
    },
  );

  it("stages attachments without creating a task and claims them only on submit", async () => {
    stageUpload.mockResolvedValue({
      id: "staged-1",
      url: "/asset/staged-1",
      kind: "image",
    });
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    await act(async () => {
      await uploadAsset?.(new File(["x"], "x.png"));
    });
    expect(createTask).not.toHaveBeenCalled();
    expect(updateTask).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId("description-editor"), {
      target: { value: "![image](/asset/staged-1)" },
    });
    submit();
    await vi.waitFor(() => expect(createTask).toHaveBeenCalledOnce());
    expect(createTask).toHaveBeenCalledWith(
      expect.objectContaining({
        draftAssetIds: ["staged-1"],
        projectId: "project-2",
      }),
    );
  });

  it("does not submit while attachments are uploading", async () => {
    let finish!: (value: unknown) => void;
    stageUpload.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    enterTitle();
    let pending!: Promise<unknown>;
    act(() => {
      pending = uploadAsset!(new File(["x"], "x.png"));
    });
    expect(
      screen.getByText("activity:comment.editor.uploadingFile"),
    ).toBeDisabled();
    submit();
    expect(createTask).not.toHaveBeenCalled();
    await act(async () => {
      finish({ id: "staged-2" });
      await pending;
    });
    submit();
    await vi.waitFor(() => expect(createTask).toHaveBeenCalledOnce());
  });

  it("closing after an upload creates no published task or deletion side effect", async () => {
    stageUpload.mockResolvedValue({ id: "staged-1" });
    const view = render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    await chooseBeta();
    await act(async () => {
      await uploadAsset?.(new File(["x"], "x.png"));
    });
    view.rerender(<CreateTaskModal open={false} onClose={vi.fn()} />);
    expect(createTask).not.toHaveBeenCalled();
    expect(deleteTask).not.toHaveBeenCalled();
    expect(setProject).not.toHaveBeenCalled();
  });
});

describe("unified bulk creation", () => {
  it("keeps drafts while switching and sends a dry run before creation", async () => {
    createBulkTasks
      .mockReset()
      .mockResolvedValueOnce({ dryRun: true })
      .mockResolvedValueOnce({ dryRun: false, createdCount: 2 });
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1/project/project-1/board",
    });
    const onClose = vi.fn();
    render(<CreateTaskModal open onClose={onClose} />, {
      wrapper: createWrapper(),
    });
    enterTitle("First");
    fireEvent.change(screen.getByTestId("description-editor"), {
      target: { value: "First description" },
    });
    await chooseAssignee();
    fireEvent.click(screen.getByText("common:batchTask.add"));
    enterTitle("Second");
    await chooseAssignee();
    fireEvent.click(screen.getByText(/1\. First/));
    expect(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
    ).toHaveValue("First");
    expect(screen.getByTestId("description-editor")).toHaveValue(
      "First description",
    );
    fireEvent.click(screen.getByText(/2\. Second/));
    expect(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
    ).toHaveValue("Second");
    submit();
    await waitFor(() => expect(createBulkTasks).toHaveBeenCalledTimes(2));
    const preview = createBulkTasks.mock.calls[0][0];
    const execution = createBulkTasks.mock.calls[1][0];
    expect(preview.body.dryRun).toBe(true);
    expect(preview.idempotencyKey).toBeUndefined();
    expect(execution.body.dryRun).toBe(false);
    expect(execution.idempotencyKey).toBeTruthy();
    expect(
      execution.body.tasks.map((task: { title: string }) => task.title),
    ).toEqual(["First", "Second"]);
    expect(execution.body.tasks).toEqual(preview.body.tasks);
    expect(createTask).not.toHaveBeenCalled();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
  it("duplicates and removes pending tasks without changing the original", async () => {
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1/project/project-1/board",
    });
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    enterTitle("Original");
    await chooseAssignee();
    fireEvent.click(screen.getByText("common:batchTask.add"));
    enterTitle("Second");
    const duplicateButtons = screen.getAllByRole("button", {
      name: "common:batchTask.duplicate",
    });
    fireEvent.click(duplicateButtons[0]);
    expect(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
    ).toHaveValue("Original");
    expect(screen.getByText(/1\. Original/)).toBeTruthy();
    const removeButtons = screen.getAllByRole("button", {
      name: "common:actions.remove",
    });
    fireEvent.click(removeButtons[removeButtons.length - 1]);
    expect(screen.getByText(/1\. Original/)).toBeTruthy();
    expect(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
    ).toHaveValue("Second");
  });
  it("stops on dry run errors and preserves both tasks", async () => {
    createBulkTasks.mockReset().mockRejectedValueOnce(new Error("Invalid row"));
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1/project/project-1/board",
    });
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    enterTitle("First");
    await chooseAssignee();
    fireEvent.click(screen.getByText("common:batchTask.add"));
    enterTitle("Second");
    await chooseAssignee();
    submit();
    await screen.findByText(/Invalid row/);
    expect(createBulkTasks).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/1\. First/)).toBeTruthy();
    expect(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
    ).toHaveValue("Second");
  });
  it("creates parent tasks in bulk from the actual board parent-lane button", async () => {
    const actual = await vi.importActual<
      typeof import("@/fetchers/task/bulk-create-tasks")
    >("@/fetchers/task/bulk-create-tasks");
    createBulkTasks.mockReset().mockImplementation(actual.default);
    const requests: {
      body: { dryRun: boolean; tasks: { isParentTask?: boolean }[] };
      key: string | null;
    }[] = [];
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        requests.push({
          body,
          key: new Headers(init?.headers).get("idempotency-key"),
        });
        return Response.json(
          body.dryRun
            ? {
                success: true,
                dryRun: true,
                validatedCount: 2,
                tasks: body.tasks.map((task: { clientId: string }) => ({
                  clientId: task.clientId,
                  valid: true,
                })),
              }
            : {
                success: true,
                dryRun: false,
                createdCount: 2,
                tasks: body.tasks.map(
                  (task: { clientId: string }, index: number) => ({
                    clientId: task.clientId,
                    taskId: `task-${index}`,
                    number: index + 1,
                  }),
                ),
              },
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1/project/project-1/board",
    });
    render(
      <ParentTaskLane
        groups={[]}
        projectId="project-1"
        workspaceId="workspace-1"
        statuses={[]}
        selectedParentId={null}
        onSelect={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "tasks:board.taskGroups.addParentTask",
      }),
    );
    expect(
      screen.getByText("common:modals.createTask.titleParent"),
    ).toBeTruthy();
    expect(
      screen.queryByText("common:modals.createTask.createMore"),
    ).toBeNull();
    enterTitle("Parent one");
    await chooseAssignee();
    fireEvent.click(
      screen.getByRole("button", { name: /common:batchTask.add/ }),
    );
    expect(createTask).not.toHaveBeenCalled();
    expect(createBulkTasks).not.toHaveBeenCalled();
    expect(requests).toHaveLength(0);
    enterTitle("Parent two");
    await chooseAssignee();
    submit();
    await waitFor(() => expect(createBulkTasks).toHaveBeenCalledTimes(2));
    const preview = createBulkTasks.mock.calls[0][0];
    const execution = createBulkTasks.mock.calls[1][0];
    expect(preview.body.dryRun).toBe(true);
    expect(execution.body.dryRun).toBe(false);
    expect(preview.body.tasks).toEqual(execution.body.tasks);
    expect(
      execution.body.tasks.map(
        (task: { isParentTask?: boolean }) => task.isParentTask,
      ),
    ).toEqual([true, true]);
    expect(execution.idempotencyKey).toBeTruthy();
    expect(requests).toHaveLength(2);
    expect(requests[0].body.dryRun).toBe(true);
    expect(requests[0].key).toBeNull();
    expect(requests[1].body.dryRun).toBe(false);
    expect(requests[1].key).toBe(execution.idempotencyKey);
    expect(requests[1].body.tasks).toEqual(requests[0].body.tasks);
    expect(createTask).not.toHaveBeenCalled();
  });
  it("preserves the execution on uncertain failure", async () => {
    createBulkTasks
      .mockReset()
      .mockResolvedValueOnce({ dryRun: true })
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ dryRun: false, createdCount: 2 });
    useLocation.mockReturnValue({
      pathname: "/dashboard/workspace/workspace-1/project/project-1/board",
    });
    render(<CreateTaskModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    enterTitle("First");
    await chooseAssignee();
    fireEvent.click(screen.getByText("common:batchTask.add"));
    enterTitle("Second");
    await chooseAssignee();
    submit();
    await screen.findByText(/offline/);
    expect(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
    ).toHaveValue("Second");
    submit();
    await waitFor(() => expect(createBulkTasks).toHaveBeenCalledTimes(3));
    expect(createBulkTasks.mock.calls[2][0]).toEqual(
      createBulkTasks.mock.calls[1][0],
    );
  });
});

describe("initial project tasks", () => {
  async function startSetup() {
    createProjectForSetup.mockReset().mockResolvedValue({ id: "project-1" });
    render(<CreateProjectModal open onClose={vi.fn()} />, {
      wrapper: createWrapper(),
    });
    fireEvent.change(
      screen.getByPlaceholderText("common:modals.createProject.projectName"),
      { target: { value: "Alpha" } },
    );
    fireEvent.click(screen.getByText("pick-project-lead"));
    fireEvent.click(
      screen.getByText("common:modals.createProject.createButton"),
    );
    fireEvent.click(await screen.findByText("next-project-fields"));
    fireEvent.click(screen.getByText("next-project-labels"));
    fireEvent.click(
      screen.getByText("common:modals.createProject.tasksStepStart"),
    );
    await screen.findByPlaceholderText(
      "common:modals.createTask.taskTitlePlaceholder",
    );
  }
  it("creates one initial task using the individual endpoint after project creation", async () => {
    await startSetup();
    enterTitle("Initial");
    await chooseAssignee();
    expect(createProjectForSetup).toHaveBeenCalledTimes(1);
    submit();
    await waitFor(() => expect(createTask).toHaveBeenCalledTimes(1));
    expect(createTask).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "project-1", title: "Initial" }),
    );
    expect(createBulkTasks).not.toHaveBeenCalled();
    expect(createProjectForSetup).toHaveBeenCalledTimes(1);
  });
  it("keeps an initial task draft after creation fails without recreating the project", async () => {
    createTask.mockRejectedValueOnce(new Error("task failed"));
    await startSetup();
    enterTitle("Keep this");
    await chooseAssignee();
    submit();
    await waitFor(() => expect(createTask).toHaveBeenCalledTimes(1));
    expect(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
    ).toHaveValue("Keep this");
    expect(createProjectForSetup).toHaveBeenCalledTimes(1);
    submit();
    await waitFor(() => expect(createTask).toHaveBeenCalledTimes(2));
    expect(createProjectForSetup).toHaveBeenCalledTimes(1);
  });
  it("retries an uncertain bulk task creation without recreating the project", async () => {
    createBulkTasks
      .mockReset()
      .mockResolvedValueOnce({ dryRun: true })
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ dryRun: false, createdCount: 2 });
    await startSetup();
    enterTitle("One");
    await chooseAssignee();
    fireEvent.click(screen.getByText("common:batchTask.add"));
    expect(createTask).not.toHaveBeenCalled();
    expect(createBulkTasks).not.toHaveBeenCalled();
    enterTitle("Two");
    await chooseAssignee();
    submit();
    await screen.findByText(/network/);
    expect(
      screen.getByPlaceholderText(
        "common:modals.createTask.taskTitlePlaceholder",
      ),
    ).toHaveValue("Two");
    submit();
    await waitFor(() => expect(createBulkTasks).toHaveBeenCalledTimes(3));
    expect(createBulkTasks.mock.calls[0][0].body.dryRun).toBe(true);
    expect(createBulkTasks.mock.calls[1][0].body.dryRun).toBe(false);
    expect(createBulkTasks.mock.calls[1][0]).toEqual(
      createBulkTasks.mock.calls[2][0],
    );
    expect(createProjectForSetup).toHaveBeenCalledTimes(1);
    expect(createTask).not.toHaveBeenCalled();
  });
});
