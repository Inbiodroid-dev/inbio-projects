import { useMutation, useQueryClient } from "@tanstack/react-query";
import createRecurrence from "@/fetchers/recurrence/create-recurrence";
import { recurrencesKey } from "@/hooks/queries/recurrence/use-get-recurrences-by-project";

function useCreateRecurrence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createRecurrence,
    onSuccess: (created) =>
      queryClient.invalidateQueries({
        queryKey: recurrencesKey(created.projectId),
      }),
  });
}

export default useCreateRecurrence;
