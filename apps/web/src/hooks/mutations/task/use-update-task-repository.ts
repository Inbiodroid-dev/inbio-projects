import { useMutation, useQueryClient } from "@tanstack/react-query";
import updateTaskRepository from "@/fetchers/task/update-task-repository";

export function useUpdateTaskRepository() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      taskId,
      integrationId,
    }: {
      taskId: string;
      projectId: string;
      integrationId: string | null;
    }) => updateTaskRepository(taskId, integrationId),
    onSuccess: (_, { taskId, projectId }) => {
      void queryClient.invalidateQueries({ queryKey: ["task", taskId] });
      void queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
      // Choosing a repository can create the task's issue.
      void queryClient.invalidateQueries({
        queryKey: ["external-links", taskId],
      });
    },
  });
}
