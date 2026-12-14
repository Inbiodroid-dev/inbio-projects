import { useTranslation } from "react-i18next";
import { GithubIcon } from "@/components/icons/github-icon";
import { GithubAccountLink } from "@/components/project/github-integration/github-account-link";
import { GithubConnectForm } from "@/components/project/github-integration/github-connect-form";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import useGithubAppInfo from "@/hooks/queries/github-integration/use-github-app-info";
import useListGithubIntegrations from "@/hooks/queries/github-integration/use-list-github-integrations";

type CreateProjectRepositoryStepProps = {
  projectId: string;
  onDone: () => void;
};

// Connecting before the first tasks exist lets them get GitHub issues.
function CreateProjectRepositoryStep({
  projectId,
  onDone,
}: CreateProjectRepositoryStepProps) {
  const { t } = useTranslation();
  const { data: appInfo } = useGithubAppInfo();
  const { data: repositories = [] } = useListGithubIntegrations(projectId);
  const names = repositories.map(
    (repository) =>
      `${repository.repositoryOwner}/${repository.repositoryName}`,
  );

  return (
    <>
      <DialogHeader className="px-3 pt-4 pb-1 gap-1.5">
        <DialogTitle>
          {t("common:modals.createProject.repositoryStepTitle")}
        </DialogTitle>
        <DialogDescription>
          {t("common:modals.createProject.repositoryStepDescription")}
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[60vh] space-y-3 overflow-y-auto px-3 pb-2">
        {names.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {names.map((name) => (
              <li
                key={name}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs"
              >
                <GithubIcon aria-hidden="true" className="size-3 shrink-0" />
                <span className="truncate">{name}</span>
              </li>
            ))}
          </ul>
        )}
        {appInfo && !appInfo.accountConnected ? (
          <>
            <GithubAccountLink
              linkingAvailable={appInfo.accountLinkingAvailable}
              returnPath={`/dashboard/settings/projects/${projectId}/integrations`}
            />
            <p className="text-xs text-muted-foreground">
              {t("common:modals.createProject.repositoryStepLinkHint")}
            </p>
          </>
        ) : (
          <GithubConnectForm
            projectId={projectId}
            accountConnected={Boolean(appInfo?.accountConnected)}
            connectedRepositories={names}
          />
        )}
      </div>

      <DialogFooter>
        <Button
          type="button"
          size="sm"
          variant={names.length > 0 ? "default" : "outline"}
          onClick={onDone}
        >
          {names.length > 0
            ? t("common:modals.createProject.repositoryStepDone")
            : t("common:modals.createProject.repositoryStepSkip")}
        </Button>
      </DialogFooter>
    </>
  );
}

export default CreateProjectRepositoryStep;
