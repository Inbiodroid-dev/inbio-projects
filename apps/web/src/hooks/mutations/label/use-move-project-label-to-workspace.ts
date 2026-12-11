import { useMutation, useQueryClient } from "@tanstack/react-query";
import moveProjectLabelToWorkspace from "@/fetchers/label/move-project-label-to-workspace";

function useMoveProjectLabelToWorkspace() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: moveProjectLabelToWorkspace,
    onSuccess: () => {
      // Other projects' twins were merged and their tasks relabeled.
      void queryClient.invalidateQueries({ queryKey: ["labels"] });
      void queryClient.invalidateQueries({ queryKey: ["tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["task"] });
    },
  });
}

export default useMoveProjectLabelToWorkspace;
