import { useMutation, useQueryClient } from "@tanstack/react-query";
import updateProjectLead from "@/fetchers/project/update-project-lead";

function useUpdateProjectLead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      projectId,
      leadId,
    }: {
      projectId: string;
      leadId: string;
    }) => updateProjectLead(projectId, leadId),
    onSuccess: (_, { projectId }) => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
    },
  });
}

export default useUpdateProjectLead;
