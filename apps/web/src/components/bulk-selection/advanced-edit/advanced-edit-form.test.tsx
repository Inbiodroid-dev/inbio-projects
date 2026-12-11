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
import type { ReactNode } from "react";
import { createDraft, type Task } from "./model";
import AdvancedEditForm from "./advanced-edit-form";
import { HttpError } from "@/lib/http-error";

const mock = vi.hoisted(() => ({ mutate: vi.fn(), success: vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/mutations/task/use-bulk-patch-tasks", () => ({
  default: () => ({ mutateAsync: mock.mutate }),
}));
vi.mock("@/lib/toast", () => ({ toast: { success: mock.success } }));
vi.mock("@/components/ui/dialog", () => ({
  DialogHeader: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogTitle: ({ children }: { children: ReactNode }) => <h1>{children}</h1>,
  DialogDescription: ({ children }: { children: ReactNode }) => (
    <p>{children}</p>
  ),
  DialogFooter: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
}));
vi.mock("@/components/task/subtask-custom-fields/custom-field-input", () => ({
  default: () => <div />,
}));
const task = (id: string, number: number, parent = false) =>
  ({
    id,
    number,
    projectId: "project",
    title: `Task ${number}`,
    description: "details",
    status: "planned",
    priority: "medium",
    userId: "user",
    startDate: null,
    dueDate: null,
    parentTask: parent ? { id: "parent" } : null,
  }) as Task;
function setup(parent = false, canAssign = true) {
  const onSuccess = vi.fn();
  render(
    <AdvancedEditForm
      projectId="project"
      initialDrafts={[
        createDraft(task("one", 1), [], []),
        createDraft(task("two", 2, parent), [], []),
      ]}
      columns={[{ id: "planned", slug: "planned", name: "Planned" }] as never}
      members={
        [
          { id: "user", name: "User" },
          { id: "other", name: "Other" },
        ] as never
      }
      fields={[]}
      labels={[]}
      canEdit
      canAssign={canAssign}
      canLabels
      onClose={vi.fn()}
      onSuccess={onSuccess}
    />,
  );
  return onSuccess;
}
afterEach(cleanup);
beforeEach(() => {
  mock.mutate.mockReset();
  mock.success.mockReset();
});
describe("advanced edit", () => {
  it("preloads values, applies a common value and resets a row", () => {
    setup();
    const first = screen.getByLabelText("tasks:advancedEdit.fields.title 1");
    const second = screen.getByLabelText("tasks:advancedEdit.fields.title 2");
    expect(first).toHaveValue("Task 1");
    expect(second).toHaveValue("Task 2");
    fireEvent.change(first, { target: { value: "Shared" } });
    fireEvent.click(screen.getAllByText("tasks:advancedEdit.applyFirst")[0]);
    expect(second).toHaveValue("Shared");
    fireEvent.click(screen.getAllByText("tasks:advancedEdit.reset")[1]);
    expect(second).toHaveValue("Task 2");
  });
  it("selects several fields without closing the menu and retains hidden edits", async () => {
    mock.mutate.mockRejectedValueOnce(new Error("validation failed"));
    setup();
    fireEvent.change(
      screen.getByLabelText("tasks:advancedEdit.fields.title 1"),
      { target: { value: "Edited" } },
    );
    const trigger = screen.getByRole("button", {
      name: /tasks:advancedEdit.visibleFields/,
    });
    expect(trigger).toHaveTextContent("· 5");
    fireEvent.click(trigger);
    expect(await screen.findAllByRole("menuitemcheckbox")).toHaveLength(9);
    const title = screen.getByRole("menuitemcheckbox", {
      name: /tasks:advancedEdit.fields.title/,
    });
    const description = screen.getByRole("menuitemcheckbox", {
      name: /tasks:advancedEdit.fields.description/,
    });
    fireEvent.click(title);
    expect(title).toHaveAttribute("aria-checked", "false");
    expect(
      screen.queryByLabelText("tasks:advancedEdit.fields.title 1"),
    ).toBeNull();
    fireEvent.click(description);
    expect(description).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.description 1"),
    ).toBeInTheDocument();
    expect(trigger).toHaveTextContent("· 5");
    fireEvent.click(title);
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.title 1"),
    ).toHaveValue("Edited");
    expect(trigger).toHaveTextContent("· 6");
    fireEvent.click(title);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByText("tasks:advancedEdit.save"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "validation failed",
    );
    expect(mock.mutate).toHaveBeenCalledTimes(1);
    expect(mock.mutate.mock.calls[0][0].body.tasks).toEqual([
      { taskId: "one", changes: { title: "Edited" } },
    ]);
  });
  it("maps validation issues to the changed task rather than its table index", async () => {
    mock.mutate.mockRejectedValueOnce(
      new HttpError(400, "Invalid", {
        issues: [{ path: "tasks.0.changes.title", message: "Bad title" }],
      }),
    );
    setup();
    fireEvent.change(
      screen.getByLabelText("tasks:advancedEdit.fields.title 2"),
      { target: { value: "Changed" } },
    );
    fireEvent.click(screen.getByText("tasks:advancedEdit.save"));
    await screen.findByRole("alert");
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.title 2").closest("td"),
    ).toHaveClass("ring-destructive");
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.title 1").closest("td"),
    ).not.toHaveClass("ring-destructive");
  });
  it("respects assignment permissions", () => {
    setup(false, false);
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.userId 1"),
    ).toBeDisabled();
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.title 1"),
    ).not.toBeDisabled();
  });
  it("disables editing an inherited assignee", () => {
    setup(true);
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.userId 2"),
    ).toBeDisabled();
  });
  it("runs a dry run and retries an uncertain execution with identical payload and key", async () => {
    mock.mutate
      .mockResolvedValueOnce({ dryRun: true })
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ dryRun: false, updatedCount: 2 });
    const onSuccess = setup();
    fireEvent.change(
      screen.getByLabelText("tasks:advancedEdit.fields.title 1"),
      { target: { value: "First" } },
    );
    fireEvent.change(
      screen.getByLabelText("tasks:advancedEdit.fields.title 2"),
      { target: { value: "Second" } },
    );
    fireEvent.click(screen.getByText("tasks:advancedEdit.save"));
    await screen.findByText(/network/);
    expect(mock.mutate).toHaveBeenCalledTimes(2);
    expect(mock.mutate.mock.calls[0][0].body).toEqual({
      dryRun: true,
      tasks: [
        { taskId: "one", changes: { title: "First" } },
        { taskId: "two", changes: { title: "Second" } },
      ],
    });
    expect(mock.mutate.mock.calls[1][0].idempotencyKey).toBeTruthy();
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.title 1"),
    ).toBeDisabled();
    fireEvent.click(screen.getByText("tasks:advancedEdit.retry"));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(mock.mutate.mock.calls[2][0]).toEqual(mock.mutate.mock.calls[1][0]);
  });
});
