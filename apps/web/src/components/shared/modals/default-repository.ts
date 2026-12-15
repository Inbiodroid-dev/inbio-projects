import type { TaskDraft } from "./create-task-batch";

/** An explicit choice, including none, wins over the project's default. */
export function withDefaultRepository(
  draft: TaskDraft,
  fallback: string | null | undefined,
): TaskDraft {
  return draft.integrationId === undefined
    ? { ...draft, integrationId: fallback }
    : draft;
}
