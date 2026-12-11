import { useMutation, useQueryClient } from "@tanstack/react-query";
import createWorkspaceLabel from "@/fetchers/label/create-workspace-label";
import { addLabelToTaskInTasksCache } from "./sync-task-labels-cache";

function useCreateWorkspaceLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createWorkspaceLabel,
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

export default useCreateWorkspaceLabel;
