import {
  CheckCircle,
  ChevronDown,
  ExternalLink,
  Import,
  RefreshCw,
  Unlink,
  XCircle,
} from "lucide-react";
import React from "react";
import { useTranslation } from "react-i18next";
import { GithubIcon } from "@/components/icons/github-icon";
import { ProjectLeadSelect } from "@/components/project/project-lead-select";
import { SyncRulesSection } from "@/components/project/sync-rules/sync-rules-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import type { GithubIntegration } from "@/fetchers/github-integration/list-github-integrations";
import type { UpdateGithubIntegrationRequest } from "@/fetchers/github-integration/update-github-integration";
import { useDeleteGithubIntegration } from "@/hooks/mutations/github-integration/use-create-github-integration";
import useImportGithubIssues from "@/hooks/mutations/github-integration/use-import-github-issues";
import { useUpdateGithubIntegration } from "@/hooks/mutations/github-integration/use-update-github-integration";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";
import { GithubBranchSettings } from "./github-branch-settings";
import { GithubPullRequestSettings } from "./github-pull-request-settings";
import {
  GithubIssueDirectionSelect,
  type IssueDirection,
} from "./github-issue-direction-select";

type Props = {
  projectId: string;
  projectSlug: string;
  integration: GithubIntegration;
  assigneeOptions: { id: string; name: string; image: string | null }[];
  hasImportPermission: boolean;
  /** Whether its settings start unfolded. */
  defaultOpen?: boolean;
};

