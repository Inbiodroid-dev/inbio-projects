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

const mock = vi.hoisted(() => ({ move: vi.fn(), due: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/store/project", () => ({
  default: () => ({ project: { id: "project", columns: [] } }),
}));
vi.mock("@/hooks/mutations/task/use-bulk-operations", () => ({
  useBulkOperations: () => ({
    bulkMoveToBacklog: mock.move,
    bulkDueDate: mock.due,
  }),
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
  mock.due.mockReset().mockResolvedValue(undefined);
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
  it.each([
    ["board", BulkToolbar, boardSelection, "tasks:bulk.moveToBacklog"],
    ["backlog", BacklogBulkToolbar, backlogSelection, "tasks:bulk.moveToBoard"],
  ] as const)(
    "keeps toolbar order and clears the due date from quick actions on %s",
    async (_name, Toolbar, selection, moveLabel) => {
      selection.getState().selectTask("one");
      selection.getState().selectTask("two");
      render(<Toolbar />);
      const buttons = screen.getAllByRole("button");
      const labels = buttons.map(
        (button) => button.getAttribute("aria-label") || button.textContent,
      );
      expect(labels.indexOf(moveLabel)).toBeLessThan(
        labels.indexOf("tasks:advancedEdit.title"),
      );
      expect(labels.indexOf("tasks:advancedEdit.title")).toBeLessThan(
        labels.indexOf("tasks:bulk.actions"),
      );
      expect(labels.indexOf("tasks:bulk.actions")).toBeLessThan(
        labels.indexOf("tasks:bulk.clearSelection"),
      );
      expect(
        screen.queryByRole("button", { name: "tasks:bulk.setDueDate" }),
      ).toBeNull();
      fireEvent.click(
        screen.getByRole("button", { name: "tasks:bulk.actions" }),
      );
      fireEvent.click(await screen.findByText("tasks:bulk.setDueDate"));
      fireEvent.click(
        await screen.findByRole("button", { name: "tasks:dueDate.clear" }),
      );
      await waitFor(() =>
        expect(mock.due).toHaveBeenCalledWith({
          taskIds: ["one", "two"],
          dueDate: null,
        }),
      );
    },
  );
  it.each([
    ["board", BulkToolbar, boardSelection],
    ["backlog", BacklogBulkToolbar, backlogSelection],
  ] as const)(
    "preserves %s selection when Escape closes quick actions and clears it otherwise",
    async (_name, Toolbar, selection) => {
      selection.getState().selectTask("one");
      selection.getState().selectTask("two");
      render(<Toolbar />);
      fireEvent.click(
        screen.getByRole("button", { name: "tasks:bulk.actions" }),
      );
      await screen.findByText("tasks:bulk.setDueDate");
      fireEvent.keyDown(document.body, { key: "Escape" });
      expect(selection.getState().selectedTaskIds.size).toBe(2);
      await waitFor(() =>
        expect(
          screen.queryByText("tasks:bulk.setDueDate"),
        ).not.toBeInTheDocument(),
      );
      fireEvent.keyDown(document.body, { key: "Escape" });
      expect(selection.getState().selectedTaskIds.size).toBe(0);
    },
  );
  it.each([
    ["board", BulkToolbar, boardSelection],
    ["backlog", BacklogBulkToolbar, backlogSelection],
  ] as const)(
    "preserves %s selection when Escape closes the calendar",
    async (_name, Toolbar, selection) => {
      selection.getState().selectTask("one");
      render(<Toolbar />);
      fireEvent.click(
        screen.getByRole("button", { name: "tasks:bulk.actions" }),
      );
      fireEvent.click(await screen.findByText("tasks:bulk.setDueDate"));
      await screen.findByRole("button", { name: "tasks:dueDate.clear" });
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      expect(selection.getState().selectedTaskIds.size).toBe(1);
    },
  );
  it("preserves backlog selection when Escape closes the move menu", async () => {
    backlogSelection.getState().selectTask("one");
    render(<BacklogBulkToolbar />);
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:bulk.moveToBoard" }),
    );
    const menu = await screen.findByRole("menu");
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(backlogSelection.getState().selectedTaskIds.size).toBe(1);
  });
  it.each([
    ["board", BulkToolbar, boardSelection],
    ["backlog", BacklogBulkToolbar, backlogSelection],
  ] as const)(
    "preserves %s selection while another overlay is open",
    (_name, Toolbar, selection) => {
      selection.getState().selectTask("one");
      render(
        <>
          <Toolbar />
          <div role="dialog">Other dialog</div>
        </>,
      );
      fireEvent.keyDown(document.body, { key: "Escape" });
      expect(selection.getState().selectedTaskIds.size).toBe(1);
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
