import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { makeDraft } from "./create-task-batch";
import type { CreateTaskModalProps } from "./create-task-modal";
import { CreateSubtasksStep } from "./create-subtasks-step";
import type { CreatedTask } from "./create-task-types";

const m = vi.hoisted(() => ({
  createSubtasks: vi.fn(),
  refetch: vi.fn(),
  toast: vi.fn(),
  repositories: [] as { id: string }[],
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${JSON.stringify(values)}` : key,
  }),
}));
vi.mock("@/hooks/mutations/task/use-bulk-create-subtasks", () => ({
  default: () => ({ mutateAsync: m.createSubtasks }),
}));
vi.mock("@/hooks/queries/column/use-get-columns", () => ({
  useGetColumns: () => ({ refetch: m.refetch }),
}));
vi.mock(
  "@/hooks/queries/github-integration/use-list-github-integrations",
  () => ({ default: () => ({ data: m.repositories }) }),
);
vi.mock("@/hooks/queries/github-integration/use-default-repositories", () => ({
  default: () => ({
    data: {
      task: null,
      subtask: m.repositories.length === 1 ? m.repositories[0].id : null,
    },
  }),
}));
vi.mock("@/lib/toast", () => ({ toast: { success: m.toast } }));

const tasks: CreatedTask[] = ["a", "b", "c"].map((id, index) => ({
  id,
  number: index + 1,
  projectId: "project-1",
  title: `Task ${id}`,
  assigneeId: "user-1",
  collaborators: [],
}));

// Stands in for the real form: it writes drafts and shows what it was given.
function FakeModal({
  parent,
  onClose,
  deferred,
  cancelLabel,
  topSlot,
}: CreateTaskModalProps) {
  if (!deferred) throw new Error("deferred is required");
  return (
    <div>
      {topSlot}
      <p data-testid="parent">{parent?.id}</p>
      <p data-testid="restored">
        {deferred.initialDrafts?.map((draft) => draft.title).join(",") ?? ""}
      </p>
      <button
        type="button"
        onClick={() =>
          deferred.onDraftsChange([
            { ...makeDraft([]), title: `Sub of ${parent?.id}` },
          ])
        }
      >
        write
      </button>
      <button
        type="button"
        onClick={() => deferred.onDraftsChange([makeDraft([])])}
      >
        clear
      </button>
      <button
        type="button"
        disabled={!deferred.canSubmit || deferred.submitting}
        onClick={deferred.onSubmit}
      >
        {deferred.submitLabel}
      </button>
      <button type="button" onClick={onClose}>
        {cancelLabel}
      </button>
      {deferred.error && <p role="alert">{deferred.error}</p>}
    </div>
  );
}

function setup() {
  const onFinish = vi.fn();
  render(
    <CreateSubtasksStep tasks={tasks} Modal={FakeModal} onFinish={onFinish} />,
  );
  return onFinish;
}

const page = (n: number) =>
  screen.getByRole("button", { name: new RegExp(`"page":${n},`) });
const create = () =>
  screen.getByRole("button", {
    name: "common:modals.createTask.subtasksCreate",
  }) as HTMLButtonElement;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  m.repositories = [];
});

m.refetch.mockResolvedValue({
  isError: false,
  data: [{ slug: "to-do", isFinal: false }],
});
m.createSubtasks.mockResolvedValue({});

describe("CreateSubtasksStep", () => {
  it("skips without creating anything", () => {
    const onFinish = setup();
    fireEvent.click(
      screen.getByRole("button", {
        name: "common:modals.createProject.labelsStepSkip",
      }),
    );
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(m.createSubtasks).not.toHaveBeenCalled();
  });

  it("keeps what was written when moving between tasks", () => {
    setup();
    fireEvent.click(screen.getByText("write"));
    fireEvent.click(page(2));
    expect(screen.getByTestId("restored").textContent).toBe("");
    fireEvent.click(page(1));
    expect(screen.getByTestId("parent").textContent).toBe("a");
    expect(screen.getByTestId("restored").textContent).toBe("Sub of a");
  });

  it("marks tasks with subtasks and unmarks them when cleared", () => {
    setup();
    fireEvent.click(screen.getByText("write"));
    expect(page(1).getAttribute("aria-label")).toContain(
      "common:modals.createTask.subtasksAdded",
    );
    expect(page(2).getAttribute("aria-label")).not.toContain(
      "common:modals.createTask.subtasksAdded",
    );
    fireEvent.click(screen.getByText("clear"));
    expect(page(1).getAttribute("aria-label")).not.toContain(
      "common:modals.createTask.subtasksAdded",
    );
  });

  it("cannot create until some task has a subtask", () => {
    setup();
    expect(create().disabled).toBe(true);
    fireEvent.click(screen.getByText("write"));
    expect(create().disabled).toBe(false);
  });

  it("creates the subtasks of every task at once and finishes", async () => {
    const onFinish = setup();
    fireEvent.click(screen.getByText("write"));
    fireEvent.click(page(3));
    fireEvent.click(screen.getByText("write"));
    expect(m.createSubtasks).not.toHaveBeenCalled();

    fireEvent.click(create());

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    const executed = m.createSubtasks.mock.calls
      .map(([call]) => call)
      .filter((call) => !call.body.dryRun);
    expect(executed.map((call) => call.taskId)).toEqual(["a", "c"]);
    expect(executed[0].body.tasks[0].status).toBe("to-do");
  });

  it.each([
    { repositories: [{ id: "repo-1" }], expected: "repo-1" },
    { repositories: [{ id: "repo-1" }, { id: "repo-2" }], expected: null },
  ])(
    "defaults subtasks to $expected among the project repositories",
    async ({ repositories, expected }) => {
      m.repositories = repositories;
      const onFinish = setup();
      fireEvent.click(screen.getByText("write"));
      fireEvent.click(create());

      await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
      expect(
        m.createSubtasks.mock.calls[0]?.[0].body.tasks[0].integrationId,
      ).toBe(expected);
    },
  );

  it("shows the failure on the task that caused it and keeps everything", async () => {
    m.createSubtasks.mockRejectedValueOnce(new Error("title too long"));
    const onFinish = setup();
    fireEvent.click(screen.getByText("write"));
    fireEvent.click(page(2));
    fireEvent.click(screen.getByText("write"));
    fireEvent.click(page(3));

    fireEvent.click(page(1));
    fireEvent.click(create());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("#1 · Task a: title too long");
    expect(screen.getByTestId("parent").textContent).toBe("a");
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("shows no pager for a single task", () => {
    render(
      <CreateSubtasksStep
        tasks={tasks.slice(0, 1)}
        Modal={FakeModal}
        onFinish={vi.fn()}
      />,
    );
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});
