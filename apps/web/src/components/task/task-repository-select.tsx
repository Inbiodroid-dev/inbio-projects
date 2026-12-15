import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { GithubIntegration } from "@/fetchers/github-integration/list-github-integrations";
import useExternalLinks from "@/hooks/queries/external-link/use-external-links";
import { useUpdateTaskRepository } from "@/hooks/mutations/task/use-update-task-repository";
import { toast } from "@/lib/toast";
import RepositoryChoice, { NO_REPOSITORY } from "./repository-choice";
import TaskRepositoryDetachDialog from "./task-repository-detach-dialog";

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
  const nameOf = (id: string) => {
    const repository = repositories.find((item) => item.id === id);
    return repository
      ? `${repository.repositoryOwner}/${repository.repositoryName}`
      : undefined;
  };
  const current = value && ids.has(value) ? value : NO_REPOSITORY;

  const change = async (next: string) => {
    try {
      await mutateAsync({
        taskId,
        projectId,
        integrationId: next === NO_REPOSITORY ? null : next,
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
        target: next === NO_REPOSITORY ? undefined : nameOf(next),
      });
      return;
    }
    void change(next);
  };

  return (
    <>
      <RepositoryChoice
        value={value}
        repositories={repositories}
        disabled={disabled || isPending}
        label={t("tasks:properties.repository")}
        onChange={(next) => requestChange(next ?? NO_REPOSITORY)}
      />
      <TaskRepositoryDetachDialog
        open={confirmation !== null}
        issueNumbers={issueNumbers}
        repository={
          closingIntegration ? nameOf(closingIntegration.id) : undefined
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
