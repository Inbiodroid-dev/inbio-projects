import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useId, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import useGetCustomFieldsByProject from "@/hooks/queries/custom-field/use-get-custom-fields-by-project";
import useGetCustomFieldValuesByProject from "@/hooks/queries/custom-field/use-get-custom-field-values-by-project";
import useListGithubIntegrations from "@/hooks/queries/github-integration/use-list-github-integrations";
import useGetLabelsByProject from "@/hooks/queries/label/use-get-labels-by-project";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import type { CustomFieldDefinition } from "@/components/project/custom-field-editor";
import { createDraft } from "./model";
import AdvancedEditForm from "./advanced-edit-form";
import { loadSources } from "./load-sources";

type Props = {
  projectId: string;
  taskIds: string[];
  onClose: () => void;
  onSuccess: () => void;
};
export default function AdvancedEditDialog({
  projectId,
  taskIds,
  onClose,
  onSuccess,
}: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const sessionId = useId();
  const closeRequest = useRef<(() => void) | null>(null);
  const { canUpdateTasks, canUpdateLabels } = useWorkspacePermission();
  const definitions = useGetCustomFieldsByProject(projectId);
  const values = useGetCustomFieldValuesByProject(projectId);
  const labels = useGetLabelsByProject(projectId);
  const repositories = useListGithubIntegrations(projectId);
  // A failed list only hides the repository column; the rest still edits.
  const repositoryList = repositories.data ?? [];
  const withRepository = repositoryList.length > 0;
  const sourceQuery = useQuery({
    queryKey: [
      "advanced-edit-sources",
      sessionId,
      projectId,
      taskIds,
      withRepository,
    ],
    queryFn: ({ signal }) =>
      loadSources(queryClient, projectId, taskIds, signal, withRepository),
    enabled: taskIds.length <= 500 && !repositories.isPending,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  const busy =
    [definitions, values, labels].some((query) => query.isPending) ||
    repositories.isPending ||
    sourceQuery.isPending;
  const failed = [definitions, values, labels, sourceQuery].some(
    (query) => query.isError && query.data === undefined,
  );
  const sources = sourceQuery.data ?? [];
  const valuesByTask = new Map<string, Map<string, string | null>>();
  for (const value of values.data ?? []) {
    const fields =
      valuesByTask.get(value.taskId) ?? new Map<string, string | null>();
    fields.set(value.fieldId, value.value);
    valuesByTask.set(value.taskId, fields);
  }
  const wrongProject = sources.some(
    (source) => source.task.projectId !== projectId,
  );
  return (
    <Dialog
      open
      onOpenChange={(open, details) => {
        if (!open && details.reason === "escape-key") {
          if (closeRequest.current) closeRequest.current();
          else onClose();
        }
      }}
    >
      <DialogContent
        className="max-w-[95vw] w-[90rem] max-h-[90vh] flex flex-col overflow-hidden"
        showCloseButton={false}
      >
        {taskIds.length > 500 || failed || wrongProject || busy ? (
          <DialogHeader>
            <DialogTitle>{t("tasks:advancedEdit.title")}</DialogTitle>
            <DialogDescription>
              {taskIds.length > 500
                ? t("tasks:advancedEdit.limit")
                : failed || wrongProject
                  ? t("tasks:advancedEdit.loadError")
                  : t("tasks:advancedEdit.loading")}
            </DialogDescription>
            <button type="button" onClick={onClose}>
              {t("common:actions.cancel")}
            </button>
          </DialogHeader>
        ) : (
          <AdvancedEditForm
            projectId={projectId}
            closeRequest={closeRequest}
            onClose={onClose}
            onSuccess={onSuccess}
            initialDrafts={sources.map((source) =>
              createDraft(
                source!.task,
                source!.labels,
                (definitions.data ?? []).map((field) => ({
                  fieldId: field.id,
                  value: valuesByTask.get(source!.task.id)?.get(field.id) ?? "",
                })),
              ),
            )}
            fields={(definitions.data ?? []) as CustomFieldDefinition[]}
            labels={labels.data ?? []}
            repositories={repositoryList}
            canEdit={canUpdateTasks()}
            canLabels={canUpdateLabels()}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
