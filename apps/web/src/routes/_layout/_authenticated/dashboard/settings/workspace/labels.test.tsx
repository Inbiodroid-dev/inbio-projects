import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ComponentType } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { Route } from "./labels";

vi.mock("@/lib/i18n", () => ({ i18n: { t: (key: string) => key } }));

const m = vi.hoisted(() => ({
  remove: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  pending: false,
  manageProjectLabels: false,
  manageWorkspaceLabels: true,
  move: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
}));
vi.mock("@/components/page-title", () => ({ default: () => null }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? key,
  }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    workspace: { id: "workspace" },
    canCreateLabels: () => m.manageWorkspaceLabels,
    canUpdateLabels: () => m.manageWorkspaceLabels,
    canDeleteLabels: () => m.manageWorkspaceLabels,
    canManageProjectLabels: () => m.manageProjectLabels,
  }),
}));
vi.mock("@/hooks/queries/project/use-get-projects", () => ({
  default: () => ({ data: [{ id: "project", name: "Platform" }] }),
}));
vi.mock("@/hooks/queries/label/use-get-labels-by-workspace", () => ({
  default: () => ({
    data: {
      workspace: [
        {
          id: "root",
          name: "bug",
          color: "red",
          taskId: null,
          projectId: null,
          deletionStartedAt: "2026-09-19T12:00:00Z",
        },
      ],
      projects: {
        project: [
          {
            id: "backend",
            name: "Backend",
            color: "blue",
            projectId: "project",
          },
        ],
      },
    },
  }),
}));
vi.mock("@/hooks/mutations/label/use-create-workspace-label", () => ({
  default: () => ({}),
}));
vi.mock("@/hooks/mutations/label/use-create-project-label", () => ({
  default: () => ({}),
}));
vi.mock("@/hooks/mutations/label/use-move-project-label-to-workspace", () => ({
  default: () => ({ mutateAsync: m.move, isPending: false }),
}));
vi.mock("@/hooks/mutations/label/use-update-label", () => ({
  default: () => ({}),
}));
vi.mock("@/hooks/mutations/label/use-delete-label", () => ({
  default: () => ({ mutateAsync: m.remove, isPending: m.pending }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: m.success, error: m.error },
}));
const Component = Route.options.component as ComponentType;
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  m.pending = false;
  m.manageProjectLabels = false;
  m.manageWorkspaceLabels = true;
});
it("hides workspace label management from members without permission", () => {
  m.manageWorkspaceLabels = false;
  render(<Component />);
  expect(screen.getByText("bug")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Edit Label" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", {
      name: "settings:workspaceLabels.resumeDeletion",
    }),
  ).not.toBeInTheDocument();
});
describe("resuming workspace label deletion", () => {
  it("shows persisted deletion state, prevents editing and resumes after confirmation", async () => {
    m.remove.mockResolvedValue({ id: "root" });
    render(<Component />);
    expect(
      screen.getByText("settings:workspaceLabels.deletionPending"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Label" })).toBeDisabled();
    fireEvent.click(
      screen.getByRole("button", {
        name: "settings:workspaceLabels.resumeDeletion",
      }),
    );
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "settings:workspaceLabels.resumeDeletion",
      }),
    );
    await waitFor(() => expect(m.remove).toHaveBeenCalledWith({ id: "root" }));
    await waitFor(() =>
      expect(m.success).toHaveBeenCalledWith("Label deleted"),
    );
  });
  it("keeps the confirmation available and never reports success on another connection failure", async () => {
    m.remove.mockRejectedValue(new Error("Connection lost"));
    render(<Component />);
    fireEvent.click(
      screen.getByRole("button", {
        name: "settings:workspaceLabels.resumeDeletion",
      }),
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "settings:workspaceLabels.resumeDeletion",
      }),
    );
    await waitFor(() =>
      expect(m.error).toHaveBeenCalledWith("Connection lost"),
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(m.success).not.toHaveBeenCalled();
  });
});

describe("project labels", () => {
  it("lists each project's labels in its own section", () => {
    render(<Component />);
    expect(
      screen.getByText("settings:workspaceLabels.projectSection"),
    ).toBeInTheDocument();
    expect(screen.getByText("Backend")).toBeInTheDocument();
  });

  it("offers editing and moving only to people who manage project labels", () => {
    const { unmount } = render(<Component />);
    expect(
      screen.queryByRole("button", {
        name: "settings:workspaceLabels.moveToWorkspace",
      }),
    ).not.toBeInTheDocument();
    unmount();

    m.manageProjectLabels = true;
    render(<Component />);
    expect(
      screen.getByRole("button", {
        name: "settings:workspaceLabels.moveToWorkspace",
      }),
    ).toBeInTheDocument();
  });

  it("moves a project label after confirmation", async () => {
    m.manageProjectLabels = true;
    m.move.mockResolvedValue({ id: "backend" });
    render(<Component />);
    fireEvent.click(
      screen.getByRole("button", {
        name: "settings:workspaceLabels.moveToWorkspace",
      }),
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "settings:workspaceLabels.moveToWorkspace",
      }),
    );
    await waitFor(() => expect(m.move).toHaveBeenCalledWith({ id: "backend" }));
    await waitFor(() =>
      expect(m.success).toHaveBeenCalledWith(
        "settings:workspaceLabels.moveSuccess",
      ),
    );
  });
});
