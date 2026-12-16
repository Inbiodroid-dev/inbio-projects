import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import RecurrencePendingSetup from "./recurrence-pending-setup";

const state = vi.hoisted(() => ({
  canUpdate: true,
  mutate: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string>) =>
      values?.fields ? `${key}|${values.fields}` : key,
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: ReactNode }) => <a href="/x">{children}</a>,
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({ canUpdateTasks: () => state.canUpdate }),
}));
vi.mock("@/hooks/mutations/recurrence/use-apply-recurrence-to-task", () => ({
  default: () => ({ mutate: state.mutate, isPending: false }),
}));

afterEach(() => {
  cleanup();
  state.canUpdate = true;
  state.mutate.mockReset();
});

const props = { taskId: "t1", projectId: "p1" };

describe("RecurrencePendingSetup", () => {
  it("lists what is missing and applies the recurrence to the task", () => {
    render(
      <RecurrencePendingSetup
        {...props}
        recurrenceId="r1"
        pendingSetup={["collaborators", "labels"]}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain(
      "tasks:recurrencePending.fields.collaborators, tasks:recurrencePending.fields.labels",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "tasks:recurrencePending.apply" }),
    );
    expect(state.mutate).toHaveBeenCalledWith(
      { id: "r1", taskId: "t1" },
      expect.any(Object),
    );
  });

  it("shows nothing when nothing is pending or the task is not recurring", () => {
    const { container, rerender } = render(
      <RecurrencePendingSetup {...props} recurrenceId="r1" pendingSetup={[]} />,
    );
    expect(container.firstChild).toBeNull();
    rerender(
      <RecurrencePendingSetup
        {...props}
        recurrenceId={null}
        pendingSetup={["labels"]}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("stays hidden for someone who cannot edit tasks", () => {
    state.canUpdate = false;
    const { container } = render(
      <RecurrencePendingSetup
        {...props}
        recurrenceId="r1"
        pendingSetup={["labels"]}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});
