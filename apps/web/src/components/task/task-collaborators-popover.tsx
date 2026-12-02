import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAddTaskCollaborators } from "@/hooks/mutations/task/use-add-task-collaborators";
import { useRemoveTaskCollaborator } from "@/hooks/mutations/task/use-remove-task-collaborator";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { getInitials } from "@/lib/get-initials";
import { toast } from "@/lib/toast";
import type Task from "@/types/task";

type TaskCollaboratorsPopoverProps = {
  task: Task;
  workspaceId: string;
  children: React.ReactNode;
};

export default function TaskCollaboratorsPopover({
  task,
  workspaceId,
  children,
}: TaskCollaboratorsPopoverProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { mutateAsync: addCollaborators, isPending: isAdding } =
    useAddTaskCollaborators();
  const { mutateAsync: removeCollaborator, isPending: isRemoving } =
    useRemoveTaskCollaborator();
  const { data: projectMembers } = useGetProjectMembers({
    workspaceId,
    projectId: task.projectId,
  });
  const { canAssignTasks } = useWorkspacePermission();

  const collaboratorIds = useMemo(
    () => new Set((task.collaborators ?? []).map(({ id }) => id)),
    [task.collaborators],
  );
  // The assignee is never offered: one person cannot hold both roles.
  const options = useMemo(
    () => (projectMembers ?? []).filter((member) => member.id !== task.userId),
    [projectMembers, task.userId],
  );

  if (!canAssignTasks()) return <>{children}</>;

  const toggle = async (userId: string) => {
    try {
      if (collaboratorIds.has(userId)) {
        await removeCollaborator({ task, userId });
      } else {
        await addCollaborators({ task, userIds: [userId] });
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:popover.collaborators.updateError"),
      );
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-56 p-0" align="start">
        <div className="max-h-80 space-y-1 overflow-y-auto p-1">
          {options.length === 0 ? (
            <p className="px-2 py-1.5 text-muted-foreground text-sm">
              {t("tasks:popover.collaborators.empty")}
            </p>
          ) : (
            options.map((member) => (
              <Button
                key={member.id}
                variant="ghost"
                size="sm"
                disabled={isAdding || isRemoving}
                aria-pressed={collaboratorIds.has(member.id)}
                className="h-8 w-full justify-start gap-2 px-2"
                onClick={() => toggle(member.id)}
              >
                <Avatar className="h-6 w-6">
                  <AvatarImage src={member.image ?? ""} alt={member.name} />
                  <AvatarFallback className="border border-border/30 font-medium text-xs">
                    {getInitials(member.name)}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate text-sm">
                  {member.name || member.email}
                </span>
                {collaboratorIds.has(member.id) && (
                  <Check className="ml-auto h-4 w-4 shrink-0" />
                )}
              </Button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
