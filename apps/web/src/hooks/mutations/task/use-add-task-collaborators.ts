import { useMutation, useQueryClient } from "@tanstack/react-query";
import addTaskCollaborators from "@/fetchers/task/add-task-collaborators";
import { invalidateTaskCollaborators } from "@/lib/invalidate-task-collaborators";

export function useAddTaskCollaborators() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      task,
      userIds,
    }: {
      task: { id: string; projectId: string };
      userIds: string[];
    }) => addTaskCollaborators(task.id, userIds),
    onSuccess: (_, { task }) => invalidateTaskCollaborators(queryClient, task),
  });
}
