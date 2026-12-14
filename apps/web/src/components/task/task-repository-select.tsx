import { useState } from "react";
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
import TaskRepositoryDetachDialog from "./task-repository-detach-dialog";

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
  const [confirmation, setConfirmation] = useState<{
    next: string;
    target?: string;
  } | null>(null);
  const ids = new Set(repositories.map((repository) => repository.id));
  // An issue number only means something in its own repository.
  const issueLinks = links.filter(
    (link) =>
      link.resourceType === "issue" &&
      link.integrationId !== null &&
      ids.has(link.integrationId),
  );
  const issueNumbers = issueLinks.map((link) => link.externalId);
  const closingIntegration = issueLinks[0]?.integrationId
    ? repositories.find(
        (repository) => repository.id === issueLinks[0]?.integrationId,
      )
    : undefined;
  const items = [
    { value: NONE, label: t("tasks:properties.repositoryNone") },
    ...repositories.map((repository) => ({
      value: repository.id,
      label: `${repository.repositoryOwner}/${repository.repositoryName}`,
    })),
  ];
  const current = value && ids.has(value) ? value : NONE;

  const change = async (next: string) => {
    try {
      await mutateAsync({
        taskId,
        projectId,
        integrationId: next === NONE ? null : next,
      });
      toast.success(t("tasks:properties.repositoryChanged"));
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:properties.repositoryChangeError"),
      );
      return false;
    }
  };

  const requestChange = (next: string) => {
    if (next === current) return;
    if (issueNumbers.length) {
      setConfirmation({
        next,
        target:
          next === NONE
            ? undefined
            : items.find((item) => item.value === next)?.label,
      });
      return;
    }
    void change(next);
  };

  return (
    <>
      <Select
        items={items}
        value={current}
        disabled={disabled || isPending}
        onValueChange={(next) => {
          if (typeof next === "string") requestChange(next);
        }}
      >
        <SelectTrigger size="sm" aria-label={t("tasks:properties.repository")}>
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
      <TaskRepositoryDetachDialog
        open={confirmation !== null}
        issueNumbers={issueNumbers}
        repository={
          closingIntegration
            ? `${closingIntegration.repositoryOwner}/${closingIntegration.repositoryName}`
            : undefined
        }
        target={confirmation?.target}
        pending={isPending}
        onConfirm={() => {
          if (!confirmation) return;
          void change(confirmation.next).then((changed) => {
            if (changed) setConfirmation(null);
          });
        }}
        onClose={() => {
          if (!isPending) setConfirmation(null);
        }}
      />
    </>
  );
}
