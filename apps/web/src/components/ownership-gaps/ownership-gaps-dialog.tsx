import { useNavigate } from "@tanstack/react-router";
import { Crown, UserRoundX } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { OwnershipGapStat } from "./ownership-gap-stat";
import useAuth from "@/components/providers/auth-provider/hooks/use-auth";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import useGetOwnershipGaps from "@/hooks/queries/project/use-get-ownership-gaps";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import {
  hasSeenOwnershipGaps,
  markOwnershipGapsSeen,
  ownershipGapsSeenKey,
} from "@/lib/ownership-gaps-seen";

// Projects and tasks made before leads and assignees were required can still
// have none. Whoever can assign them is told once, and that is all this does.
export function OwnershipGapsDialog() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: workspace } = useActiveWorkspace();
  const { canAssignTasks, canUpdateProjects } = useWorkspacePermission();
  const canFix = canAssignTasks() || canUpdateProjects();
  const { data: gaps } = useGetOwnershipGaps(workspace?.id, canFix);

  const key = ownershipGapsSeenKey(user?.id, workspace?.id);
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    setSeen(key ? hasSeenOwnershipGaps(key) : true);
  }, [key]);

  const projects = gaps?.projectsWithoutLead.length ?? 0;
  const tasks = gaps?.tasksWithoutAssignee ?? 0;
  const open = Boolean(key) && canFix && !seen && (projects > 0 || tasks > 0);

  const dismiss = () => {
    if (key) markOwnershipGapsSeen(key);
    setSeen(true);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && dismiss()}>
      <DialogContent
        // The shared dialog sits in the upper quarter of the screen; this
        // notice reads better closer to the middle.
        className="max-w-md sm:translate-y-[18vh]"
        showCloseButton={false}
      >
        <DialogHeader className="gap-1.5 pb-4">
          <DialogTitle>{t("workspace:ownershipGaps.title")}</DialogTitle>
          <DialogDescription>
            {t("workspace:ownershipGaps.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 px-6 pb-6 sm:grid-cols-2">
          {projects > 0 && (
            <OwnershipGapStat
              icon={Crown}
              count={projects}
              label={t("workspace:ownershipGaps.projectsLabel", {
                count: projects,
              })}
            />
          )}
          {tasks > 0 && (
            <OwnershipGapStat
              icon={UserRoundX}
              count={tasks}
              label={t("workspace:ownershipGaps.tasksLabel", { count: tasks })}
            />
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={dismiss}>
            {t("workspace:ownershipGaps.dismiss")}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              dismiss();
              if (workspace?.id)
                navigate({
                  to: "/dashboard/workspace/$workspaceId/projects",
                  params: { workspaceId: workspace.id },
                });
            }}
          >
            {t("workspace:ownershipGaps.goToProjects")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
