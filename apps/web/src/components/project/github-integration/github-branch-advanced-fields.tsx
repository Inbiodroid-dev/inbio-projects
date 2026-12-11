import React from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { branchTemplateError, matchBranchRegex } from "@/lib/branch-name";

type Props = {
  template: string;
  regex: string;
  example: string;
  disabled?: boolean;
  onTemplateChange: (template: string) => void;
  onRegexChange: (regex: string) => void;
};

/** The template and expression as text, for setups the builder cannot show. */
export function GithubBranchAdvancedFields({
  template,
  regex,
  example,
  disabled,
  onTemplateChange,
  onRegexChange,
}: Props) {
  const { t } = useTranslation();
  const id = React.useId();
  const [sample, setSample] = React.useState("");
  const templateError = branchTemplateError(template);
  const tested = sample || example;
  const match = regex.trim() ? matchBranchRegex(regex.trim(), tested) : null;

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
          onChange={(event) => onTemplateChange(event.target.value)}
          aria-invalid={Boolean(templateError)}
          disabled={disabled}
          className="font-mono sm:max-w-96"
        />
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
          onChange={(event) => onRegexChange(event.target.value)}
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
    </div>
  );
}
