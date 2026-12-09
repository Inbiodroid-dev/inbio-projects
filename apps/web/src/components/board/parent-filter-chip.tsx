import { X } from "lucide-react";
import { useTranslation } from "react-i18next";

/** Shows that the board is narrowed to one parent task's subtasks. */
export function ParentFilterChip({
  label,
  onClear,
}: {
  label: string;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="inline-flex h-7 max-w-64 items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 pl-2 text-xs text-sky-700 dark:text-sky-300">
      <span className="shrink-0 font-medium">
        {t("tasks:board.taskGroups.filterSubject")}:
      </span>
      <span className="truncate">{label}</span>
      <button
        type="button"
        aria-label={t("tasks:board.taskGroups.clear")}
        title={t("tasks:board.taskGroups.clear")}
        className="inline-flex h-full w-6 shrink-0 items-center justify-center rounded-r-md hover:bg-sky-500/15"
        onClick={onClear}
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
