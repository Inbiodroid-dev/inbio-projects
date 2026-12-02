import { useMutation } from "@tanstack/react-query";
import createProject from "@/fetchers/project/create-project";

function useCreateProject({
  name,
  slug,
  workspaceId,
  icon,
  leadId,
}: {
  name: string;
  slug: string;
  workspaceId: string;
  icon: string;
  leadId: string;
}) {
  return useMutation({
    mutationFn: () => createProject({ name, slug, workspaceId, icon, leadId }),
  });
}

export default useCreateProject;
