import type { SubtaskSegment } from "@/lib/parent-status";

/** One colored dot and count per status; the full name is in the tooltip. */
export function SubtaskStatusDots({
  segments,
}: {
  segments: SubtaskSegment[];
}) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
      {segments.map((segment) => (
        <span
          key={segment.slug}
          className="flex items-center gap-1 tabular-nums"
          title={`${segment.name}: ${segment.count}`}
        >
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full"
            style={{ backgroundColor: segment.color }}
          />
          <span>
            <span className="sr-only">{segment.name} </span>
            {segment.count}
          </span>
        </span>
      ))}
    </span>
  );
}
