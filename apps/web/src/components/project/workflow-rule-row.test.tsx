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
import { toast } from "@/lib/toast";
import WorkflowRuleRow from "./workflow-rule-row";

const upsertRule = vi.fn();
const deleteRule = vi.fn();
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/mutations/workflow-rule/use-upsert-workflow-rule", () => ({
  useUpsertWorkflowRule: () => ({ mutateAsync: upsertRule }),
}));
vi.mock("@/hooks/mutations/workflow-rule/use-delete-workflow-rule", () => ({
  useDeleteWorkflowRule: () => ({ mutateAsync: deleteRule }),
}));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const columns = [
  { id: "column-progress", name: "In Progress" },
  { id: "column-review", name: "In Review" },
];
const eventLabel = "settings:workflowEditor.events.pr_opened";

function renderRow(rule?: { id: string; columnId: string }) {
  return render(
    <WorkflowRuleRow
      projectId="project-1"
      integrationType="github"
      eventType="pr_opened"
      columns={columns}
      rule={rule}
    />,
  );
}

async function choose(option: string) {
  fireEvent.click(screen.getByRole("combobox", { name: eventLabel }), {
    detail: 1,
  });
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item);
  fireEvent.mouseDown(item);
  fireEvent.pointerUp(item);
  fireEvent.mouseUp(item);
  fireEvent.click(item, { detail: 1 });
}

describe("WorkflowRuleRow", () => {
  beforeEach(() => {
    upsertRule.mockResolvedValue({});
    deleteRule.mockResolvedValue({});
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows the column the saved rule targets", () => {
    renderRow({ id: "rule-1", columnId: "column-review" });
    expect(
      screen.getByRole("combobox", { name: eventLabel }).textContent,
    ).toContain("In Review");
  });

  it("says the event moves nothing when no rule is saved", () => {
    renderRow();
    expect(
      screen.getByRole("combobox", { name: eventLabel }).textContent,
    ).toContain("settings:workflowEditor.noRule");
  });

  it("saves the chosen column", async () => {
    renderRow();
    await choose("In Progress");
    await waitFor(() => expect(upsertRule).toHaveBeenCalled());
    expect(upsertRule).toHaveBeenCalledWith({
      projectId: "project-1",
      data: {
        integrationType: "github",
        eventType: "pr_opened",
        columnId: "column-progress",
      },
    });
  });

  it("removes the rule when automation is turned off", async () => {
    renderRow({ id: "rule-1", columnId: "column-review" });
    await choose("settings:workflowEditor.noRule");
    await waitFor(() => expect(deleteRule).toHaveBeenCalled());
    expect(deleteRule).toHaveBeenCalledWith({
      id: "rule-1",
      projectId: "project-1",
    });
    expect(toast.success).toHaveBeenCalledWith(
      "settings:workflowEditor.toastCleared",
    );
  });
});
