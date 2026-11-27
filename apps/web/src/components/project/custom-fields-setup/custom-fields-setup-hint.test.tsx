import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import CustomFieldsSetupHint from "./custom-fields-setup-hint";

const mocks = vi.hoisted(() => ({
  canUpdateProjects: vi.fn(),
  fields: vi.fn(),
  outerSubmit: vi.fn(),
}));

// Partial: the dialog primitive pulls in the real i18n setup.
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateProjects: mocks.canUpdateProjects,
  }),
}));
vi.mock(
  "@/hooks/queries/custom-field/use-get-custom-fields-by-project",
  () => ({
    default: () => mocks.fields(),
  }),
);
vi.mock("@/components/project/custom-field-editor", () => ({
  default: ({ projectId }: { projectId: string }) => (
    <form onSubmit={(event) => event.preventDefault()}>
      <span data-testid="field-editor">{projectId}</span>
      <button type="submit">save-field</button>
    </form>
  ),
}));

const ACTION = "tasks:customFieldsSetup.action";
const TITLE = "tasks:customFieldsSetup.title";
const DIALOG_TITLE = "tasks:customFieldsSetup.dialogTitle";

function renderHint() {
  return render(<CustomFieldsSetupHint projectId="project-1" />);
}

describe("CustomFieldsSetupHint", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canUpdateProjects.mockReturnValue(true);
    mocks.fields.mockReturnValue({ data: [], isSuccess: true });
  });

  it("tells whoever can edit the project that custom fields exist", () => {
    renderHint();

    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.getByRole("button", { name: ACTION })).toBeTruthy();
  });

  it("opens the field editor for the project without leaving the page", () => {
    renderHint();

    fireEvent.click(screen.getByRole("button", { name: ACTION }));

    expect(screen.getByText(DIALOG_TITLE)).toBeTruthy();
    expect(screen.getByTestId("field-editor").textContent).toBe("project-1");
  });

  it("shows nothing to someone who cannot edit the project", () => {
    mocks.canUpdateProjects.mockReturnValue(false);
    renderHint();

    expect(screen.queryByText(TITLE)).toBeNull();
    expect(screen.queryByRole("button", { name: ACTION })).toBeNull();
  });

  it("shows nothing when the project already has fields", () => {
    mocks.fields.mockReturnValue({
      data: [{ id: "estimate" }],
      isSuccess: true,
    });
    renderHint();

    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it("waits for the list instead of flashing for a project that has fields", () => {
    mocks.fields.mockReturnValue({ data: undefined, isSuccess: false });
    renderHint();

    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it("keeps the dialog open once the first field is added", () => {
    const view = renderHint();
    fireEvent.click(screen.getByRole("button", { name: ACTION }));

    mocks.fields.mockReturnValue({
      data: [{ id: "estimate" }],
      isSuccess: true,
    });
    view.rerender(<CustomFieldsSetupHint projectId="project-1" />);

    expect(screen.queryByText(TITLE)).toBeNull();
    expect(screen.getByText(DIALOG_TITLE)).toBeTruthy();
  });

  it("does not submit the task form when a field is saved in the dialog", () => {
    render(
      <form onSubmit={mocks.outerSubmit}>
        <CustomFieldsSetupHint projectId="project-1" />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: ACTION }));

    fireEvent.click(screen.getByRole("button", { name: "save-field" }));

    expect(mocks.outerSubmit).not.toHaveBeenCalled();
  });
});
