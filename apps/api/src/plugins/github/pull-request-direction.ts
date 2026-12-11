/**
 * Which way pull requests drive work for one repository. Incoming lets pull
 * request events move tasks, the behaviour every repository had before this
 * setting existed; outgoing lets moving a task into review open or ready its
 * pull request on GitHub.
 */
export const pullRequestDirections = [
  "both",
  "incoming",
  "outgoing",
  "off",
] as const;
export type PullRequestDirection = (typeof pullRequestDirections)[number];

export function readPullRequestDirection(
  config: unknown,
): PullRequestDirection {
  let value: unknown = config;
  if (typeof config === "string") {
    try {
      value = JSON.parse(config);
    } catch {
      return "incoming";
    }
  }
  const direction = (value as { pullRequestDirection?: unknown } | null)
    ?.pullRequestDirection;
  return pullRequestDirections.includes(direction as PullRequestDirection)
    ? (direction as PullRequestDirection)
    : "incoming";
}

/** Pull request events may move Kaneo tasks. */
export function readsPullRequests(config: unknown) {
  const direction = readPullRequestDirection(config);
  return direction === "both" || direction === "incoming";
}

/** Moving a task into review may open or ready its pull request. */
export function writesPullRequests(config: unknown) {
  const direction = readPullRequestDirection(config);
  return direction === "both" || direction === "outgoing";
}
