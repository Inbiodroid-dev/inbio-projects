import React from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const pullRequestDirections = ["both", "incoming", "outgoing", "off"] as const;
type PullRequestDirection = (typeof pullRequestDirections)[number];

type Props = {
  direction: PullRequestDirection;
  targetBranch: string | null;
  disabled?: boolean;
  onSaveDirection: (direction: PullRequestDirection) => void;
  onSaveTargetBranch: (targetBranch: string | null) => Promise<void>;
};

/** How this repository's pull requests and tasks drive each other. */
export function GithubPullRequestSettings({
  direction,
  targetBranch,
  disabled,
  onSaveDirection,
  onSaveTargetBranch,
}: Props) {
  const { t } = useTranslation();
  const id = React.useId();
  const saved = targetBranch ?? "";
  const [branch, setBranch] = React.useState(saved);
  React.useEffect(() => setBranch(saved), [saved]);

  const label = (value: PullRequestDirection) =>
    t(`settings:githubIntegration.pullRequestDirection.${value}`);
  const items = pullRequestDirections.map((value) => ({
    value,
    label: label(value),
  }));

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="space-y-0.5">
          <p className="text-sm font-medium">
            {t("settings:githubIntegration.pullRequestDirectionTitle")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("settings:githubIntegration.pullRequestDirectionHint")}
          </p>
        </div>
        <Select
          items={items}
          value={direction}
          disabled={disabled}
          onValueChange={(next) => {
            if (pullRequestDirections.includes(next as PullRequestDirection))
              onSaveDirection(next as PullRequestDirection);
          }}
        >
          <SelectTrigger
            size="sm"
            aria-label={t(
              "settings:githubIntegration.pullRequestDirectionTitle",
            )}
            className="w-full sm:max-w-64"
          >
            <SelectValue>{label(direction)}</SelectValue>
          </SelectTrigger>
          <SelectPopup>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </div>

      <form
        className="space-y-1"
        onSubmit={(event) => {
          event.preventDefault();
          void onSaveTargetBranch(branch.trim() || null);
        }}
      >
        <label htmlFor={`${id}-target`} className="text-sm font-medium">
          {t("settings:githubIntegration.targetBranchTitle")}
        </label>
        <p className="text-xs text-muted-foreground">
          {t("settings:githubIntegration.targetBranchHint")}
        </p>
        <div className="flex items-center gap-2">
          <Input
            id={`${id}-target`}
            value={branch}
            placeholder={t(
              "settings:githubIntegration.targetBranchPlaceholder",
            )}
            onChange={(event) => setBranch(event.target.value)}
            disabled={disabled}
            className="font-mono sm:max-w-64"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={disabled || branch.trim() === saved}
          >
            {t("settings:githubIntegration.targetBranchSave")}
          </Button>
        </div>
      </form>
    </div>
  );
}
