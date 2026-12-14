import type { TaskDraft } from "./create-task-batch";

/**
 * The repository preselected for a new task: none for a task, and for a subtask
 * the project's repository only when it is the only one. Undefined while the
 * repositories are unknown, which leaves a subtask's choice to the server.
 */
export function defaultRepository(
  repositories: { id: string }[] | undefined,
  isSubtask: boolean,
): string | null | undefined {
  if (!isSubtask) return null;
  if (!repositories) return undefined;
  return repositories.length === 1 ? repositories[0].id : null;
}

/** An explicit choice, including none, wins over the default. */
export function withDefaultRepository(
  draft: TaskDraft,
  fallback: string | null | undefined,
): TaskDraft {
  return draft.integrationId === undefined
    ? { ...draft, integrationId: fallback }
    : draft;
}
