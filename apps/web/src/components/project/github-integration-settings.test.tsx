import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

const m = vi.hoisted(() => ({
  appInfo: vi.fn(),
  link: vi.fn(),
  importIssues: vi.fn(),
  update: vi.fn(),
  integration: { current: null as null | Record<string, unknown> },
}));
vi.mock("@/fetchers/github-integration/get-app-info", () => ({
  default: m.appInfo,
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: "user-1" } } }),
    linkSocial: m.link,
  },
}));
vi.mock(
  "@/hooks/queries/github-integration/use-list-github-integrations",
  () => ({
    default: () => ({
      data: m.integration.current
        ? [{ id: "integration-1", ...m.integration.current }]
        : [],
      isLoading: false,
    }),
  }),
);
vi.mock("@/hooks/queries/project/use-get-project", () => ({
  default: () => ({ data: { slug: "cp" } }),
}));
vi.mock("@/components/project/sync-rules/sync-rules-section", () => ({
  SyncRulesSection: ({ integrationId }: { integrationId?: string }) => (
    <p>sync-rules:{integrationId}</p>
  ),
}));
vi.mock(
  "@/hooks/mutations/github-integration/use-create-github-integration",
  () => ({
    useCreateGithubIntegration: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useDeleteGithubIntegration: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
    useVerifyGithubInstallation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
  }),
);
vi.mock(
  "@/hooks/mutations/github-integration/use-import-github-issues",
  () => ({
    default: () => ({ mutateAsync: m.importIssues, isPending: false }),
  }),
);
vi.mock(
  "@/hooks/mutations/github-integration/use-update-github-integration",
  () => ({
    useUpdateGithubIntegration: () => ({
      mutateAsync: m.update,
      isPending: false,
    }),
  }),
);
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { id: "workspace-1" } }),
}));
vi.mock(
  "@/hooks/queries/workspace-users/use-get-active-workspace-users",
  () => ({
    useGetActiveWorkspaceUsers: () => ({
      data: {
        members: [{ userId: "user-2", user: { name: "Nati", image: null } }],
      },
    }),
  }),
);
vi.mock("@/components/project/repository-browser-modal", () => ({
  RepositoryBrowserModal: () => null,
}));
const permissions = vi.hoisted(() => ({ create: true, update: true }));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canCreateTasks: () => permissions.create,
    canUpdateTasks: () => permissions.update,
  }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

import { toast } from "@/lib/toast";

import { GitHubIntegrationSettings } from "./github-integration-settings";

function openAdvancedBranchSettings() {
  fireEvent.click(
    screen.getByRole("button", {
      name: "settings:githubIntegration.branchBuilder.advancedShow",
    }),
  );
}

function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <GitHubIntegrationSettings projectId="project" />
    </QueryClientProvider>,
  );
}
afterEach(() => cleanup());
beforeEach(() => {
  vi.clearAllMocks();
  m.integration.current = null;
  permissions.create = true;
  permissions.update = true;
  m.link.mockResolvedValue({ error: null });
});
describe("GitHub account verification flow", () => {
  it("offers explicit account linking and returns to the same settings page", async () => {
    m.appInfo.mockResolvedValue({
      accountConnected: false,
      accountLinkingAvailable: true,
    });
    show();
    const button = await screen.findByRole("button", {
      name: "settings:githubIntegration.connect GitHub",
    });
    fireEvent.click(button);
    await waitFor(() =>
      expect(m.link).toHaveBeenCalledWith({
        provider: "github",
        callbackURL: window.location.href,
        errorCallbackURL: window.location.href,
      }),
    );
    expect(
      screen.getByRole("button", { name: "settings:githubIntegration.browse" }),
    ).toBeDisabled();
  });
  it("explains a failed link when GitHub sends the user back", async () => {
    window.history.replaceState(
      null,
      "",
      "/settings?tab=github&error=account_already_linked_to_different_user",
    );
    show();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "settings:githubIntegration.linkError.alreadyLinked",
      ),
    );
    expect(window.location.search).toBe("?tab=github");
  });
  it("explains the administrator prerequisite when GitHub sign-in is disabled", async () => {
    m.appInfo.mockResolvedValue({
      accountConnected: false,
      accountLinkingAvailable: false,
    });
    show();
    expect(
      await screen.findByText(
        "settings:githubIntegration.enableGithubSignInHint",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "settings:githubIntegration.connect GitHub",
      }),
    ).not.toBeInTheDocument();
  });
  it("shows reconnection for legacy integrations and still permits removal", async () => {
    m.appInfo.mockResolvedValue({
      accountConnected: true,
      accountLinkingAvailable: true,
    });
    m.integration.current = {
      repositoryOwner: "owner",
      repositoryName: "repo",
      requiresVerification: true,
      isActive: false,
    };
    show();
    expect(
      await screen.findByText("settings:githubIntegration.reverifyHint"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "settings:githubIntegration.disconnect",
      }),
    ).toBeEnabled();
    expect(
      screen.getByText("settings:githubIntegration.badgeNotConnected"),
    ).toBeInTheDocument();
  });
});

