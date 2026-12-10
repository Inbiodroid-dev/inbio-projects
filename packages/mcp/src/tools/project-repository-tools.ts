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
        "List the GitHub repositories connected to a project, oldest first. Each id is the integrationId that create_task, create_subtask and bulk_create_tasks accept to choose the repository that receives a task's issue. issueDirection is both, incoming (GitHub to tasks only), outgoing (tasks to GitHub only) or off; only both and outgoing create issues from tasks. Inactive repositories, or ones that need verification, do not sync.",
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
          branchPattern: integration.branchPattern,
          customBranchRegex: integration.customBranchRegex,
        }));
      }),
  );
}
