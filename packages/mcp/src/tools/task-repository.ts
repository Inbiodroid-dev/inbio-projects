import { z } from "zod";

/** The connected GitHub repository that receives a new task's issue. */
export const taskRepositorySchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .nullable()
  .optional()
  .describe(
    "The integration ID (see list_project_repositories) of the connected GitHub repository that receives this task's issue; null keeps the task out of GitHub, so it gets no issue, branch links or pull requests. When omitted, a subtask uses its parent's repository, and otherwise a project with exactly one GitHub repository uses that one; with several, no issue is created until a repository is chosen.",
  );
