import React from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { GithubIntegration } from "@/fetchers/github-integration/list-github-integrations";
import {
  branchTemplateError,
  generateBranchName,
  matchBranchRegex,
} from "@/lib/branch-name";
import {
  type BranchRecognition,
  type BranchTemplateParts,
  buildBranchTemplate,
  buildRecognitionRegex,
  isValidPrefix,
  parseBranchTemplate,
  parseRecognition,
  templateRegex,
} from "@/lib/branch-template";
import { GithubBranchAdvancedFields } from "./github-branch-advanced-fields";
import { GithubBranchRecognition } from "./github-branch-recognition";
import { GithubBranchTemplateBuilder } from "./github-branch-template-builder";

type Props = {
  integration: GithubIntegration;
  projectSlug: string;
  disabled?: boolean;
  onSave: (settings: {
    branchPattern: string;
    customBranchRegex: string | null;
  }) => Promise<void>;
};

const DEFAULT_PARTS: BranchTemplateParts = {
  prefix: "",
  slug: true,
  title: false,
  separator: "-",
};
const NO_RECOGNITION: BranchRecognition = { prefixes: [], anyPrefix: false };

/**
 * How branches are named and which ones link to tasks: built from blocks and
 * checkboxes, with the raw template and expression one click away for setups
 * the blocks cannot express.
 */
export function GithubBranchSettings({
  integration,
  projectSlug,
  disabled,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const savedTemplate = integration.branchPattern ?? "{slug}-{number}";
  const savedRegex = integration.customBranchRegex ?? "";

  const saved = React.useMemo(() => {
    const parts = parseBranchTemplate(savedTemplate);
    const recognition = parts
      ? parseRecognition(savedRegex, parts, projectSlug)
      : null;
    return { parts, recognition };
  }, [savedTemplate, savedRegex, projectSlug]);

  const [parts, setParts] = React.useState(saved.parts ?? DEFAULT_PARTS);
  const [recognition, setRecognition] = React.useState(
    saved.recognition ?? NO_RECOGNITION,
  );
  const [advanced, setAdvanced] = React.useState(
    !saved.parts || !saved.recognition,
  );
  const [template, setTemplate] = React.useState(savedTemplate);
  const [regex, setRegex] = React.useState(savedRegex);

  React.useEffect(() => {
    setParts(saved.parts ?? DEFAULT_PARTS);
    setRecognition(saved.recognition ?? NO_RECOGNITION);
    setAdvanced(!saved.parts || !saved.recognition);
    setTemplate(savedTemplate);
    setRegex(savedRegex);
  }, [saved, savedTemplate, savedRegex]);

  const built = {
    template: buildBranchTemplate(parts),
    regex: buildRecognitionRegex(parts, projectSlug, recognition) ?? "",
  };
  const current = advanced
    ? { template: template.trim(), regex: regex.trim() }
    : built;

  const templateError = branchTemplateError(current.template);
  const invalid =
    Boolean(templateError) ||
    (!advanced && !isValidPrefix(parts.prefix)) ||
    (current.regex !== "" && matchBranchRegex(current.regex, "") === "invalid");
  const example = templateError
    ? ""
    : generateBranchName(current.template, projectSlug, 42, "Example title");
  const changed =
    current.template !== savedTemplate || current.regex !== savedRegex;

  const advancedParts = parseBranchTemplate(template);
  const advancedRecognition = advancedParts
    ? parseRecognition(regex, advancedParts, projectSlug)
    : null;
  const canUseBuilder = Boolean(advancedParts && advancedRecognition);

  const openAdvanced = () => {
    setTemplate(built.template);
    setRegex(built.regex);
    setAdvanced(true);
  };
  const openBuilder = () => {
    if (!advancedParts || !advancedRecognition) return;
    setParts(advancedParts);
    setRecognition(advancedRecognition);
    setAdvanced(false);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-0.5">
        <p className="text-sm font-medium">
          {t("settings:githubIntegration.branchTemplateTitle")}
        </p>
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

      {advanced ? (
        <GithubBranchAdvancedFields
          template={template}
          regex={regex}
          example={example}
          disabled={disabled}
          onTemplateChange={setTemplate}
          onRegexChange={setRegex}
        />
      ) : (
        <>
          <GithubBranchTemplateBuilder
            parts={parts}
            disabled={disabled}
            onChange={setParts}
          />
          <Separator />
          <GithubBranchRecognition
            parts={parts}
            recognition={recognition}
            sampleBody={generateBranchName(
              buildBranchTemplate({ ...parts, prefix: "" }),
              projectSlug,
              42,
              "Example title",
            )}
            linkingRegex={
              built.regex || templateRegex(built.template, projectSlug)
            }
            disabled={disabled}
            onChange={setRecognition}
          />
        </>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || !changed || invalid}
          onClick={() =>
            void onSave({
              branchPattern: current.template,
              customBranchRegex: current.regex || null,
            })
          }
        >
          {t("settings:githubIntegration.saveBranchSettings")}
        </Button>
        {advanced ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled || !canUseBuilder}
            onClick={openBuilder}
          >
            {t("settings:githubIntegration.branchBuilder.advancedHide")}
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={openAdvanced}
          >
            {t("settings:githubIntegration.branchBuilder.advancedShow")}
          </Button>
        )}
      </div>
      {advanced && !canUseBuilder && (
        <p className="text-xs text-muted-foreground">
          {t("settings:githubIntegration.branchBuilder.advancedOnly")}
        </p>
      )}
    </div>
  );
}
