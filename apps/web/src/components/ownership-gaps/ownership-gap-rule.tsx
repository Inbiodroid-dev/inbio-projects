import type { LucideIcon } from "lucide-react";

type OwnershipGapRuleProps = {
  icon: LucideIcon;
  title: string;
  body: string;
};

export function OwnershipGapRule({
  icon: Icon,
  title,
  body,
}: OwnershipGapRuleProps) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/50 p-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
        <Icon aria-hidden="true" className="size-4" />
      </div>
      <div className="min-w-0">
        <p className="font-medium text-sm leading-none">{title}</p>
        <p className="mt-1.5 text-muted-foreground text-xs leading-snug">
          {body}
        </p>
      </div>
    </div>
  );
}
