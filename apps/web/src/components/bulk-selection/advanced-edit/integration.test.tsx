import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import BulkToolbar from "../bulk-toolbar";
import SelectionControls from "../selection-controls";
import AdvancedEditDialog from "./advanced-edit-dialog";
import boardSelection from "@/store/bulk-selection";

const mocks = vi.hoisted(() => ({
  patch: vi.fn(),
  getTask: vi.fn(),
  getLabels: vi.fn(),
}));
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/store/project", () => ({
  default: () => ({ project: { id: "project", columns: [] } }),
}));
vi.mock("@/hooks/mutations/task/use-bulk-operations", () => ({
  useBulkOperations: () => ({}),
}));
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { id: "workspace" }, isPending: false }),
}));
vi.mock("@/hooks/queries/workspace-users/use-get-project-members", () => ({
  default: () => ({ data: [{ id: "user", name: "User" }], isPending: false }),
}));
vi.mock("@/hooks/queries/label/use-get-labels-by-project", () => ({
  default: () => ({ data: [], isPending: false }),
}));
vi.mock("@/hooks/queries/column/use-get-columns", () => ({
  useGetColumns: () => ({
    data: [{ id: "planned", slug: "planned", name: "Planned" }],
    isPending: false,
  }),
}));
vi.mock(
  "@/hooks/queries/custom-field/use-get-custom-fields-by-project",
  () => ({ default: () => ({ data: [], isPending: false }) }),
);
vi.mock(
  "@/hooks/queries/custom-field/use-get-custom-field-values-by-project",
  () => ({ default: () => ({ data: [], isPending: false }) }),
);
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateTasks: () => true,
    canDeleteTasks: () => true,
    canAssignTasks: () => true,
    canUpdateLabels: () => true,
  }),
}));
vi.mock("@/hooks/mutations/task/use-bulk-patch-tasks", () => ({
  default: () => ({ mutateAsync: mocks.patch }),
}));
vi.mock("@/fetchers/task/get-task", () => ({ default: mocks.getTask }));
vi.mock("@/fetchers/label/get-labels-by-task", () => ({
  default: mocks.getLabels,
}));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn() } }));
afterEach(cleanup);
beforeEach(() => {
  boardSelection.getState().clearSelection();
  mocks.patch
    .mockReset()
    .mockResolvedValueOnce({ dryRun: true })
    .mockResolvedValueOnce({ dryRun: false, updatedCount: 2 });
  mocks.getLabels.mockReset().mockResolvedValue([]);
  mocks.getTask.mockReset();
  mocks.getTask.mockImplementation(async (id: string) => ({
    id,
    number: id === "one" ? 1 : 2,
    title: id,
    projectId: "project",
    description: "full",
    status: "planned",
    priority: "medium",
    userId: "user",
    startDate: null,
    dueDate: null,
    parentTask: null,
  }));
});
describe("advanced edit integration", () => {
  it("blocks selections over 500 without loading task details", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdvancedEditDialog
          projectId="project"
          taskIds={Array.from({ length: 501 }, (_, index) => String(index))}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText("tasks:advancedEdit.limit")).toBeTruthy();
    expect(mocks.getTask).not.toHaveBeenCalled();
  });
  it("prevents an over-limit visible selection from fetching or updating tasks", () => {
    boardSelection
      .getState()
      .setAvailableTasks(
        Array.from({ length: 501 }, (_, index) => String(index)),
      );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SelectionControls />
        <BulkToolbar />
      </QueryClientProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:bulk.selectVisible" }),
    );
    expect(boardSelection.getState().selectedTaskIds.size).toBe(501);
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:advancedEdit.title" }),
    );
    expect(screen.getByText("tasks:advancedEdit.limit")).toBeTruthy();
    expect(mocks.getTask).not.toHaveBeenCalled();
    expect(mocks.patch).not.toHaveBeenCalled();
  });
  it("opens from selected board tasks and saves one atomic batch", async () => {
    boardSelection.getState().selectTask("one");
    boardSelection.getState().selectTask("two");
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <BulkToolbar />
      </QueryClientProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:advancedEdit.title" }),
    );
    fireEvent.change(
      await screen.findByLabelText("tasks:advancedEdit.fields.title 1"),
      { target: { value: "First" } },
    );
    fireEvent.change(
      screen.getByLabelText("tasks:advancedEdit.fields.title 2"),
      { target: { value: "Second" } },
    );
    expect(mocks.patch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("tasks:advancedEdit.save"));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledTimes(2));
    expect(mocks.patch.mock.calls[0][0].body.dryRun).toBe(true);
    expect(mocks.patch.mock.calls[1][0].body.dryRun).toBe(false);
    expect(mocks.patch.mock.calls[0][0].body.tasks).toEqual(
      mocks.patch.mock.calls[1][0].body.tasks,
    );
    expect(boardSelection.getState().selectedTaskIds.size).toBe(0);
  });
});
