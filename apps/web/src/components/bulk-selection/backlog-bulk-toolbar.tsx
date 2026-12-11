import {
  Archive,
  ArrowUpToLine,
  CalendarIcon,
  ChevronDown,
  Menu,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import {
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Calendar } from "@/components/ui/calendar";
import {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogPopup,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPanel,
  CommandSeparator,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { useBulkOperations } from "@/hooks/mutations/task/use-bulk-operations";
import useGetLabelsByProject from "@/hooks/queries/label/use-get-labels-by-project";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { getColumnIcon } from "@/lib/column";
import { getInitials } from "@/lib/get-initials";
import { getPriorityLabel } from "@/lib/i18n/domain";
import { resolveLabelColor } from "@/lib/label-color";
import { getPriorityIcon } from "@/lib/priority";
import { toast } from "@/lib/toast";
import useBacklogBulkSelectionStore from "@/store/backlog-bulk-selection";
import useProjectStore from "@/store/project";
import AdvancedEditDialog from "./advanced-edit/advanced-edit-dialog";
import { Button } from "../ui/button";
import { Toolbar, ToolbarGroup, ToolbarSeparator } from "../ui/toolbar";

type BacklogActionItem = {
  value: string;
  label: string;
  icon?: ReactNode;
  onRun: () => void;
};

type BacklogActionGroup = {
  value: string;
  label: string;
  items: BacklogActionItem[];
};

function BacklogBulkToolbar() {
  const { t } = useTranslation();
  const { selectedTaskIds, clearSelection, selectAll } =
    useBacklogBulkSelectionStore();

  const priorityOptions = useMemo(
    () => [
      { value: "urgent", label: getPriorityLabel("urgent") },
      { value: "high", label: getPriorityLabel("high") },
      { value: "medium", label: getPriorityLabel("medium") },
      { value: "low", label: getPriorityLabel("low") },
      { value: "no-priority", label: getPriorityLabel("no-priority") },
    ],
    [],
  );
  const { project } = useProjectStore();
  const {
    bulkMoveToBoard,
    bulkDelete,
    bulkArchive,
    bulkAssign,
    bulkPriority,
    bulkAddLabel,
    bulkDueDate,
  } = useBulkOperations();
  const { data: workspace } = useActiveWorkspace();
  const { data: projectMembers } = useGetProjectMembers({
    workspaceId: workspace?.id ?? "",
    projectId: project?.id ?? "",
  });
  const { data: workspaceLabels = [] } = useGetLabelsByProject(
    project?.id ?? "",
  );
  const { canUpdateTasks, canDeleteTasks, canAssignTasks, canUpdateLabels } =
    useWorkspacePermission();
  const canEdit = canUpdateTasks();
  const canDelete = canDeleteTasks();
  const canAssign = canAssignTasks();
  const canEditLabels = canUpdateLabels();
  const [isActionsOpen, setIsActionsOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

  const selectedCount = selectedTaskIds.size;

  const uniqueLabels = useMemo(() => {
    const labelMap = new Map<string, (typeof workspaceLabels)[0]>();
    for (const label of workspaceLabels) {
      const existing = labelMap.get(label.name);
      if (!existing || (label.taskId === null && existing.taskId !== null)) {
        labelMap.set(label.name, label);
      }
    }
    return Array.from(labelMap.values());
  }, [workspaceLabels]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (advancedOpen || isActionsOpen) return;
      const target = e.target as HTMLElement | null;
      const isTypingContext = Boolean(
        target?.closest(
          "input, textarea, [contenteditable='true'], .ProseMirror",
        ),
      );

      if ((e.metaKey || e.ctrlKey) && e.key === "a") {
        if (isTypingContext) return;
        e.preventDefault();
        selectAll();
      }

      if (e.key === "Escape") {
        if (
          document.querySelector(
            '[role="dialog"]:not([data-ending-style]), [role="alertdialog"]:not([data-ending-style]), [role="menu"]:not([data-ending-style]), [role="listbox"]:not([data-ending-style]), [data-slot="popover-popup"]:not([data-ending-style])',
          )
        )
          return;
        e.preventDefault();
        clearSelection();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selectAll, clearSelection, advancedOpen, isActionsOpen]);

  const handleMoveToBoard = useCallback(
    async (status: string) => {
      try {
        await bulkMoveToBoard({
          taskIds: Array.from(selectedTaskIds),
          status,
        });
        toast.success(
          t("tasks:bulk.moveToBoardSuccess", { count: selectedCount }),
        );
        clearSelection();
      } catch (_error) {
        toast.error(t("tasks:bulk.moveToBoardError"));
      }
    },
    [bulkMoveToBoard, selectedTaskIds, selectedCount, clearSelection, t],
  );

  const handleBulkDelete = useCallback(async () => {
    if (!confirm(t("tasks:bulk.deleteConfirm", { count: selectedCount }))) {
      return;
    }

    try {
      await bulkDelete(Array.from(selectedTaskIds));
      toast.success(t("tasks:bulk.deleteSuccess", { count: selectedCount }));
      clearSelection();
      setIsActionsOpen(false);
    } catch (_error) {
      toast.error(t("tasks:bulk.deleteError"));
    }
  }, [bulkDelete, selectedTaskIds, selectedCount, clearSelection, t]);

  const handleBulkArchive = useCallback(async () => {
    try {
      await bulkArchive(Array.from(selectedTaskIds));
      toast.success(t("tasks:bulk.archiveSuccess", { count: selectedCount }));
      clearSelection();
      setIsActionsOpen(false);
    } catch (_error) {
      toast.error(t("tasks:bulk.archiveError"));
    }
  }, [bulkArchive, selectedTaskIds, selectedCount, clearSelection, t]);

  const handleBulkAssign = useCallback(
    async (userId: string) => {
      try {
        await bulkAssign({ taskIds: Array.from(selectedTaskIds), userId });
        toast.success(t("tasks:bulk.assignSuccess", { count: selectedCount }));
        clearSelection();
        setIsActionsOpen(false);
      } catch (_error) {
        toast.error(t("tasks:bulk.assignError"));
      }
    },
    [bulkAssign, selectedTaskIds, selectedCount, clearSelection, t],
  );

  const handleBulkPriority = useCallback(
    async (priority: string) => {
      try {
        await bulkPriority({
          taskIds: Array.from(selectedTaskIds),
          priority,
        });
        toast.success(t("tasks:bulk.updateSuccess", { count: selectedCount }));
        clearSelection();
        setIsActionsOpen(false);
      } catch (_error) {
        toast.error(t("tasks:bulk.updatePriorityError"));
      }
    },
    [bulkPriority, selectedTaskIds, selectedCount, clearSelection, t],
  );

  const handleBulkAddLabel = useCallback(
    async (labelId: string) => {
      try {
        await bulkAddLabel({
          taskIds: Array.from(selectedTaskIds),
          labelId,
        });
        toast.success(
          t("tasks:bulk.addLabelSuccess", { count: selectedCount }),
        );
        clearSelection();
        setIsActionsOpen(false);
      } catch (_error) {
        toast.error(t("tasks:bulk.addLabelError"));
      }
    },
    [bulkAddLabel, selectedTaskIds, selectedCount, clearSelection, t],
  );

  const handleBulkDueDate = useCallback(
    async (date: Date | undefined) => {
      try {
        await bulkDueDate({
          taskIds: Array.from(selectedTaskIds),
          dueDate: date?.toISOString() ?? null,
        });
        toast.success(t("tasks:bulk.updateSuccess", { count: selectedCount }));
        clearSelection();
        setIsDatePickerOpen(false);
        setIsActionsOpen(false);
      } catch (_error) {
        toast.error(t("tasks:bulk.updateDueDateError"));
      }
    },
    [bulkDueDate, selectedTaskIds, selectedCount, clearSelection, t],
  );

  const groupedItems = useMemo<BacklogActionGroup[]>(() => {
    const groups: BacklogActionGroup[] = [];
    if (canEdit || canDelete) {
      groups.push({
        value: "actions",
        label: t("tasks:bulk.actions"),
        items: [
          ...(canEdit
            ? [
                {
                  value: "bulk-due-date",
                  label: t("tasks:bulk.setDueDate"),
                  icon: (
                    <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                  ),
                  onRun: () => setIsDatePickerOpen(true),
                },
              ]
            : []),
          ...(canDelete
            ? [
                {
                  value: "bulk-delete",
                  label: t("tasks:bulk.delete"),
                  icon: <Trash2 className="h-4 w-4 text-muted-foreground" />,
                  onRun: () => {
                    void handleBulkDelete();
                  },
                },
              ]
            : []),
          ...(canEdit
            ? [
                {
                  value: "bulk-archive",
                  label: t("tasks:bulk.archive"),
                  icon: <Archive className="h-4 w-4 text-muted-foreground" />,
                  onRun: () => {
                    void handleBulkArchive();
                  },
                },
              ]
            : []),
        ],
      });
    }
    if (canAssign) {
      groups.push({
        value: "assign",
        label: t("tasks:bulk.assignTo"),
        items: (projectMembers ?? []).map((member) => ({
          value: `assign-${member.id}`,
          label: member.name || t("common:people.someone"),
          icon: (
            <Avatar className="h-5 w-5">
              <AvatarImage src={member.image ?? ""} alt={member.name || ""} />
              <AvatarFallback className="text-xs font-medium border border-border/30">
                {getInitials(member.name)}
              </AvatarFallback>
            </Avatar>
          ),
          onRun: () => {
            void handleBulkAssign(member.id);
          },
        })),
      });
    }
    if (canEdit) {
      groups.push({
        value: "priority",
        label: t("tasks:bulk.setPriority"),
        items: priorityOptions.map((opt) => ({
          value: `priority-${opt.value}`,
          label: opt.label,
          icon: getPriorityIcon(opt.value),
          onRun: () => {
            void handleBulkPriority(opt.value);
          },
        })),
      });
    }
    if (canEditLabels) {
      groups.push({
        value: "label",
        label: t("tasks:bulk.addLabel"),
        items: uniqueLabels.map((label) => ({
          value: `label-${label.id}`,
          label: label.name,
          icon: (
            <span
              className="inline-block w-3 h-3 rounded-full shrink-0"
              style={{
                backgroundColor: resolveLabelColor(label.color),
              }}
            />
          ),
          onRun: () => {
            void handleBulkAddLabel(label.id);
          },
        })),
      });
    }
    return groups;
  }, [
    canEdit,
    canDelete,
    canAssign,
    canEditLabels,
    projectMembers,
    uniqueLabels,
    handleBulkDelete,
    handleBulkArchive,
    handleBulkAssign,
    handleBulkPriority,
    handleBulkAddLabel,
    priorityOptions,
    t,
  ]);

  if (selectedCount === 0) return null;
  if (!canEdit && !canDelete && !canAssign && !canEditLabels) return null;

  return (
    <div className="-translate-x-1/2 fixed bottom-6 left-1/2 z-50 transition-[translate,opacity] duration-200 ease-out starting:translate-y-3 starting:opacity-0 motion-reduce:starting:translate-y-0">
      <Toolbar className="items-center gap-1 rounded-xl border-border/80 bg-background px-1.5 py-1 shadow-lg/8">
        <ToolbarGroup className="px-1.5">
          <span className="text-sm font-medium text-foreground">
            {t("tasks:bulk.selectedCount", { count: selectedCount })}
          </span>
        </ToolbarGroup>

        {canEdit && (
          <>
            <ToolbarSeparator orientation="vertical" className="my-1 h-5" />
            <ToolbarGroup>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="ghost" className="gap-1.5">
                    <ArrowUpToLine className="size-4" />
                    {t("tasks:bulk.moveToBoard")}
                    <ChevronDown className="size-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="center" className="w-48">
                  {(project?.columns ?? []).map((col) => (
                    <DropdownMenuItem
                      key={col.id}
                      onClick={() => handleMoveToBoard(col.id)}
                    >
                      {getColumnIcon(col.id, col.isFinal, col.icon)}
                      <span className="ml-2">{col.name}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </ToolbarGroup>
          </>
        )}

        {canEdit && selectedCount > 1 && project?.id && (
          <>
            <ToolbarSeparator orientation="vertical" className="my-1 h-5" />
            <ToolbarGroup>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setAdvancedOpen(true)}
              >
                <Pencil className="size-4" />
                {t("tasks:advancedEdit.title")}
              </Button>
            </ToolbarGroup>
          </>
        )}

        {groupedItems.length > 0 && (
          <>
            <ToolbarSeparator orientation="vertical" className="my-1 h-5" />
            <ToolbarGroup>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setIsActionsOpen(true)}
              >
                <Menu className="size-4" />
                {t("tasks:bulk.actions")}
              </Button>
            </ToolbarGroup>
          </>
        )}

        <ToolbarSeparator orientation="vertical" className="my-1 h-5" />

        <ToolbarGroup>
          <Button
            size="sm"
            variant="ghost"
            onClick={clearSelection}
            aria-label={t("tasks:bulk.clearSelection")}
          >
            <X className="size-4" />
          </Button>
        </ToolbarGroup>
      </Toolbar>

      {advancedOpen && project?.id && (
        <AdvancedEditDialog
          projectId={project.id}
          taskIds={Array.from(selectedTaskIds)}
          onClose={() => setAdvancedOpen(false)}
          onSuccess={() => {
            setAdvancedOpen(false);
            clearSelection();
          }}
        />
      )}

      <CommandDialog
        open={isActionsOpen}
        onOpenChange={(open) => {
          setIsActionsOpen(open);
          if (!open) setIsDatePickerOpen(false);
        }}
      >
        <CommandDialogPopup>
          {isDatePickerOpen ? (
            <div className="p-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setIsDatePickerOpen(false)}
              >
                {t("tasks:bulk.actions")}
              </Button>
              <Calendar
                mode="single"
                onSelect={handleBulkDueDate}
                className="w-full bg-popover"
              />
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start gap-2 text-muted-foreground"
                onClick={() => handleBulkDueDate(undefined)}
              >
                <X className="h-4 w-4" />
                {t("tasks:dueDate.clear")}
              </Button>
            </div>
          ) : (
            <Command items={groupedItems}>
              <CommandInput placeholder={t("tasks:bulk.searchActions")} />
              <CommandPanel>
                <CommandEmpty>{t("tasks:bulk.noActionsFound")}</CommandEmpty>
                <CommandList>
                  {(group: BacklogActionGroup, groupIndex: number) => (
                    <Fragment key={group.value}>
                      <CommandGroup items={group.items}>
                        <CommandGroupLabel>{group.label}</CommandGroupLabel>
                        <CommandCollection>
                          {(item: BacklogActionItem) => (
                            <CommandItem
                              key={item.value}
                              value={item.value}
                              onClick={item.onRun}
                              className="gap-1.5 px-3"
                            >
                              <span className="shrink-0">{item.icon}</span>
                              <span className="flex-1 text-sm">
                                {item.label}
                              </span>
                            </CommandItem>
                          )}
                        </CommandCollection>
                      </CommandGroup>
                      {groupIndex < groupedItems.length - 1 && (
                        <CommandSeparator />
                      )}
                    </Fragment>
                  )}
                </CommandList>
              </CommandPanel>
            </Command>
          )}
        </CommandDialogPopup>
      </CommandDialog>
    </div>
  );
}

export default BacklogBulkToolbar;
