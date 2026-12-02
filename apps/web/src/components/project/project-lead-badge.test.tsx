import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ProjectLeadBadge } from "./project-lead-badge";

const members = vi.hoisted(() => ({
  current: [] as Array<{
    userId: string;
    user: { name: string; image: string | null };
  }>,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    children,
  }: {
    to: string;
    params: Record<string, string>;
    children: ReactNode;
  }) => (
    <a href={to.replace("$projectId", params.projectId ?? "")}>{children}</a>
  ),
}));
vi.mock(
  "@/hooks/queries/workspace-users/use-get-active-workspace-users",
  () => ({
    useGetActiveWorkspaceUsers: () => ({ data: { members: members.current } }),
  }),
);

afterEach(cleanup);

describe("ProjectLeadBadge", () => {
  it("shows the lead and links to the project settings", () => {
    members.current = [{ userId: "u1", user: { name: "Ada", image: null } }];
    render(<ProjectLeadBadge workspaceId="w1" projectId="p1" leadId="u1" />);

    expect(screen.getByText("Ada")).toBeTruthy();
    expect(screen.getByRole("link").getAttribute("href")).toBe(
      "/dashboard/settings/projects/p1/general",
    );
  });

  it("says there is no lead when the project has none", () => {
    members.current = [{ userId: "u1", user: { name: "Ada", image: null } }];
    render(<ProjectLeadBadge workspaceId="w1" projectId="p1" leadId={null} />);

    expect(screen.getByText("tasks:projectLead.none")).toBeTruthy();
  });
});
