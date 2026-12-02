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
import { OwnershipGapsDialog } from "./ownership-gaps-dialog";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  canFix: true,
  gaps: undefined as
    | {
        projectsWithoutLead: { id: string; name: string }[];
        tasksWithoutAssignee: number;
      }
    | undefined,
}));

// Partial: the dialog primitive pulls in the real i18n setup.
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({
    t: (key: string, options?: { count?: number }) =>
      options?.count === undefined ? key : `${key}:${options.count}`,
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
}));
vi.mock("@/components/providers/auth-provider/hooks/use-auth", () => ({
  default: () => ({ user: { id: "user-1" } }),
}));
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { id: "workspace-1" } }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canAssignTasks: () => mocks.canFix,
    canUpdateProjects: () => false,
    isCheckingPermissions: false,
  }),
}));
vi.mock("@/hooks/queries/project/use-get-ownership-gaps", () => ({
  default: () => ({ data: mocks.gaps, isFetched: true, isError: false }),
}));

describe("OwnershipGapsDialog", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.navigate.mockClear();
    mocks.canFix = true;
    mocks.gaps = {
      projectsWithoutLead: [{ id: "p1", name: "Legacy" }],
      tasksWithoutAssignee: 3,
    };
  });
  afterEach(cleanup);

  it("tells someone who can assign what is missing", async () => {
    render(<OwnershipGapsDialog />);

    expect(
      await screen.findByText("workspace:ownershipGaps.title"),
    ).toBeTruthy();
    expect(
      screen.getByText("workspace:ownershipGaps.projectsLabel:1"),
    ).toBeTruthy();
    expect(
      screen.getByText("workspace:ownershipGaps.tasksLabel:3"),
    ).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
  });

  it("stays quiet for someone who cannot assign anything", () => {
    mocks.canFix = false;
    render(<OwnershipGapsDialog />);

    expect(screen.queryByText("workspace:ownershipGaps.title")).toBeNull();
  });

  it("stays quiet when nothing is missing", () => {
    mocks.gaps = { projectsWithoutLead: [], tasksWithoutAssignee: 0 };
    render(<OwnershipGapsDialog />);

    expect(screen.queryByText("workspace:ownershipGaps.title")).toBeNull();
  });

  it("is shown once: dismissing it keeps it away on the next visit", async () => {
    const view = render(<OwnershipGapsDialog />);
    fireEvent.click(await screen.findByText("workspace:ownershipGaps.dismiss"));

    await waitFor(() =>
      expect(screen.queryByText("workspace:ownershipGaps.title")).toBeNull(),
    );

    view.unmount();
    render(<OwnershipGapsDialog />);
    expect(screen.queryByText("workspace:ownershipGaps.title")).toBeNull();
  });

  it("takes you to the projects and does not show again", async () => {
    render(<OwnershipGapsDialog />);
    fireEvent.click(
      await screen.findByText("workspace:ownershipGaps.goToProjects"),
    );

    expect(mocks.navigate).toHaveBeenCalledWith({
      to: "/dashboard/workspace/$workspaceId/projects",
      params: { workspaceId: "workspace-1" },
    });
  });
});
