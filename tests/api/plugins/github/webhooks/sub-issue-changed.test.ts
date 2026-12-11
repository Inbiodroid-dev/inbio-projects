import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { handleSubIssueChanged } from "../../../../../apps/api/src/plugins/github/webhooks/sub-issue-changed";

const mocks = vi.hoisted(() => ({
  findAll: vi.fn(),
  findLink: vi.fn(),
  attach: vi.fn(),
  detach: vi.fn(),
  opened: vi.fn(),
}));

vi.mock(
  "../../../../../apps/api/src/plugins/github/services/task-service",
  () => ({
    findAllIntegrationsByRepo: mocks.findAll,
  }),
);
vi.mock(
  "../../../../../apps/api/src/plugins/github/services/link-manager",
  () => ({
    findExternalLink: mocks.findLink,
  }),
);
vi.mock(
  "../../../../../apps/api/src/plugins/github/services/set-task-parent",
  () => ({
    attachSubtask: mocks.attach,
    detachSubtask: mocks.detach,
  }),
);
vi.mock(
  "../../../../../apps/api/src/plugins/github/webhooks/issue-opened",
  () => ({
    handleIssueOpened: mocks.opened,
  }),
);

const repository = {
  id: 7,
  owner: { login: "org" },
  name: "repo",
  full_name: "org/repo",
};
const base = {
  parent_issue: { number: 1 },
  parent_issue_repo: { id: 7 },
  sub_issue: { number: 2 },
  installation: { id: 9 },
  repository,
};

describe("handleSubIssueChanged", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findAll.mockResolvedValue([{ id: "int-1" }]);
  });

  const linkByIssue = (links: Record<string, string>) =>
    mocks.findLink.mockImplementation(
      async (_i: string, _t: string, number: string) =>
        links[number] ? { taskId: links[number] } : undefined,
    );

  it("makes the task of the sub-issue a subtask of the parent's task", async () => {
    linkByIssue({ "1": "task-parent", "2": "task-child" });
    await handleSubIssueChanged({ action: "parent_issue_added", ...base });
    expect(mocks.attach).toHaveBeenCalledWith("task-parent", "task-child");
    expect(mocks.opened).not.toHaveBeenCalled();
  });

  it("imports the parent issue first when it has no task yet", async () => {
    let imported = false;
    mocks.opened.mockImplementation(async () => {
      imported = true;
    });
    mocks.findLink.mockImplementation(
      async (_i: string, _t: string, number: string) =>
        number === "2"
          ? { taskId: "task-child" }
          : imported
            ? { taskId: "task-parent" }
            : undefined,
    );
    await handleSubIssueChanged({ action: "parent_issue_added", ...base });
    expect(mocks.opened).toHaveBeenCalledOnce();
    expect(mocks.attach).toHaveBeenCalledWith("task-parent", "task-child");
  });

  it("imports the sub-issue first when its task does not exist yet", async () => {
    let imported = false;
    mocks.opened.mockImplementation(async () => {
      imported = true;
    });
    mocks.findLink.mockImplementation(
      async (_i: string, _t: string, number: string) =>
        number === "1"
          ? { taskId: "task-parent" }
          : imported
            ? { taskId: "task-child" }
            : undefined,
    );
    await handleSubIssueChanged({ action: "parent_issue_added", ...base });
    expect(mocks.opened).toHaveBeenCalledOnce();
    expect(mocks.attach).toHaveBeenCalledWith("task-parent", "task-child");
  });

  it("ignores hierarchies that cross repositories", async () => {
    linkByIssue({ "1": "task-parent", "2": "task-child" });
    await handleSubIssueChanged({
      action: "parent_issue_added",
      ...base,
      parent_issue_repo: { id: 99 },
    });
    expect(mocks.attach).not.toHaveBeenCalled();
  });

  it("does nothing when the sub-issue still has no task after importing", async () => {
    linkByIssue({ "1": "task-parent" });
    await handleSubIssueChanged({ action: "parent_issue_added", ...base });
    expect(mocks.opened).toHaveBeenCalledOnce();
    expect(mocks.attach).not.toHaveBeenCalled();
  });

  it("does not fail the webhook when the hierarchy is refused", async () => {
    linkByIssue({ "1": "task-parent", "2": "task-child" });
    mocks.attach.mockRejectedValue(
      new Error("Cannot make a task with subtasks into a subtask"),
    );
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      handleSubIssueChanged({ action: "parent_issue_added", ...base }),
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });

  it("detaches the subtask when GitHub removes the parent", async () => {
    linkByIssue({ "2": "task-child" });
    await handleSubIssueChanged({ action: "parent_issue_removed", ...base });
    expect(mocks.detach).toHaveBeenCalledWith("task-child");
    expect(mocks.attach).not.toHaveBeenCalled();
  });
});
