import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { CreateTaskModalProps } from "./create-task-modal";
import { CreateSubtasksStep } from "./create-subtasks-step";
import type { CreatedTask } from "./create-task-types";

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${JSON.stringify(values)}` : key,
  }),
}));

const tasks: CreatedTask[] = ["a", "b", "c"].map((id, index) => ({
  id,
  number: index + 1,
  title: `Task ${id}`,
  assigneeId: "user-1",
  collaborators: [],
}));

// Stands in for the real form: shows who the subtasks belong to.
function FakeModal({
  parent,
  onClose,
  onCreated,
  cancelLabel,
  topSlot,
}: CreateTaskModalProps) {
  return (
    <div>
      {topSlot}
      <p data-testid="parent">{parent?.id}</p>
      <button type="button" onClick={() => onCreated?.([])}>
        create-subtasks
      </button>
      <button type="button" onClick={onClose}>
        {cancelLabel}
      </button>
    </div>
  );
}

function setup() {
  const onFinish = vi.fn();
  render(
    <CreateSubtasksStep
      tasks={tasks}
      projectId="project-1"
      Modal={FakeModal}
      onFinish={onFinish}
    />,
  );
  return onFinish;
}

const page = (n: number) =>
  screen.getByRole("button", {
    name: new RegExp(`"page":${n},`),
  });

afterEach(cleanup);

describe("CreateSubtasksStep", () => {
  it("starts on the first task and offers to skip", () => {
    const onFinish = setup();
    expect(screen.getByTestId("parent").textContent).toBe("a");
    fireEvent.click(
      screen.getByRole("button", {
        name: "common:modals.createProject.labelsStepSkip",
      }),
    );
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("navigates between the created tasks from the pager", () => {
    setup();
    fireEvent.click(page(3));
    expect(screen.getByTestId("parent").textContent).toBe("c");
    expect(page(3).getAttribute("aria-current")).toBe("page");
    fireEvent.click(
      screen.getByRole("button", { name: "common:pagination.previousPage" }),
    );
    expect(screen.getByTestId("parent").textContent).toBe("b");
  });

  it("marks tasks that got subtasks, moves on, and offers Complete", () => {
    const onFinish = setup();
    fireEvent.click(screen.getByText("create-subtasks"));

    expect(screen.getByTestId("parent").textContent).toBe("b");
    expect(page(1).getAttribute("aria-label")).toContain(
      "common:modals.createTask.subtasksAdded",
    );
    expect(page(2).getAttribute("aria-label")).not.toContain(
      "common:modals.createTask.subtasksAdded",
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "common:modals.createTask.subtasksComplete",
      }),
    );
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("stays on the last task after adding its subtasks", () => {
    setup();
    fireEvent.click(page(3));
    fireEvent.click(screen.getByText("create-subtasks"));
    expect(screen.getByTestId("parent").textContent).toBe("c");
  });

  it("shows no pager for a single task", () => {
    render(
      <CreateSubtasksStep
        tasks={tasks.slice(0, 1)}
        projectId="project-1"
        Modal={FakeModal}
        onFinish={vi.fn()}
      />,
    );
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});