describe("saved GitHub import progress", () => {
  it("offers resume after refresh and forwards the persisted run ID", async () => {
    m.appInfo.mockResolvedValue({
      accountConnected: true,
      accountLinkingAvailable: true,
    });
    m.integration.current = {
      repositoryOwner: "owner",
      repositoryName: "repo",
      installationId: 1,
      requiresVerification: false,
      isActive: true,
      importProgress: {
        runId: "saved-run",
        pending: true,
        imported: 4,
        updated: 0,
        skipped: 0,
      },
    };
    let complete!: (result: unknown) => void;
    m.importIssues.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    show();
    const resume = await screen.findByRole("button", {
      name: "settings:githubIntegration.resumeImport",
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "settings:githubIntegration.importPaused",
    );
    fireEvent.click(resume);
    await waitFor(() =>
      expect(m.importIssues).toHaveBeenCalledWith({
        projectId: "project",
        integrationId: "integration-1",
        runId: "saved-run",
      }),
    );
    expect(toast.success).not.toHaveBeenCalled();
    complete({
      runId: "saved-run",
      pending: false,
      imported: 9,
      updated: 1,
      skipped: 2,
    });
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "settings:githubIntegration.toast.issuesImported",
        { description: "settings:githubIntegration.importSummary" },
      ),
    );
  });
});

it.each(["create", "update"] as const)(
  "disables GitHub imports without %s permission",
  async (permission) => {
    permissions[permission] = false;
    m.appInfo.mockResolvedValue({
      accountConnected: true,
      accountLinkingAvailable: true,
    });
    m.integration.current = {
      repositoryOwner: "owner",
      repositoryName: "repo",
      isActive: true,
      requiresVerification: false,
    };
    show();
    const button = await screen.findByRole("button", {
      name: "settings:githubIntegration.importIssues",
    });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(m.importIssues).not.toHaveBeenCalled();
    expect(
      screen.getByText("settings:gitlabIntegration.importPermissionHint"),
    ).toBeInTheDocument();
  },
);

