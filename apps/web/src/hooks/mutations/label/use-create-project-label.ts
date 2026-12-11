import { useMutation, useQueryClient } from "@tanstack/react-query";
import createProjectLabel from "@/fetchers/label/create-project-label";
import { addLabelToTaskInTasksCache } from "./sync-task-labels-cache";

function useCreateProjectLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createProjectLabel,
    onSuccess: (createdLabel) => {
      if (createdLabel.taskId) {
        addLabelToTaskInTasksCache(queryClient, createdLabel.taskId, {
          id: createdLabel.id,
          name: createdLabel.name,
          color: createdLabel.color,
        });
      }
      void queryClient.invalidateQueries({ queryKey: ["labels"] });
    },
  });
}

export default useCreateProjectLabel;
