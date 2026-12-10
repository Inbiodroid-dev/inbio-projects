import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import {
  AlertTriangle,
  CheckCircle,
  ExternalLink,
  GitBranch,
  Link,
  RefreshCw,
  XCircle,
} from "lucide-react";
import React from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod/v4";
import { RepositoryBrowserModal } from "@/components/project/repository-browser-modal";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import type { VerifyGithubInstallationResponse } from "@/fetchers/github-integration/verify-github-installation";
import {
  useCreateGithubIntegration,
  useVerifyGithubInstallation,
} from "@/hooks/mutations/github-integration/use-create-github-integration";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";

type GithubIntegrationFormValues = {
  repositoryOwner: string;
  repositoryName: string;
};

/**
 * Connects another repository, or reconnects a connected one to verify it
 * again; the API decides which by the repository's identity.
 */
export function GithubConnectForm({
  projectId,
  accountConnected,
  connectedRepositories,
  onCancel,
}: {
  projectId: string;
  accountConnected: boolean;
  /** Called after the form is cleared with Cancel. */
  onCancel?: () => void;
  /** owner/name of the repositories already connected to the project. */
  connectedRepositories: string[];
}) {
  const { t } = useTranslation();
  const githubIntegrationSchema = React.useMemo(
    () =>
      z.object({
        repositoryOwner: z
          .string()
          .min(1, t("settings:githubIntegration.validation.ownerRequired"))
          .regex(
            /^[a-zA-Z0-9-]+$/,
            t("settings:githubIntegration.validation.ownerInvalid"),
          ),
        repositoryName: z
          .string()
          .min(1, t("settings:githubIntegration.validation.nameRequired"))
          .regex(
            /^[a-zA-Z0-9._-]+$/,
            t("settings:githubIntegration.validation.nameInvalid"),
          ),
      }),
    [t],
  );

  const { mutateAsync: createIntegration, isPending: isCreating } =
    useCreateGithubIntegration();
  const { mutateAsync: verifyInstallation, isPending: isVerifying } =
    useVerifyGithubInstallation();
  const [verificationResult, setVerificationResult] =
    React.useState<VerifyGithubInstallationResponse | null>(null);
  const [showRepositoryBrowser, setShowRepositoryBrowser] =
    React.useState(false);

  const form = useForm<GithubIntegrationFormValues>({
    resolver: standardSchemaResolver(githubIntegrationSchema),
    defaultValues: { repositoryOwner: "", repositoryName: "" },
  });

  const repositoryOwner = form.watch("repositoryOwner");
  const repositoryName = form.watch("repositoryName");

  const handleVerifyInstallation = React.useCallback(
    async (data: GithubIntegrationFormValues, showToast = true) => {
      try {
        const result = await verifyInstallation({ ...data, projectId });
        setVerificationResult(result);

        if (showToast) {
          if (result.isInstalled && result.hasRequiredPermissions) {
            toast.success(t("settings:githubIntegration.toast.installedOk"));
          } else if (result.isInstalled) {
            toast.warning(
              t("settings:githubIntegration.toast.installedMissingPerms"),
            );
          } else if (result.repositoryExists) {
            toast.warning(
              t("settings:githubIntegration.toast.needsInstallOnRepo"),
            );
          } else {
            toast.error(t("settings:githubIntegration.toast.repoNotFound"));
          }
        }
      } catch (error) {
        if (showToast) {
          toast.error(
            error instanceof Error
              ? error.message
              : t("settings:githubIntegration.toast.verifyError"),
          );
        }
        setVerificationResult(null);
      }
    },
    [verifyInstallation, projectId, t],
  );

  React.useEffect(() => {
    if (
      accountConnected &&
      repositoryOwner &&
      repositoryName &&
      form.formState.isValid
    ) {
      handleVerifyInstallation({ repositoryOwner, repositoryName }, false);
    }
  }, [
    accountConnected,
    repositoryOwner,
    repositoryName,
    form.formState.isValid,
    handleVerifyInstallation,
  ]);

  const handleRepositorySelect = (repository: {
    owner: string;
    name: string;
  }) => {
    form.setValue("repositoryOwner", repository.owner, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
    form.setValue("repositoryName", repository.name, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
    setShowRepositoryBrowser(false);

    setVerificationResult(null);
  };

  const onSubmit = async (data: GithubIntegrationFormValues) => {
    try {
      const verification = await verifyInstallation({ ...data, projectId });

      if (!verification.isInstalled) {
        toast.error(t("settings:githubIntegration.toast.installAppFirst"));
        return;
      }

      if (!verification.hasRequiredPermissions) {
        toast.error(
          t("settings:githubIntegration.toast.missingPermsDetail", {
            list: verification.missingPermissions?.join(", ") || "issues",
          }),
        );
        return;
      }

      await createIntegration({
        projectId,
        data,
      });
      form.reset({ repositoryOwner: "", repositoryName: "" });
      setVerificationResult(null);
      toast.success(t("settings:githubIntegration.toast.updated"));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:githubIntegration.toast.updateError"),
      );
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-dashed border-border p-4">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={form.control}
            name="repositoryOwner"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <FormLabel className="text-sm font-medium">
                      {t("settings:githubIntegration.ownerLabel")}
                    </FormLabel>
                    <p className="text-xs text-muted-foreground">
                      {t("settings:githubIntegration.ownerHint")}
                    </p>
                  </div>
                  <FormControl>
                    <Input
                      className="w-64"
                      placeholder={t(
                        "settings:githubIntegration.ownerPlaceholder",
                      )}
                      {...field}
                      disabled={isCreating}
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <Separator />

          <FormField
            control={form.control}
            name="repositoryName"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <FormLabel className="text-sm font-medium">
                      {t("settings:githubIntegration.repoNameLabel")}
                    </FormLabel>
                    <p className="text-xs text-muted-foreground">
                      {t("settings:githubIntegration.repoNameHint")}
                    </p>
                  </div>
                  <FormControl>
                    <Input
                      className="w-64"
                      placeholder={t(
                        "settings:githubIntegration.repoNamePlaceholder",
                      )}
                      {...field}
                      disabled={isCreating}
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <Separator />

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-medium">
                {t("settings:githubIntegration.actionsTitle")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("settings:githubIntegration.actionsHint")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowRepositoryBrowser(true)}
                disabled={!accountConnected}
                className="gap-2"
              >
                <GitBranch className="size-3" />
                {t("settings:githubIntegration.browse")}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleVerifyInstallation(form.getValues())}
                disabled={
                  !accountConnected || isVerifying || !form.formState.isValid
                }
                className="gap-2"
              >
                <RefreshCw
                  className={cn("size-3", isVerifying && "animate-spin")}
                />
                {t("settings:githubIntegration.verify")}
              </Button>

              {(repositoryOwner || repositoryName || verificationResult) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isCreating}
                  onClick={() => {
                    form.reset({ repositoryOwner: "", repositoryName: "" });
                    setVerificationResult(null);
                    onCancel?.();
                  }}
                >
                  {t("common:actions.cancel")}
                </Button>
              )}
              <Button
                type="submit"
                size="sm"
                disabled={
                  !accountConnected ||
                  isCreating ||
                  !form.formState.isValid ||
                  (verificationResult
                    ? !verificationResult.isInstalled ||
                      !verificationResult.hasRequiredPermissions
                    : false)
                }
                className="gap-2"
              >
                <Link className="size-3" />
                {t("settings:githubIntegration.connect")}
              </Button>
            </div>
          </div>
        </form>
      </Form>

      {verificationResult && (
        <>
          <Separator />
          <div className="space-y-2">
            <div
              className={cn(
                "flex items-start gap-3 p-3 border rounded-md text-sm",
                verificationResult.isInstalled &&
                  verificationResult.hasRequiredPermissions
                  ? "border-success/25 bg-success/10"
                  : verificationResult.isInstalled
                    ? "border-warning/25 bg-warning/10"
                    : verificationResult.repositoryExists
                      ? "border-warning/25 bg-warning/10"
                      : "border-destructive/25 bg-destructive/10",
              )}
            >
              {verificationResult.isInstalled &&
              verificationResult.hasRequiredPermissions ? (
                <CheckCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-success-foreground" />
              ) : verificationResult.isInstalled ||
                verificationResult.repositoryExists ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-warning-foreground" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-destructive-foreground" />
              )}
              <div className="flex-1">
                <p className="font-medium">{verificationResult.message}</p>

                {verificationResult.isInstalled &&
                  !verificationResult.hasRequiredPermissions &&
                  verificationResult.missingPermissions && (
                    <div className="mt-2">
                      <p className="text-xs mb-2">
                        {t(
                          "settings:githubIntegration.missingPermissionsLabel",
                        )}{" "}
                        <strong>
                          {verificationResult.missingPermissions.join(", ")}
                        </strong>
                      </p>
                      <div className="flex gap-2">
                        {verificationResult.settingsUrl && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              window.open(
                                verificationResult.settingsUrl,
                                "_blank",
                              )
                            }
                            className="gap-2"
                          >
                            <ExternalLink className="w-3 h-3" />
                            {t("settings:githubIntegration.updatePermissions")}
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                {!verificationResult.isInstalled &&
                  verificationResult.repositoryExists && (
                    <div className="mt-2">
                      {verificationResult.installationUrl && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            window.open(
                              verificationResult.installationUrl,
                              "_blank",
                            )
                          }
                          className="gap-2"
                        >
                          <ExternalLink className="w-3 h-3" />
                          {t("settings:githubIntegration.installGithubApp")}
                        </Button>
                      )}
                    </div>
                  )}
              </div>
            </div>
          </div>
        </>
      )}

      <RepositoryBrowserModal
        projectId={projectId}
        open={showRepositoryBrowser}
        onOpenChange={setShowRepositoryBrowser}
        onSelectRepository={handleRepositorySelect}
        connectedRepositories={connectedRepositories}
        selectedRepository={
          repositoryOwner && repositoryName
            ? `${repositoryOwner}/${repositoryName}`
            : undefined
        }
      />
    </div>
  );
}
