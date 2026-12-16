import { useMutation, useQueryClient } from "@tanstack/react-query";
import applyRecurrenceToTask from "@/fetchers/recurrence/apply-recurrence-to-task";

function useApplyRecurrenceToTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: applyRecurrenceToTask,
    onSuccess: (_result, { taskId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["task", taskId] }),
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
      ]),
  });
}

export default useApplyRecurrenceToTask;
