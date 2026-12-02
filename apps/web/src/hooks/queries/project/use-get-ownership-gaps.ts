import { useQuery } from "@tanstack/react-query";
import getOwnershipGaps from "@/fetchers/project/get-ownership-gaps";

function useGetOwnershipGaps(
  workspaceId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["ownership-gaps", workspaceId],
    queryFn: () => getOwnershipGaps(workspaceId ?? ""),
    enabled: Boolean(workspaceId) && enabled,
  });
}

export default useGetOwnershipGaps;