describe("per-repository settings", () => {
  beforeEach(() => {
    m.appInfo.mockResolvedValue({
      accountConnected: true,
      accountLinkingAvailable: true,
    });
    m.integration.current = {
      repositoryOwner: "owner",
      repositoryName: "repo",
      isActive: true,
      requiresVerification: false,
      branchPattern: "{slug}-{number}",
      issueDirection: "both",
    };
  });

  it("saves the branch template and expression for that repository", async () => {
    m.update.mockResolvedValue({});
    show();
    expect(
      await screen.findByText("sync-rules:integration-1"),
    ).toBeInTheDocument();
    openAdvancedBranchSettings();
    fireEvent.change(
      screen.getByLabelText("settings:githubIntegration.branchTemplateTitle"),
      { target: { value: "feat/{slug}-{number}-{title}" } },
    );
    fireEvent.change(
      screen.getByLabelText("settings:githubIntegration.branchRegexTitle"),
      { target: { value: "^feat/cp-(\\d+)" } },
    );
    expect(
      screen.getByText("settings:githubIntegration.branchRegexMatch"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "settings:githubIntegration.saveBranchSettings",
      }),
    );
    await waitFor(() =>
      expect(m.update).toHaveBeenCalledWith({
        projectId: "project",
        integrationId: "integration-1",
        json: {
          branchPattern: "feat/{slug}-{number}-{title}",
          customBranchRegex: "^feat/cp-(\\d+)",
        },
      }),
    );
  });

  it("builds the template and expression from blocks", async () => {
    m.update.mockResolvedValue({});
    show();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "settings:githubIntegration.branchBuilder.blockTitle",
      }),
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "fix/" }));
    expect(
      screen.getByText("settings:githubIntegration.branchExample"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "settings:githubIntegration.saveBranchSettings",
      }),
    );
    await waitFor(() =>
      expect(m.update).toHaveBeenCalledWith({
        projectId: "project",
        integrationId: "integration-1",
        json: {
          branchPattern: "{slug}-{number}-{title}",
          customBranchRegex: "^(?:|fix/)cp-(\\d+)(?:\\D.*)?$",
        },
      }),
    );
  });

  it("opens a hand-written expression in advanced mode", async () => {
    m.integration.current = {
      ...m.integration.current,
      customBranchRegex: "^feat/cp-(\\d+)",
    };
    show();
    expect(
      await screen.findByText(
        "settings:githubIntegration.branchBuilder.advancedOnly",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("settings:githubIntegration.branchRegexTitle"),
    ).toHaveValue("^feat/cp-(\\d+)");
  });

  it("rejects a template without the task number", async () => {
    show();
    await screen.findByText("sync-rules:integration-1");
    openAdvancedBranchSettings();
    fireEvent.change(
      await screen.findByLabelText(
        "settings:githubIntegration.branchTemplateTitle",
      ),
      { target: { value: "feat/{slug}" } },
    );
    expect(
      screen.getByText("settings:githubIntegration.branchTemplateError.number"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "settings:githubIntegration.saveBranchSettings",
      }),
    ).toBeDisabled();
  });

  it("disables imports when issues do not come from GitHub", async () => {
    m.integration.current = {
      ...m.integration.current,
      issueDirection: "outgoing",
    };
    show();
    expect(
      await screen.findByRole("button", {
        name: "settings:githubIntegration.importIssues",
      }),
    ).toBeDisabled();
    expect(
      screen.getByText("settings:githubIntegration.importDirectionHint"),
    ).toBeInTheDocument();
  });
});

describe("settings layout", () => {
  beforeEach(() => {
    m.appInfo.mockResolvedValue({
      accountConnected: true,
      accountLinkingAvailable: true,
    });
  });

  it("clears a half-filled repository with Cancel", async () => {
    show();
    const owner = await screen.findByPlaceholderText(
      "settings:githubIntegration.ownerPlaceholder",
    );
    fireEvent.change(owner, { target: { value: "acme" } });
    fireEvent.click(
      screen.getByRole("button", { name: "common:actions.cancel" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "common:actions.cancel" }),
      ).toBeNull(),
    );
  });

  it("folds the form for another repository until it is opened", async () => {
    m.integration.current = {
      repositoryOwner: "owner",
      repositoryName: "repo",
      isActive: true,
      requiresVerification: false,
      issueDirection: "both",
    };
    show();
    const toggle = await screen.findByRole("button", {
      name: /settings:githubIntegration\.addRepositoryTitle/,
    });
    expect(
      screen.queryByPlaceholderText(
        "settings:githubIntegration.ownerPlaceholder",
      ),
    ).toBeNull();
    fireEvent.click(toggle);
    expect(
      await screen.findByPlaceholderText(
        "settings:githubIntegration.ownerPlaceholder",
      ),
    ).toBeInTheDocument();
  });
});
