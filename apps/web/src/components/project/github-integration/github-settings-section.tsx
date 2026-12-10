import { ChevronDown } from "lucide-react";
import type React from "react";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/cn";

type Props = {
  title: string;
  hint: string;
  count?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
};

/** A titled part of the GitHub settings that can be folded away. */
export function GithubSettingsSection({
  title,
  hint,
  count,
  open,
  onOpenChange,
  children,
}: Props) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <section className="space-y-3">
        <CollapsibleTrigger className="flex w-full items-start justify-between gap-3 rounded-md text-left focus-visible:outline-2 focus-visible:outline-ring">
          <span className="space-y-0.5">
            <span className="flex items-center gap-2 text-sm font-semibold">
              {title}
              {count !== undefined && (
                <span className="rounded-full bg-muted px-1.5 text-xs font-medium text-muted-foreground">
                  {count}
                </span>
              )}
            </span>
            <span className="block text-xs text-muted-foreground">{hint}</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform",
              open && "rotate-180",
            )}
          />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <div className="space-y-3">{children}</div>
        </CollapsiblePanel>
      </section>
    </Collapsible>
  );
}
