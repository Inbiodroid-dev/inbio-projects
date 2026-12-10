import React from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { GithubIntegration } from "@/fetchers/github-integration/list-github-integrations";
import {
  branchTemplateError,
  generateBranchName,
  matchBranchRegex,
} from "@/lib/branch-name";

type Props = {
  integration: GithubIntegration;
  projectSlug: string;
  disabled?: boolean;
  onSave: (settings: {
    branchPattern: string;
    customBranchRegex: string | null;
  }) => Promise<void>;
};

/** The branch template people copy and the optional expression that links branches. */
export function GithubBranchSettings({
  integration,
  projectSlug,
  disabled,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const id = React.useId();
  const savedTemplate = integration.branchPattern ?? "{slug}-{number}";
  const savedRegex = integration.customBranchRegex ?? "";
  const [template, setTemplate] = React.useState(savedTemplate);
  const [regex, setRegex] = React.useState(savedRegex);
  React.useEffect(() => setTemplate(savedTemplate), [savedTemplate]);
  React.useEffect(() => setRegex(savedRegex), [savedRegex]);

  const templateError = branchTemplateError(template);
  const example = templateError
    ? ""
    : generateBranchName(template.trim(), projectSlug, 42, "Example title");
  const [sample, setSample] = React.useState("");
  const tested = sample || example;
  const match = regex.trim() ? matchBranchRegex(regex.trim(), tested) : null;
  const changed =
    template.trim() !== savedTemplate || regex.trim() !== savedRegex;

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label htmlFor={`${id}-template`} className="text-sm font-medium">
          {t("settings:githubIntegration.branchTemplateTitle")}
        </label>
        <p className="text-xs text-muted-foreground">
          {t("settings:githubIntegration.branchTemplateHint")}
        </p>
        <Input
          id={`${id}-template`}
          value={template}
          onChange={(event) => setTemplate(event.target.value)}
          aria-invalid={Boolean(templateError)}
          disabled={disabled}
          className="font-mono sm:max-w-96"
        />
        <p
          className={
            templateError
              ? "text-xs text-destructive"
              : "text-xs text-muted-foreground"
          }
        >
          {templateError
            ? t(
                `settings:githubIntegration.branchTemplateError.${templateError}`,
              )
            : t("settings:githubIntegration.branchExample", {
                branch: example,
              })}
        </p>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-regex`} className="text-sm font-medium">
          {t("settings:githubIntegration.branchRegexTitle")}
        </label>
        <p className="text-xs text-muted-foreground">
          {t("settings:githubIntegration.branchRegexHint")}
        </p>
        <Input
          id={`${id}-regex`}
          value={regex}
          onChange={(event) => setRegex(event.target.value)}
          placeholder="^(?:feat|fix|hotfix|chore)/cp-(\d+)"
          aria-invalid={match === "invalid"}
          disabled={disabled}
          className="font-mono sm:max-w-96"
        />
        {regex.trim() && (
          <div className="space-y-1 pt-1">
            <Input
              aria-label={t("settings:githubIntegration.branchRegexSample")}
              value={sample}
              placeholder={example}
              onChange={(event) => setSample(event.target.value)}
              disabled={disabled}
              className="font-mono sm:max-w-96"
            />
            <p
              role="status"
              className={
                match === "invalid"
                  ? "text-xs text-destructive"
                  : "text-xs text-muted-foreground"
              }
            >
              {match === "invalid"
                ? t("settings:githubIntegration.branchRegexInvalid")
                : match === null
                  ? t("settings:githubIntegration.branchRegexNoMatch")
                  : t("settings:githubIntegration.branchRegexMatch", {
                      number: match,
                    })}
            </p>
          </div>
        )}
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={
          disabled || !changed || Boolean(templateError) || match === "invalid"
        }
        onClick={() =>
          void onSave({
            branchPattern: template.trim(),
            customBranchRegex: regex.trim() || null,
          })
        }
      >
        {t("settings:githubIntegration.saveBranchSettings")}
      </Button>
    </div>
  );
}
