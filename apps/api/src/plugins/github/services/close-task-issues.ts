import { type GitHubConfig, hasVerifiedGitHubBinding } from "../config";
import { getVerifiedInstallationOctokit } from "../utils/github-app";

/**
 * Closes the GitHub issues a task leaves behind when it changes repository.
 * GitHub has no API to delete an issue, so closing is the supported action.
 */
export async function closeGitHubIssues(
  configJson: string,
  issueNumbers: string[],
) {
  if (!issueNumbers.length) return;

  const config = JSON.parse(configJson) as GitHubConfig;
  if (!hasVerifiedGitHubBinding(config) || !config.installationId)
    throw new Error("The GitHub integration is not verified");

  const octokit = await getVerifiedInstallationOctokit(config);
  for (const raw of issueNumbers) {
    const issueNumber = Number(raw);
    if (!Number.isSafeInteger(issueNumber) || issueNumber <= 0)
      throw new Error(`Invalid GitHub issue number: ${raw}`);

    try {
      await octokit.rest.issues.update({
        owner: config.repositoryOwner,
        repo: config.repositoryName,
        issue_number: issueNumber,
        state: "closed",
        state_reason: "not_planned",
      });
    } catch (error) {
      // An issue already deleted on GitHub has nothing left to close.
      if ((error as { status?: number }).status === 404) continue;
      throw error;
    }
  }
}
