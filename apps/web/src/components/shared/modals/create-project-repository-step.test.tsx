import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import CreateProjectRepositoryStep from "./create-project-repository-step";

const m = vi.hoisted(() => ({
  verify: vi.fn(),
  create: vi.fn(),
  error: vi.fn(),
  onDone: vi.fn(),
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key.split(".").pop() }),
}));
// The step renders inside the wizard's dialog.
vi.mock("@/components/ui/dialog", () => {
  const Part = ({ children }: { children: ReactNode }) => <div>{children}</div>;
  return {
    DialogDescription: Part,
    DialogFooter: Part,
    DialogHeader: Part,
    DialogTitle: Part,
  };
});
vi.mock(
  "@/hooks/mutations/github-integration/use-create-github-integration",
  () => ({
    useVerifyGithubInstallation: () => ({ mutateAsync: m.verify }),
    useCreateGithubIntegration: () => ({ mutateAsync: m.create }),
  }),
);
vi.mock("@/hooks/queries/github-integration/use-github-app-info", () => ({
  default: () => ({ data: { appName: "app", accountConnected: true } }),
}));
vi.mock(
  "@/hooks/queries/github-integration/use-list-github-integrations",
  () => ({ default: () => ({ data: [] }) }),
);
vi.mock("@/components/project/repository-browser-modal", () => ({
  RepositoryBrowserModal: ({
    open,
    onSelectRepository,
  }: {
    open: boolean;
    onSelectRepository: (repository: { owner: string; name: string }) => void;
  }) =>
    open ? (
      <button
        type="button"
        onClick={() => onSelectRepository({ owner: "acme", name: "web" })}
      >
        pick
      </button>
    ) : null,
}));
vi.mock("@/lib/toast", () => ({ toast: { error: m.error } }));

const button = (name: string) => screen.queryByRole("button", { name });

function pick() {
  render(<CreateProjectRepositoryStep projectId="p" onDone={m.onDone} />);
  fireEvent.click(screen.getByText("repositoryStepBrowse"));
  fireEvent.click(screen.getByText("pick"));
}

describe("CreateProjectRepositoryStep", () => {
  afterEach(cleanup);
  beforeEach(() => {
    vi.clearAllMocks();
    m.verify.mockResolvedValue({
      isInstalled: true,
      hasRequiredPermissions: true,
    });
    m.create.mockResolvedValue({});
  });

  it("offers only to skip while nothing is picked", () => {
    render(<CreateProjectRepositoryStep projectId="p" onDone={m.onDone} />);
    expect(button("repositoryStepContinue")).toBeNull();
    expect(button("repositoryStepBrowseOther")).toBeNull();
    fireEvent.click(screen.getByText("repositoryStepSkip"));
    expect(m.onDone).toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
  });

  it("connects the picked repository on continue", async () => {
    pick();
    expect(await screen.findByText("acme/web")).toBeTruthy();
    expect(button("repositoryStepBrowseOther")).not.toBeNull();
    expect(m.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("repositoryStepContinue"));
    await waitFor(() => expect(m.onDone).toHaveBeenCalled());
    expect(m.create).toHaveBeenCalledWith({
      projectId: "p",
      data: { repositoryOwner: "acme", repositoryName: "web" },
    });
  });

  it("stays on the step when connecting fails", async () => {
    m.create.mockRejectedValue(new Error("nope"));
    pick();
    fireEvent.click(await screen.findByText("repositoryStepContinue"));
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("nope"));
    expect(m.onDone).not.toHaveBeenCalled();
    expect(screen.getByText("acme/web")).toBeTruthy();
  });

  it("does not pick a repository without the required permissions", async () => {
    m.verify.mockResolvedValue({
      isInstalled: true,
      hasRequiredPermissions: false,
    });
    pick();
    await waitFor(() => expect(m.error).toHaveBeenCalled());
    expect(screen.queryByText("acme/web")).toBeNull();
    expect(button("repositoryStepContinue")).toBeNull();
  });
});
