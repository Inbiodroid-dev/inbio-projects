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
import CreateProjectModal from "./create-project-modal";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  createProject: vi.fn(),
  canUpdateProjects: vi.fn(),
  canCreateTasks: vi.fn(),
  canManageSettings: vi.fn(),
  appName: vi.fn(),
  fields: vi.fn(),
  projectLabels: vi.fn(),
  createLabel: vi.fn(),
  onClose: vi.fn(),
}));

// Partial: the dialog primitive pulls in the real i18n setup.
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    invalidateQueries: vi.fn().mockResolvedValue(undefined),
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
}));
vi.mock("./create-task-modal", () => ({
  default: ({
    projectId,
    onClose,
    cancelLabel,
  }: {
    projectId: string;
    onClose: () => void;
    cancelLabel?: string;
  }) => (
    <div data-testid="initial-tasks">
      {projectId}
      <button type="button" onClick={onClose}>
        {cancelLabel}
      </button>
    </div>
  ),
}));
vi.mock("@/hooks/queries/github-integration/use-github-app-info", () => ({
  default: () => ({ data: { appName: mocks.appName() } }),
}));
vi.mock("./create-project-repository-step", () => ({
  default: ({
    projectId,
    onDone,
  }: {
    projectId: string;
    onDone: () => void;
  }) => (
    <button type="button" onClick={onDone}>
      repository-step {projectId}
    </button>
  ),
}));
vi.mock("@/hooks/mutations/project/use-create-project", () => ({
  default: () => ({ mutateAsync: mocks.createProject }),
}));
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { id: "workspace-1", name: "Acme" } }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateProjects: mocks.canUpdateProjects,
    canCreateTasks: mocks.canCreateTasks,
    canManageSettings: mocks.canManageSettings,
  }),
}));
vi.mock(
  "@/hooks/queries/custom-field/use-get-custom-fields-by-project",
  () => ({
    default: () => ({ data: mocks.fields() }),
  }),
);
vi.mock("@/hooks/queries/label/use-get-labels-by-project", () => ({
  useGetLabelGroupsByProject: () => ({
    data: {
      project: mocks.projectLabels(),
      workspace: [{ id: "w1", name: "Design", color: "blue" }],
    },
  }),
}));
vi.mock("@/hooks/mutations/label/use-create-project-label", () => ({
  default: () => ({ mutateAsync: mocks.createLabel, isPending: false }),
}));
vi.mock("@/components/project/custom-field-editor", () => ({
  default: ({ projectId }: { projectId: string }) => (
    <div data-testid="field-editor">{projectId}</div>
  ),
}));
vi.mock(
  "@/hooks/queries/workspace-users/use-get-active-workspace-users",
  () => ({
    useGetActiveWorkspaceUsers: () => ({
      data: {
        members: [{ userId: "user-1", user: { name: "Sam", image: null } }],
      },
    }),
  }),
);
// The select primitive is not what is under test; this stands in for picking
// the first member.
vi.mock("@/components/project/project-lead-select", () => ({
  ProjectLeadSelect: ({ onChange }: { onChange: (id: string) => void }) => (
    <button type="button" onClick={() => onChange("user-1")}>
      pick-lead
    </button>
  ),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const BOARD = {
  to: "/dashboard/workspace/$workspaceId/project/$projectId/board",
  params: { workspaceId: "workspace-1", projectId: "new-project" },
};

async function createProject() {
  render(<CreateProjectModal open onClose={mocks.onClose} />);
  fireEvent.change(
    screen.getByPlaceholderText("common:modals.createProject.projectName"),
    { target: { value: "Capacity plan" } },
  );
  fireEvent.click(screen.getByText("pick-lead"));
  fireEvent.click(
    screen.getByRole("button", {
      name: "common:modals.createProject.createButton",
    }),
  );
}

async function skipFieldsStep() {
  fireEvent.click(
    await screen.findByRole("button", {
      name: "common:modals.createProject.fieldsStepSkip",
    }),
  );
}

describe("CreateProjectModal", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createProject.mockResolvedValue({ id: "new-project" });
    mocks.canUpdateProjects.mockReturnValue(true);
    mocks.canCreateTasks.mockReturnValue(true);
    mocks.canManageSettings.mockReturnValue(true);
    mocks.appName.mockReturnValue(null);
    mocks.fields.mockReturnValue([]);
    mocks.projectLabels.mockReturnValue([]);
    mocks.createLabel.mockResolvedValue({ id: "label-1" });
  });

  it("keeps the create button disabled until a lead is chosen", () => {
    render(<CreateProjectModal open onClose={mocks.onClose} />);
    fireEvent.change(
      screen.getByPlaceholderText("common:modals.createProject.projectName"),
      { target: { value: "Capacity plan" } },
    );
    const create = screen.getByRole("button", {
      name: "common:modals.createProject.createButton",
    }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);

    fireEvent.click(screen.getByText("pick-lead"));
    expect(create.disabled).toBe(false);
  });

  it("offers to customize the new project before opening it", async () => {
    await createProject();

    expect(
      await screen.findByText("common:modals.createProject.fieldsStepTitle"),
    ).toBeTruthy();
    expect(screen.getByTestId("field-editor").textContent).toBe("new-project");
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.onClose).not.toHaveBeenCalled();
  });

  it("opens the board when both steps are skipped", async () => {
    await createProject();
    await skipFieldsStep();

    expect(
      await screen.findByText("common:modals.createProject.labelsStepTitle"),
    ).toBeTruthy();
    expect(mocks.navigate).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", {
        name: "common:modals.createProject.labelsStepSkip",
      }),
    );

    expect(await screen.findByTestId("initial-tasks")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: "common:modals.createProject.labelsStepSkip",
      }),
    );
    expect(mocks.navigate).toHaveBeenCalledWith(BOARD);
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });

  it("turns the button into Done once the project has fields", async () => {
    mocks.fields.mockReturnValue([{ id: "estimate" }]);
    await createProject();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "common:modals.createProject.fieldsStepDone",
      }),
    );

    expect(
      await screen.findByText("common:modals.createProject.labelsStepTitle"),
    ).toBeTruthy();
  });

  it("shows workspace labels and blocks a name that already exists", async () => {
    await createProject();
    await skipFieldsStep();

    expect(await screen.findByText("Design")).toBeTruthy();
    fireEvent.change(
      screen.getByPlaceholderText("common:modals.createProject.labelsStepName"),
      { target: { value: " design " } },
    );

    expect(
      screen.getByText("common:modals.createProject.labelsStepClash"),
    ).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: "common:modals.createProject.labelsStepAdd",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("adds a label to the new project and turns the button into Done", async () => {
    mocks.projectLabels.mockReturnValue([
      { id: "l1", name: "Backend", color: "blue" },
    ]);
    await createProject();
    await skipFieldsStep();

    const name = await screen.findByPlaceholderText(
      "common:modals.createProject.labelsStepName",
    );
    fireEvent.change(name, { target: { value: "  Backend " } });
    fireEvent.click(
      screen.getByRole("button", {
        name: "common:modals.createProject.labelsStepAdd",
      }),
    );

    await waitFor(() =>
      expect(mocks.createLabel).toHaveBeenCalledWith({
        projectId: "new-project",
        name: "Backend",
        color: "gray",
      }),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "common:modals.createProject.labelsStepDone",
      }),
    );
    expect(await screen.findByTestId("initial-tasks")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: "common:modals.createProject.labelsStepSkip",
      }),
    );
    expect(mocks.navigate).toHaveBeenCalledWith(BOARD);
  });

  async function skipToAfterLabels() {
    await createProject();
    await skipFieldsStep();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "common:modals.createProject.labelsStepSkip",
      }),
    );
  }

  it("offers to connect a repository before the first tasks", async () => {
    mocks.appName.mockReturnValue("kaneo-app");
    await skipToAfterLabels();

    expect(screen.queryByTestId("initial-tasks")).toBeNull();
    fireEvent.click(await screen.findByText("repository-step new-project"));
    expect(await screen.findByTestId("initial-tasks")).toBeTruthy();
  });

  it("skips the repository step without permission to manage settings", async () => {
    mocks.appName.mockReturnValue("kaneo-app");
    mocks.canManageSettings.mockReturnValue(false);
    await skipToAfterLabels();

    expect(await screen.findByTestId("initial-tasks")).toBeTruthy();
    expect(screen.queryByText(/repository-step/)).toBeNull();
  });

  it("skips the step for someone who cannot edit projects", async () => {
    mocks.canUpdateProjects.mockReturnValue(false);
    mocks.canCreateTasks.mockReturnValue(false);
    await createProject();

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith(BOARD));
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByText("common:modals.createProject.fieldsStepTitle"),
    ).toBeNull();
  });

  it("opens the unified task modal only after project creation and offers skip", async () => {
    await createProject();
    await skipFieldsStep();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "common:modals.createProject.labelsStepSkip",
      }),
    );
    expect(mocks.createProject).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId("initial-tasks")).toHaveTextContent(
      "new-project",
    );
    expect(mocks.createProject).toHaveBeenCalledTimes(1);
    fireEvent.click(
      screen.getByRole("button", {
        name: "common:modals.createProject.labelsStepSkip",
      }),
    );
    expect(mocks.navigate).toHaveBeenCalledWith(BOARD);
  });
  it("offers initial tasks without project update permission when task creation is allowed", async () => {
    mocks.canUpdateProjects.mockReturnValue(false);
    await createProject();
    expect(await screen.findByTestId("initial-tasks")).toBeTruthy();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("does not submit project creation twice while it is pending", async () => {
    let resolveProject: (value: { id: string }) => void = () => {};
    mocks.createProject.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveProject = resolve;
      }),
    );
    await createProject();
    const form = document.querySelector("form");
    if (!form) throw new Error("Missing form");
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(mocks.createProject).toHaveBeenCalledTimes(1);
    resolveProject({ id: "new-project" });
    await screen.findByText("common:modals.createProject.fieldsStepTitle");
  });
  it("still opens the new project when the step is dismissed", async () => {
    await createProject();
    await screen.findByText("common:modals.createProject.fieldsStepTitle");

    fireEvent.keyDown(document.body, { key: "Escape" });

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith(BOARD));
  });

  it("allows a project creation failure to be retried", async () => {
    mocks.createProject
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ id: "new-project" });
    await createProject();
    await waitFor(() => expect(mocks.createProject).toHaveBeenCalledTimes(1));
    fireEvent.click(
      screen.getByRole("button", {
        name: "common:modals.createProject.createButton",
      }),
    );
    expect(
      await screen.findByText("common:modals.createProject.fieldsStepTitle"),
    ).toBeTruthy();
    expect(mocks.createProject).toHaveBeenCalledTimes(2);
  });
  it("does not open the step when creating the project fails", async () => {
    mocks.createProject.mockRejectedValue(new Error("nope"));
    await createProject();

    await waitFor(() => expect(mocks.createProject).toHaveBeenCalled());
    expect(
      screen.queryByText("common:modals.createProject.fieldsStepTitle"),
    ).toBeNull();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});
