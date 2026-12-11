import { Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getInitials } from "@/lib/get-initials";
import type Task from "@/types/task";
import TaskCollaboratorsPopover from "./task-collaborators-popover";

const MAX_AVATARS = 3;

type TaskCollaboratorsButtonProps = {
  task: Task;
  workspaceId: string;
};

export default function TaskCollaboratorsButton({
  task,
  workspaceId,
}: TaskCollaboratorsButtonProps) {
  const { t } = useTranslation();
  const collaborators = task.collaborators ?? [];

  return (
    <TaskCollaboratorsPopover task={task} workspaceId={workspaceId}>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 justify-start gap-1.5 px-1.5"
      >
        {collaborators.length > 0 ? (
          <>
            <div className="flex -space-x-1.5">
              {collaborators.slice(0, MAX_AVATARS).map((collaborator) => (
                <Avatar
                  key={collaborator.id}
                  className="h-[16px] w-[16px] ring-1 ring-background"
                >
                  <AvatarImage
                    src={collaborator.image ?? ""}
                    alt={collaborator.name}
                  />
                  <AvatarFallback className="h-[16px] w-[16px] flex-shrink-0 border border-border/30 font-medium text-[9px]">
                    {getInitials(collaborator.name)}
                  </AvatarFallback>
                </Avatar>
              ))}
            </div>
            <span className="font-semibold text-xs">
              {t("tasks:properties.collaboratorsCount", {
                count: collaborators.length,
              })}
            </span>
          </>
        ) : (
          <>
            <Users className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-semibold text-muted-foreground text-xs">
              {t("tasks:properties.collaborators")}
            </span>
          </>
        )}
      </Button>
    </TaskCollaboratorsPopover>
  );
}
