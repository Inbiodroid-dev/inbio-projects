import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import getLabelsByWorkspace from "@/fetchers/label/get-label-by-workspace";
import { sortLabels } from "./label-groups";

type Grouped = Awaited<ReturnType<typeof getLabelsByWorkspace>>;

/** The workspace's own labels and the labels of each project it can open. */
function useGetLabelsByWorkspace(workspaceId: string) {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || i18n.language;
  const select = useCallback(
    (labels: Grouped) => ({
      workspace: sortLabels(labels.workspace, locale),
      projects: Object.fromEntries(
        Object.entries(labels.projects).map(([projectId, list]) => [
          projectId,
          sortLabels(list, locale),
        ]),
      ),
    }),
    [locale],
  );

  return useQuery({
    enabled: Boolean(workspaceId),
    queryKey: ["labels", "workspace", workspaceId],
    queryFn: () => getLabelsByWorkspace({ workspaceId }),
    select,
  });
}

export default useGetLabelsByWorkspace;
