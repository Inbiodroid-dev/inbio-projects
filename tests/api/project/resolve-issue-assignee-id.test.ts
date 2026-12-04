import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resolveIssueAssigneeId } from "../../../apps/api/src/project/resolve-issue-assignee-id";

const m = vi.hoisted(() => ({
  rows: [] as unknown[][],
  assignable: vi.fn(),
  access: vi.fn(),
  lead: vi.fn(),
}));

vi.mock("../../../apps/api/src/database", () => ({ default: {} }));
vi.mock("../../../apps/api/src/utils/assert-assignable-user", () => ({
  filterAssignableUsers: m.assignable,
}));
vi.mock(
  "../../../apps/api/src/project-access/filter-users-with-project-access",
  () => ({ filterUsersWithProjectAccess: m.access }),
);
vi.mock("../../../apps/api/src/project/get-project-lead-id", () => ({
  getProjectLeadId: m.lead,
}));

// Each select() resolves to the next queued result set.
const database = {
  select: () => {
    const chain = {
      from: () => chain,
      where: () => chain,
      limit: async () => m.rows.shift() ?? [],
    };
    return chain;
  },
} as never;

const config = (value: Record<string, unknown>) =>
  JSON.stringify({ repositoryOwner: "o", repositoryName: "r", ...value });

describe("resolveIssueAssigneeId", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    m.rows = [];
    m.lead.mockResolvedValue("lead");
  });

  it("uses the default assignee while they can own tasks of the project", async () => {
    m.rows = [
      [{ config: config({ defaultAssigneeId: "u1" }) }],
      [{ workspaceId: "w" }],
    ];
    m.assignable.mockResolvedValue(new Set(["u1"]));
    m.access.mockResolvedValue(new Set(["u1"]));
    expect(await resolveIssueAssigneeId("p", "i", database)).toBe("u1");
  });

  it("falls back to the lead when none is configured", async () => {
    m.rows = [[{ config: config({}) }]];
    expect(await resolveIssueAssigneeId("p", "i", database)).toBe("lead");
  });

  it("falls back to the lead when the assignee left the workspace", async () => {
    m.rows = [
      [{ config: config({ defaultAssigneeId: "u1" }) }],
      [{ workspaceId: "w" }],
    ];
    m.assignable.mockResolvedValue(new Set());
    expect(await resolveIssueAssigneeId("p", "i", database)).toBe("lead");
    expect(m.access).not.toHaveBeenCalled();
  });

  it("falls back to the lead when the assignee lost access to the project", async () => {
    m.rows = [
      [{ config: config({ defaultAssigneeId: "u1" }) }],
      [{ workspaceId: "w" }],
    ];
    m.assignable.mockResolvedValue(new Set(["u1"]));
    m.access.mockResolvedValue(new Set());
    expect(await resolveIssueAssigneeId("p", "i", database)).toBe("lead");
  });

  it("falls back to the lead on a corrupt config", async () => {
    m.rows = [[{ config: "{not json" }]];
    expect(await resolveIssueAssigneeId("p", "i", database)).toBe("lead");
  });
});
