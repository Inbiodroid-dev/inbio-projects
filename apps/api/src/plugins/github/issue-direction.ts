/**
 * Which way issues sync for one repository. Pushes always reach Kaneo and pull
 * requests follow their own direction; this only governs issues, their
 * comments and their labels.
 */
export const issueDirections = ["both", "incoming", "outgoing", "off"] as const;
export type IssueDirection = (typeof issueDirections)[number];

function readIssueDirection(config: unknown): IssueDirection {
  let value: unknown = config;
  if (typeof config === "string") {
    try {
      value = JSON.parse(config);
    } catch {
      return "both";
    }
  }
  const direction = (value as { issueDirection?: unknown } | null)
    ?.issueDirection;
  return issueDirections.includes(direction as IssueDirection)
    ? (direction as IssueDirection)
    : "both";
}

/** Kaneo may create and update issues in the repository. */
export function writesIssues(config: unknown) {
  const direction = readIssueDirection(config);
  return direction === "both" || direction === "outgoing";
}

/** Issues from the repository may create and update Kaneo tasks. */
export function readsIssues(config: unknown) {
  const direction = readIssueDirection(config);
  return direction === "both" || direction === "incoming";
}

export { readIssueDirection };
