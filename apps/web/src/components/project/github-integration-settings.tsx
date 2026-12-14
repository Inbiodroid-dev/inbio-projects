import React from "react";
import { useTranslation } from "react-i18next";
import { Separator } from "@/components/ui/separator";
import useGithubAppInfo from "@/hooks/queries/github-integration/use-github-app-info";
import useListGithubIntegrations from "@/hooks/queries/github-integration/use-list-github-integrations";
import useGetProject from "@/hooks/queries/project/use-get-project";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { GithubAccountLink } from "./github-integration/github-account-link";
import { GithubConnectForm } from "./github-integration/github-connect-form";
import { GithubRepositoryCard } from "./github-integration/github-repository-card";
import { GithubSettingsSection } from "./github-integration/github-settings-section";
import { useGithubLinkError } from "./github-integration/use-github-link-error";

/** A project's GitHub repositories, each configured on its own, and a form to add one. */
export function GitHubIntegrationSettings({
  projectId,
}: {
  projectId: string;
}) {
  const { t } = useTranslation();
  const { canCreateTasks, canUpdateTasks } = useWorkspacePermission();
  const hasImportPermission = canCreateTasks() && canUpdateTasks();
  const { data: appInfo } = useGithubAppInfo();
  useGithubLinkError();
  const [repositoriesOpen, setRepositoriesOpen] = React.useState(true);
  // Undefined until toggled: open while the project has no repository.
  const [connectOpen, setConnectOpen] = React.useState<boolean>();
  const { data: repositories = [], isLoading } =
    useListGithubIntegrations(projectId);
  const { data: workspace } = useActiveWorkspace();
  const { data: project } = useGetProject({
    id: projectId,
    workspaceId: workspace?.id ?? "",
  });
  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(
    workspace?.id ?? "",
  );
  const assigneeOptions = React.useMemo(
    () =>
      (workspaceUsers?.members ?? []).map((member) => ({
        id: member.userId,
        name: member.user?.name ?? "",
        image: member.user?.image ?? null,
      })),
    [workspaceUsers?.members],
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[0, 1].map((index) => (
          <div
            key={index}
            className="space-y-4 rounded-xl border border-border bg-card p-4"
          >
            <div className="h-4 w-40 animate-pulse rounded bg-muted" />
            <div className="h-4 w-full animate-pulse rounded bg-muted" />
            <div className="h-10 w-full animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {appInfo && !appInfo.accountConnected && (
        <GithubAccountLink linkingAvailable={appInfo.accountLinkingAvailable} />
      )}
      {repositories.length > 0 && (
        <GithubSettingsSection
          title={t("settings:githubIntegration.repositoriesTitle")}
          hint={t("settings:githubIntegration.repositoriesHint")}
          count={repositories.length}
          open={repositoriesOpen}
          onOpenChange={setRepositoriesOpen}
        >
          {repositories.map((integration) => (
            <GithubRepositoryCard
              key={integration.id}
              projectId={projectId}
              projectSlug={project?.slug ?? "slug"}
              integration={integration}
              assigneeOptions={assigneeOptions}
              hasImportPermission={hasImportPermission}
              defaultOpen={repositories.length === 1}
            />
          ))}
        </GithubSettingsSection>
      )}
      {repositories.length > 0 && <Separator />}
      <GithubSettingsSection
        title={
          repositories.length > 0
            ? t("settings:githubIntegration.addRepositoryTitle")
            : t("settings:githubIntegration.connectionStatus")
        }
        hint={
          repositories.length > 0
            ? t("settings:githubIntegration.addRepositoryHint")
            : t("settings:githubIntegration.notConnectedHint")
        }
        open={connectOpen ?? repositories.length === 0}
        onOpenChange={setConnectOpen}
      >
        <GithubConnectForm
          projectId={projectId}
          accountConnected={Boolean(appInfo?.accountConnected)}
          connectedRepositories={repositories.map(
            (repository) =>
              `${repository.repositoryOwner}/${repository.repositoryName}`,
          )}
          onCancel={() => setConnectOpen(false)}
        />
      </GithubSettingsSection>
    </div>
  );
}
