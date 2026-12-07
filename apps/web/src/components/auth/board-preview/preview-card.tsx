import { cn } from "@/lib/cn";

type PreviewCardProps = {
  priorityClassName: string;
  className?: string;
};

export function PreviewCard({
  priorityClassName,
  className,
}: PreviewCardProps) {
  return (
    <div
      className={cn(
        "flex h-16 flex-col justify-between rounded-md border border-border bg-card p-2 shadow-xs",
        className,
      )}
    >
      <div className="space-y-1.5">
        <div className="h-1.5 w-full rounded-full bg-foreground/15" />
        <div className="h-1.5 w-2/3 rounded-full bg-foreground/15" />
      </div>
      <div className="flex items-center justify-between">
        <span className={cn("h-1.5 w-6 rounded-full", priorityClassName)} />
        <span className="size-3.5 rounded-full bg-primary/20" />
      </div>
    </div>
  );
}
