import React from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@/lib/toast";
import {
  readGithubLinkError,
  withoutGithubLinkError,
} from "./github-link-error";

/** Shows why linking a GitHub account failed, once, after GitHub sends the user back. */
export function useGithubLinkError() {
  const { t } = useTranslation();
  React.useEffect(() => {
    const error = readGithubLinkError(window.location.search);
    if (!error) return;
    window.history.replaceState(
      window.history.state,
      "",
      withoutGithubLinkError(window.location.href),
    );
    toast.error(
      t(`settings:githubIntegration.linkError.${error.kind}`, {
        code: error.kind === "generic" ? error.code : "",
      }),
    );
  }, [t]);
}
