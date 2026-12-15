import { useLocation, useParams } from "@tanstack/react-router";
import { produce } from "immer";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CalendarIcon,
  Check,
  Copy,
  Trash2,
  FolderKanban,
  Globe,
  Plus,
  Search,
  Tag,
  UserIcon,
  X,
} from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { GithubIcon } from "@/components/icons/github-icon";
import TaskDescriptionEditor from "@/components/task/task-description-editor";
import useDefaultRepositories from "@/hooks/queries/github-integration/use-default-repositories";
import useListGithubIntegrations from "@/hooks/queries/github-integration/use-list-github-integrations";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Combobox,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxValue,
} from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/preview-card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import { getColumnIcon } from "@/lib/column";
import { getStatusDisplayLabel } from "@/lib/i18n/domain";
import useCreateProjectLabel from "@/hooks/mutations/label/use-create-project-label";
import useCreateWorkspaceLabel from "@/hooks/mutations/label/use-create-workspace-label";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import useGetCustomFieldsByProject from "@/hooks/queries/custom-field/use-get-custom-fields-by-project";
import useGetLabelsByProject from "@/hooks/queries/label/use-get-labels-by-project";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { CreateTaskCollaboratorsPicker } from "./create-task-collaborators-picker";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import { uploadDraftAsset } from "@/lib/upload-draft-asset";
import { formatDateMedium } from "@/lib/format";
import { getInitials } from "@/lib/get-initials";
import { LabelScopeSection } from "@/components/labels/label-scope-section";
import { resolveLabelColor } from "@/lib/label-color";
import { getPriorityIcon } from "@/lib/priority";
import { toast } from "@/lib/toast";
import useProjectStore from "@/store/project";
import CustomFieldsSetupHint from "@/components/project/custom-fields-setup/custom-fields-setup-hint";
import type Task from "@/types/task";
import useBulkCreateSubtasks from "@/hooks/mutations/task/use-bulk-create-subtasks";
import useBulkCreateTasks from "@/hooks/mutations/task/use-bulk-create-tasks";
import { HttpError } from "@/lib/http-error";
import {
  batchTask,
  batchSubtask,
  canDuplicateDraft,
  canAddDraft,
  draftIsValid,
  duplicateDraft,
  makeDraft,
  type BatchExecution,
  type TaskDraft,
} from "./create-task-batch";
import { withDefaultRepository } from "./default-repository";
import { CreateSubtasksStep } from "./create-subtasks-step";
import { getInitialTaskColumn } from "./initial-task-column";
import type {
  CreatedTask,
  CustomFieldDefinition,
  DeferredSubmit,
  Label,
  LabelColor,
  PopoverStep,
  Priority,
} from "./create-task-types";

const REPOSITORY_NONE = "none";

const creationCopy = {
  task: {
    duplicate: "common:batchTask.duplicate",
    remove: "common:actions.remove",
    add: "common:batchTask.add",
    createMany: "common:batchTask.create",
    create: "common:modals.createTask.createButton",
    count: "common:batchTask.count",
    untitled: "common:batchTask.untitled",
    attachmentDuplicate: "common:batchTask.attachmentDuplicate",
    required: "common:batchTask.required",
    created: "common:batchTask.created",
    validated: "common:batchTask.validated",
    uncertainClose: "common:batchTask.uncertainClose",
    row: "common:batchTask.row",
    description: "common:modals.createTask.description",
    titlePlaceholder: "common:modals.createTask.taskTitlePlaceholder",
    descriptionPlaceholder: "common:modals.createTask.descriptionPlaceholder",
    prepareError: "common:modals.createTask.prepareTaskError",
    success: "common:modals.createTask.successCreated",
    createError: "common:modals.createTask.createError",
    assignHint: "common:modals.createTask.assignNeededHint",
    discardTitle: "common:modals.createTask.discardTitle",
    discardDescription: "common:modals.createTask.discardDescription",
    discardButton: "common:modals.createTask.discardButton",
  },
  parent: {
    duplicate: "common:parentTaskBatch.duplicate",
    remove: "common:parentTaskBatch.remove",
    add: "common:parentTaskBatch.add",
    createMany: "common:parentTaskBatch.createMany",
    create: "common:parentTaskBatch.create",
    count: "common:parentTaskBatch.count",
    untitled: "common:parentTaskBatch.untitled",
    attachmentDuplicate: "common:parentTaskBatch.attachmentDuplicate",
    required: "common:parentTaskBatch.required",
    created: "common:parentTaskBatch.created",
    validated: "common:parentTaskBatch.validated",
    uncertainClose: "common:parentTaskBatch.uncertainClose",
    row: "common:parentTaskBatch.row",
    description: "common:parentTaskBatch.description",
    titlePlaceholder: "common:parentTaskBatch.titlePlaceholder",
    descriptionPlaceholder: "common:parentTaskBatch.descriptionPlaceholder",
    prepareError: "common:parentTaskBatch.prepareError",
    success: "common:parentTaskBatch.success",
    createError: "common:parentTaskBatch.createError",
    assignHint: "common:parentTaskBatch.assignHint",
    discardTitle: "common:parentTaskBatch.discardTitle",
    discardDescription: "common:parentTaskBatch.discardDescription",
    discardButton: "common:parentTaskBatch.discardButton",
  },
  subtask: {
    duplicate: "common:subtaskBatch.duplicate",
    remove: "common:subtaskBatch.remove",
    add: "common:subtaskBatch.add",
    createMany: "common:subtaskBatch.createMany",
    create: "common:subtaskBatch.create",
    count: "common:subtaskBatch.count",
    untitled: "common:subtaskBatch.untitled",
    attachmentDuplicate: "common:subtaskBatch.attachmentDuplicate",
    required: "common:subtaskBatch.required",
    created: "common:subtaskBatch.created",
    validated: "common:subtaskBatch.validated",
    uncertainClose: "common:subtaskBatch.uncertainClose",
    row: "common:subtaskBatch.row",
    description: "common:subtaskBatch.description",
    titlePlaceholder: "common:subtaskBatch.titlePlaceholder",
    descriptionPlaceholder: "common:subtaskBatch.descriptionPlaceholder",
    prepareError: "common:subtaskBatch.prepareError",
    success: "common:subtaskBatch.success",
    createError: "common:subtaskBatch.createError",
    assignHint: "common:subtaskBatch.assignHint",
    discardTitle: "common:subtaskBatch.discardTitle",
    discardDescription: "common:subtaskBatch.discardDescription",
    discardButton: "common:subtaskBatch.discardButton",
  },
} as const;

export type CreateTaskModalProps = {
  open: boolean;
  onClose: () => void;
  // Called instead of closing once the tasks exist, so the caller can go on.
  onCreated?: (tasks: CreatedTask[]) => void;
  // Shown between the header and the form.
  topSlot?: ReactNode;
  // Keeps the drafts with the caller and creates them elsewhere.
  deferred?: DeferredSubmit;
  // Replaces "Cancel" where leaving the modal is skipping a step, not aborting.
  cancelLabel?: string;
  status?: string;
  projectId?: string;
  isParentTask?: boolean;
  parent?: {
    id: string;
    title: string;
    number: number | null;
    assigneeId: string | null;
    collaborators: { id: string; name: string; image: string | null }[];
  };
};

function normalizeTask(
  task: Partial<Task> &
    Pick<Task, "id" | "title" | "status" | "projectId" | "createdAt">,
): Task {
  return {
    ...task,
    number: task.number ?? null,
    description: task.description ?? null,
    priority: task.priority ?? null,
    startDate: task.startDate ?? null,
    dueDate: task.dueDate ?? null,
    position: task.position ?? 0,
    userId: task.userId ?? null,
    assigneeId: task.assigneeId ?? task.userId ?? null,
    assigneeName: task.assigneeName ?? null,
    assigneeImage: task.assigneeImage ?? null,
    labels: task.labels ?? [],
    externalLinks: task.externalLinks ?? [],
  };
}

