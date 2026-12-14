import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateMyWork } from "@/lib/invalidate-my-work";
import { invalidateRelationTaskProject } from "@/hooks/mutations/task-relation/invalidate-relation-task-project";
import createTask, {
  type CreateTaskRequest,
} from "@/fetchers/task/create-task";
import { trackFirstTask } from "@/lib/analytics/activation";

function useCreateTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      title,
      description,
      userId,
      collaboratorIds,
      projectId,
      status,
      startDate,
      dueDate,
      priority,
      customFields,
      draftAssetIds,
      isParentTask,
      parentTaskId,
      integrationId,
    }: CreateTaskRequest) =>
      createTask(
        title,
        description,
        projectId,
        userId,
        status,
        startDate ? new Date(startDate) : undefined,
        dueDate ? new Date(dueDate) : undefined,
        priority,
        customFields,
        draftAssetIds,
        isParentTask,
        parentTaskId,
        collaboratorIds,
        integrationId,
      ),
    onSuccess: (data, variables) => {
      invalidateMyWork(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      trackFirstTask();
      void queryClient.invalidateQueries({
        queryKey: ["tasks", variables.projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["custom-field-values", variables.projectId],
      });
      // Creating under a parent also links the two, which creating the link on
      // its own would have refreshed.
      if (variables.parentTaskId) {
        void queryClient.invalidateQueries({
          queryKey: ["task", variables.parentTaskId],
        });
        void invalidateRelationTaskProject(queryClient, variables.parentTaskId);
        for (const taskId of [variables.parentTaskId, data.id]) {
          void queryClient.invalidateQueries({
            queryKey: ["task-relations", taskId],
          });
        }
      }
    },
  });
}

export default useCreateTask;
