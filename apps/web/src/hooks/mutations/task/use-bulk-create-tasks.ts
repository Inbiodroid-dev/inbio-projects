import { useMutation, useQueryClient } from "@tanstack/react-query";
import bulkCreateTasks from "@/fetchers/task/bulk-create-tasks";
import { invalidateMyWork } from "@/lib/invalidate-my-work";

export default function useBulkCreateTasks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: bulkCreateTasks,
    onSuccess: (result, { projectId, body }) => {
      if (result.dryRun) return;
      invalidateMyWork(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({
        queryKey: ["custom-field-values", projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["custom-field-filter-values", projectId],
      });
      if (body.tasks.some((task) => task.labelIds?.length)) {
        void queryClient.invalidateQueries({ queryKey: ["labels"] });
      }
      const parentIds = body.tasks.flatMap((task) =>
        task.parent && "taskId" in task.parent ? [task.parent.taskId] : [],
      );
      for (const id of new Set(parentIds)) {
        void queryClient.invalidateQueries({ queryKey: ["task", id] });
        void queryClient.invalidateQueries({
          queryKey: ["task-relations", id],
        });
      }
    },
  });
}
