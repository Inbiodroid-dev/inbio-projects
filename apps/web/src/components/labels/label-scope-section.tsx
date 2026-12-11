import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type LabelScopeSectionProps<T extends { id: string }> = {
  heading: string;
  icon: LucideIcon;
  labels: T[];
  renderLabel: (label: T) => ReactNode;
};

// One group of labels under its heading; nothing at all when it is empty.
export function LabelScopeSection<T extends { id: string }>({
  heading,
  icon: Icon,
  labels,
  renderLabel,
}: LabelScopeSectionProps<T>) {
  if (labels.length === 0) return null;
  return (
    <section
      aria-label={heading}
      className="border-t border-border first:border-t-0 pb-1"
    >
      <div className="mx-1 mt-1 mb-0.5 flex items-center gap-1.5 rounded-md bg-muted/50 px-2 py-1">
        <Icon
          aria-hidden="true"
          className="size-3 shrink-0 text-muted-foreground"
        />
        <p className="min-w-0 flex-1 truncate text-[11px] font-medium text-muted-foreground">
          {heading}
        </p>
        <span className="rounded-full bg-background px-1.5 text-[10px] tabular-nums text-muted-foreground">
          {labels.length}
        </span>
      </div>
      {labels.map((label) => renderLabel(label))}
    </section>
  );
}
