import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import CreateTaskModal from "@/components/shared/modals/create-task-modal";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { getSubtaskSegments, type StatusColumn } from "@/lib/parent-status";
import type { ParentTaskGroup } from "../task-groups";
import { FadingScroller } from "./fading-scroller";
import { filterParentGroups } from "./filter-parent-groups";
import { ParentTaskCard } from "./parent-task-card";

const SEARCH_THRESHOLD = 4;
const SEARCH_DEBOUNCE_MS = 200;

type ParentTaskLaneProps = {
  groups: ParentTaskGroup[];
  workspaceId: string;
  projectId: string;
  statuses: StatusColumn[];
  selectedParentId: string | null;
  onSelect: (parentId: string | null) => void;
};

export function ParentTaskLane({
  groups,
  workspaceId,
  projectId,
  statuses,
  selectedParentId,
  onSelect,
}: ParentTaskLaneProps) {
  const { t } = useTranslation();
  const { canCreateTasks } = useWorkspacePermission();
  const canCreate = canCreateTasks();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const query = useDebouncedValue(searchInput, SEARCH_DEBOUNCE_MS);
  const visibleGroups = filterParentGroups(groups, query);
  const reduceMotion = useReducedMotion();
  const hidden = reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 };
  // Searching only pays off once the row needs scrolling.
  const showSearch = groups.length >= SEARCH_THRESHOLD || searchInput !== "";

  return (
    <section className="shrink-0 border-b border-border/60 bg-background/80 px-4 py-3 backdrop-blur-sm md:px-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className="truncate text-sm font-medium text-foreground">
            {t("tasks:board.taskGroups.title")}
          </h2>
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
            {visibleGroups.length === groups.length
              ? groups.length
              : `${visibleGroups.length}/${groups.length}`}
          </span>
          {canCreate && (
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent/50"
              title={t("tasks:board.taskGroups.addParentTask")}
              aria-label={t("tasks:board.taskGroups.addParentTask")}
            >
              <Plus className="size-3.5" />
            </button>
          )}
        </div>
        {showSearch && (
          <div className="group/search relative w-full max-w-sm shrink-0 sm:w-96">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-foreground/60 transition-colors duration-200 group-focus-within/search:text-sky-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setSearchInput("");
              }}
              placeholder={t("tasks:board.taskGroups.searchPlaceholder")}
              aria-label={t("tasks:board.taskGroups.searchPlaceholder")}
              className="h-10 w-full rounded-lg border border-foreground/25 bg-muted/60 pr-10 pl-10 text-sm text-foreground shadow-sm outline-none transition-[border-color,box-shadow,background-color] duration-200 ease-out placeholder:text-foreground/55 hover:border-foreground/40 hover:bg-muted focus-visible:border-sky-500 focus-visible:bg-background focus-visible:ring-4 focus-visible:ring-sky-500/25 [&::-webkit-search-cancel-button]:hidden"
            />
            {searchInput !== "" && (
              <button
                type="button"
                aria-label={t("tasks:board.taskGroups.clearSearch")}
                className="absolute top-1/2 right-2 flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                onClick={() => setSearchInput("")}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      <CreateTaskModal
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        projectId={projectId}
        isParentTask
      />
      {groups.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {t("tasks:board.taskGroups.empty")}
        </p>
      ) : visibleGroups.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {t("tasks:board.taskGroups.noResults", { query })}
        </p>
      ) : (
        <FadingScroller
          watch={visibleGroups.length}
          className="mt-2 flex items-stretch gap-2 overflow-x-auto pb-1"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {visibleGroups.map((group) => (
              <motion.div
                key={group.parent.id}
                layout={reduceMotion ? false : "position"}
                initial={hidden}
                animate={
                  reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }
                }
                exit={hidden}
                transition={{
                  type: "spring",
                  duration: 0.35,
                  bounce: 0.1,
                  layout: { type: "spring", duration: 0.3, bounce: 0.05 },
                }}
                className="flex shrink-0"
              >
                <ParentTaskCard
                  group={group}
                  workspaceId={workspaceId}
                  segments={getSubtaskSegments(
                    group.parent.subtaskCounts,
                    statuses,
                  )}
                  selected={selectedParentId === group.parent.id}
                  onSelect={onSelect}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </FadingScroller>
      )}
    </section>
  );
}
