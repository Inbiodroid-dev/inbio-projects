import type { ReactNode } from "react";

type LabelScopeSectionProps<T extends { id: string }> = {
  heading: string;
  labels: T[];
  renderLabel: (label: T) => ReactNode;
};

// One group of labels under its heading; nothing at all when it is empty.
export function LabelScopeSection<T extends { id: string }>({
  heading,
  labels,
  renderLabel,
}: LabelScopeSectionProps<T>) {
  if (labels.length === 0) return null;
  return (
    <section aria-label={heading}>
      <p className="px-2 pt-1.5 pb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {heading}
      </p>
      {labels.map((label) => renderLabel(label))}
    </section>
  );
}
