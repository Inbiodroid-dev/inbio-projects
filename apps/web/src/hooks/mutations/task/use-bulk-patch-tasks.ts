import { useMutation, useQueryClient } from "@tanstack/react-query";
import bulkPatchTasks from "@/fetchers/task/bulk-patch-tasks";
import { invalidateMyWork } from "@/lib/invalidate-my-work";

export default function useBulkPatchTasks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: bulkPatchTasks,
    onSuccess: (result, { projectId, body }) => {
      if (result.dryRun) return;
      invalidateMyWork(queryClient);
      const assigns = body.tasks.some(
        ({ changes }) => changes.userId !== undefined,
      );
      // Reassignment can cascade to subtasks in other projects.
      void queryClient.invalidateQueries({
        queryKey: assigns ? ["tasks"] : ["tasks", projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      if (assigns) {
        void queryClient.invalidateQueries({ queryKey: ["task"] });
        void queryClient.invalidateQueries({ queryKey: ["activities"] });
        void queryClient.invalidateQueries({ queryKey: ["task-relations"] });
      } else {
        for (const { taskId } of body.tasks) {
          void queryClient.invalidateQueries({ queryKey: ["task", taskId] });
          void queryClient.invalidateQueries({
            queryKey: ["activities", taskId],
          });
        }
      }
      // Choosing a repository can create the task's issue, and leaving one removes its links.
      for (const { taskId, changes } of body.tasks)
        if (changes.integrationId !== undefined)
          void queryClient.invalidateQueries({
            queryKey: ["external-links", taskId],
          });
      if (body.tasks.some(({ changes }) => changes.labels !== undefined)) {
        void queryClient.invalidateQueries({ queryKey: ["labels"] });
      }
      if (
        body.tasks.some(({ changes }) => changes.customFields !== undefined)
      ) {
        void queryClient.invalidateQueries({
          queryKey: ["custom-field-values"],
        });
        void queryClient.invalidateQueries({
          queryKey: ["custom-field-filter-values", projectId],
        });
      }
    },
  });
}
