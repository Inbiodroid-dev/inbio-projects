import { useTranslation } from "react-i18next";
import type { SubtaskSegment } from "@/lib/parent-status";

/**
 * An empty rail that fills with color as subtasks move on. Subtasks that have
 * not started leave the rail empty, so a parent with no progress never looks
 * complete.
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
      {segments
        .filter((segment) => !segment.isInitial)
        .map((segment) => (
          <span
            key={segment.slug}
            className="block h-full min-w-0.5"
            style={{
              width: `${segment.percent}%`,
              backgroundColor: segment.color,
            }}
          />
        ))}
    </span>
  );
}
