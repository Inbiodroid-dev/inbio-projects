import { CornerDownRight } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type Task from "@/types/task";

export function TaskParentContext({
  task,
  workspaceId,
}: {
  task: Task;
  workspaceId: string;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  if (!task.parentTask) return null;

  return (
    <button
      type="button"
      className="mb-1 flex min-w-0 max-w-full items-center gap-1 text-left text-[10px] text-muted-foreground transition-colors hover:text-foreground"
      title={t("tasks:board.parentTask.open", { title: task.parentTask.title })}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        navigate({
          to: "/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId",
          params: {
            workspaceId,
            projectId: task.parentTask.projectId,
            taskId: task.parentTask.id,
          },
        });
      }}
    >
      <CornerDownRight className="size-3 shrink-0" aria-hidden="true" />
      <span className="truncate">
        {task.parentTask.number !== null ? `#${task.parentTask.number} ` : ""}
        {task.parentTask.title}
      </span>
    </button>
  );
}
