import { type ComponentType, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import useBulkCreateSubtasks from "@/hooks/mutations/task/use-bulk-create-subtasks";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import useListGithubIntegrations from "@/hooks/queries/github-integration/use-list-github-integrations";
import { toast } from "@/lib/toast";
import type { CreateTaskModalProps } from "./create-task-modal";
import { CreatedTasksPager } from "./created-tasks-pager";
import { defaultRepository } from "./default-repository";
import type { TaskDraft } from "./create-task-batch";
import type { CreatedTask } from "./create-task-types";
import { getInitialTaskColumn } from "./initial-task-column";
import {
  filledDrafts,
  SubtaskSubmitError,
  submitSubtaskDrafts,
} from "./submit-subtask-drafts";

type CreateSubtasksStepProps = {
  tasks: CreatedTask[];
  Modal: ComponentType<CreateTaskModalProps>;
  onFinish: () => void;
};

// Offers subtasks for tasks that were just created, one task per page. What is
// written stays with each task while moving between pages, and nothing is
// created until the single final button.
export function CreateSubtasksStep({
  tasks,
  Modal,
  onFinish,
}: CreateSubtasksStepProps) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState(0);
  const draftsByTask = useRef(new Map<string, TaskDraft[]>());
  const idempotencyKeys = useRef(
    new Map<string, { signature: string; key: string }>(),
  );
  const [withSubtasks, setWithSubtasks] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { mutateAsync: createSubtasks } = useBulkCreateSubtasks();
  const { refetch: refetchColumns } = useGetColumns(tasks[0].projectId);
  const task = tasks[current];
  const { data: repositories } = useListGithubIntegrations(tasks[0].projectId);

  const refreshMarks = () =>
    setWithSubtasks((previous) => {
      const next = new Set(
        tasks
          .filter(
            (candidate) =>
              filledDrafts(draftsByTask.current.get(candidate.id)).length > 0,
          )
          .map((candidate) => candidate.id),
      );
      const same =
        next.size === previous.size &&
        [...next].every((id) => previous.has(id));
      return same ? previous : next;
    });

  const handleDraftsChange = (drafts: TaskDraft[]) => {
    draftsByTask.current.set(task.id, drafts);
    setError(null);
    refreshMarks();
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const workflow = await refetchColumns();
      if (workflow.isError || !workflow.data)
        throw new Error(t("common:modals.createTask.statusLoadError"));
      const created = await submitSubtaskDrafts({
        projectId: task.projectId,
        status: getInitialTaskColumn(workflow.data)?.slug ?? "planned",
        defaultIntegrationId: defaultRepository(repositories, true),
        tasks,
        draftsByTask: draftsByTask.current,
        createSubtasks,
        idempotencyKeys: idempotencyKeys.current,
        // Finished tasks must not be created again if a later one fails.
        onTaskDone: (done) => {
          draftsByTask.current.delete(done.id);
        },
      });
      toast.success(t("common:subtaskBatch.created", { count: created }));
      onFinish();
    } catch (failure) {
      if (failure instanceof SubtaskSubmitError) {
        setCurrent(
          tasks.findIndex((candidate) => candidate.id === failure.task.id),
        );
        setError(
          `${failure.task.number != null ? `#${failure.task.number} · ` : ""}${failure.task.title}: ${failure.message}`,
        );
      } else {
        setError(failure instanceof Error ? failure.message : String(failure));
      }
      refreshMarks();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      key={task.id}
      open
      projectId={task.projectId}
      parent={task}
      onClose={onFinish}
      cancelLabel={t("common:modals.createProject.labelsStepSkip")}
      deferred={{
        initialDrafts: draftsByTask.current.get(task.id),
        onDraftsChange: handleDraftsChange,
        submitLabel: t("common:modals.createTask.subtasksCreate"),
        canSubmit: withSubtasks.size > 0,
        submitting,
        error,
        onSubmit: () => void handleSubmit(),
      }}
      topSlot={
        <CreatedTasksPager
          tasks={tasks}
          current={current}
          withSubtasks={withSubtasks}
          onSelect={setCurrent}
        />
      }
    />
  );
}