function CreateTaskModalContent({
  open,
  onClose,
  onCreated,
  topSlot,
  deferred,
  cancelLabel,
  status,
  projectId,
  isParentTask,
  parent,
}: CreateTaskModalProps) {
  const { t } = useTranslation();
  const copy =
    creationCopy[parent ? "subtask" : isParentTask ? "parent" : "task"];
  const reduceMotion = useReducedMotion();
  const { project, setProject } = useProjectStore();

  const labelColors = useMemo(
    () =>
      [
        {
          value: "gray" as LabelColor,
          labelKey: "stone" as const,
          color: "var(--color-stone-500)",
        },
        {
          value: "dark-gray" as LabelColor,
          labelKey: "slate" as const,
          color: "var(--color-slate-500)",
        },
        {
          value: "purple" as LabelColor,
          labelKey: "lavender" as const,
          color: "var(--color-violet-500)",
        },
        {
          value: "teal" as LabelColor,
          labelKey: "sage" as const,
          color: "var(--color-emerald-600)",
        },
        {
          value: "green" as LabelColor,
          labelKey: "forest" as const,
          color: "var(--color-green-600)",
        },
        {
          value: "yellow" as LabelColor,
          labelKey: "amber" as const,
          color: "var(--color-amber-600)",
        },
        {
          value: "orange" as LabelColor,
          labelKey: "terracotta" as const,
          color: "var(--color-orange-600)",
        },
        {
          value: "pink" as LabelColor,
          labelKey: "rose" as const,
          color: "var(--color-rose-600)",
        },
        {
          value: "red" as LabelColor,
          labelKey: "crimson" as const,
          color: "var(--color-red-600)",
        },
      ].map(({ labelKey, ...rest }) => ({
        ...rest,
        label: t(`common:modals.createTask.labelColors.${labelKey}`),
      })),
    [t],
  );
  const location = useLocation();
  const { data: workspace } = useActiveWorkspace();
  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(
    workspace?.id || "",
  );
  const { mutateAsync: createWorkspaceLabel } = useCreateWorkspaceLabel();
  const { mutateAsync: createProjectLabel } = useCreateProjectLabel();
  const {
    canCreateTasks,
    canUpdateTasks,
    canCreateLabels,
    canManageProjectLabels,
  } = useWorkspacePermission();
  const canCreateTaskCapability =
    canCreateTasks() && (!parent || canUpdateTasks());

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("no-priority");
  const [assigneeId, setAssigneeId] = useState(parent?.assigneeId ?? "");
  const [collaboratorIds, setCollaboratorIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined);
  const [labels, setLabels] = useState<Label[]>([]);
  const [integrationId, setIntegrationId] = useState<string | null | undefined>(
    undefined,
  );
  const [discardConfirmationOpen, setDiscardConfirmationOpen] = useState(false);

  const [labelsOpen, setLabelsOpen] = useState(false);
  const [labelsStep, setLabelsStep] = useState<PopoverStep>("select");
  const [searchValue, setSearchValue] = useState("");
  const [selectedColor, setSelectedColor] = useState<LabelColor>("gray");
  const [newLabelName, setNewLabelName] = useState("");

  const routeProjectId =
    location.pathname.match(/\/project\/([^/]+)/)?.[1] ?? null;
  const explicitProjectId = projectId || routeProjectId || "";
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const { data: workspaceProjects } = useGetProjects({
    workspaceId: workspace?.id || "",
  });
  // Only a project from this workspace's query may receive new content.
  // The global project store can still contain the last visited workspace.
  const resolvedProject = workspaceProjects?.find(
    (candidate) => candidate.id === (explicitProjectId || selectedProjectId),
  );
  const resolvedProjectId = resolvedProject?.id ?? "";
  const { data: loadedRepositories } =
    useListGithubIntegrations(resolvedProjectId);
  const githubRepositories = loadedRepositories ?? [];
  const { data: defaultRepositories } =
    useDefaultRepositories(resolvedProjectId);
  const fallbackRepository = defaultRepositories
    ? parent
      ? defaultRepositories.subtask
      : defaultRepositories.task
    : undefined;
  // Without the project's default, the server's own rule would apply instead.
  const awaitingRepository = Boolean(resolvedProjectId) && !defaultRepositories;
  const selectedIntegrationId =
    integrationId === undefined ? fallbackRepository : integrationId;
  const { data: workspaceLabels = [] } =
    useGetLabelsByProject(resolvedProjectId);
  // Owners and admins create the project's own labels; other members keep
  // creating workspace labels when their role allows it.
  const createsProjectLabels = Boolean(
    resolvedProjectId && canManageProjectLabels(),
  );
  const canCreateLabelCapability = createsProjectLabels || canCreateLabels();
  const { data: projectMembers } = useGetProjectMembers({
    workspaceId: workspace?.id || "",
    projectId: resolvedProjectId,
  });
  const workspaceAssigneeOptions = useMemo(
    () =>
      (workspaceUsers?.members ?? []).map((member) => ({
        id: member.userId,
        name: member.user?.name ?? "",
        image: member.user?.image ?? null,
      })),
    [workspaceUsers?.members],
  );
  const projectMembersPending =
    Boolean(resolvedProjectId) && projectMembers === undefined;
  const effectiveAssigneeId = parent ? (parent.assigneeId ?? "") : assigneeId;
  const assigneeUnconfirmed =
    Boolean(effectiveAssigneeId) && projectMembersPending;
  const assigneeOptions = useMemo(
    () =>
      resolvedProjectId
        ? (projectMembers ?? []).map((member) => ({
            id: member.id,
            name: member.name,
            image: member.image,
          }))
        : workspaceAssigneeOptions,
    [resolvedProjectId, projectMembers, workspaceAssigneeOptions],
  );
  const selectedUser =
    assigneeOptions.find((option) => option.id === effectiveAssigneeId) ??
    (projectMembersPending
      ? workspaceAssigneeOptions.find(
          (option) => option.id === effectiveAssigneeId,
        )
      : undefined);
  // Only people who can still be collaborators on the chosen project and are
  // not the assignee are sent, even if the project or assignee changed after
  // they were picked.
  const collaboratorOptions = parent
    ? parent.collaborators.filter((person) =>
        assigneeOptions.some((option) => option.id === person.id),
      )
    : assigneeOptions;
  const submittedCollaboratorIds = collaboratorIds.filter(
    (id) =>
      id !== selectedUser?.id && collaboratorOptions.some((o) => o.id === id),
  );
  // Everything else is ready and only the assignee is missing.
  const assigneeBlocksCreate =
    !selectedUser && Boolean(title.trim()) && Boolean(resolvedProjectId);
  const {
    data: projectColumns,
    isError: columnsError,
    refetch: refetchColumns,
    isFetching: columnsFetching,
  } = useGetColumns(open ? resolvedProjectId : "", { refreshOnMount: true });
  const initialColumn = getInitialTaskColumn(projectColumns, status);
  const taskStatus = status ?? initialColumn?.slug ?? "planned";
  const awaitingColumns =
    !status &&
    Boolean(resolvedProjectId) &&
    (!projectColumns || columnsFetching || columnsError);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const stagedAssetsRef = useRef<string[]>([]);
  const pendingUploadsRef = useRef(0);
  const activeRef = useRef(true);
  const submittingRef = useRef(false);
  const [isPreparingDraft, setIsPreparingDraft] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editorVersion, setEditorVersion] = useState(0);
  const didSubmitRef = useRef(false);

  const { mutateAsync: createTask } = useCreateTask();
  const { mutateAsync: createBulkTasks } = useBulkCreateTasks();
  const { mutateAsync: createBulkSubtasks } = useBulkCreateSubtasks();
  const [drafts, setDrafts] = useState<TaskDraft[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchIssueRows, setBatchIssueRows] = useState<number[]>([]);
  const [batchValidated, setBatchValidated] = useState(false);
  const [uncertain, setUncertain] = useState<BatchExecution | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const { data: rawCustomFields } = useGetCustomFieldsByProject(
    resolvedProjectId,
  ) as { data: CustomFieldDefinition[] | undefined };

  const customFields = useMemo(() => rawCustomFields ?? [], [rawCustomFields]);

  const [customFieldValues, setCustomFieldValues] = useState<
    Record<string, string>
  >({});

  const handleCustomFieldChange = (fieldId: string, value: string) => {
    setCustomFieldValues((prev) => ({
      ...prev,
      [fieldId]: value,
    }));
  };

  useEffect(() => {
    setCustomFieldValues((previousValues) =>
      Object.fromEntries(
        customFields.map((field) => [
          field.id,
          previousValues[field.id] ?? field.defaultValue ?? "",
        ]),
      ),
    );
  }, [customFields]);

  const filteredLabels = (() => {
    const searchFiltered = workspaceLabels.filter((label) =>
      label.name.toLowerCase().includes(searchValue.toLowerCase()),
    );

    const labelMap = new Map<string, (typeof workspaceLabels)[0]>();
    for (const label of searchFiltered) {
      const existing = labelMap.get(label.name);
      if (!existing || (label.taskId === null && existing.taskId !== null)) {
        labelMap.set(label.name, label);
      }
    }

    return Array.from(labelMap.values());
  })();

  const isCreatingNewLabel =
    searchValue &&
    !workspaceLabels.some(
      (label) => label.name.toLowerCase() === searchValue.toLowerCase(),
    );

  const currentDraft = (): TaskDraft => ({
    clientId: drafts[activeIndex]?.clientId ?? firstDraftId.current,
    title,
    description,
    priority,
    userId: effectiveAssigneeId,
    collaboratorIds,
    startDate,
    dueDate,
    labels,
    customFields: customFieldValues,
    draftAssetIds: stagedAssetsRef.current,
    integrationId,
  });
  const allDrafts = () =>
    drafts.length
      ? drafts.map((draft, index) =>
          index === activeIndex ? currentDraft() : draft,
        )
      : [currentDraft()];
  const loadDraft = (draft: TaskDraft) => {
    setTitle(draft.title);
    setDescription(draft.description);
    setPriority(draft.priority);
    setAssigneeId(draft.userId);
    setCollaboratorIds(draft.collaboratorIds);
    setStartDate(draft.startDate);
    setDueDate(draft.dueDate);
    setLabels(draft.labels);
    setCustomFieldValues(draft.customFields);
    setIntegrationId(draft.integrationId);
    stagedAssetsRef.current = draft.draftAssetIds;
    setEditorVersion((version) => version + 1);
  };
  const selectDraft = (items: TaskDraft[], index: number) => {
    if (
      isSubmitting ||
      isPreparingDraft ||
      pendingUploadsRef.current > 0 ||
      uncertain
    )
      return;
    setDrafts(items);
    setActiveIndex(index);
    loadDraft(items[index]);
    setBatchValidated(false);
    setBatchError(null);
    setBatchIssueRows([]);
    requestAnimationFrame(() => titleRef.current?.focus());
  };
  const firstDraftId = useRef(crypto.randomUUID());
  useEffect(() => {
    setBatchValidated(false);
    setBatchError(null);
    setBatchIssueRows([]);
  }, [
    title,
    description,
    priority,
    assigneeId,
    collaboratorIds,
    startDate,
    dueDate,
    labels,
    customFieldValues,
    integrationId,
  ]);
  // A deferred caller keeps the drafts between pages: load what it saved and
  // report every change. The first report is skipped when there is something
  // to load, so the empty form cannot overwrite it.
  const deferredRef = useRef(deferred);
  deferredRef.current = deferred;
  const skipFirstReport = useRef(Boolean(deferred?.initialDrafts?.length));
  useEffect(() => {
    const saved = deferredRef.current?.initialDrafts;
    if (!saved?.length) return;
    setDrafts(saved);
    setActiveIndex(0);
    loadDraft(saved[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loads once
  }, []);
  useEffect(() => {
    if (skipFirstReport.current) {
      skipFirstReport.current = false;
      return;
    }
    deferredRef.current?.onDraftsChange(allDrafts());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allDrafts reads these
  }, [
    title,
    description,
    priority,
    collaboratorIds,
    startDate,
    dueDate,
    labels,
    customFieldValues,
    integrationId,
    drafts,
    activeIndex,
  ]);
  const hasCustomFieldChanges = Object.entries(customFieldValues).some(
    ([fieldId, value]) => {
      const field = customFields.find((f) => f.id === fieldId);
      const defaultValue = field?.defaultValue ?? "";
      return value !== defaultValue;
    },
  );

  const hasUnsavedChanges = Boolean(
    title.trim() ||
    description.trim() ||
    priority !== "no-priority" ||
    // A subtask starts with its parent's assignee, which is not an edit.
    (!parent && assigneeId) ||
    deferred?.canSubmit ||
    collaboratorIds.length > 0 ||
    startDate ||
    dueDate ||
    selectedProjectId ||
    labels.length > 0 ||
    integrationId !== undefined ||
    stagedAssetsRef.current.length > 0 ||
    hasCustomFieldChanges ||
    drafts.length > 1 ||
    uncertain,
  );

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  const toCreatedTask = (
    id: string,
    number: number | null,
    title: string,
    assigneeId: string,
    collaboratorIds: string[],
  ): CreatedTask => ({
    id,
    projectId: resolvedProjectId,
    number,
    title,
    assigneeId: assigneeId || null,
    collaborators: collaboratorIds.flatMap((collaboratorId) => {
      const person = assigneeOptions.find(
        (option) => option.id === collaboratorId,
      );
      return person && person.id !== assigneeId ? [person] : [];
    }),
  });

  const handleClose = () => {
    activeRef.current = false;

    onClose();
  };

  const closeAndReset = () => {
    setDiscardConfirmationOpen(false);
    handleClose();
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen || isSubmitting || isPreparingDraft) return;

    if ((hasUnsavedChanges || uncertain) && !didSubmitRef.current) {
      setDiscardConfirmationOpen(true);
      return;
    }

    closeAndReset();
  };

  const syncTaskIntoProject = useCallback(
    (task: Task) => {
      if (!activeRef.current || project?.id !== task.projectId) return;

      const updatedProject = produce(project, (draft) => {
        let existingTask:
          | (typeof draft.columns)[number]["tasks"][number]
          | undefined;

        for (const column of draft.columns ?? []) {
          const taskIndex = column.tasks.findIndex(
            (columnTask) => columnTask.id === task.id,
          );

          if (taskIndex !== -1) {
            existingTask = column.tasks[taskIndex];
            column.tasks.splice(taskIndex, 1);
            break;
          }
        }

        if (task.status === "planned" || task.status === "archived") {
          return;
        }

        const targetColumn = draft.columns?.find(
          (column) => column.id === task.status,
        );
        if (!targetColumn) return;

        targetColumn.tasks.push({
          ...existingTask,
          ...task,
          assigneeId: task.userId,
          assigneeName:
            workspaceUsers?.members?.find(
              (member) => member.userId === task.userId,
            )?.user?.name ??
            existingTask?.assigneeName ??
            null,
          assigneeImage:
            workspaceUsers?.members?.find(
              (member) => member.userId === task.userId,
            )?.user?.image ??
            existingTask?.assigneeImage ??
            null,
          position: task.position ?? 0,
        });
      });

      setProject(updatedProject);
    },
    [project, setProject, workspaceUsers?.members],
  );

  const stageAsset = useCallback(
    async (file: File) => {
      if (!activeRef.current || submittingRef.current || !resolvedProjectId) {
        throw new Error(t("common:modals.createTask.chooseProjectForImages"));
      }
      pendingUploadsRef.current += 1;
      setIsPreparingDraft(true);
      try {
        const asset = await uploadDraftAsset(resolvedProjectId, file);
        if (!activeRef.current) throw new Error(t(copy.prepareError));
        stagedAssetsRef.current.push(asset.id);
        return asset;
      } finally {
        pendingUploadsRef.current -= 1;
        if (activeRef.current)
          setIsPreparingDraft(pendingUploadsRef.current > 0);
      }
    },
    [resolvedProjectId, t, copy.prepareError],
  );

  const runBatch = async (validateOnly: boolean) => {
    if (
      submittingRef.current ||
      !canCreateTaskCapability ||
      !resolvedProjectId ||
      !workspace?.id ||
      awaitingColumns ||
      awaitingRepository ||
      isPreparingDraft
    )
      return;
    const items = allDrafts();
    const invalid = items.findIndex(
      (draft) =>
        !draftIsValid(
          parent ? { ...draft, userId: effectiveAssigneeId } : draft,
          assigneeOptions,
          customFields,
        ),
    );
    if (invalid !== -1 && !uncertain) {
      setBatchIssueRows([invalid]);
      setBatchError(t(copy.required, { number: invalid + 1 }));
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setBatchError(null);
    setBatchIssueRows([]);
    try {
      let operation = uncertain;
      if (!operation) {
        const workflow = status ? null : await refetchColumns();
        if (workflow && (workflow.isError || !workflow.data))
          throw new Error(t("common:modals.createTask.statusLoadError"));
        const submitStatus =
          status ?? getInitialTaskColumn(workflow?.data)?.slug ?? "planned";
        const safeItems = parent
          ? items.map((draft) => ({
              ...draft,
              userId: effectiveAssigneeId,
              collaboratorIds: draft.collaboratorIds.filter((id) =>
                collaboratorOptions.some((option) => option.id === id),
              ),
            }))
          : items;
        if (parent) {
          const tasks = safeItems.map((draft) =>
            batchSubtask(
              withDefaultRepository(draft, fallbackRepository),
              submitStatus,
            ),
          );
          await createBulkSubtasks({
            projectId: resolvedProjectId,
            taskId: parent.id,
            body: { tasks, dryRun: true },
          });
          if (validateOnly) {
            setBatchValidated(true);
            return;
          }
          operation = {
            projectId: resolvedProjectId,
            taskId: parent.id,
            body: { tasks, dryRun: false },
            idempotencyKey: crypto.randomUUID(),
          };
        } else {
          const tasks = safeItems.map((draft) =>
            batchTask(
              withDefaultRepository(draft, fallbackRepository),
              submitStatus,
              isParentTask,
            ),
          );
          await createBulkTasks({
            projectId: resolvedProjectId,
            body: { tasks, dryRun: true },
          });
          if (validateOnly) {
            setBatchValidated(true);
            return;
          }
          operation = {
            projectId: resolvedProjectId,
            body: { tasks, dryRun: false },
            idempotencyKey: crypto.randomUUID(),
          };
        }
        setBatchValidated(true);
        setUncertain(operation);
      }
      const result =
        "taskId" in operation
          ? await createBulkSubtasks(operation)
          : await createBulkTasks(operation);
      if (!result.dryRun) {
        setUncertain(null);
        didSubmitRef.current = true;
        toast.success(t(copy.created, { count: result.createdCount }));
        const createdByClientId = new Map(
          (result.tasks ?? []).map((created) => [created.clientId, created]),
        );
        const createdTasks = items.flatMap((draft) => {
          const created = createdByClientId.get(draft.clientId);
          return created
            ? [
                toCreatedTask(
                  created.taskId,
                  created.number,
                  draft.title.trim(),
                  draft.userId,
                  draft.collaboratorIds,
                ),
              ]
            : [];
        });
        if (onCreated && createdTasks.length > 0) {
          activeRef.current = false;
          onCreated(createdTasks);
        } else closeAndReset();
      }
    } catch (error) {
      if (
        error instanceof HttpError &&
        error.status >= 400 &&
        error.status < 500 &&
        ![408, 409, 429].includes(error.status)
      )
        setUncertain(null);
      const issues = error instanceof HttpError ? (error.issues ?? []) : [];
      const affected = new Set<number>();
      for (const issue of issues) {
        const match = issue.path.match(/(?:^|\.)tasks(?:\.|\[)(\d+)/);
        if (match) affected.add(Number(match[1]));
      }
      for (const [index, item] of items.entries()) {
        if (error instanceof Error && error.message.includes(item.clientId))
          affected.add(index);
      }
      setBatchIssueRows([...affected]);
      const detail = issues
        .map((issue) => `${issue.path}: ${issue.message}`)
        .join("; ");
      setBatchError(
        [
          error instanceof Error ? error.message : t("common:bulkCreate.error"),
          detail,
        ]
          .filter(Boolean)
          .join(" — "),
      );
    } finally {
      submittingRef.current = false;
      if (activeRef.current) setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deferred) {
      if (deferred.canSubmit && !deferred.submitting) deferred.onSubmit();
      return;
    }
    if (drafts.length > 1 || uncertain) {
      await runBatch(false);
      return;
    }
    if (
      !activeRef.current ||
      submittingRef.current ||
      pendingUploadsRef.current > 0 ||
      !canCreateTaskCapability ||
      awaitingColumns ||
      awaitingRepository ||
      !title.trim() ||
      !resolvedProjectId ||
      assigneeUnconfirmed ||
      !selectedUser ||
      !workspace?.id
    )
      return;

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      let submitStatus = taskStatus;
      if (!status) {
        const workflow = await refetchColumns();
        if (!activeRef.current) return;
        if (workflow.isError || !workflow.data)
          throw new Error(t("common:modals.createTask.statusLoadError"));
        submitStatus = getInitialTaskColumn(workflow.data)?.slug ?? "planned";
      }
      didSubmitRef.current = true;
      const savedTask = normalizeTask(
        await createTask({
          title: title.trim(),
          description: description.trim() || "",
          userId: parent ? undefined : (selectedUser?.id ?? ""),
          parentTaskId: parent?.id,
          collaboratorIds: submittedCollaboratorIds,
          priority,
          projectId: resolvedProjectId,
          startDate: startDate ? startDate.toISOString() : undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          status: submitStatus,
          draftAssetIds: stagedAssetsRef.current.filter((id) =>
            description.includes(`/asset/${id}`),
          ),
          isParentTask,
          integrationId: selectedIntegrationId,
          customFields: Object.entries(customFieldValues)
            .filter(([_, value]) => value.trim() !== "")
            .map(([fieldId, value]) => ({
              fieldId,
              value,
            })),
        }),
      );

      for (const label of labels) {
        try {
          // A copy keeps the scope of the label it came from.
          if (label.projectId)
            await createProjectLabel({
              projectId: label.projectId,
              name: label.name,
              color: label.color,
              taskId: savedTask.id,
            });
          else
            await createWorkspaceLabel({
              name: label.name,
              color: label.color,
              taskId: savedTask.id,
              workspaceId: workspace.id,
            });
        } catch (error) {
          console.error("Failed to create label:", error);
        }
      }

      stagedAssetsRef.current = [];
      if (!activeRef.current) return;
      syncTaskIntoProject(savedTask);
      toast.success(t(copy.success));

      if (onCreated) {
        activeRef.current = false;
        onCreated([
          toCreatedTask(
            savedTask.id,
            savedTask.number,
            savedTask.title,
            selectedUser?.id ?? "",
            submittedCollaboratorIds,
          ),
        ]);
      } else closeAndReset();
    } catch (error) {
      didSubmitRef.current = false;
      if (!activeRef.current) {
        return;
      }
      toast.error(error instanceof Error ? error.message : t(copy.createError));
    } finally {
      submittingRef.current = false;
      if (activeRef.current) setIsSubmitting(false);
    }
  };

  const priorityOptions = useMemo(
    () =>
      (["no-priority", "low", "medium", "high", "urgent"] as const).map(
        (value) => ({
          value,
          label: t(`tasks:priority.${value}`),
        }),
      ),
    [t],
  );

  const selectedPriority = priorityOptions.find((p) => p.value === priority);

  const repositoryOptions = useMemo(
    () => [
      {
        value: REPOSITORY_NONE,
        label: t("tasks:properties.repositoryNone"),
      },
      ...(loadedRepositories ?? []).map((repository) => ({
        value: repository.id,
        label: `${repository.repositoryOwner}/${repository.repositoryName}`,
      })),
    ],
    [loadedRepositories, t],
  );
  const repositoryValue = selectedIntegrationId ?? REPOSITORY_NONE;
  const selectedRepository = repositoryOptions.find(
    (option) => option.value === repositoryValue,
  );

  const statusLabel = getStatusDisplayLabel(taskStatus, initialColumn?.name);
  useEffect(() => {
    if (labelsOpen && labelsStep === "select" && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 100);
    }
  }, [labelsOpen, labelsStep]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!open || discardConfirmationOpen) return;

      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        if (
          (deferred ? deferred.canSubmit : title.trim()) &&
          resolvedProjectId &&
          workspace?.id
        ) {
          const form = document.querySelector("form");
          if (form) {
            form.dispatchEvent(
              new Event("submit", { cancelable: true, bubbles: true }),
            );
          }
        }
      }
    },
    [
      open,
      discardConfirmationOpen,
      title,
      deferred,
      resolvedProjectId,
      workspace?.id,
    ],
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const resetLabelsPopover = () => {
    setLabelsStep("select");
    setSearchValue("");
    setNewLabelName("");
    setSelectedColor("gray");
  };

  const handleLabelsClose = () => {
    setLabelsOpen(false);
    setTimeout(resetLabelsPopover, 200);
  };

  const toggleLabel = (labelName: string) => {
    const existingLabel = labels.find((l) => l.name === labelName);
    if (existingLabel) {
      setLabels(labels.filter((l) => l.name !== labelName));
    } else {
      const workspaceLabel = workspaceLabels.find((l) => l.name === labelName);
      if (workspaceLabel) {
        setLabels([
          ...labels,
          {
            id: workspaceLabel.id,
            name: workspaceLabel.name,
            color: workspaceLabel.color,
            taskId: null,
            workspaceId: workspaceLabel.workspaceId || "",
            projectId: workspaceLabel.projectId,
            createdAt: workspaceLabel.createdAt,
          },
        ]);
      }
    }
  };

  const handleCreateNewClick = () => {
    setNewLabelName(searchValue);
    setLabelsStep("color");
  };

  const handleColorSelect = async (color: LabelColor) => {
    setSelectedColor(color);

    if (!newLabelName.trim() || !workspace?.id) return;

    try {
      const createdLabel = createsProjectLabels
        ? await createProjectLabel({
            projectId: resolvedProjectId,
            name: newLabelName.trim(),
            color,
          })
        : await createWorkspaceLabel({
            name: newLabelName.trim(),
            color,
            workspaceId: workspace.id,
          });

      const newLabel: Label = {
        id: createdLabel.id,
        name: createdLabel.name,
        color: createdLabel.color,
        taskId: createdLabel.taskId ?? null,
        workspaceId: createdLabel.workspaceId ?? workspace.id,
        projectId: createdLabel.projectId,
        createdAt: createdLabel.createdAt,
      };

      setLabels([...labels, newLabel]);
      toast.success(t("common:modals.createTask.labelCreated"));
      handleLabelsClose();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("common:modals.createTask.labelCreateError"),
      );
    }
  };

  const renderLabelOption = (label: (typeof filteredLabels)[number]) => (
    <button
      key={label.id}
      type="button"
      className="w-full flex items-center gap-2 px-2 py-1.5 text-xs hover:bg-accent/50 text-left"
      onClick={() => toggleLabel(label.name)}
    >
      <div className="flex-shrink-0 w-3 flex justify-center">
        {labels.some((l) => l.name === label.name) && (
          <Check className="w-3 h-3" />
        )}
      </div>
      <span
        className="w-2 h-2 rounded-full flex-shrink-0"
        style={{
          backgroundColor: resolveLabelColor(label.color),
        }}
      />
      <span className="max-w-20 truncate">{label.name}</span>
    </button>
  );

  const removeLabel = (labelName: string) => {
    setLabels(labels.filter((l) => l.name !== labelName));
  };

  const renderCustomFieldInput = (field: CustomFieldDefinition) => {
    const value = customFieldValues[field.id] ?? "";

    switch (field.type) {
      case "dropdown": {
        const options = field.options || [];

        return (
          <Select
            value={value}
            onValueChange={(val) =>
              handleCustomFieldChange(field.id, val as string)
            }
          >
            <SelectTrigger className="h-9 w-full text-sm bg-background">
              <SelectValue
                placeholder={t(
                  "common:modals.createTask.selectOptionPlaceholder",
                  "Select an option",
                )}
              />
            </SelectTrigger>
            <SelectContent>
              {options.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  <span className="block max-w-50 truncate">{opt}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      }

      case "date":
        return (
          <Input
            type="date"
            value={value}
            onChange={(e) => handleCustomFieldChange(field.id, e.target.value)}
            required={field.required}
            className="h-9 w-full text-sm bg-background"
          />
        );

      case "number":
        return (
          <Input
            type="number"
            value={value}
            onChange={(e) => handleCustomFieldChange(field.id, e.target.value)}
            placeholder={field.defaultValue || ""}
            required={field.required}
            className="h-9 w-full text-sm bg-background"
          />
        );

      case "boolean":
        return (
          <div className="flex h-9 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm">
            <span className="text-sm text-foreground capitalize">{value}</span>

            <Switch
              checked={value === "true"}
              onCheckedChange={(checked) =>
                handleCustomFieldChange(field.id, checked ? "true" : "false")
              }
            />
          </div>
        );

      case "multiselect": {
        const selectedValues: string[] = (() => {
          if (!value) return [];
          try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return value.split(",").filter((v) => v.length > 0);
          }
        })();
        const MAX_VISIBLE_CHIPS = 3;

        return (
          <Combobox
            multiple={true}
            autoHighlight
            items={Array.from(new Set(field.options ?? []))}
            value={selectedValues}
            onValueChange={(val) =>
              handleCustomFieldChange(field.id, JSON.stringify(val))
            }
          >
            <ComboboxChips className="h-9 w-full flex-[2_0_0] select-none cursor-default text-sm disabled:opacity-50">
              <ComboboxValue>
                {(values: string[]) => {
                  const visibleChips = values.slice(0, MAX_VISIBLE_CHIPS);
                  const hiddenCount = values.length - MAX_VISIBLE_CHIPS;

                  return (
                    <>
                      {visibleChips.map((value) => (
                        <div
                          key={value}
                          className={cn(
                            "min-w-0 max-w-full flex-1 shrink basis-0",
                            "inline-flex items-center overflow-hidden",
                            "rounded-md bg-secondary px-1.5 py-0.5",
                            "select-none cursor-default",
                          )}
                        >
                          <span className="block min-w-0 max-w-full truncate text-xs text-secondary-foreground">
                            {value}
                          </span>
                        </div>
                      ))}
                      {values.length > MAX_VISIBLE_CHIPS && (
                        <HoverCard>
                          <HoverCardTrigger asChild>
                            <button
                              type="button"
                              className="shrink-0 inline-flex items-center gap-1 text-xs font-medium cursor-pointer text-foreground/50 pe-1"
                              onClick={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                              }}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                              }}
                            >
                              {t("settings:customFields.moreOptions", {
                                hiddenCount,
                              })}
                            </button>
                          </HoverCardTrigger>

                          <HoverCardContent
                            side="top"
                            align="start"
                            className="flex max-w-xs flex-wrap gap-1"
                          >
                            <div className="space-y-1.5">
                              <div className="text-xs font-medium text-muted-foreground">
                                {t(
                                  "settings:customFields.availableOptions",
                                  "Available options",
                                )}
                              </div>

                              <div className="flex min-w-0 max-h-48 flex-wrap gap-x-1.5 gap-y-1.5 overflow-y-auto overflow-x-hidden">
                                {values
                                  .slice(MAX_VISIBLE_CHIPS)
                                  .map((value) => (
                                    <div
                                      key={value}
                                      className={cn(
                                        "min-w-0 max-w-full",
                                        "inline-flex items-center overflow-hidden",
                                        "rounded bg-secondary px-1.5 py-0.5",
                                        "select-none cursor-default",
                                      )}
                                    >
                                      <span className="block min-w-0 max-w-[13rem] truncate text-xs">
                                        {value}
                                      </span>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          </HoverCardContent>
                        </HoverCard>
                      )}

                      <ComboboxChipsInput
                        className={cn(
                          "min-w-0 flex-1 caret-transparent",
                          values.length > 0 && "hidden",
                          "pointer-events-none",
                          "placeholder:text-foreground/50",
                          "text-transparent",
                        )}
                        placeholder={
                          new Set(field.options ?? []).size === 0
                            ? t(
                                "settings:customFields.noOptionsPlaceholder",
                                "No options",
                              )
                            : values.length === 0
                              ? t(
                                  "settings:customFields.defaultValuePlaceholder",
                                  "Default value",
                                )
                              : undefined
                        }
                      />
                    </>
                  );
                }}
              </ComboboxValue>
            </ComboboxChips>

            <ComboboxPopup>
              <ComboboxEmpty>
                {t("settings:customFields.noOptionsPlaceholder", "No options")}
              </ComboboxEmpty>

              <ComboboxList>
                {(option: string) => (
                  <ComboboxItem
                    className="min-w-0 max-w-full"
                    key={`field_option_${option}`}
                    value={option}
                  >
                    <span className="block max-w-50 truncate">{option}</span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxPopup>
          </Combobox>
        );
      }

      default:
        return (
          <Input
            type="text"
            value={value}
            onChange={(e) => handleCustomFieldChange(field.id, e.target.value)}
            placeholder={field.defaultValue || ""}
            required={field.required}
            className="h-9 w-full text-sm bg-background"
          />
        );
    }
  };

  // Defense-in-depth: if the user lacks task-create permission, don't render
  // the modal even if a stale trigger somehow opens it (e.g., keyboard
  // shortcut after the capability has changed).
  if (!canCreateTaskCapability) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="kaneo-create-task-modal max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        showCloseButton={false}
      >
        <DialogHeader className="flex-shrink-0">
          <DialogTitle asChild>
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="text-muted-foreground font-semibold tracking-wider text-sm">
                  {resolvedProject?.slug?.toUpperCase() ||
                    t("common:modals.createTask.breadcrumbTask")}
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem className="text-foreground font-medium text-sm">
                  {parent
                    ? t("common:subtaskBatch.title")
                    : isParentTask
                      ? t("common:modals.createTask.titleParent")
                      : t("common:modals.createTask.title")}
                </BreadcrumbItem>
                <span className="text-xs font-normal text-muted-foreground">
                  {t(copy.count, { count: drafts.length || 1 })}
                </span>
              </BreadcrumbList>
            </Breadcrumb>
          </DialogTitle>
          {parent && (
            <p className="px-3 text-sm text-muted-foreground">
              {parent.number != null ? `#${parent.number} · ` : ""}
              {parent.title}
            </p>
          )}
          <DialogDescription className="sr-only">
            {t(copy.description)}
          </DialogDescription>
        </DialogHeader>

        {topSlot}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0"
          noValidate={drafts.length > 1}
        >
          <div className="flex-1 min-h-0 overflow-y-auto space-y-4 px-6">
            {drafts.length > 1 && (
              <div>
                <AnimatePresence initial={false}>
                  {allDrafts().map(
                    (draft, index) =>
                      index !== activeIndex && (
                        <motion.div
                          key={draft.clientId}
                          layout={!reduceMotion}
                          initial={
                            reduceMotion ? false : { opacity: 0, height: 0 }
                          }
                          animate={{ opacity: 1, height: "auto" }}
                          exit={
                            reduceMotion ? undefined : { opacity: 0, height: 0 }
                          }
                          transition={
                            reduceMotion
                              ? { duration: 0 }
                              : { duration: 0.32, ease: [0.23, 1, 0.32, 1] }
                          }
                          className="overflow-hidden"
                        >
                          <div className="mb-2 flex min-h-11 items-center gap-2 rounded-lg border border-border bg-muted/40 pr-1 pl-3 text-sm transition-colors duration-150 hover:bg-muted/70">
                            <button
                              type="button"
                              className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 text-left"
                              onClick={() => selectDraft(allDrafts(), index)}
                              disabled={isSubmitting || !!uncertain}
                            >
                              <span>
                                {index + 1}. {draft.title || t(copy.untitled)}
                              </span>
                              <span className="truncate text-xs text-muted-foreground">
                                {assigneeOptions.find(
                                  (member) => member.id === draft.userId,
                                )?.name ??
                                  t("common:batchTask.missingAssignee")}{" "}
                                · {t(`tasks:priority.${draft.priority}`)}
                                {draft.dueDate
                                  ? ` · ${formatDateMedium(draft.dueDate)}`
                                  : ""}
                                {!draftIsValid(
                                  draft,
                                  assigneeOptions,
                                  customFields,
                                ) || batchIssueRows.includes(index)
                                  ? ` · ${t("common:batchTask.missing")}`
                                  : ""}
                                {!canDuplicateDraft(draft)
                                  ? ` · ${t(copy.attachmentDuplicate)}`
                                  : ""}
                              </span>
                            </button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={
                                isSubmitting ||
                                !!uncertain ||
                                !canAddDraft(drafts.length) ||
                                !canDuplicateDraft(draft)
                              }
                              aria-label={t(copy.duplicate)}
                              title={
                                !canDuplicateDraft(draft)
                                  ? t(copy.attachmentDuplicate)
                                  : undefined
                              }
                              onClick={() => {
                                const copy = duplicateDraft(draft);
                                if (copy) {
                                  const items = allDrafts();
                                  items.splice(index + 1, 0, copy);
                                  selectDraft(items, index + 1);
                                }
                              }}
                            >
                              <Copy className="size-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isSubmitting || !!uncertain}
                              aria-label={t(copy.remove)}
                              onClick={() => {
                                const items = allDrafts();
                                items.splice(index, 1);
                                const next =
                                  index < activeIndex
                                    ? activeIndex - 1
                                    : activeIndex;
                                selectDraft(items, next);
                              }}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </motion.div>
                      ),
                  )}
                </AnimatePresence>
              </div>
            )}
            {drafts.length > 1 && !canDuplicateDraft(currentDraft()) && (
              <p className="text-xs text-muted-foreground">
                {t(copy.attachmentDuplicate)}
              </p>
            )}
            {drafts.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="mr-auto font-medium">
                  {t(copy.row, { number: activeIndex + 1 })}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={
                    isSubmitting ||
                    !!uncertain ||
                    !canAddDraft(drafts.length) ||
                    !canDuplicateDraft(currentDraft())
                  }
                  title={
                    !canDuplicateDraft(currentDraft())
                      ? t(copy.attachmentDuplicate)
                      : undefined
                  }
                  onClick={() => {
                    const copy = duplicateDraft(currentDraft());
                    if (copy) {
                      const items = allDrafts();
                      items.splice(activeIndex + 1, 0, copy);
                      selectDraft(items, activeIndex + 1);
                    }
                  }}
                >
                  {t(copy.duplicate)}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isSubmitting || !!uncertain}
                  onClick={() => {
                    const items = allDrafts();
                    items.splice(activeIndex, 1);
                    selectDraft(items, Math.min(activeIndex, items.length - 1));
                  }}
                >
                  {t(copy.remove)}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isSubmitting || !!uncertain}
                  onClick={() => {
                    const current = currentDraft();
                    const items = allDrafts().map((draft) =>
                      draft.clientId === current.clientId
                        ? draft
                        : {
                            ...draft,
                            priority: current.priority,
                            userId: current.userId,
                            collaboratorIds: [...current.collaboratorIds],
                            startDate: current.startDate,
                            dueDate: current.dueDate,
                            labels: [...current.labels],
                            customFields: { ...current.customFields },
                          },
                    );
                    setDrafts(items);
                    setBatchValidated(false);
                  }}
                >
                  {t("common:bulkCreate.applyAll")}
                </Button>
              </div>
            )}
            <motion.div
              key={drafts.length > 1 ? currentDraft().clientId : "single"}
              layout={!reduceMotion}
              initial={
                reduceMotion || drafts.length < 2 ? false : { opacity: 0, y: 8 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { duration: 0.32, ease: [0.23, 1, 0.32, 1] }
              }
              className={cn(
                drafts.length > 1 &&
                  "rounded-xl border border-primary/40 bg-card p-4 shadow-sm",
              )}
            >
              <fieldset
                disabled={isSubmitting || !!uncertain || deferred?.submitting}
                className="space-y-6 motion-safe:transition-opacity motion-safe:duration-200"
              >
                <Input
                  ref={titleRef}
                  unstyled
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  autoFocus
                  placeholder={t(copy.titlePlaceholder)}
                  className="w-full [&_[data-slot=input]]:h-auto [&_[data-slot=input]]:px-0 [&_[data-slot=input]]:py-3 [&_[data-slot=input]]:text-2xl [&_[data-slot=input]]:leading-tight [&_[data-slot=input]]:font-semibold [&_[data-slot=input]]:tracking-tight [&_[data-slot=input]]:text-foreground [&_[data-slot=input]]:placeholder:text-muted-foreground [&_[data-slot=input]]:outline-none"
                  required
                />

                <div className="min-h-[200px]">
                  <TaskDescriptionEditor
                    key={editorVersion}
                    value={description}
                    onChange={setDescription}
                    placeholder={t(copy.descriptionPlaceholder)}
                    projectId={resolvedProjectId || undefined}
                    uploadAsset={stageAsset}
                  />
                </div>

                <CustomFieldsSetupHint projectId={resolvedProjectId} />

                {customFields.length > 0 && (
                  <div className="mt-2">
                    <Accordion
                      key={resolvedProjectId}
                      className="w-full"
                      defaultValue={
                        customFields.some((field) => field.required)
                          ? ["custom-fields"]
                          : []
                      }
                    >
                      <AccordionItem
                        value="custom-fields"
                        className="rounded-lg border border-border bg-sidebar/30 px-4"
                      >
                        <AccordionTrigger className="py-4 hover:no-underline">
                          <div className="flex items-center gap-2 text-left">
                            <span className="text-sm font-semibold text-foreground">
                              {t("tasks:common.customFields")}
                            </span>
                            <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                              {customFields.length}
                            </span>
                          </div>
                        </AccordionTrigger>

                        <AccordionContent className="pb-4">
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-4 pt-4 border-t border-border sm:col-span-2">
                              <div className="grid gap-4 sm:grid-cols-2">
                                {customFields.map((field) => (
                                  <div
                                    key={`custom-field_${field.id}`}
                                    className="space-y-1.5"
                                  >
                                    <label
                                      htmlFor={`custom-field_${field.id}`}
                                      className="text-xs font-medium text-muted-foreground flex items-center gap-1"
                                    >
                                      {field.name}
                                      {field.required && (
                                        <span className="text-destructive">
                                          *
                                        </span>
                                      )}
                                    </label>
                                    <div className="w-full">
                                      {renderCustomFieldInput(field)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    </Accordion>
                  </div>
                )}

                {labels.length > 0 && (
                  <div className="flex flex-wrap mb-2">
                    {labels.map((label) => (
                      <Badge
                        key={label.name}
                        color={label.color}
                        variant="outline"
                        className="flex items-center gap-1 pl-3 cursor-pointer hover:bg-accent/50 transition-colors"
                        onClick={() => removeLabel(label.name)}
                      >
                        <span
                          className="inline-block w-2 h-2 mr-1.5 rounded-full"
                          style={{
                            backgroundColor: resolveLabelColor(label.color),
                          }}
                        />
                        <span className="max-w-20 truncate">{label.name}</span>
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 py-2">
                  {!explicitProjectId && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className={cn(
                            "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors border border-border hover:bg-accent/50",
                            resolvedProjectId
                              ? "bg-accent/30 text-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          <FolderKanban className="w-3.5 h-3.5" />
                          <span>
                            {resolvedProject?.name ||
                              t("common:modals.createTask.selectProject")}
                          </span>
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-48 p-1" align="start">
                        <div className="space-y-1">
                          {workspaceProjects?.map((workspaceProject) => (
                            <button
                              key={workspaceProject.id}
                              type="button"
                              className="w-full flex items-center gap-2 px-2 py-1.5 text-sm hover:bg-accent/50 text-left transition-colors h-8"
                              disabled={
                                isPreparingDraft ||
                                stagedAssetsRef.current.length > 0 ||
                                isSubmitting
                              }
                              onClick={() => {
                                if (
                                  drafts.length < 2 &&
                                  pendingUploadsRef.current === 0 &&
                                  stagedAssetsRef.current.length === 0 &&
                                  !submittingRef.current
                                ) {
                                  setSelectedProjectId(workspaceProject.id);
                                  setIntegrationId(undefined);
                                }
                              }}
                            >
                              <span className="text-sm truncate">
                                {workspaceProject.name}
                              </span>
                              {resolvedProjectId === workspaceProject.id && (
                                <Check className="ml-auto h-4 w-4 shrink-0" />
                              )}
                            </button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                  )}
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-accent/50 text-foreground rounded-md text-xs font-medium border border-border">
                    {getColumnIcon(
                      taskStatus,
                      initialColumn?.isFinal,
                      initialColumn?.icon,
                    )}
                    {statusLabel}
                  </div>

                  {githubRepositories.length > 0 && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className={cn(
                            "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors border border-border hover:bg-accent/50",
                            repositoryValue === REPOSITORY_NONE
                              ? "text-muted-foreground"
                              : "bg-accent/30 text-foreground",
                          )}
                        >
                          <GithubIcon className="w-3.5 h-3.5" />
                          <span>{selectedRepository?.label}</span>
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-56 p-1" align="start">
                        <div className="space-y-1">
                          {repositoryOptions.map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              className="w-full flex items-center gap-2 px-2 py-1.5 text-sm hover:bg-accent/50 text-left transition-colors h-8"
                              onClick={() =>
                                setIntegrationId(
                                  option.value === REPOSITORY_NONE
                                    ? null
                                    : option.value,
                                )
                              }
                            >
                              <span className="truncate">{option.label}</span>
                              {repositoryValue === option.value && (
                                <Check className="ml-auto h-4 w-4 shrink-0" />
                              )}
                            </button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                  )}

                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        disabled={!!parent}
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors border hover:bg-accent/50",
                          selectedUser
                            ? "border-border bg-accent/30 text-foreground"
                            : // The assignee is required, so while it is empty the
                              // chip stands out; once it is the only thing keeping
                              // the task from being created it asks for attention.
                              "border-dashed border-foreground/40 text-foreground",
                          assigneeBlocksCreate &&
                            "border-solid border-primary ring-2 ring-primary/25",
                        )}
                      >
                        {selectedUser ? (
                          <>
                            <Avatar className="h-4 w-4">
                              <AvatarImage
                                src={selectedUser.image ?? ""}
                                alt={selectedUser.name}
                              />
                              <AvatarFallback className="text-[10px] font-medium border border-border/30">
                                {getInitials(selectedUser.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span>{selectedUser.name}</span>
                          </>
                        ) : (
                          <>
                            <UserIcon className="w-3.5 h-3.5" />
                            <span>{t("common:modals.createTask.assign")}</span>
                            <span aria-hidden="true" className="text-primary">
                              *
                            </span>
                          </>
                        )}
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-48 p-1" align="start">
                      <div className="space-y-1">
                        {assigneeOptions.map((member) => (
                          <button
                            key={member.id}
                            type="button"
                            className="w-full flex items-center gap-2 px-2 py-1.5 text-sm hover:bg-accent/50 text-left transition-colors h-8"
                            onClick={() => setAssigneeId(member.id)}
                          >
                            <Avatar className="h-6 w-6">
                              <AvatarImage
                                src={member.image ?? ""}
                                alt={member.name}
                              />
                              <AvatarFallback className="text-xs font-medium border border-border/30">
                                {getInitials(member.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-sm">{member.name}</span>
                            {selectedUser?.id === member.id && (
                              <Check className="ml-auto h-4 w-4" />
                            )}
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>

                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors border border-border hover:bg-accent/50",
                          startDate
                            ? "bg-accent/30 text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        <CalendarIcon className="w-3.5 h-3.5" />
                        <span>
                          {startDate
                            ? formatDateMedium(startDate)
                            : t("common:modals.createTask.startDate")}
                        </span>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={startDate}
                        onSelect={setStartDate}
                        className="w-full bg-popover"
                      />
                      {startDate && (
                        <div className="p-2 border-t border-border">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full text-xs"
                            onClick={() => setStartDate(undefined)}
                          >
                            {t("common:modals.createTask.clearStartDate")}
                          </Button>
                        </div>
                      )}
                    </PopoverContent>
                  </Popover>

                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors border border-border hover:bg-accent/50",
                          priority !== "no-priority"
                            ? "bg-accent/30 text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {getPriorityIcon(priority)}
                        <span>
                          {selectedPriority
                            ? selectedPriority.label
                            : t("common:modals.createTask.priority")}
                        </span>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-48 p-1" align="start">
                      <div className="space-y-1">
                        {priorityOptions.map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            className="w-full flex items-center gap-2 px-2 py-1.5 text-sm hover:bg-accent/50 text-left transition-colors h-8"
                            onClick={() =>
                              setPriority(option.value as Priority)
                            }
                          >
                            {getPriorityIcon(option.value)}
                            <span className="text-sm">{option.label}</span>
                            {priority === option.value && (
                              <Check className="ml-auto h-4 w-4" />
                            )}
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>

                  <CreateTaskCollaboratorsPicker
                    options={collaboratorOptions}
                    assigneeId={selectedUser?.id ?? ""}
                    value={collaboratorIds}
                    onChange={setCollaboratorIds}
                    emptyLabel={
                      parent
                        ? t("tasks:popover.collaborators.emptyForSubtask")
                        : undefined
                    }
                  />

                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors border border-border hover:bg-accent/50",
                          dueDate
                            ? "bg-accent/30 text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        <CalendarIcon className="w-3.5 h-3.5" />
                        <span>
                          {dueDate
                            ? formatDateMedium(dueDate)
                            : t("common:modals.createTask.dueDate")}
                        </span>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={dueDate}
                        onSelect={setDueDate}
                        className="w-full bg-popover"
                      />
                      {dueDate && (
                        <div className="p-2 border-t border-border">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full text-xs"
                            onClick={() => setDueDate(undefined)}
                          >
                            {t("common:modals.createTask.clearDueDate")}
                          </Button>
                        </div>
                      )}
                    </PopoverContent>
                  </Popover>

                  <Popover open={labelsOpen} onOpenChange={setLabelsOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors border border-border hover:bg-accent/50",
                          labels.length > 0
                            ? "bg-accent/30 text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>{t("common:modals.createTask.labels")}</span>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0" align="start">
                      {labelsStep === "select" && (
                        <div className="w-auto">
                          <div className="flex items-center gap-2 p-2 border-b border-border">
                            <Search className="w-3 h-3 text-muted-foreground" />
                            <input
                              ref={searchInputRef}
                              value={searchValue}
                              onChange={(e) => setSearchValue(e.target.value)}
                              placeholder={t(
                                "common:modals.createTask.searchLabels",
                              )}
                              className="w-full bg-transparent border-none text-foreground text-xs focus:outline-none placeholder:text-muted-foreground"
                            />
                          </div>

                          <div className="py-1">
                            {filteredLabels.length === 0 &&
                              searchValue.length === 0 && (
                                <span className="text-xs text-muted-foreground px-2">
                                  {t("common:modals.createTask.noLabelsFound")}
                                </span>
                              )}
                            <LabelScopeSection
                              heading={
                                resolvedProject?.name
                                  ? t(
                                      "tasks:popover.labels.projectLabelsNamed",
                                      {
                                        name: resolvedProject.name,
                                      },
                                    )
                                  : t("tasks:popover.labels.projectLabels")
                              }
                              icon={FolderKanban}
                              labels={filteredLabels.filter(
                                (label) => label.projectId !== null,
                              )}
                              renderLabel={renderLabelOption}
                            />
                            <LabelScopeSection
                              heading={t(
                                "tasks:popover.labels.workspaceLabels",
                              )}
                              icon={Globe}
                              labels={filteredLabels.filter(
                                (label) => label.projectId === null,
                              )}
                              renderLabel={renderLabelOption}
                            />

                            {canCreateLabelCapability &&
                              isCreatingNewLabel &&
                              filteredLabels.length > 0 && (
                                <div className="border-t border-border my-1" />
                              )}
                            {canCreateLabelCapability && isCreatingNewLabel && (
                              <button
                                type="button"
                                className="w-full flex items-center gap-2 px-2 py-1.5 text-xs hover:bg-accent/50 text-left"
                                onClick={handleCreateNewClick}
                              >
                                <div className="flex-shrink-0 w-3 flex justify-center">
                                  <Plus className="w-3 h-3" />
                                </div>
                                <span
                                  className="w-2 h-2 rounded-full flex-shrink-0"
                                  style={{
                                    backgroundColor:
                                      labelColors.find(
                                        (c) => c.value === selectedColor,
                                      )?.color || "var(--color-neutral-400)",
                                  }}
                                />
                                <span className="truncate">
                                  {t("common:modals.createTask.createLabel", {
                                    name: searchValue,
                                  })}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                      {labelsStep === "color" && (
                        <div className="w-auto">
                          <div className="flex items-center justify-between p-2 border-b border-border">
                            <span className="text-xs font-medium">
                              {t("common:modals.createTask.chooseColor")}
                            </span>
                            <button
                              type="button"
                              onClick={() => setLabelsStep("select")}
                              className="w-4 h-4 flex items-center justify-center hover:bg-accent/50 rounded"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>

                          <div className="py-1">
                            {labelColors.map((color) => (
                              <button
                                key={color.value}
                                type="button"
                                className={cn(
                                  "w-full flex items-center gap-2 px-2 py-1.5 text-xs hover:bg-accent/50 text-left",
                                  selectedColor === color.value &&
                                    "bg-accent/30",
                                )}
                                onClick={() =>
                                  handleColorSelect(color.value as LabelColor)
                                }
                              >
                                <span
                                  className="w-2 h-2 rounded-full flex-shrink-0"
                                  style={{ backgroundColor: color.color }}
                                />
                                <span className="truncate">{color.label}</span>
                                {selectedColor === color.value && (
                                  <Check className="w-3 h-3 ml-auto" />
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </PopoverContent>
                  </Popover>
                </div>
              </fieldset>
            </motion.div>
            {batchError && (
              <p role="alert" className="text-sm text-destructive">
                {batchError}
                {uncertain && ` ${t("common:bulkCreate.uncertain")}`}
              </p>
            )}
            {deferred?.error && (
              <p role="alert" className="text-sm text-destructive">
                {deferred.error}
              </p>
            )}
            {batchValidated && !batchError && !deferred && (
              <p role="status" className="text-sm">
                {t(copy.validated, { count: drafts.length })}
              </p>
            )}
          </div>

          {awaitingColumns && columnsError && (
            <div
              role="alert"
              className="flex items-center gap-2 px-6 py-2 text-sm text-muted-foreground"
            >
              {t("common:modals.createTask.statusLoadError")}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void refetchColumns()}
              >
                {t("common:error.tryAgain")}
              </Button>
            </div>
          )}
          <DialogFooter className="flex-shrink-0 border-t border-border bg-background px-6 py-4">
            <div className="flex items-center gap-3 mr-auto">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={
                  isSubmitting ||
                  isPreparingDraft ||
                  !!uncertain ||
                  !canAddDraft(drafts.length) ||
                  !resolvedProjectId
                }
                onClick={() => {
                  const items = allDrafts();
                  items.push({
                    ...makeDraft(customFields),
                    userId: parent?.assigneeId ?? "",
                  });
                  selectDraft(items, items.length - 1);
                }}
              >
                <Plus className="size-3.5" />
                {t(copy.add)}
              </Button>
              {drafts.length > 1 && !uncertain && !deferred && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting || isPreparingDraft}
                  onClick={() => void runBatch(true)}
                >
                  {t("common:bulkCreate.validate")}
                </Button>
              )}
            </div>

            <Button
              type="button"
              onClick={() => handleOpenChange(false)}
              variant="outline"
              size="sm"
              className="border-border text-foreground hover:bg-accent"
            >
              {cancelLabel ?? t("common:actions.cancel")}
            </Button>
            <span title={assigneeBlocksCreate ? t(copy.assignHint) : undefined}>
              <Button
                type="submit"
                disabled={
                  deferred
                    ? !deferred.canSubmit ||
                      deferred.submitting ||
                      isPreparingDraft
                    : (drafts.length < 2 &&
                        (!title.trim() ||
                          assigneeUnconfirmed ||
                          !selectedUser)) ||
                      !resolvedProjectId ||
                      isSubmitting ||
                      awaitingColumns ||
                      awaitingRepository ||
                      isPreparingDraft
                }
                aria-busy={
                  isPreparingDraft || isSubmitting || deferred?.submitting
                }
                size="sm"
                className="disabled:opacity-50"
              >
                {isPreparingDraft
                  ? t("activity:comment.editor.uploadingFile")
                  : deferred
                    ? deferred.submitLabel
                    : uncertain
                      ? t("common:bulkCreate.retry")
                      : drafts.length > 1
                        ? t(copy.createMany, { count: drafts.length })
                        : t(copy.create)}
              </Button>
            </span>
          </DialogFooter>
        </form>
      </DialogContent>

      <AlertDialog
        open={discardConfirmationOpen}
        onOpenChange={setDiscardConfirmationOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(copy.discardTitle, { count: drafts.length })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {uncertain
                ? t(copy.uncertainClose, { count: drafts.length })
                : t(copy.discardDescription, { count: drafts.length })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose
              render={<Button type="button" variant="outline" size="sm" />}
            >
              {t("common:actions.cancel")}
            </AlertDialogClose>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={closeAndReset}
            >
              {t(copy.discardButton, { count: drafts.length })}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

function CreateTaskModal(props: CreateTaskModalProps) {
  const [created, setCreated] = useState<CreatedTask[] | null>(null);
  const { data: workspace } = useActiveWorkspace();
  const location = useLocation();
  const routeWorkspaceId = useParams({
    strict: false,
    select: (params) =>
      "workspaceId" in params && typeof params.workspaceId === "string"
        ? params.workspaceId
        : undefined,
  });
  // useActiveWorkspace may temporarily fall back to the previous organization
  // while the new route's organization list is loading.
  if (!props.open || (routeWorkspaceId && routeWorkspaceId !== workspace?.id))
    return null;

  // Closing or navigating ends the whole editing session, including pending
  // upload drafts, instead of carrying confidential fields into a new context.
  if (created) {
    return (
      <CreateSubtasksStep
        tasks={created}
        Modal={CreateTaskModalContent}
        onFinish={() => {
          setCreated(null);
          props.onClose();
        }}
      />
    );
  }

  return (
    <CreateTaskModalContent
      key={JSON.stringify([
        workspace?.id,
        location.pathname,
        props.projectId,
        props.parent?.id,
      ])}
      {...props}
      // A new task (not a subtask) leads on to offering subtasks for it.
      onCreated={props.parent ? undefined : setCreated}
    />
  );
}

export default CreateTaskModal;
