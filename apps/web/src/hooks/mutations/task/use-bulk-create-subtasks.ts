import { useMutation, useQueryClient } from "@tanstack/react-query";
import bulkCreateSubtasks from "@/fetchers/task/bulk-create-subtasks";
import { invalidateMyWork } from "@/lib/invalidate-my-work";

export default function useBulkCreateSubtasks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: bulkCreateSubtasks,
    onSuccess: (result, { projectId, taskId, body }) => {
      if (result.dryRun) return;
      invalidateMyWork(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["task", taskId] });
      void queryClient.invalidateQueries({
        queryKey: ["task-relations", taskId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["custom-field-values", projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["custom-field-filter-values", projectId],
      });
      if (body.tasks.some((task) => task.labelIds?.length)) {
        void queryClient.invalidateQueries({ queryKey: ["labels"] });
      }
    },
  });
}
