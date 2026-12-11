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
import { OwnershipNotices } from "./ownership-notices";

const mocks = vi.hoisted(() => ({
  checking: false,
  canFix: true,
  gaps: undefined as
    | {
        projectsWithoutLead: { id: string; name: string }[];
        tasksWithoutAssignee: number;
      }
    | undefined,
  fetched: true,
}));

// Partial: the dialog primitive pulls in the real i18n setup.
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({
    t: (key: string, options?: { count?: number }) =>
      options?.count === undefined ? key : `${key}:${options.count}`,
  }),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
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
    isCheckingPermissions: mocks.checking,
  }),
}));
vi.mock("@/hooks/queries/project/use-get-ownership-gaps", () => ({
  default: () => ({
    data: mocks.gaps,
    isFetched: mocks.fetched,
    isError: false,
  }),
}));

const GAPS = "workspace:ownershipGaps.title";
const SUBTASKS = "workspace:subtaskAssigneeNotice.title";

describe("OwnershipNotices", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.checking = false;
    mocks.canFix = true;
    mocks.fetched = true;
    mocks.gaps = {
      projectsWithoutLead: [{ id: "p1", name: "Legacy" }],
      tasksWithoutAssignee: 2,
    };
  });
  afterEach(cleanup);

  it("shows what is missing first, then how subtasks work", async () => {
    render(<OwnershipNotices />);

    expect(await screen.findByText(GAPS)).toBeTruthy();
    expect(screen.queryByText(SUBTASKS)).toBeNull();

    fireEvent.click(screen.getByText("workspace:ownershipGaps.dismiss"));

    expect(await screen.findByText(SUBTASKS)).toBeTruthy();
  });

  it("tells everyone about subtasks when nothing is missing", async () => {
    mocks.gaps = { projectsWithoutLead: [], tasksWithoutAssignee: 0 };
    mocks.canFix = false;
    render(<OwnershipNotices />);

    expect(await screen.findByText(SUBTASKS)).toBeTruthy();
    expect(screen.queryByText(GAPS)).toBeNull();
  });

  it("waits until it is known whether something is missing", async () => {
    mocks.checking = true;
    render(<OwnershipNotices />);

    // Showing the subtask notice now could put two dialogs on screen.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(SUBTASKS)).toBeNull();
  });

  it("explains subtasks only once", async () => {
    mocks.gaps = { projectsWithoutLead: [], tasksWithoutAssignee: 0 };
    const view = render(<OwnershipNotices />);
    fireEvent.click(
      await screen.findByText("workspace:subtaskAssigneeNotice.dismiss"),
    );
    await waitFor(() => expect(screen.queryByText(SUBTASKS)).toBeNull());

    view.unmount();
    render(<OwnershipNotices />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(SUBTASKS)).toBeNull();
  });
});
