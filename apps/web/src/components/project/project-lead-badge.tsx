import { Link } from "@tanstack/react-router";
import { Crown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import { getInitials } from "@/lib/get-initials";

type ProjectLeadBadgeProps = {
  workspaceId: string;
  projectId: string;
  leadId: string | null | undefined;
};

export function ProjectLeadBadge({
  workspaceId,
  projectId,
  leadId,
}: ProjectLeadBadgeProps) {
  const { t } = useTranslation();
  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(workspaceId);
  const lead = workspaceUsers?.members?.find(
    (member) => member.userId === leadId,
  )?.user;

  return (
    <Link
      to="/dashboard/settings/projects/$projectId/general"
      params={{ projectId }}
      title={t("tasks:projectLead.open")}
      className="hidden h-7 items-center gap-1.5 rounded-md border border-border/80 bg-background px-2 text-xs transition-colors hover:bg-accent/50 lg:flex"
    >
      <Crown className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="shrink-0 text-muted-foreground">
        {t("tasks:projectLead.label")}:
      </span>
      {lead ? (
        <>
          <Avatar className="size-4">
            <AvatarImage src={lead.image ?? ""} alt={lead.name} />
            <AvatarFallback className="border border-border/30 font-medium text-[9px]">
              {getInitials(lead.name)}
            </AvatarFallback>
          </Avatar>
          <span className="max-w-[140px] truncate font-semibold">
            {lead.name}
          </span>
        </>
      ) : (
        <span className="text-muted-foreground">
          {t("tasks:projectLead.none")}
        </span>
      )}
    </Link>
  );
}
