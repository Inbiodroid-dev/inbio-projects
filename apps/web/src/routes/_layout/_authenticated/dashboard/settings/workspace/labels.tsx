import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LabelDeleteDialog } from "@/components/labels/label-delete-dialog";
import { LabelFormDialog } from "@/components/labels/label-form-dialog";
import { LabelMoveDialog } from "@/components/labels/label-move-dialog";
import type { ManagedLabel } from "@/components/labels/label-row";
import { LabelScopeCard } from "@/components/labels/label-scope-card";
import PageTitle from "@/components/page-title";
import { SettingsPage } from "@/components/settings/settings-page";
import { CardFrame } from "@/components/ui/card";
import useCreateProjectLabel from "@/hooks/mutations/label/use-create-project-label";
import useCreateWorkspaceLabel from "@/hooks/mutations/label/use-create-workspace-label";
import useDeleteLabel from "@/hooks/mutations/label/use-delete-label";
import useMoveProjectLabelToWorkspace from "@/hooks/mutations/label/use-move-project-label-to-workspace";
import useUpdateLabel from "@/hooks/mutations/label/use-update-label";
import useGetLabelsByWorkspace from "@/hooks/queries/label/use-get-labels-by-workspace";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/workspace/labels",
)({
  component: RouteComponent,
});

type Scope = { kind: "workspace" } | { kind: "project"; projectId: string };

type OpenDialog =
  | { type: "create"; scope: Scope }
  | { type: "edit"; label: ManagedLabel }
  | { type: "delete"; label: ManagedLabel }
  | { type: "move"; label: ManagedLabel };

function RouteComponent() {
  const { t } = useTranslation();
  const {
    workspace,
    canCreateLabels,
    canUpdateLabels,
    canDeleteLabels,
    canManageProjectLabels,
  } = useWorkspacePermission();
  const workspaceId = workspace?.id ?? "";
  const manageProjectLabels = canManageProjectLabels();

  const { data: labels } = useGetLabelsByWorkspace(workspaceId);
  const { data: projects = [] } = useGetProjects({ workspaceId });

  const createWorkspaceLabel = useCreateWorkspaceLabel();
  const createProjectLabel = useCreateProjectLabel();
  const updateLabel = useUpdateLabel();
  const deleteLabel = useDeleteLabel();
  const moveLabel = useMoveProjectLabelToWorkspace();

  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);
  const busy =
    deleteLabel.isPending || moveLabel.isPending || updateLabel.isPending;

  // Each action reports its own outcome, and the dialog stays open on failure.
  const run = async (
    action: () => Promise<unknown>,
    success: string,
    failure: string,
  ) => {
    try {
      await action();
      toast.success(success);
      close();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : failure);
    }
  };

  const submitForm = (values: { name: string; color: string }) => {
    if (dialog?.type === "create") {
      const { scope } = dialog;
      return run(
        () =>
          scope.kind === "project"
            ? createProjectLabel.mutateAsync({
                projectId: scope.projectId,
                ...values,
              })
            : createWorkspaceLabel.mutateAsync({ workspaceId, ...values }),
        t("settings:workspaceLabels.createSuccess", {
          defaultValue: "Label created",
        }),
        t("settings:workspaceLabels.createError", {
          defaultValue: "Failed to create label",
        }),
      );
    }
    if (dialog?.type === "edit") {
      const { label } = dialog;
      return run(
        () => updateLabel.mutateAsync({ id: label.id, ...values }),
        t("settings:workspaceLabels.updateSuccess", {
          defaultValue: "Label updated",
        }),
        t("settings:workspaceLabels.updateError", {
          defaultValue: "Failed to update label",
        }),
      );
    }
  };

  const projectCards = projects.map((project) => ({
    project,
    labels: labels?.projects[project.id] ?? [],
  }));
  const editing = dialog?.type === "edit" ? dialog.label : undefined;

  return (
    <>
      <PageTitle title={t("settings:workspaceLabels.pageTitle")} />
      <SettingsPage
        title={t("settings:workspaceLabels.title")}
        description={t("settings:workspaceLabels.subtitle")}
      >
        <CardFrame>
          <LabelScopeCard
            title={t("settings:workspaceLabels.workspaceSection")}
            description={t(
              "settings:workspaceLabels.workspaceSectionDescription",
            )}
            labels={labels?.workspace ?? []}
            canCreate={canCreateLabels()}
            canEdit={canUpdateLabels()}
            canDelete={canDeleteLabels()}
            busy={busy}
            onCreate={() =>
              setDialog({ type: "create", scope: { kind: "workspace" } })
            }
            onEdit={(label) => setDialog({ type: "edit", label })}
            onDelete={(label) => setDialog({ type: "delete", label })}
          />
          {projectCards.map(({ project, labels: projectLabels }) => (
            <LabelScopeCard
              key={project.id}
              title={t("settings:workspaceLabels.projectSection", {
                name: project.name,
              })}
              description={t(
                "settings:workspaceLabels.projectSectionDescription",
              )}
              labels={projectLabels}
              canCreate={manageProjectLabels}
              canEdit={manageProjectLabels}
              canDelete={manageProjectLabels}
              canMove={manageProjectLabels && canCreateLabels()}
              busy={busy}
              onCreate={() =>
                setDialog({
                  type: "create",
                  scope: { kind: "project", projectId: project.id },
                })
              }
              onEdit={(label) => setDialog({ type: "edit", label })}
              onDelete={(label) => setDialog({ type: "delete", label })}
              onMove={(label) => setDialog({ type: "move", label })}
            />
          ))}
        </CardFrame>
      </SettingsPage>

      {(dialog?.type === "create" || dialog?.type === "edit") && (
        <LabelFormDialog
          mode={dialog.type}
          initial={editing}
          pending={
            createWorkspaceLabel.isPending ||
            createProjectLabel.isPending ||
            updateLabel.isPending
          }
          onSubmit={submitForm}
          onClose={close}
        />
      )}
      {dialog?.type === "delete" && (
        <LabelDeleteDialog
          label={dialog.label}
          pending={deleteLabel.isPending}
          onClose={close}
          onConfirm={() =>
            run(
              () => deleteLabel.mutateAsync({ id: dialog.label.id }),
              t("settings:workspaceLabels.deleteSuccess", {
                defaultValue: "Label deleted",
              }),
              t("settings:workspaceLabels.deleteError", {
                defaultValue: "Failed to delete label",
              }),
            )
          }
        />
      )}
      {dialog?.type === "move" && (
        <LabelMoveDialog
          label={dialog.label}
          pending={moveLabel.isPending}
          onClose={close}
          onConfirm={() =>
            run(
              () => moveLabel.mutateAsync({ id: dialog.label.id }),
              t("settings:workspaceLabels.moveSuccess"),
              t("settings:workspaceLabels.moveError"),
            )
          }
        />
      )}
    </>
  );
}
