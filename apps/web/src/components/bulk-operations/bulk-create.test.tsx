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
import BulkCreateButton from "./bulk-create-button";
import BulkCreateDialog from "./bulk-create-dialog";
import {
  addRow,
  duplicateRow,
  isValidRow,
  MAX_TASKS,
  newRow,
  toTask,
} from "./utils";
const mocks = vi.hoisted(() => ({ mutate: vi.fn(), allowed: true }));
vi.mock("@/hooks/mutations/task/use-bulk-create-tasks", () => ({
  default: () => ({ mutateAsync: mocks.mutate, isPending: false }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canCreateTasks: () => mocks.allowed,
    canUpdateTasks: () => true,
    canUpdateLabels: () => true,
    isCheckingPermissions: false,
  }),
}));
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { id: "workspace" } }),
}));
vi.mock("@/hooks/queries/column/use-get-columns", () => ({
  useGetColumns: () => ({
    data: [{ slug: "todo", name: "Todo", isFinal: false }],
    isFetching: false,
  }),
}));
vi.mock("@/hooks/queries/workspace-users/use-get-project-members", () => ({
  default: () => ({
    data: [
      { id: "alice", name: "Alice", image: null },
      { id: "bob", name: "Bob", image: null },
    ],
  }),
}));
vi.mock("@/hooks/queries/label/use-get-labels-by-project", () => ({
  default: () => ({ data: [{ id: "label", name: "Label", taskId: null }] }),
}));
vi.mock(
  "@/hooks/queries/custom-field/use-get-custom-fields-by-project",
  () => ({ default: () => ({ data: [] }) }),
);
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({
    t: (key: string, options?: { number?: number }) =>
      options?.number ? `${key} ${options.number}` : key,
  }),
}));
afterEach(cleanup);
beforeEach(() => {
  mocks.mutate.mockReset();
  mocks.allowed = true;
});
function fill() {
  fireEvent.change(screen.getByLabelText("common:bulkCreate.titleRow 1"), {
    target: { value: "Task" },
  });
  fireEvent.change(screen.getByLabelText(/common:bulkCreate.assignee/), {
    target: { value: "alice" },
  });
}
describe("bulk create", () => {
  it("adds, duplicates and removes rows with unique IDs", () => {
    render(<BulkCreateDialog projectId="project" onClose={() => {}} />);
    fill();
    fireEvent.click(screen.getByLabelText("common:bulkCreate.duplicateRow 1"));
    expect(screen.getByLabelText("common:bulkCreate.titleRow 2")).toHaveValue(
      "Task",
    );
    fireEvent.click(screen.getByText("common:bulkCreate.add"));
    expect(screen.getByLabelText("common:bulkCreate.titleRow 3")).toHaveValue(
      "",
    );
    fireEvent.click(screen.getByLabelText("common:bulkCreate.removeRow 2"));
    expect(screen.queryByLabelText("common:bulkCreate.titleRow 3")).toBeNull();
    const first = newRow("todo", []);
    expect(duplicateRow(first).clientId).not.toBe(first.clientId);
    expect(MAX_TASKS).toBe(500);
    const full = Array.from({ length: 500 }, () => duplicateRow(first));
    expect(addRow(full, duplicateRow(first))).toBe(full);
    expect(addRow(full.slice(0, 499), duplicateRow(first))).toHaveLength(500);
  });
  it("requires title and assignee and converts collaborators and fields", () => {
    const row = newRow("todo", []);
    expect(isValidRow(row, [{ id: "alice" }], [])).toBe(false);
    const input = {
      ...row,
      title: " Test ",
      userId: "alice",
      collaboratorIds: ["alice", "bob"],
      labelIds: ["label"],
      customFields: { field: "value" },
    };
    expect(isValidRow(input, [{ id: "alice" }], [])).toBe(true);
    expect(toTask(input)).toMatchObject({
      title: "Test",
      userId: "alice",
      collaboratorIds: ["bob"],
      labelIds: ["label"],
      customFields: [{ fieldId: "field", value: "value" }],
    });
    render(<BulkCreateDialog projectId="project" onClose={() => {}} />);
    expect(screen.getByText("common:bulkCreate.validate")).toBeDisabled();
    fill();
    expect(screen.getByText("common:bulkCreate.validate")).toBeEnabled();
  });
  it("validates, invalidates on edit, and retries the same uncertain execution", async () => {
    mocks.mutate
      .mockResolvedValueOnce({ dryRun: true })
      .mockResolvedValueOnce({ dryRun: true })
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ dryRun: false, createdCount: 1 });
    render(<BulkCreateDialog projectId="project" onClose={() => {}} />);
    fill();
    fireEvent.click(screen.getByText("common:bulkCreate.validate"));
    await screen.findByText("common:bulkCreate.confirm");
    fireEvent.change(screen.getByLabelText("common:bulkCreate.titleRow 1"), {
      target: { value: "Edited" },
    });
    expect(screen.queryByText("common:bulkCreate.confirm")).toBeNull();
    fireEvent.click(screen.getByText("common:bulkCreate.validate"));
    await screen.findByText("common:bulkCreate.confirm");
    fireEvent.click(screen.getByText("common:bulkCreate.confirm"));
    await screen.findByText("common:bulkCreate.retry");
    expect(screen.getByLabelText("common:bulkCreate.titleRow 1")).toHaveValue(
      "Edited",
    );
    fireEvent.click(screen.getByText("common:bulkCreate.retry"));
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(4));
    expect(mocks.mutate.mock.calls[2][0]).toEqual(
      mocks.mutate.mock.calls[3][0],
    );
    expect(mocks.mutate.mock.calls[2][0].idempotencyKey).toBeTruthy();
    await screen.findByText("common:bulkCreate.created");
  });
  it("keeps the form after a failed validation", async () => {
    mocks.mutate.mockRejectedValueOnce(new Error("Invalid task"));
    render(<BulkCreateDialog projectId="project" onClose={() => {}} />);
    fill();
    fireEvent.click(screen.getByText("common:bulkCreate.validate"));
    await screen.findByText("Invalid task");
    expect(screen.getByLabelText("common:bulkCreate.titleRow 1")).toHaveValue(
      "Task",
    );
    expect(screen.queryByText("common:bulkCreate.confirm")).toBeNull();
  });
  it("applies shared values while preserving each title", () => {
    render(<BulkCreateDialog projectId="project" onClose={() => {}} />);
    fill();
    fireEvent.click(screen.getByText("common:bulkCreate.add"));
    fireEvent.change(screen.getByLabelText("common:bulkCreate.titleRow 2"), {
      target: { value: "Other" },
    });
    fireEvent.click(screen.getAllByText("common:bulkCreate.details")[0]);
    fireEvent.click(screen.getAllByText("common:bulkCreate.applyAll")[0]);
    expect(screen.getByLabelText("common:bulkCreate.titleRow 2")).toHaveValue(
      "Other",
    );
    expect(
      screen.getAllByLabelText(/common:bulkCreate.assignee/)[1],
    ).toHaveValue("alice");
  });
  it("hides entry without creation permission", () => {
    mocks.allowed = false;
    render(<BulkCreateButton projectId="project" />);
    expect(screen.queryByText("common:bulkCreate.heading")).toBeNull();
  });
});
