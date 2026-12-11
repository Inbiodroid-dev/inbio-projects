import { Lock } from "lucide-react";
import React from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import {
  type BranchSeparator,
  type BranchTemplateParts,
  isValidPrefix,
  TEMPLATE_PREFIXES,
} from "@/lib/branch-template";

const CUSTOM = "custom";
const NONE = "none";

type Props = {
  parts: BranchTemplateParts;
  disabled?: boolean;
  onChange: (parts: BranchTemplateParts) => void;
};

/** The branch name as blocks: a prefix, then project key, number and title. */
export function GithubBranchTemplateBuilder({
  parts,
  disabled,
  onChange,
}: Props) {
  const { t } = useTranslation();
  const id = React.useId();
  const preset = (TEMPLATE_PREFIXES as readonly string[]).includes(
    parts.prefix,
  );
  const [custom, setCustom] = React.useState(!preset);
  const prefixValue = custom ? CUSTOM : parts.prefix || NONE;
  const prefixLabel = (value: string) =>
    value === NONE
      ? t("settings:githubIntegration.branchBuilder.prefixNone")
      : value === CUSTOM
        ? t("settings:githubIntegration.branchBuilder.prefixCustom")
        : value;
  const prefixItems = [
    ...TEMPLATE_PREFIXES.map((prefix) => prefix || NONE),
    CUSTOM,
  ].map((value) => ({ value, label: prefixLabel(value) }));
  const update = (change: Partial<BranchTemplateParts>) =>
    onChange({ ...parts, ...change });

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <p className="text-sm font-medium" id={`${id}-prefix`}>
          {t("settings:githubIntegration.branchBuilder.prefixLabel")}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            items={prefixItems}
            value={prefixValue}
            disabled={disabled}
            onValueChange={(next) => {
              if (next === CUSTOM) {
                setCustom(true);
                return;
              }
              setCustom(false);
              update({ prefix: next === NONE ? "" : String(next) });
            }}
          >
            <SelectTrigger
              size="sm"
              aria-labelledby={`${id}-prefix`}
              className="w-40"
            >
              <SelectValue>{prefixLabel(prefixValue)}</SelectValue>
            </SelectTrigger>
            <SelectPopup>
              {prefixItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
          {custom && (
            <Input
              aria-label={t(
                "settings:githubIntegration.branchBuilder.prefixCustom",
              )}
              value={parts.prefix}
              placeholder={t(
                "settings:githubIntegration.branchBuilder.prefixCustomPlaceholder",
              )}
              aria-invalid={!isValidPrefix(parts.prefix)}
              onChange={(event) => update({ prefix: event.target.value })}
              disabled={disabled}
              className="w-40 font-mono"
            />
          )}
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-medium">
          {t("settings:githubIntegration.branchBuilder.blocksLabel")}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Toggle
            variant="outline"
            size="sm"
            pressed={parts.slug}
            onPressedChange={(slug) => update({ slug })}
            disabled={disabled}
          >
            {t("settings:githubIntegration.branchBuilder.blockSlug")}
          </Toggle>
          <Toggle
            variant="outline"
            size="sm"
            pressed
            disabled
            title={t(
              "settings:githubIntegration.branchBuilder.blockNumberLocked",
            )}
          >
            <Lock aria-hidden="true" />
            {t("settings:githubIntegration.branchBuilder.blockNumber")}
          </Toggle>
          <Toggle
            variant="outline"
            size="sm"
            pressed={parts.title}
            onPressedChange={(title) => update({ title })}
            disabled={disabled}
          >
            {t("settings:githubIntegration.branchBuilder.blockTitle")}
          </Toggle>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("settings:githubIntegration.branchBuilder.blockNumberLocked")}
        </p>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-medium">
          {t("settings:githubIntegration.branchBuilder.separatorLabel")}
        </p>
        <div className="flex items-center gap-2">
          {(["-", "_"] as BranchSeparator[]).map((separator) => (
            <Toggle
              key={separator}
              variant="outline"
              size="sm"
              pressed={parts.separator === separator}
              onPressedChange={(pressed) => {
                if (pressed) update({ separator });
              }}
              disabled={disabled}
              aria-label={t(
                separator === "-"
                  ? "settings:githubIntegration.branchBuilder.separatorDash"
                  : "settings:githubIntegration.branchBuilder.separatorUnderscore",
              )}
              className="w-10 font-mono"
            >
              {separator}
            </Toggle>
          ))}
        </div>
      </div>
    </div>
  );
}
