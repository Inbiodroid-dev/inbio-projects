import { Lock } from "lucide-react";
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
import useExternalLinks from "@/hooks/queries/external-link/use-external-links";
import { useUpdateTaskRepository } from "@/hooks/mutations/task/use-update-task-repository";
import { toast } from "@/lib/toast";

const NONE = "none";

type Props = {
  taskId: string;
  projectId: string;
  value: string | null;
  repositories: GithubIntegration[];
  disabled?: boolean;
};

/** Which connected GitHub repository receives the task's issue. */
export default function TaskRepositorySelect({
  taskId,
  projectId,
  value,
  repositories,
  disabled,
}: Props) {
  const { t } = useTranslation();
  const { data: links = [] } = useExternalLinks(taskId);
  const { mutateAsync, isPending } = useUpdateTaskRepository();
  const ids = new Set(repositories.map((repository) => repository.id));
  // An issue number only means something in its own repository.
  const hasIssue = links.some(
    (link) =>
      link.resourceType === "issue" &&
      link.integrationId !== null &&
      ids.has(link.integrationId),
  );
  const items = [
    { value: NONE, label: t("tasks:properties.repositoryNone") },
    ...repositories.map((repository) => ({
      value: repository.id,
      label: `${repository.repositoryOwner}/${repository.repositoryName}`,
    })),
  ];
  const current = value && ids.has(value) ? value : NONE;

  return (
    <Select
      items={items}
      value={current}
      disabled={disabled || hasIssue || isPending}
      onValueChange={async (next) => {
        if (typeof next !== "string" || next === current) return;
        try {
          await mutateAsync({
            taskId,
            projectId,
            integrationId: next === NONE ? null : next,
          });
          toast.success(t("tasks:properties.repositoryChanged"));
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : t("tasks:properties.repositoryChangeError"),
          );
        }
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={t("tasks:properties.repository")}
        title={hasIssue ? t("tasks:properties.repositoryLocked") : undefined}
      >
        <GithubIcon aria-hidden="true" className="size-3.5" />
        <SelectValue>
          {items.find((item) => item.value === current)?.label}
        </SelectValue>
        {hasIssue && (
          <Lock
            aria-label={t("tasks:properties.repositoryLocked")}
            className="size-3 text-muted-foreground"
          />
        )}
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
