import { useQuery } from "@tanstack/react-query";
import getGitHubAppInfo from "@/fetchers/github-integration/get-app-info";
import { authClient } from "@/lib/auth-client";

/** The instance's GitHub App and whether the current user linked an account. */
function useGithubAppInfo({ enabled = true }: { enabled?: boolean } = {}) {
  const { data: session } = authClient.useSession();
  return useQuery({
    queryKey: ["github-app-info", session?.user.id],
    queryFn: getGitHubAppInfo,
    enabled: enabled && Boolean(session?.user.id),
  });
}

export default useGithubAppInfo;
