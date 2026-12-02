import { Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getInitials } from "@/lib/get-initials";

type Collaborator = { id: string; name: string; image: string | null };

type TaskCollaboratorsStackProps = {
  collaborators: Collaborator[] | undefined;
  /** Overlapping avatars for rows, or an icon with the count for tight cards. */
  variant?: "avatars" | "count";
};

const MAX_AVATARS = 3;

// Shows who else is working on a task. Renders nothing when nobody is.
export function TaskCollaboratorsStack({
  collaborators,
  variant = "avatars",
}: TaskCollaboratorsStackProps) {
  const { t } = useTranslation();
  if (!collaborators?.length) return null;

  const names = collaborators
    .map((collaborator) => collaborator.name)
    .join(", ");
  const label = t("tasks:collaborators.listLabel", {
    count: collaborators.length,
    names,
  });

  if (variant === "count") {
    return (
      <span
        className="inline-flex shrink-0 items-center gap-0.5 text-muted-foreground text-xs tabular-nums"
        title={label}
        role="img"
        aria-label={label}
      >
        <Users aria-hidden="true" className="size-3.5" />
        {collaborators.length}
      </span>
    );
  }

  const extra = collaborators.length - MAX_AVATARS;
  return (
    <span
      className="inline-flex shrink-0 items-center"
      title={label}
      role="img"
      aria-label={label}
    >
      <span className="flex -space-x-1.5">
        {collaborators.slice(0, MAX_AVATARS).map((collaborator) => (
          <Avatar
            key={collaborator.id}
            className="h-5 w-5 ring-1 ring-background"
          >
            <AvatarImage src={collaborator.image ?? ""} alt="" />
            <AvatarFallback className="border border-border/30 font-medium text-[9px]">
              {getInitials(collaborator.name)}
            </AvatarFallback>
          </Avatar>
        ))}
      </span>
      {extra > 0 && (
        <span className="ms-1 text-muted-foreground text-xs tabular-nums">
          +{extra}
        </span>
      )}
    </span>
  );
}
