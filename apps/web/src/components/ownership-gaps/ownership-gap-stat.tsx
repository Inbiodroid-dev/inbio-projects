import type { LucideIcon } from "lucide-react";

type OwnershipGapStatProps = {
  icon: LucideIcon;
  count: number;
  label: string;
};

export function OwnershipGapStat({
  icon: Icon,
  count,
  label,
}: OwnershipGapStatProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/50 p-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
        <Icon aria-hidden="true" className="size-4" />
      </div>
      <div className="min-w-0">
        <p className="font-semibold text-xl leading-none tabular-nums">
          {count}
        </p>
        <p className="mt-1 text-muted-foreground text-xs leading-snug">
          {label}
        </p>
      </div>
    </div>
  );
}
