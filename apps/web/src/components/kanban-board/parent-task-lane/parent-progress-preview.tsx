import { useTranslation } from "react-i18next";
import type { SubtaskSegment } from "@/lib/parent-status";
import type { ParentTaskGroup } from "../task-groups";
import { SubtaskStatusBar } from "./subtask-status-bar";

/** What the parent card shows on hover: the breakdown by status. */
export function ParentProgressPreview({
  group,
  segments,
}: {
  group: ParentTaskGroup;
  segments: SubtaskSegment[];
}) {
  const { t } = useTranslation();
  const { completed, total } = group;
  const donePercent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="w-52 space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-base leading-none font-semibold tabular-nums text-foreground">
          {donePercent}%
          <span className="ml-1 text-[11px] font-normal text-muted-foreground">
            {t("tasks:board.taskGroups.preview.done")}
          </span>
        </span>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {t("tasks:board.taskGroups.progressCompact", { completed, total })}
        </span>
      </div>

      <SubtaskStatusBar segments={segments} />

      <ul className="space-y-1">
        {segments.map((segment) => (
          <li
            key={segment.slug}
            className="flex items-center gap-1.5 text-xs text-foreground/90"
          >
            <span
              aria-hidden="true"
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: segment.color }}
            />
            <span className="min-w-0 flex-1 truncate">{segment.name}</span>
            <span className="tabular-nums text-muted-foreground">
              {Math.round(segment.percent)}%
            </span>
            <span className="w-4 text-right font-medium tabular-nums">
              {segment.count}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
