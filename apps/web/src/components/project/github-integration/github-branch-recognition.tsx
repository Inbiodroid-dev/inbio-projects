import { Check, X } from "lucide-react";
import React from "react";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import { matchBranchRegex } from "@/lib/branch-name";
import {
  type BranchRecognition,
  type BranchTemplateParts,
  RECOGNIZED_PREFIXES,
} from "@/lib/branch-template";

type Props = {
  parts: BranchTemplateParts;
  recognition: BranchRecognition;
  /** The branch name after its prefix, e.g. sgf-42-example-title. */
  sampleBody: string;
  /** The expression that will link branches once saved. */
  linkingRegex: string;
  disabled?: boolean;
  onChange: (recognition: BranchRecognition) => void;
};

/** Other prefixes whose branches still link, ticked rather than written. */
export function GithubBranchRecognition({
  parts,
  recognition,
  sampleBody,
  linkingRegex,
  disabled,
  onChange,
}: Props) {
  const { t } = useTranslation();
  const id = React.useId();
  const choices = RECOGNIZED_PREFIXES.filter(
    (prefix) => prefix !== parts.prefix,
  );
  const anyPrefixAllowed = parts.slug;
  const examples = [
    ...new Set([
      parts.prefix + sampleBody,
      ...choices.slice(0, 2).map((prefix) => prefix + sampleBody),
      `axel/${sampleBody}`,
    ]),
  ];

  const toggle = (prefix: string, checked: boolean) =>
    onChange({
      ...recognition,
      prefixes: checked
        ? [...recognition.prefixes, prefix]
        : recognition.prefixes.filter((value) => value !== prefix),
    });

  return (
    <div className="space-y-2">
      <div className="space-y-0.5">
        <p className="text-sm font-medium">
          {t("settings:githubIntegration.branchBuilder.recognizeTitle")}
        </p>
        <p className="text-xs text-muted-foreground">
          {t("settings:githubIntegration.branchBuilder.recognizeHint")}
        </p>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {choices.map((prefix) => (
          <label
            key={prefix}
            htmlFor={`${id}-${prefix}`}
            className="flex items-center gap-2 font-mono text-sm"
          >
            <Checkbox
              id={`${id}-${prefix}`}
              checked={
                recognition.anyPrefix || recognition.prefixes.includes(prefix)
              }
              disabled={disabled || recognition.anyPrefix}
              onCheckedChange={(checked) => toggle(prefix, Boolean(checked))}
            />
            {prefix}
          </label>
        ))}
        <label
          htmlFor={`${id}-any`}
          className="flex items-center gap-2 text-sm"
        >
          <Checkbox
            id={`${id}-any`}
            checked={anyPrefixAllowed && recognition.anyPrefix}
            disabled={disabled || !anyPrefixAllowed}
            onCheckedChange={(checked) =>
              onChange({ ...recognition, anyPrefix: Boolean(checked) })
            }
          />
          {t("settings:githubIntegration.branchBuilder.anyPrefix")}
        </label>
      </div>
      {!anyPrefixAllowed && (
        <p className="text-xs text-muted-foreground">
          {t("settings:githubIntegration.branchBuilder.anyPrefixNeedsSlug")}
        </p>
      )}

      <div className="space-y-1 pt-1">
        <p className="text-xs font-medium text-muted-foreground">
          {t("settings:githubIntegration.branchBuilder.examplesLabel")}
        </p>
        <ul className="space-y-0.5">
          {examples.map((branch) => {
            const linked =
              typeof matchBranchRegex(linkingRegex, branch) === "number";
            return (
              <li
                key={branch}
                className="flex items-center gap-2 font-mono text-xs"
              >
                {linked ? (
                  <Check className="size-3.5 text-emerald-600" aria-hidden />
                ) : (
                  <X className="size-3.5 text-muted-foreground" aria-hidden />
                )}
                <span className={linked ? "" : "text-muted-foreground"}>
                  {branch}
                </span>
                <span className="sr-only">
                  {linked
                    ? t("settings:githubIntegration.branchBuilder.exampleLinks")
                    : t(
                        "settings:githubIntegration.branchBuilder.exampleIgnored",
                      )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
