import React from "react";
import { useTranslation } from "react-i18next";
import { GithubIcon } from "@/components/icons/github-icon";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { toast } from "@/lib/toast";

/** Asks the user to link a GitHub account, which connecting a repository needs. */
export function GithubAccountLink({
  linkingAvailable,
  returnPath,
}: {
  linkingAvailable: boolean;
  /** Where GitHub sends the user back to; the current page when omitted. */
  returnPath?: string;
}) {
  const { t } = useTranslation();
  const [isLinking, setIsLinking] = React.useState(false);

  const linkAccount = async () => {
    setIsLinking(true);
    try {
      const url = returnPath
        ? new URL(returnPath, window.location.origin).toString()
        : window.location.href;
      const result = await authClient.linkSocial({
        provider: "github",
        callbackURL: url,
        // Without it a failed link lands on the auth server's error page.
        errorCallbackURL: url,
      });
      if (result.error) throw new Error(result.error.message);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:githubIntegration.toast.updateError"),
      );
    } finally {
      setIsLinking(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <p className="text-sm">
        {t("settings:githubIntegration.accountVerificationHint")}
      </p>
      {linkingAvailable ? (
        <Button
          type="button"
          variant="outline"
          loading={isLinking}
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
  );
}
