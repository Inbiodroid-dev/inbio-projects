import { ListChecks, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import useBulkSelectionStore from "@/store/bulk-selection";
import useBacklogBulkSelectionStore from "@/store/backlog-bulk-selection";

export default function SelectionControls({
  scope = "board",
}: {
  scope?: "board" | "backlog";
}) {
  const { t } = useTranslation();
  const store =
    scope === "backlog" ? useBacklogBulkSelectionStore : useBulkSelectionStore;
  const availableCount = useStore(
    store,
    (state) => state.availableTaskIds.length,
  );
  const selectedCount = useStore(store, (state) => state.selectedTaskIds.size);
  return (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
      <Button
        variant="outline"
        size="sm"
        className="text-xs sm:text-xs"
        disabled={!availableCount}
        onClick={() => store.getState().selectAll()}
      >
        <ListChecks aria-hidden="true" />
        {t("tasks:bulk.selectVisible")}
      </Button>
      {selectedCount > 0 && (
        <Button
          variant="outline"
          size="sm"
          className="text-xs sm:text-xs"
          onClick={() => store.getState().clearSelection()}
        >
          <X aria-hidden="true" />
          {t("tasks:bulk.clearSelection")}
        </Button>
      )}
    </div>
  );
}
