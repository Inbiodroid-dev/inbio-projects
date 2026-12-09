import { useTranslation } from "react-i18next";
import type { SubtaskSegment } from "@/lib/parent-status";

/** Finished work first, then the later stages, so it reads as progress. */
function inProgressOrder(segments: SubtaskSegment[]) {
  const started = segments.filter((segment) => !segment.isInitial);
  return [
    ...started.filter((segment) => segment.isFinal),
    ...started.filter((segment) => !segment.isFinal).reverse(),
  ];
}

/**
 * An empty rail that fills from the left: done, then review, then in progress.
 * Subtasks that have not started leave the rail empty, and unfinished stages
 * are softer, so a parent with work under way never looks complete.
 */
export function SubtaskStatusBar({ segments }: { segments: SubtaskSegment[] }) {
  const { t } = useTranslation();
  const label = segments
    .map((segment) =>
      t("tasks:board.taskGroups.segment", {
        status: segment.name,
        count: segment.count,
        percent: Math.round(segment.percent),
      }),
    )
    .join(", ");

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="flex h-1.5 w-full gap-px overflow-hidden rounded-full bg-muted"
    >
      {inProgressOrder(segments).map((segment) => (
        <span
          key={segment.slug}
          className="block h-full min-w-0.5"
          style={{
            width: `${segment.percent}%`,
            backgroundColor: segment.color,
            opacity: segment.isFinal ? 1 : 0.5,
          }}
        />
      ))}
    </span>
  );
}
