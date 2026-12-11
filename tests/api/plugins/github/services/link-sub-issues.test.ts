import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { linkSubIssues } from "../../../../../apps/api/src/plugins/github/services/link-sub-issues";

const mocks = vi.hoisted(() => ({
  parentRows: vi.fn(),
  childRows: vi.fn(),
  findLink: vi.fn(),
  calls: { n: 0 },
}));

vi.mock("../../../../../apps/api/src/database", () => ({
  default: {
    select: () => ({
      from: () => ({
        where: async () =>
          mocks.calls.n++ % 2 === 0 ? mocks.parentRows() : mocks.childRows(),
      }),
    }),
  },
}));
vi.mock(
  "../../../../../apps/api/src/plugins/github/services/link-manager",
  () => ({ findExternalLinkByTaskAndType: mocks.findLink }),
);

const octokit = () => ({
  rest: {
    issues: {
      get: vi.fn(async ({ issue_number }: { issue_number: number }) => ({
        data: { id: issue_number * 1000 },
      })),
      addSubIssue: vi.fn(async (_args: unknown) => ({})),
    },
  },
});

const repo = { owner: "org", repo: "repo" };

describe("linkSubIssues", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.calls.n = 0;
    mocks.parentRows.mockResolvedValue([]);
    mocks.childRows.mockResolvedValue([]);
  });

  it("attaches the new issue under its parent's issue", async () => {
    const o = octokit();
    mocks.parentRows.mockResolvedValue([{ sourceTaskId: "parent" }]);
    mocks.findLink.mockResolvedValue({ externalId: "10" });
    await linkSubIssues(o as never, repo, "int", "child", 11);
    expect(o.rest.issues.addSubIssue).toHaveBeenCalledWith({
      ...repo,
      issue_number: 10,
      sub_issue_id: 11000,
    });
  });

  it("attaches already exported subtasks under a newly exported parent", async () => {
    const o = octokit();
    mocks.childRows.mockResolvedValue([{ targetTaskId: "child" }]);
    mocks.findLink.mockResolvedValue({ externalId: "12" });
    await linkSubIssues(o as never, repo, "int", "parent", 10);
    expect(o.rest.issues.addSubIssue).toHaveBeenCalledWith({
      ...repo,
      issue_number: 10,
      sub_issue_id: 12000,
    });
  });

  it("skips relatives that have no issue yet", async () => {
    const o = octokit();
    mocks.parentRows.mockResolvedValue([{ sourceTaskId: "parent" }]);
    mocks.findLink.mockResolvedValue(undefined);
    await linkSubIssues(o as never, repo, "int", "child", 11);
    expect(o.rest.issues.addSubIssue).not.toHaveBeenCalled();
  });

  it("tolerates GitHub already knowing the relationship", async () => {
    const o = octokit();
    o.rest.issues.addSubIssue.mockRejectedValue(
      Object.assign(new Error("exists"), { status: 422 }),
    );
    mocks.parentRows.mockResolvedValue([{ sourceTaskId: "parent" }]);
    mocks.findLink.mockResolvedValue({ externalId: "10" });
    await expect(
      linkSubIssues(o as never, repo, "int", "child", 11),
    ).resolves.toBeUndefined();
  });
});
