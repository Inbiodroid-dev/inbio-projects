import { useMutation, useQueryClient } from "@tanstack/react-query";
import deleteRecurrence from "@/fetchers/recurrence/delete-recurrence";
import { recurrencesKey } from "@/hooks/queries/recurrence/use-get-recurrences-by-project";

function useDeleteRecurrence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteRecurrence,
    onSuccess: (deleted) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: recurrencesKey(deleted.projectId),
        }),
        // The tasks it generated stay, no longer marked as recurring.
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
      ]),
  });
}

export default useDeleteRecurrence;
