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
vi.mock("@/components/task/repository-choice", () => ({
  default: ({
    label,
    value,
    repositories,
    disabled,
    onChange,
  }: {
    label: string;
    value: string | null;
    repositories: { id: string }[];
    disabled?: boolean;
    onChange: (value: string | null) => void;
  }) => (
    <select
      aria-label={label}
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="">none</option>
      {repositories.map((repository) => (
        <option key={repository.id} value={repository.id}>
          {repository.id}
        </option>
      ))}
    </select>
  ),
}));
vi.mock("@/components/task/subtask-custom-fields/custom-field-input", () => ({
  default: () => <div />,
}));
const repositories = [{ id: "repo-a" }, { id: "repo-b" }] as never;
const task = (
  id: string,
  number: number,
  integrationId: string | null = null,
) =>
  ({
    id,
    number,
    projectId: "project",
    title: `Task ${number}`,
    description: "details",
    priority: "medium",
    integrationId,
    startDate: null,
    dueDate: null,
    parentTask: null,
  }) as Task;
function setup(
  options: { repos?: unknown; second?: string | null; canEdit?: boolean } = {},
) {
  const onSuccess = vi.fn();
  render(
    <AdvancedEditForm
      projectId="project"
      initialDrafts={[
        createDraft(task("one", 1), [], []),
        createDraft(task("two", 2, options.second ?? null), [], []),
      ]}
      fields={[]}
      labels={[]}
      repositories={(options.repos ?? repositories) as never}
      canEdit={options.canEdit ?? true}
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
    fireEvent.change(
      screen.getByLabelText("tasks:advancedEdit.fields.priority 1"),
      { target: { value: "high" } },
    );
    fireEvent.click(
      screen.getAllByLabelText("tasks:advancedEdit.applyFirstTo")[0],
    );
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.priority 2"),
    ).toHaveValue("high");
    fireEvent.change(first, { target: { value: "Shared" } });
    fireEvent.click(screen.getAllByText("tasks:advancedEdit.reset")[1]);
    expect(second).toHaveValue("Task 2");
  });
  it("offers apply-first on every column but title and description", () => {
    setup();
    // Visible by default: title, priority, repository and due date.
    expect(
      screen.getAllByLabelText("tasks:advancedEdit.applyFirstTo"),
    ).toHaveLength(3);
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
    expect(trigger).toHaveTextContent("· 4");
    fireEvent.click(trigger);
    expect(await screen.findAllByRole("menuitemcheckbox")).toHaveLength(8);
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
    expect(trigger).toHaveTextContent("· 4");
    fireEvent.click(title);
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.title 1"),
    ).toHaveValue("Edited");
    expect(trigger).toHaveTextContent("· 5");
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
  it("offers neither status nor assignee", () => {
    setup();
    for (const field of ["status", "userId"])
      expect(
        screen.queryByLabelText(`tasks:advancedEdit.fields.${field} 1`),
      ).toBeNull();
  });
  it("hides the repository field when the project has no repositories", () => {
    setup({ repos: [] });
    expect(
      screen.queryByLabelText("tasks:advancedEdit.fields.integrationId 1"),
    ).toBeNull();
  });
  it("disables the repository field without edit permission", () => {
    setup({ canEdit: false });
    expect(
      screen.getByLabelText("tasks:advancedEdit.fields.integrationId 1"),
    ).toBeDisabled();
  });
  it("sends a repository change, with null to leave GitHub", async () => {
    mock.mutate.mockResolvedValue({
      dryRun: false,
      updatedCount: 2,
    });
    const onSuccess = setup({ second: "repo-a" });
    fireEvent.change(
      screen.getByLabelText("tasks:advancedEdit.fields.integrationId 1"),
      { target: { value: "repo-b" } },
    );
    fireEvent.change(
      screen.getByLabelText("tasks:advancedEdit.fields.integrationId 2"),
      { target: { value: "" } },
    );
    expect(
      screen.getByText("tasks:advancedEdit.repositoryWarning"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText("tasks:advancedEdit.save"));
    fireEvent.click(
      await screen.findByText("tasks:advancedEdit.confirm.repository.action"),
    );
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(mock.mutate.mock.calls[0][0].body.tasks).toEqual([
      { taskId: "one", changes: { integrationId: "repo-b" } },
      { taskId: "two", changes: { integrationId: null } },
    ]);
  });
  it("does not save when leaving a repository is cancelled", async () => {
    setup({ second: "repo-a" });
    fireEvent.change(
      screen.getByLabelText("tasks:advancedEdit.fields.integrationId 2"),
      { target: { value: "" } },
    );
    fireEvent.click(screen.getByText("tasks:advancedEdit.save"));
    expect(
      await screen.findByText("tasks:advancedEdit.confirm.repository.title"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByText("common:actions.cancel", {
        selector: "[data-slot=alert-dialog-close]",
      }),
    );
    await waitFor(() =>
      expect(
        screen.queryByText("tasks:advancedEdit.confirm.repository.title"),
      ).not.toBeInTheDocument(),
    );
    expect(mock.mutate).not.toHaveBeenCalled();
  });
  it("asks for no confirmation when a task only joins a repository", async () => {
    mock.mutate.mockResolvedValue({ dryRun: false, updatedCount: 1 });
    const onSuccess = setup();
    fireEvent.change(
      screen.getByLabelText("tasks:advancedEdit.fields.integrationId 1"),
      { target: { value: "repo-a" } },
    );
    fireEvent.click(screen.getByText("tasks:advancedEdit.save"));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByText("tasks:advancedEdit.confirm.repository.title"),
    ).not.toBeInTheDocument();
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
