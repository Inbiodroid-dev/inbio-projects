import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getInitials } from "@/lib/get-initials";

export type ProjectLeadOption = {
  id: string;
  name: string;
  image: string | null;
};

type ProjectLeadSelectProps = {
  options: ProjectLeadOption[];
  value: string;
  onChange: (userId: string) => void;
  placeholder: string;
  disabled?: boolean;
  className?: string;
};

function LeadAvatar({ option }: { option: ProjectLeadOption }) {
  return (
    <Avatar className="size-5">
      <AvatarImage src={option.image ?? ""} alt={option.name} />
      <AvatarFallback className="border border-border/30 font-medium text-[9px]">
        {getInitials(option.name)}
      </AvatarFallback>
    </Avatar>
  );
}

// A project always has a lead, so there is deliberately no "none" choice.
export function ProjectLeadSelect({
  options,
  value,
  onChange,
  placeholder,
  disabled,
  className,
}: ProjectLeadSelectProps) {
  const selected = options.find((option) => option.id === value);

  return (
    <Select
      value={value}
      onValueChange={(next) => next && onChange(next)}
      disabled={disabled}
    >
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder}>
          {selected ? (
            <span className="flex items-center gap-2">
              <LeadAvatar option={selected} />
              <span className="truncate">{selected.name}</span>
            </span>
          ) : (
            placeholder
          )}
        </SelectValue>
      </SelectTrigger>
      {/* Open below the trigger at its own width, not over the selected row. */}
      <SelectContent alignItemWithTrigger={false} className="max-h-60">
        {options.map((option) => (
          <SelectItem key={option.id} value={option.id} className="min-h-9">
            <span className="flex min-w-0 items-center gap-2">
              <LeadAvatar option={option} />
              <span className="truncate">{option.name}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
