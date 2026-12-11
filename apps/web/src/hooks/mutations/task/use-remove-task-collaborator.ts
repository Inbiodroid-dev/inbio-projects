import { useMutation, useQueryClient } from "@tanstack/react-query";
import removeTaskCollaborator from "@/fetchers/task/remove-task-collaborator";
import { invalidateTaskCollaborators } from "@/lib/invalidate-task-collaborators";

export function useRemoveTaskCollaborator() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      task,
      userId,
    }: {
      task: { id: string; projectId: string };
      userId: string;
    }) => removeTaskCollaborator(task.id, userId),
    onSuccess: (_, { task }) => invalidateTaskCollaborators(queryClient, task),
  });
}
