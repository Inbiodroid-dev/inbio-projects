import type { BulkCreateSubtasksRequest } from "@/fetchers/task/bulk-create-subtasks";
import { batchSubtask, type TaskDraft } from "./create-task-batch";
import type { CreatedTask } from "./create-task-types";
import { withDefaultRepository } from "./default-repository";

type CreateSubtasks = (
  request: BulkCreateSubtasksRequest,
) => Promise<{ dryRun: boolean; createdCount?: number }>;

export class SubtaskSubmitError extends Error {
  constructor(
    readonly task: CreatedTask,
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause));
  }
}

// Drafts the user actually filled in: a blank form means "no subtasks".
export function filledDrafts(drafts: TaskDraft[] | undefined): TaskDraft[] {
  return (drafts ?? []).filter((draft) => draft.title.trim());
}

type SubmitOptions = {
  projectId: string;
  status: string;
  // For drafts whose repository was never picked.
  defaultIntegrationId?: string | null;
  tasks: CreatedTask[];
  draftsByTask: ReadonlyMap<string, TaskDraft[]>;
  createSubtasks: CreateSubtasks;
  // Reused while the payload is unchanged, so a retry cannot create twice.
  idempotencyKeys: Map<string, { signature: string; key: string }>;
  onTaskDone: (task: CreatedTask) => void;
};

// Creates the subtasks of every task that has some. Everything is checked with
// a dry run first, so a mistake in one task creates nothing anywhere.
export async function submitSubtaskDrafts({
  projectId,
  status,
  defaultIntegrationId,
  tasks,
  draftsByTask,
  createSubtasks,
  idempotencyKeys,
  onTaskDone,
}: SubmitOptions): Promise<number> {
  const operations = tasks.flatMap((task) => {
    const drafts = filledDrafts(draftsByTask.get(task.id));
    if (drafts.length === 0) return [];
    const allowed = new Set(task.collaborators.map((person) => person.id));
    const body = {
      tasks: drafts.map((draft) =>
        batchSubtask(
          {
            ...withDefaultRepository(draft, defaultIntegrationId),
            userId: task.assigneeId ?? "",
            collaboratorIds: draft.collaboratorIds.filter((id) =>
              allowed.has(id),
            ),
          },
          status,
        ),
      ),
    };
    return [{ task, body }];
  });

  for (const { task, body } of operations) {
    try {
      await createSubtasks({
        projectId,
        taskId: task.id,
        body: { ...body, dryRun: true },
      });
    } catch (error) {
      throw new SubtaskSubmitError(task, error);
    }
  }

  let created = 0;
  for (const { task, body } of operations) {
    const signature = JSON.stringify(body);
    const saved = idempotencyKeys.get(task.id);
    const key =
      saved?.signature === signature ? saved.key : crypto.randomUUID();
    idempotencyKeys.set(task.id, { signature, key });
    try {
      await createSubtasks({
        projectId,
        taskId: task.id,
        body: { ...body, dryRun: false },
        idempotencyKey: key,
      });
    } catch (error) {
      throw new SubtaskSubmitError(task, error);
    }
    created += body.tasks.length;
    idempotencyKeys.delete(task.id);
    onTaskDone(task);
  }
  return created;
}
