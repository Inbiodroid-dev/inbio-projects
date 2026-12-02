import { Check, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/cn";
import { getInitials } from "@/lib/get-initials";

type Option = { id: string; name: string; image: string | null };

type CreateTaskCollaboratorsPickerProps = {
  options: Option[];
  assigneeId: string;
  value: string[];
  onChange: (value: string[]) => void;
  /** Shown when there is nobody to offer; defaults to the generic message. */
  emptyLabel?: string;
};

export function CreateTaskCollaboratorsPicker({
  options,
  assigneeId,
  value,
  onChange,
  emptyLabel,
}: CreateTaskCollaboratorsPickerProps) {
  const { t } = useTranslation();
  // The assignee cannot also be a collaborator.
  const available = options.filter((option) => option.id !== assigneeId);
  const selected = new Set(value);
  const count = available.filter((option) => selected.has(option.id)).length;

  const toggle = (id: string) =>
    onChange(
      selected.has(id) ? value.filter((item) => item !== id) : [...value, id],
    );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 font-medium text-xs transition-colors hover:bg-accent/50",
            count > 0
              ? "bg-accent/30 text-foreground"
              : "text-muted-foreground",
          )}
        >
          <Users className="h-3.5 w-3.5" />
          <span>
            {count > 0
              ? t("tasks:properties.collaboratorsCount", { count })
              : t("tasks:properties.collaborators")}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-48 p-1" align="start">
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {available.length === 0 ? (
            <p className="px-2 py-1.5 text-muted-foreground text-sm">
              {emptyLabel ?? t("tasks:popover.collaborators.empty")}
            </p>
          ) : (
            available.map((member) => (
              <button
                key={member.id}
                type="button"
                aria-pressed={selected.has(member.id)}
                className="flex h-8 w-full items-center gap-2 px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent/50"
                onClick={() => toggle(member.id)}
              >
                <Avatar className="h-6 w-6">
                  <AvatarImage src={member.image ?? ""} alt={member.name} />
                  <AvatarFallback className="border border-border/30 font-medium text-xs">
                    {getInitials(member.name)}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate text-sm">{member.name}</span>
                {selected.has(member.id) && (
                  <Check className="ml-auto h-4 w-4 shrink-0" />
                )}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
