import { useMutation, useQueryClient } from "@tanstack/react-query";
import updateRecurrence from "@/fetchers/recurrence/update-recurrence";
import { recurrencesKey } from "@/hooks/queries/recurrence/use-get-recurrences-by-project";

function useUpdateRecurrence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateRecurrence,
    onSuccess: (updated) =>
      queryClient.invalidateQueries({
        queryKey: recurrencesKey(updated.projectId),
      }),
  });
}

export default useUpdateRecurrence;
