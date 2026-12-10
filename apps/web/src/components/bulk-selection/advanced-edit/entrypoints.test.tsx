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
import BacklogBulkToolbar from "../backlog-bulk-toolbar";
import boardSelection from "@/store/bulk-selection";
import backlogSelection from "@/store/backlog-bulk-selection";

const mock = vi.hoisted(() => ({ move: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/store/project", () => ({
  default: () => ({ project: { id: "project", columns: [] } }),
}));
vi.mock("@/hooks/mutations/task/use-bulk-operations", () => ({
  useBulkOperations: () => ({ bulkMoveToBacklog: mock.move }),
}));
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { id: "workspace" } }),
}));
vi.mock("@/hooks/queries/workspace-users/use-get-project-members", () => ({
  default: () => ({ data: [] }),
}));
vi.mock("@/hooks/queries/label/use-get-labels-by-project", () => ({
  default: () => ({ data: [] }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateTasks: () => true,
    canDeleteTasks: () => true,
    canAssignTasks: () => true,
    canUpdateLabels: () => true,
  }),
}));
vi.mock("./advanced-edit-dialog", () => ({
  default: ({
    taskIds,
    projectId,
  }: {
    taskIds: string[];
    projectId: string;
  }) => (
    <div data-testid="advanced-dialog">
      {projectId}:{taskIds.join(",")}
    </div>
  ),
}));
afterEach(cleanup);
beforeEach(() => {
  mock.move.mockReset().mockResolvedValue(undefined);
  boardSelection.getState().clearSelection();
  backlogSelection.getState().clearSelection();
});
describe("advanced editing entry points", () => {
  it.each([
    ["board", BulkToolbar, boardSelection],
    ["backlog", BacklogBulkToolbar, backlogSelection],
  ] as const)(
    "opens the shared editor from the %s selection",
    (_name, Toolbar, selection) => {
      selection.getState().selectTask("one");
      selection.getState().selectTask("two");
      render(<Toolbar />);
      fireEvent.click(
        screen.getByRole("button", { name: "tasks:advancedEdit.title" }),
      );
      expect(screen.getByTestId("advanced-dialog")).toHaveTextContent(
        "project:one,two",
      );
      expect(
        screen.getByRole("button", { name: "tasks:bulk.actions" }),
      ).toBeTruthy();
    },
  );
  it("preserves the quick move to backlog", async () => {
    boardSelection.getState().selectTask("one");
    boardSelection.getState().selectTask("two");
    render(<BulkToolbar />);
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:bulk.moveToBacklog" }),
    );
    await waitFor(() => expect(mock.move).toHaveBeenCalledWith(["one", "two"]));
  });
  it("does not offer advanced editing for one task", () => {
    boardSelection.getState().selectTask("one");
    render(<BulkToolbar />);
    expect(
      screen.queryByRole("button", { name: "tasks:advancedEdit.title" }),
    ).toBeNull();
  });
});
