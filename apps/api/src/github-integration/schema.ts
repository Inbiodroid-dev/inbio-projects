import { z } from "../openapi";
import { issueDirections } from "../plugins/github/issue-direction";
import { pullRequestDirections } from "../plugins/github/pull-request-direction";

/** Number of capture groups in a pattern; matching an alternation with "" always succeeds. */
function captureGroups(pattern: string) {
  try {
    return new RegExp(`${pattern}|`).exec("")!.length - 1;
  } catch {
    return -1;
  }
}

const repositoryRef = {
  repositoryOwner: z.string().min(1).max(100),
  repositoryName: z.string().min(1).max(100),
};

export const verifyGitHubBody = z.object({
  projectId: z.string().min(1),
  ...repositoryRef,
});

export const createGitHubBody = z.object(repositoryRef);

export const updateGitHubBody = z.object({
  isActive: z.boolean().optional(),
  commentTaskLinkOnGitHubIssue: z.boolean().optional(),
  defaultAssigneeId: z.string().min(1).max(128).nullable().optional().openapi({
    description:
      "Workspace member who owns tasks created from GitHub issues. null clears it, falling back to the project lead.",
  }),
  issueDirection: z.enum(issueDirections).optional().openapi({
    description:
      "Which way issues sync: both, incoming (GitHub to Kaneo only), outgoing (Kaneo to GitHub only) or off. Pushes always reach Kaneo; pull requests follow pullRequestDirection.",
  }),
  pullRequestDirection: z.enum(pullRequestDirections).optional().openapi({
    description:
      "Which way pull requests drive tasks: both, incoming (pull request events move tasks), outgoing (moving a task into review opens or readies its pull request) or off. Pull requests are linked to tasks in every mode.",
  }),
  targetBranch: z
    .string()
    .trim()
    .max(255)
    .regex(/^[^\s~^:?*[\\]+$/, "Use a valid branch name")
    .nullable()
    .optional()
    .openapi({
      description:
        "Base branch whose pull requests move tasks, such as develop. null clears it, so a pull request into any branch counts.",
    }),
  branchPattern: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(
      /^[A-Za-z0-9._/{}-]+$/,
      "Use letters, digits, . _ / - and placeholders",
    )
    .refine(
      (pattern) => pattern.split("{number}").length === 2,
      "The branch template must contain {number} exactly once",
    )
    .optional()
    .openapi({
      description:
        "Template for branch names copied from a task, also used to link branches and pull requests. Placeholders: {slug}, {number} (required) and {title}, e.g. feat/{slug}-{number}-{title}.",
    }),
  customBranchRegex: z
    .string()
    .min(1)
    .max(200)
    .refine(
      (pattern) => captureGroups(pattern) >= 1,
      "The regular expression must compile and capture the task number in its first group",
    )
    .nullable()
    .optional()
    .openapi({
      description:
        "Case-insensitive regular expression whose first group captures the task number, e.g. ^(?:feat|fix)/cp-(\\d+). When set it replaces the template for linking branches. null clears it.",
    }),
});

export const repositoryPageQuery = z.object({
  installationPage: z
    .string()
    .regex(/^[1-9][0-9]{0,5}$/)
    .default("1")
    .transform(Number),
  repositoryPage: z
    .string()
    .regex(/^[1-9][0-9]{0,5}$/)
    .default("1")
    .transform(Number),
});

export const importGitHubBody = z.object({
  projectId: z.string().min(1).max(128),
  runId: z.string().min(1).max(128).optional(),
  integrationId: z.string().min(1).max(128).optional().openapi({
    description:
      "The repository to import from. Required when the project has several GitHub repositories connected.",
  }),
});
