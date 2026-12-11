import { type ComponentType, useState } from "react";
import { useTranslation } from "react-i18next";
import { CreatedTasksPager } from "./created-tasks-pager";
import type { CreateTaskModalProps } from "./create-task-modal";
import type { CreatedTask } from "./create-task-types";

type CreateSubtasksStepProps = {
  tasks: CreatedTask[];
  projectId: string | undefined;
  Modal: ComponentType<CreateTaskModalProps>;
  onFinish: () => void;
};

// Offers subtasks for tasks that were just created, one task per page.
export function CreateSubtasksStep({
  tasks,
  projectId,
  Modal,
  onFinish,
}: CreateSubtasksStepProps) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState(0);
  const [withSubtasks, setWithSubtasks] = useState<ReadonlySet<string>>(
    new Set(),
  );
  // Bumped after each batch so the form starts empty for more subtasks.
  const [round, setRound] = useState(0);
  const task = tasks[current];

  const handleCreated = () => {
    const next = new Set(withSubtasks).add(task.id);
    setWithSubtasks(next);
    setRound((value) => value + 1);
    const following = tasks.findIndex(
      (candidate, index) => index > current && !next.has(candidate.id),
    );
    if (following !== -1) setCurrent(following);
  };

  return (
    <Modal
      key={`${task.id}:${round}`}
      open
      projectId={projectId}
      parent={task}
      onClose={onFinish}
      onCreated={handleCreated}
      cancelLabel={
        withSubtasks.size > 0
          ? t("common:modals.createTask.subtasksComplete")
          : t("common:modals.createProject.labelsStepSkip")
      }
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
