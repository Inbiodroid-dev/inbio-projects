import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  useCreateGithubIntegration,
  useVerifyGithubInstallation,
} from "@/hooks/mutations/github-integration/use-create-github-integration";
import { toast } from "@/lib/toast";

export type SelectedRepository = { owner: string; name: string };

export const repositoryFullName = ({ owner, name }: SelectedRepository) =>
  `${owner}/${name}`;

/** Repositories picked for a new project, connected only when confirmed. */
export function useRepositorySelection(projectId: string) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<SelectedRepository[]>([]);
  const { mutateAsync: verify, isPending: isVerifying } =
    useVerifyGithubInstallation();
  const { mutateAsync: create } = useCreateGithubIntegration();
  const connectingRef = useRef(false);
  const [isConnecting, setIsConnecting] = useState(false);

  const showError = (error: unknown, fallback: string) =>
    toast.error(error instanceof Error ? error.message : t(fallback));

  // Checked on picking, so a missing permission shows before continuing.
  const select = async (repository: SelectedRepository) => {
    try {
      const result = await verify({
        projectId,
        repositoryOwner: repository.owner,
        repositoryName: repository.name,
      });
      if (!result.isInstalled) {
        toast.error(t("settings:githubIntegration.toast.installAppFirst"));
        return;
      }
      if (!result.hasRequiredPermissions) {
        toast.error(
          t("settings:githubIntegration.toast.missingPermsDetail", {
            list: result.missingPermissions?.join(", ") || "issues",
          }),
        );
        return;
      }
      setSelected((current) => [
        ...current.filter(
          (item) => repositoryFullName(item) !== repositoryFullName(repository),
        ),
        repository,
      ]);
    } catch (error) {
      showError(error, "settings:githubIntegration.toast.verifyError");
    }
  };

  const remove = (repository: SelectedRepository) =>
    setSelected((current) => current.filter((item) => item !== repository));

  /** False when one failed; it and the ones after it stay selected. */
  const connect = async () => {
    if (connectingRef.current) return false;
    connectingRef.current = true;
    setIsConnecting(true);
    try {
      for (const repository of selected) {
        await create({
          projectId,
          data: {
            repositoryOwner: repository.owner,
            repositoryName: repository.name,
          },
        });
        remove(repository);
      }
      return true;
    } catch (error) {
      showError(error, "settings:githubIntegration.toast.updateError");
      return false;
    } finally {
      connectingRef.current = false;
      setIsConnecting(false);
    }
  };

  return { selected, select, remove, connect, isVerifying, isConnecting };
}
