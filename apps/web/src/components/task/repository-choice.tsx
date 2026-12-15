import { useTranslation } from "react-i18next";
import { GithubIcon } from "@/components/icons/github-icon";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { GithubIntegration } from "@/fetchers/github-integration/list-github-integrations";
import { cn } from "@/lib/cn";

export const NO_REPOSITORY = "none";

type Props = {
  /** The chosen repository ID; null for none. */
  value: string | null;
  repositories: Pick<
    GithubIntegration,
    "id" | "repositoryOwner" | "repositoryName"
  >[];
  onChange: (integrationId: string | null) => void;
  disabled?: boolean;
  label: string;
  className?: string;
};

/** Pick which connected GitHub repository receives a task's issue, or none. */
export default function RepositoryChoice({
  value,
  repositories,
  onChange,
  disabled,
  label,
  className,
}: Props) {
  const { t } = useTranslation();
  const items = [
    { value: NO_REPOSITORY, label: t("tasks:properties.repositoryNone") },
    ...repositories.map((repository) => ({
      value: repository.id,
      label: `${repository.repositoryOwner}/${repository.repositoryName}`,
    })),
  ];
  const current =
    value && repositories.some((repository) => repository.id === value)
      ? value
      : NO_REPOSITORY;
  return (
    <Select
      items={items}
      value={current}
      disabled={disabled}
      onValueChange={(next) => {
        if (typeof next !== "string" || next === current) return;
        onChange(next === NO_REPOSITORY ? null : next);
      }}
    >
      <SelectTrigger size="sm" aria-label={label} className={cn(className)}>
        <GithubIcon aria-hidden="true" className="size-3.5" />
        <SelectValue>
          {items.find((item) => item.value === current)?.label}
        </SelectValue>
      </SelectTrigger>
      <SelectPopup>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}
