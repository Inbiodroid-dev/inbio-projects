import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import getLabelsByProject from "@/fetchers/label/get-labels-by-project";
import { flattenScopedLabels, sortLabels } from "./label-groups";

function projectLabelsQuery(projectId: string) {
  return {
    enabled: Boolean(projectId),
    queryKey: ["labels", "project", projectId],
    queryFn: () => getLabelsByProject({ projectId }),
  };
}

type Scoped = Awaited<ReturnType<typeof getLabelsByProject>>;

/** The labels a project can use, project and workspace ones in one list. */
function useGetLabelsByProject(projectId: string) {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || i18n.language;
  const select = useCallback(
    (scoped: Scoped) => flattenScopedLabels(scoped, locale),
    [locale],
  );

  return useQuery({ ...projectLabelsQuery(projectId), select });
}

/** The same labels, kept apart so the UI can show a section for each. */
export function useGetLabelGroupsByProject(projectId: string) {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || i18n.language;
  const select = useCallback(
    (scoped: Scoped) => ({
      project: sortLabels(scoped.project, locale),
      workspace: sortLabels(scoped.workspace, locale),
    }),
    [locale],
  );

  return useQuery({ ...projectLabelsQuery(projectId), select });
}

export default useGetLabelsByProject;
