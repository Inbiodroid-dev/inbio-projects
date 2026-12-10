import { useQuery } from "@tanstack/react-query";
import listGithubIntegrations from "@/fetchers/github-integration/list-github-integrations";

/** Every repository connected to the project; shares the project's key prefix. */
function useListGithubIntegrations(
  projectId: string,
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: ["github-integration", projectId, "list"],
    queryFn: () => listGithubIntegrations(projectId),
    enabled: enabled && Boolean(projectId),
  });
}

export default useListGithubIntegrations;
