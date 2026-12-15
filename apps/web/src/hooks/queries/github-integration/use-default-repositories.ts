import { useQuery } from "@tanstack/react-query";
import getDefaultRepositories from "@/fetchers/github-integration/get-default-repositories";

/** Shares the project's key prefix, so connecting or removing a repository refreshes it. */
function useDefaultRepositories(projectId: string) {
  return useQuery({
    queryKey: ["github-integration", projectId, "default-repository"],
    queryFn: () => getDefaultRepositories(projectId),
    enabled: Boolean(projectId),
  });
}

export default useDefaultRepositories;
