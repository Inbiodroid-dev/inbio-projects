import type { GitHubConfig } from "../config";

/**
 * Whether a pull request into `base` may move its task. No target branch means
 * every base counts, and so does a link recorded before bases were stored.
 */
export function targetsConfiguredBranch(
  config: Pick<GitHubConfig, "targetBranch">,
  base: unknown,
) {
  const target = config.targetBranch?.trim();
  if (!target || typeof base !== "string") return true;
  return base === target;
}
