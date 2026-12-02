import { useNavigate } from "@tanstack/react-router";
import { AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import CircularProgress from "@/components/ui/circular-progress";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import type { CustomFieldDefinition } from "@/components/project/custom-field-editor";
import { Input } from "@/components/ui/input";
import getColumns from "@/fetchers/column/get-columns";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import { useDeleteTask } from "@/hooks/mutations/task/use-delete-task";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import useGetCustomFieldsByProject from "@/hooks/queries/custom-field/use-get-custom-fields-by-project";
import useGetTaskRelations from "@/hooks/queries/task-relation/use-get-task-relations";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import queryClient from "@/query-client";
import type Task from "@/types/task";
import SubtaskCustomFieldsPanel from "./subtask-custom-fields/subtask-custom-fields-panel";
import {
  type CustomFieldValues,
  countEditedFields,
  customFieldPayload,
  hasMissingRequiredField,
} from "./subtask-custom-fields/custom-field-values";
import { CreateTaskCollaboratorsPicker } from "@/components/shared/modals/create-task-collaborators-picker";
import SubtaskRow from "./subtask-row";

type TaskSubtasksProps = {
  taskId: string;
  projectId: string;
  workspaceId: string;
  parentStatus: string;
  /** The parent's assignee, who is also the subtask's and so cannot collaborate. */
  assigneeId?: string | null;
  /**
   * Who can help with a subtask: only the people already collaborating on the
   * parent. Taken from the parent task, so no extra request is needed.
   */
  parentCollaborators?: Array<{
    id: string;
    name: string;
    image: string | null;
  }>;
};

export default function TaskSubtasks({
  taskId,
  projectId,
  workspaceId,
  parentStatus,
  assigneeId,
  parentCollaborators,
}: TaskSubtasksProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  // Only what the user changed; every other field starts from its default.
  const [fieldEdits, setFieldEdits] = useState<CustomFieldValues>({});
  const [showFields, setShowFields] = useState(false);
  const [collaboratorIds, setCollaboratorIds] = useState<string[]>([]);
  const [deleteTaskId, setDeleteTaskId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: relations = [] } = useGetTaskRelations(taskId);
  const { data: workspace } = useActiveWorkspace();
  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(
    workspace?.id ?? "",
  );
  const collaboratorOptions = useMemo(
    () =>
      (parentCollaborators ?? []).map((collaborator) => ({
        id: collaborator.id,
        name: collaborator.name,
        image: collaborator.image ?? null,
      })),
    [parentCollaborators],
  );
  const createTask = useCreateTask();
  const { mutateAsync: deleteTask } = useDeleteTask();
  const { mutateAsync: updateTaskStatus } = useUpdateTaskStatus();
  const { data: columns = [], isLoading: isLoadingColumns } =
    useGetColumns(projectId);
  const { data: customFields = [] } = useGetCustomFieldsByProject(
    projectId,
  ) as { data: CustomFieldDefinition[] | undefined };
  const { canCreateTasks, canUpdateTasks } = useWorkspacePermission();
  const canEdit = canUpdateTasks();
  const canCreate = canCreateTasks();

  const todoSlug = columns.find((c) => !c.isFinal)?.slug;
  const canCreateSubtask =
    parentStatus === "planned" || (!isLoadingColumns && Boolean(todoSlug));
  const isChildTask = relations.some(
    (rel) => rel.relationType === "subtask" && rel.targetTaskId === taskId,
  );

  const subtasks = relations
    .filter(
      (rel) => rel.relationType === "subtask" && rel.sourceTaskId === taskId,
    )
    .map((rel) => ({ relation: rel, task: rel.targetTask }))
    .filter(
      (item): item is typeof item & { task: NonNullable<typeof item.task> } =>
        item.task !== null,
    );

  const completedCount = subtasks.filter((s) => s.task.isCompleted).length;
  const totalCount = subtasks.length;
  const hasSelection = selectedIds.size > 0;

  const toggleSelection = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setFocusedIndex(-1);
  }, []);

  const buildTaskObject = (subtask: (typeof subtasks)[number]): Task => ({
    id: subtask.task.id,
    title: subtask.task.title,
    number: subtask.task.number,
    description: null,
    status: subtask.task.status,
    priority: subtask.task.priority,
    startDate: null,
    dueDate: null,
    position: null,
    createdAt: "",
    userId: subtask.task.userId,
    assigneeId: subtask.task.userId,
    assigneeName: subtask.task.assigneeName,
    projectId: subtask.task.projectId,
  });

  const getTargetTasks = (currentTask: Task): Task[] => {
    if (hasSelection && selectedIds.has(currentTask.id)) {
      return subtasks
        .filter((s) => selectedIds.has(s.task.id))
        .map(buildTaskObject);
    }
    return [currentTask];
  };

  const handleToggleComplete = async (taskObj: Task) => {
    try {
      // Fetch at activation so a cached workflow cannot send a stale status.
      const taskColumns = await queryClient.fetchQuery({
        queryKey: ["columns", taskObj.projectId],
        queryFn: () => getColumns(taskObj.projectId),
        staleTime: 0,
      });
      const completed = taskColumns.some(
        (column) => column.slug === taskObj.status && column.isFinal,
      );
      const nextColumn = taskColumns.find(
        (column) => column.isFinal !== completed,
      );
      if (!nextColumn) {
        toast.error(t("tasks:subtasks.noCompletionColumn"));
        return;
      }
      await updateTaskStatus({ ...taskObj, status: nextColumn.slug });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:popover.status.updateError"),
      );
    }
  };

  const getAssignee = (userId: string | null) => {
    if (!userId || !workspaceUsers?.members) return null;
    return (
      workspaceUsers.members.find((member) => member.userId === userId) ?? null
    );
  };

  const getSelectionRadius = (index: number, isSelected: boolean) => {
    if (!isSelected) return "rounded-md";

    const prevSelected =
      index > 0 && selectedIds.has(subtasks[index - 1].task.id);
    const nextSelected =
      index < subtasks.length - 1 &&
      selectedIds.has(subtasks[index + 1].task.id);

    if (prevSelected && nextSelected) return "rounded-none";
    if (prevSelected) return "rounded-t-none rounded-b-md";
    if (nextSelected) return "rounded-t-md rounded-b-none";
    return "rounded-md";
  };

  // Keyboard navigation
  useEffect(() => {
    const container = containerRef.current;
    if (!container || totalCount === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          "input, textarea, [contenteditable='true'], .ProseMirror",
        )
      )
        return;

      if (!container.contains(document.activeElement) && focusedIndex === -1)
        return;

      switch (e.key) {
        case "ArrowDown":
        case "j": {
          e.preventDefault();
          setFocusedIndex((prev) => (prev < totalCount - 1 ? prev + 1 : prev));
          break;
        }
        case "ArrowUp":
        case "k": {
          e.preventDefault();
          setFocusedIndex((prev) => (prev > 0 ? prev - 1 : prev));
          break;
        }
        case " ": {
          if (focusedIndex >= 0 && focusedIndex < totalCount) {
            e.preventDefault();
            toggleSelection(subtasks[focusedIndex].task.id);
          }
          break;
        }
        case "Enter": {
          if (focusedIndex >= 0 && focusedIndex < totalCount) {
            e.preventDefault();
            navigate({
              to: "/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId",
              params: {
                workspaceId,
                projectId: subtasks[focusedIndex].task.projectId,
                taskId: subtasks[focusedIndex].task.id,
              },
            });
          }
          break;
        }
        case "Escape": {
          if (hasSelection) {
            e.preventDefault();
            clearSelection();
          } else if (focusedIndex >= 0) {
            e.preventDefault();
            setFocusedIndex(-1);
          }
          break;
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [
    focusedIndex,
    totalCount,
    subtasks,
    hasSelection,
    clearSelection,
    navigate,
    workspaceId,
    toggleSelection,
  ]);

  const closeAddForm = () => {
    setIsAdding(false);
    setNewTitle("");
    setFieldEdits({});
    setShowFields(false);
    setCollaboratorIds([]);
  };

  const editedFieldCount = countEditedFields(customFields, fieldEdits);
  const missingRequiredField = hasMissingRequiredField(
    customFields,
    fieldEdits,
  );

  const handleAddSubtask = async () => {
    if (!canCreate || !canEdit || !newTitle.trim() || isChildTask) return;
    if (missingRequiredField) {
      setShowFields(true);
      return;
    }
    const initialStatus = parentStatus === "planned" ? "planned" : todoSlug;
    if (!initialStatus) return;

    try {
      // One request creates the task, links it to its parent and saves its
      // fields, so a failure cannot leave a loose task behind.
      await createTask.mutateAsync({
        title: newTitle.trim(),
        description: "",
        projectId,
        status: initialStatus,
        priority: "no-priority",
        parentTaskId: taskId,
        // Only people who can still help: not the assignee, and with access.
        collaboratorIds: collaboratorIds.filter(
          (id) =>
            id !== assigneeId &&
            collaboratorOptions.some((option) => option.id === id),
        ),
        customFields: customFieldPayload(customFields, fieldEdits),
      });

      closeAddForm();
    } catch {
      toast.error(t("tasks:subtasks.createError"));
    }
  };

  const handleDeleteTask = async () => {
    if (!deleteTaskId) return;
    try {
      await deleteTask(deleteTaskId);
      queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
      queryClient.invalidateQueries({ queryKey: ["task-relations", taskId] });
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deleteTaskId);
        return next;
      });
      toast.success(t("tasks:subtasks.deleteSuccess"));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:subtasks.deleteError"),
      );
    } finally {
      setDeleteTaskId(null);
    }
  };

  return (
    <>
      <Collapsible open={isOpen} onOpenChange={setIsOpen} className="w-full">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                {isOpen ? (
                  <ChevronDown className="size-4" />
                ) : (
                  <ChevronRight className="size-4" />
                )}
                <span>{t("tasks:subtasks.title")}</span>
              </button>
            </CollapsibleTrigger>
            {totalCount > 0 && (
              <span className="flex items-center gap-1.5 ml-0.5">
                <CircularProgress
                  completed={completedCount}
                  total={totalCount}
                />
                <span className="text-xs text-muted-foreground">
                  {completedCount}/{totalCount}
                </span>
              </span>
            )}
          </div>
          {canEdit && canCreate && !isChildTask && (
            <Button
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              aria-label={`${t("tasks:subtasks.addAction")} ${t("tasks:subtasks.title")}`}
              onClick={() => setIsAdding(true)}
              disabled={!canCreateSubtask}
            >
              <Plus className="size-3.5" />
            </Button>
          )}
        </div>

        <CollapsibleContent>
          {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- keyboard nav managed via document listener */}
          <div
            ref={containerRef}
            className="flex flex-col mt-1"
            onMouseDown={() => {
              if (focusedIndex === -1 && !hasSelection) {
                setFocusedIndex(0);
              }
            }}
          >
            <AnimatePresence initial={false}>
              {subtasks.map((subtask, index) => {
                const taskObj = buildTaskObject(subtask);
                const isSelected = selectedIds.has(subtask.task.id);

                return (
                  <SubtaskRow
                    key={subtask.task.id}
                    task={taskObj}
                    tasks={getTargetTasks(taskObj)}
                    projectId={subtask.task.projectId}
                    workspaceId={workspace?.id ?? workspaceId}
                    workspaceSlug={workspace?.slug}
                    isSelected={isSelected}
                    isFocused={focusedIndex === index}
                    isCompleted={subtask.task.isCompleted}
                    canEdit={canEdit}
                    selectionRadius={getSelectionRadius(index, isSelected)}
                    assignee={getAssignee(subtask.task.userId)}
                    onToggleComplete={() => handleToggleComplete(taskObj)}
                    onNavigate={() =>
                      navigate({
                        to: "/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId",
                        params: {
                          workspaceId,
                          projectId: subtask.task.projectId,
                          taskId: subtask.task.id,
                        },
                      })
                    }
                    onDeleteClick={() => setDeleteTaskId(subtask.task.id)}
                  />
                );
              })}
            </AnimatePresence>
          </div>

          {isAdding && canEdit && canCreate && !isChildTask && (
            <div className="mt-2">
              <div className="flex items-center gap-2">
                <Input
                  size="sm"
                  placeholder={t("tasks:subtasks.inputPlaceholder")}
                  value={newTitle}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    setNewTitle(e.target.value)
                  }
                  onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                    if (e.key === "Enter") handleAddSubtask();
                    if (e.key === "Escape") closeAddForm();
                  }}
                  autoFocus
                />
                <CreateTaskCollaboratorsPicker
                  options={collaboratorOptions}
                  assigneeId={assigneeId ?? ""}
                  value={collaboratorIds}
                  onChange={setCollaboratorIds}
                  emptyLabel={t("tasks:popover.collaborators.emptyForSubtask")}
                />
                {customFields.length > 0 && (
                  <Button
                    variant={showFields ? "secondary" : "outline"}
                    size="xs"
                    aria-expanded={showFields}
                    aria-label={t("tasks:subtasks.customFields")}
                    title={t("tasks:subtasks.customFields")}
                    onClick={() => setShowFields((open) => !open)}
                    className="shrink-0 gap-1"
                  >
                    <SlidersHorizontal className="size-3.5" />
                    {editedFieldCount > 0 && (
                      <span className="tabular-nums">{editedFieldCount}</span>
                    )}
                  </Button>
                )}
                <Button
                  size="xs"
                  onClick={handleAddSubtask}
                  disabled={
                    !newTitle.trim() ||
                    createTask.isPending ||
                    !canCreateSubtask
                  }
                >
                  {t("tasks:subtasks.addAction")}
                </Button>
                <Button variant="ghost" size="xs" onClick={closeAddForm}>
                  {t("common:actions.cancel")}
                </Button>
              </div>
              {showFields && customFields.length > 0 && (
                <>
                  <SubtaskCustomFieldsPanel
                    fields={customFields}
                    edits={fieldEdits}
                    disabled={createTask.isPending}
                    onChange={(fieldId, value) =>
                      setFieldEdits((current) => ({
                        ...current,
                        [fieldId]: value,
                      }))
                    }
                  />
                  {missingRequiredField && (
                    <p className="mt-1.5 ps-1 text-xs text-destructive">
                      {t("tasks:subtasks.fieldsRequired")}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {!isAdding && totalCount === 0 && (
            <p className="text-xs text-muted-foreground px-2 py-1">
              {t("tasks:subtasks.empty")}
            </p>
          )}
        </CollapsibleContent>
      </Collapsible>

      <AlertDialog
        open={!!deleteTaskId}
        onOpenChange={(open) => !open && setDeleteTaskId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("tasks:subtasks.deleteDialogTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("tasks:subtasks.deleteDialogDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" size="sm" />}>
              {t("common:actions.cancel")}
            </AlertDialogClose>
            <AlertDialogClose
              render={
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleDeleteTask}
                />
              }
            >
              {t("tasks:subtasks.deleteAction")}
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
