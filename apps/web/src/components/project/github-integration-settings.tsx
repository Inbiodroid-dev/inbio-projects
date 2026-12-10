import { useQuery } from "@tanstack/react-query";
import React from "react";
import { useTranslation } from "react-i18next";
import { GithubIcon } from "@/components/icons/github-icon";
import { Button } from "@/components/ui/button";
import getGitHubAppInfo from "@/fetchers/github-integration/get-app-info";
import useListGithubIntegrations from "@/hooks/queries/github-integration/use-list-github-integrations";
import useGetProject from "@/hooks/queries/project/use-get-project";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { authClient } from "@/lib/auth-client";
import { toast } from "@/lib/toast";
import { GithubConnectForm } from "./github-integration/github-connect-form";
import { GithubRepositoryCard } from "./github-integration/github-repository-card";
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
  const { data: session } = authClient.useSession();
  const { data: appInfo } = useQuery({
    queryKey: ["github-app-info", session?.user.id],
    queryFn: getGitHubAppInfo,
    enabled: Boolean(session?.user.id),
  });
  useGithubLinkError();
  const [isLinkingAccount, setIsLinkingAccount] = React.useState(false);
  const linkAccount = async () => {
    setIsLinkingAccount(true);
    try {
      const result = await authClient.linkSocial({
        provider: "github",
        callbackURL: window.location.href,
        // Without it a failed link lands on the auth server's error page.
        errorCallbackURL: window.location.href,
      });
      if (result.error) throw new Error(result.error.message);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:githubIntegration.toast.updateError"),
      );
    } finally {
      setIsLinkingAccount(false);
    }
  };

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
    <div className="space-y-4">
      {appInfo && !appInfo.accountConnected && (
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          <p className="text-sm">
            {t("settings:githubIntegration.accountVerificationHint")}
          </p>
          {appInfo.accountLinkingAvailable ? (
            <Button
              type="button"
              variant="outline"
              loading={isLinkingAccount}
              onClick={linkAccount}
            >
              <GithubIcon aria-hidden="true" />
              {t("settings:githubIntegration.connect")} GitHub
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("settings:githubIntegration.enableGithubSignInHint")}
            </p>
          )}
        </div>
      )}
      {repositories.length > 0 && (
        <div className="space-y-0.5">
          <p className="text-sm font-medium">
            {t("settings:githubIntegration.repositoriesTitle")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("settings:githubIntegration.repositoriesHint")}
          </p>
        </div>
      )}
      {repositories.map((integration) => (
        <GithubRepositoryCard
          key={integration.id}
          projectId={projectId}
          projectSlug={project?.slug ?? "slug"}
          integration={integration}
          assigneeOptions={assigneeOptions}
          hasImportPermission={hasImportPermission}
        />
      ))}
      <GithubConnectForm
        projectId={projectId}
        accountConnected={Boolean(appInfo?.accountConnected)}
        connectedRepositories={repositories.map(
          (repository) =>
            `${repository.repositoryOwner}/${repository.repositoryName}`,
        )}
      />
    </div>
  );
}
