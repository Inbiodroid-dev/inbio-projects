import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { run } from "../utils/mcp-result.js";

type ToolClient = {
  json<T = unknown>(path: string, init?: RequestInit): Promise<T>;
};

type RegisterTool = <S extends z.ZodObject>(
  name: string,
  config: { description: string; inputSchema: S },
  callback: (args: z.output<S>) => Promise<CallToolResult>,
) => unknown;

type GithubIntegration = {
  id: string;
  repositoryOwner: string;
  repositoryName: string;
  isActive: boolean;
  requiresVerification: boolean;
  issueDirection: string;
  pullRequestDirection?: string;
  targetBranch?: string | null;
  branchPattern: string;
  customBranchRegex: string | null;
};

export function registerProjectRepositoryTools(
  registerTool: RegisterTool,
  client: ToolClient,
): void {
  registerTool(
    "list_project_repositories",
    {
      description:
        "List the GitHub repositories connected to a project, oldest first. Each id is the integrationId that create_task, create_subtask, bulk_create_tasks and update_task accept to choose the repository that receives a task's issue. Repositories are connected and edited in the web app, not here. issueDirection is both, incoming (GitHub to tasks only), outgoing (tasks to GitHub only) or off; only both and outgoing create issues from tasks. pullRequestDirection uses the same values for pull requests: incoming lets pull request events move tasks, outgoing lets moving a task into review open or ready its pull request. targetBranch is the base branch whose pull requests count, or null for any branch. Inactive repositories, or ones that need verification, do not sync.",
      inputSchema: z.object({ projectId: z.string().trim().min(1) }),
    },
    async (args) =>
      run(async () => {
        const integrations = await client.json<GithubIntegration[]>(
          `/api/github-integration/project/${encodeURIComponent(args.projectId)}/integrations`,
          { method: "GET" },
        );
        return integrations.map((integration) => ({
          id: integration.id,
          repository: `${integration.repositoryOwner}/${integration.repositoryName}`,
          isActive: integration.isActive,
          requiresVerification: integration.requiresVerification,
          issueDirection: integration.issueDirection,
          pullRequestDirection: integration.pullRequestDirection ?? "incoming",
          targetBranch: integration.targetBranch ?? null,
          branchPattern: integration.branchPattern,
          customBranchRegex: integration.customBranchRegex,
        }));
      }),
  );
}
