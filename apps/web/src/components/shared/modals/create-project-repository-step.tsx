import { Check, GitBranch, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { GithubIcon } from "@/components/icons/github-icon";
import { GithubAccountLink } from "@/components/project/github-integration/github-account-link";
import { RepositoryBrowserModal } from "@/components/project/repository-browser-modal";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import useGithubAppInfo from "@/hooks/queries/github-integration/use-github-app-info";
import useListGithubIntegrations from "@/hooks/queries/github-integration/use-list-github-integrations";
import {
  repositoryFullName,
  useRepositorySelection,
} from "./use-repository-selection";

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
  const { selected, select, remove, connect, isVerifying, isConnecting } =
    useRepositorySelection(projectId);
  const [browsing, setBrowsing] = useState(false);

  const connected = repositories.map((repository) =>
    repositoryFullName({
      owner: repository.repositoryOwner,
      name: repository.repositoryName,
    }),
  );
  // A repository stays selected until the list reports it as connected.
  const pending = selected.filter(
    (repository) => !connected.includes(repositoryFullName(repository)),
  );
  const names = [...connected, ...pending.map(repositoryFullName)];
  const needsAccount = Boolean(appInfo && !appInfo.accountConnected);
  const busy = isVerifying || isConnecting;

  const proceed = async () => {
    if (await connect()) onDone();
  };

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
          <ul className="divide-y divide-border rounded-xl border border-border">
            {connected.map((name) => (
              <li key={name} className="flex items-center gap-2 px-3 py-2">
                <GithubIcon aria-hidden="true" className="size-4 shrink-0" />
                <span className="flex-1 truncate text-sm">{name}</span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Check aria-hidden="true" className="size-3" />
                  {t("common:modals.createProject.repositoryStepConnected")}
                </span>
              </li>
            ))}
            {pending.map((repository) => {
              const name = repositoryFullName(repository);
              return (
                <li key={name} className="flex items-center gap-2 px-3 py-2">
                  <GithubIcon aria-hidden="true" className="size-4 shrink-0" />
                  <span className="flex-1 truncate text-sm">{name}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={isConnecting}
                    aria-label={t(
                      "common:modals.createProject.repositoryStepRemove",
                      { name },
                    )}
                    onClick={() => remove(repository)}
                  >
                    <X aria-hidden="true" className="size-3.5" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {needsAccount && appInfo ? (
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
          names.length === 0 && (
            <Button
              type="button"
              variant="outline"
              className="h-20 w-full gap-2 border-dashed"
              loading={isVerifying}
              disabled={!appInfo}
              onClick={() => setBrowsing(true)}
            >
              <GitBranch aria-hidden="true" className="size-4" />
              {t("common:modals.createProject.repositoryStepBrowse")}
            </Button>
          )
        )}
      </div>

      <DialogFooter>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isConnecting}
          onClick={onDone}
        >
          {t("common:modals.createProject.repositoryStepSkip")}
        </Button>
        {names.length > 0 && (
          <>
            {!needsAccount && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={isVerifying}
                disabled={isConnecting}
                onClick={() => setBrowsing(true)}
              >
                {t("common:modals.createProject.repositoryStepBrowseOther")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              loading={isConnecting}
              disabled={busy}
              onClick={() => void proceed()}
            >
              {t("common:modals.createProject.repositoryStepContinue")}
            </Button>
          </>
        )}
      </DialogFooter>

      <RepositoryBrowserModal
        projectId={projectId}
        open={browsing}
        onOpenChange={setBrowsing}
        onSelectRepository={(repository) => void select(repository)}
        connectedRepositories={names}
      />
    </>
  );
}

export default CreateProjectRepositoryStep;