/** One connected repository and the settings that apply only to it. */
export function GithubRepositoryCard({
  projectId,
  projectSlug,
  integration,
  assigneeOptions,
  hasImportPermission,
  defaultOpen = false,
}: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = React.useState(defaultOpen);
  const { mutateAsync: update, isPending: isUpdating } =
    useUpdateGithubIntegration();
  const { mutateAsync: remove, isPending: isDeleting } =
    useDeleteGithubIntegration();
  const { mutateAsync: importIssues, isPending: isImporting } =
    useImportGithubIssues();

  const integrationId = integration.id;
  const repository = `${integration.repositoryOwner}/${integration.repositoryName}`;
  const isConnected = Boolean(integration.isActive);
  const direction = (integration.issueDirection ?? "both") as IssueDirection;
  const receivesIssues = direction === "both" || direction === "incoming";
  // The saved binding is verified again by each import request. Resuming must
  // also work after refresh, without a new administrator-only account check.
  const canImport =
    hasImportPermission &&
    isConnected &&
    !integration.requiresVerification &&
    receivesIssues;

  const save = async (
    json: UpdateGithubIntegrationRequest,
    success: string,
  ) => {
    try {
      await update({ projectId, integrationId, json });
      toast.success(success);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:githubIntegration.toast.settingsUpdateError"),
      );
    }
  };

  const handleDelete = async () => {
    try {
      await remove({ projectId, integrationId });
      toast.success(t("settings:githubIntegration.toast.removed"));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:githubIntegration.toast.removeError"),
      );
    }
  };

  const handleImportIssues = async () => {
    if (!canImport) return;
    try {
      const result = await importIssues({
        projectId,
        integrationId,
        ...(integration.importProgress?.pending
          ? { runId: integration.importProgress.runId }
          : {}),
      });
      toast.success(t("settings:githubIntegration.toast.issuesImported"), {
        description: t("settings:githubIntegration.importSummary", result),
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:githubIntegration.toast.importError"),
      );
    }
  };

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <section
        aria-label={repository}
        className="space-y-4 rounded-xl border border-border bg-card p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <GithubIcon className="size-4 shrink-0" />
            <span className="truncate font-medium">{repository}</span>
            <a
              href={`https://github.com/${repository}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("settings:githubIntegration.openRepository")}
              className="text-primary transition-colors hover:text-primary/80"
            >
              <ExternalLink className="size-3" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            {isConnected ? (
              <Badge variant="secondary" className="gap-1">
                <CheckCircle className="size-3" />
                {t("settings:githubIntegration.badgeConnected")}
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1">
                <XCircle className="size-3" />
                {t("settings:githubIntegration.badgeNotConnected")}
              </Badge>
            )}
            <CollapsibleTrigger
              aria-label={
                open
                  ? t("settings:githubIntegration.hideRepositorySettings")
                  : t("settings:githubIntegration.showRepositorySettings")
              }
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "size-4 transition-transform",
                  open && "rotate-180",
                )}
              />
            </CollapsibleTrigger>
          </div>
        </div>

        {integration.requiresVerification && (
          <p
            role="status"
            className="rounded-md border border-border p-3 text-sm"
          >
            {t("settings:githubIntegration.reverifyHint")}
          </p>
        )}

        <CollapsiblePanel>
          <div className="space-y-4">
            {isConnected && (
              <>
                <Separator />
                <div className="space-y-2">
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium">
                      {t("settings:githubIntegration.issueDirectionTitle")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("settings:githubIntegration.issueDirectionHint")}
                    </p>
                  </div>
                  <GithubIssueDirectionSelect
                    value={direction}
                    disabled={isUpdating}
                    onChange={(issueDirection) =>
                      void save(
                        { issueDirection },
                        t(
                          "settings:githubIntegration.toast.issueDirectionSaved",
                        ),
                      )
                    }
                  />
                </div>

                <Separator />
                <GithubPullRequestSettings
                  direction={integration.pullRequestDirection ?? "incoming"}
                  targetBranch={integration.targetBranch ?? null}
                  disabled={isUpdating}
                  onSaveDirection={(pullRequestDirection) =>
                    void save(
                      { pullRequestDirection },
                      t(
                        "settings:githubIntegration.toast.pullRequestDirectionSaved",
                      ),
                    )
                  }
                  onSaveTargetBranch={(targetBranch) =>
                    save(
                      { targetBranch },
                      t("settings:githubIntegration.toast.targetBranchSaved"),
                    )
                  }
                />

                <Separator />
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-medium">
                      {t("settings:githubIntegration.commentTaskLinkTitle")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("settings:githubIntegration.commentTaskLinkHint")}
                    </p>
                  </div>
                  <Switch
                    aria-label={t(
                      "settings:githubIntegration.commentTaskLinkTitle",
                    )}
                    checked={integration.commentTaskLinkOnGitHubIssue !== false}
                    onCheckedChange={(checked) =>
                      void save(
                        { commentTaskLinkOnGitHubIssue: checked },
                        checked
                          ? t(
                              "settings:githubIntegration.toast.commentOnEnabled",
                            )
                          : t(
                              "settings:githubIntegration.toast.commentOnDisabled",
                            ),
                      )
                    }
                    disabled={isUpdating}
                  />
                </div>

                <div className="space-y-2">
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium">
                      {t("settings:githubIntegration.defaultAssigneeTitle")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("settings:githubIntegration.defaultAssigneeHint")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <ProjectLeadSelect
                      options={assigneeOptions}
                      value={integration.defaultAssigneeId ?? ""}
                      onChange={(defaultAssigneeId) =>
                        void save(
                          { defaultAssigneeId },
                          t(
                            "settings:githubIntegration.toast.defaultAssigneeSaved",
                          ),
                        )
                      }
                      placeholder={t(
                        "settings:githubIntegration.defaultAssigneePlaceholder",
                      )}
                      disabled={isUpdating}
                      className="w-full sm:max-w-64"
                    />
                    {integration.defaultAssigneeId && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isUpdating}
                        onClick={() =>
                          void save(
                            { defaultAssigneeId: null },
                            t(
                              "settings:githubIntegration.toast.defaultAssigneeCleared",
                            ),
                          )
                        }
                      >
                        {t("settings:githubIntegration.defaultAssigneeClear")}
                      </Button>
                    )}
                  </div>
                </div>

                <Separator />
                <GithubBranchSettings
                  integration={integration}
                  projectSlug={projectSlug}
                  disabled={isUpdating}
                  onSave={(settings) =>
                    save(
                      settings,
                      t("settings:githubIntegration.toast.branchSaved"),
                    )
                  }
                />
              </>
            )}

            <Separator />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-medium">
                  {t("settings:githubIntegration.importSectionTitle")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("settings:githubIntegration.importSectionHint")}
                </p>
              </div>
              <Button
                onClick={handleImportIssues}
                disabled={isImporting || !canImport}
                className="gap-2"
                size="sm"
                variant="outline"
              >
                {isImporting ? (
                  <RefreshCw className="size-3 animate-spin" />
                ) : (
                  <Import className="size-3" />
                )}
                {isImporting
                  ? t("settings:githubIntegration.importing")
                  : integration.importProgress?.pending
                    ? t("settings:githubIntegration.resumeImport")
                    : t("settings:githubIntegration.importIssues")}
              </Button>
            </div>
            {integration.importProgress?.pending && !isImporting && (
              <p role="status" className="text-xs text-muted-foreground">
                {t("settings:githubIntegration.importPaused")}{" "}
                {t(
                  "settings:githubIntegration.importSummary",
                  integration.importProgress,
                )}
              </p>
            )}
            {!canImport && (
              <p className="text-xs text-muted-foreground">
                {!hasImportPermission
                  ? t("settings:gitlabIntegration.importPermissionHint")
                  : !receivesIssues
                    ? t("settings:githubIntegration.importDirectionHint")
                    : t("settings:githubIntegration.importDisabledHint")}
              </p>
            )}

            {isConnected && (
              <SyncRulesSection
                projectId={projectId}
                provider="github"
                integrationId={integrationId}
              />
            )}

            <Separator />
            <div className="flex justify-end">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleDelete}
                disabled={isDeleting}
                className="gap-2"
              >
                <Unlink className="size-3" />
                {t("settings:githubIntegration.disconnect")}
              </Button>
            </div>
          </div>
        </CollapsiblePanel>
      </section>
    </Collapsible>
  );
}
