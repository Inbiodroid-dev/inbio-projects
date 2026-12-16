import { useQuery } from "@tanstack/react-query";
import getRecurrencesByProject from "@/fetchers/recurrence/get-recurrences-by-project";

export const recurrencesKey = (projectId: string) =>
  ["recurrences", projectId] as const;

function useGetRecurrencesByProject(projectId: string) {
  return useQuery({
    queryKey: recurrencesKey(projectId),
    queryFn: () => getRecurrencesByProject({ projectId }),
    enabled: !!projectId,
  });
}

export default useGetRecurrencesByProject;
