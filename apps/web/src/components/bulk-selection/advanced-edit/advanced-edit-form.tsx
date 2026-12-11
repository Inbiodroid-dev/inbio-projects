import { type RefObject, useImperativeHandle, useRef, useState } from "react";
import { ChevronDown, Columns3 } from "lucide-react";
import { useTranslation } from "react-i18next";
import CustomFieldInput from "@/components/task/subtask-custom-fields/custom-field-input";
import type { CustomFieldDefinition } from "@/components/project/custom-field-editor";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { Input } from "@/components/ui/input";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { BulkPatchTasksRequest } from "@/fetchers/task/bulk-patch-tasks";
import type getColumns from "@/fetchers/column/get-columns";
import type getProjectMembers from "@/fetchers/workspace-user/get-project-members";
import useBulkPatchTasks from "@/hooks/mutations/task/use-bulk-patch-tasks";
import { HttpError } from "@/lib/http-error";
import { getPriorityLabel } from "@/lib/i18n/domain";
import { toast } from "@/lib/toast";
import {
  changesFor,
  fieldChanged,
  type Draft,
  type Field,
  type Label,
  type Values,
} from "./model";

type Execution = Extract<BulkPatchTasksRequest, { idempotencyKey: string }>;
type Props = {
  closeRequest?: RefObject<(() => void) | null>;
  projectId: string;
  initialDrafts: Draft[];
  columns: Awaited<ReturnType<typeof getColumns>>;
  fields: CustomFieldDefinition[];
  labels: Label[];
  members: Awaited<ReturnType<typeof getProjectMembers>>;
  canEdit: boolean;
  canAssign: boolean;
  canLabels: boolean;
  onClose: () => void;
  onSuccess: () => void;
};
const fields: Field[] = [
  "title",
  "description",
  "status",
  "priority",
  "userId",
  "startDate",
  "dueDate",
  "labels",
  "customFields",
];
const priorities = ["no-priority", "low", "medium", "high", "urgent"] as const;

export default function AdvancedEditForm({
  projectId,
  closeRequest,
  initialDrafts,
  columns,
  fields: definitions,
  labels,
  members,
  canEdit,
  canAssign,
  canLabels,
  onClose,
  onSuccess,
}: Props) {
  const { t } = useTranslation();
  const { mutateAsync } = useBulkPatchTasks();
  const [drafts, setDrafts] = useState(initialDrafts);
  const [visible, setVisible] = useState<Field[]>([
    "title",
    "status",
    "priority",
    "userId",
    "dueDate",
  ]);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<{ path: string; message: string }[]>([]);
  const [uncertain, setUncertain] = useState<Execution | null>(null);
  const [submittedIds, setSubmittedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const changed = drafts.map((draft) => changesFor(draft, labels));
  const changedCount = changed.filter(
    (change) => Object.keys(change).length > 0,
  ).length;
  const locked = busy || !!uncertain;
  function update<K extends Field>(index: number, field: K, value: Values[K]) {
    setDrafts((current) =>
      current.map((draft, i) =>
        i === index
          ? { ...draft, values: { ...draft.values, [field]: value } }
          : draft,
      ),
    );
    setError("");
    setIssues([]);
  }
  function requestClose() {
    if (busyRef.current) return;
    if (
      (changedCount || uncertain) &&
      !window.confirm(
        t(
          uncertain
            ? "tasks:advancedEdit.uncertainClose"
            : "tasks:advancedEdit.discard",
        ),
      )
    )
      return;
    onClose();
  }
  useImperativeHandle(closeRequest, () => requestClose);

  async function save() {
    if (busyRef.current || (!changedCount && !uncertain)) return;
    const unresolvedLabels = drafts.some((draft) =>
      [...draft.original.labels, ...draft.values.labels].some(
        (name) =>
          draft.original.labels.includes(name) !==
            draft.values.labels.includes(name) &&
          !labels.some((label) => label.taskId === null && label.name === name),
      ),
    );
    if (!uncertain && unresolvedLabels) {
      setError(t("tasks:advancedEdit.labelUnavailable"));
      return;
    }
    const invalid = drafts.find(
      (draft, i) =>
        Object.keys(changed[i]).length > 0 &&
        (!draft.values.title.trim() ||
          !draft.values.status ||
          (changed[i].userId !== undefined && !draft.values.userId) ||
          (draft.values.startDate &&
            draft.values.dueDate &&
            draft.values.startDate > draft.values.dueDate) ||
          definitions.some((field) => {
            const value = draft.values.customFields[field.id] ?? "";
            if (value === (draft.original.customFields[field.id] ?? ""))
              return false;
            if (
              field.required &&
              (!value.trim() ||
                (field.type === "multiselect" && value === "[]"))
            )
              return true;
            return (
              field.type === "number" &&
              value.trim() !== "" &&
              !Number.isFinite(Number(value))
            );
          })),
    );
    if (!uncertain && invalid) {
      setError(
        t("tasks:advancedEdit.invalid", {
          task: invalid.task.number ?? invalid.task.id,
        }),
      );
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError("");
    setIssues([]);
    let execution = uncertain;
    try {
      if (!execution) {
        const tasks = drafts.flatMap((draft, i) =>
          Object.keys(changed[i]).length
            ? [{ taskId: draft.task.id, changes: changed[i] }]
            : [],
        );
        setSubmittedIds(tasks.map((task) => task.taskId));
        await mutateAsync({ projectId, body: { tasks, dryRun: true } });
        execution = {
          projectId,
          body: { tasks, dryRun: false },
          idempotencyKey: crypto.randomUUID(),
        };
        setUncertain(execution);
      }
      const result = await mutateAsync(execution);
      if (!result.dryRun) {
        setUncertain(null);
        toast.success(
          t("tasks:advancedEdit.success", { count: result.updatedCount }),
        );
        onSuccess();
      }
    } catch (e) {
      if (
        e instanceof HttpError &&
        e.status >= 400 &&
        e.status < 500 &&
        ![408, 409, 429].includes(e.status)
      )
        setUncertain(null);
      setIssues(e instanceof HttpError ? (e.issues ?? []) : []);
      setError(e instanceof Error ? e.message : t("tasks:advancedEdit.error"));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  const permitted = (field: Field) =>
    canEdit &&
    (field !== "userId" || canAssign) &&
    (field !== "labels" || canLabels);
  const fieldLabel = (field: Field) => t(`tasks:advancedEdit.fields.${field}`);
  const selectClass =
    "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
  function cell(draft: Draft, index: number, field: Field) {
    const value = draft.values[field];
    const disabled =
      locked ||
      !permitted(field) ||
      (field === "userId" && !!draft.task.parentTask);
    const label = `${fieldLabel(field)} ${draft.task.number ?? draft.task.id}`;
    if (field === "customFields")
      return (
        <div className="space-y-2 min-w-44">
          {definitions.map((definition) => (
            <label key={definition.id} className="block text-xs">
              {definition.name}
              <CustomFieldInput
                field={definition}
                id={`${draft.task.id}-${definition.id}`}
                disabled={disabled}
                value={draft.values.customFields[definition.id] ?? ""}
                onChange={(next) =>
                  update(index, "customFields", {
                    ...draft.values.customFields,
                    [definition.id]: next,
                  })
                }
              />
              {!definition.required && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() =>
                    update(index, "customFields", {
                      ...draft.values.customFields,
                      [definition.id]: "",
                    })
                  }
                >
                  {t("tasks:advancedEdit.clear")}
                </Button>
              )}
            </label>
          ))}
        </div>
      );
    if (field === "labels")
      return (
        <div className="min-w-36 space-y-1">
          {labels
            .filter(
              (item, index, all) =>
                item.taskId === null &&
                all.findIndex(
                  (candidate) =>
                    candidate.taskId === null && candidate.name === item.name,
                ) === index,
            )
            .map((item) => (
              <label key={item.id} className="flex gap-1 text-xs">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={draft.values.labels.includes(item.name)}
                  onChange={(e) =>
                    update(
                      index,
                      "labels",
                      (e.target.checked
                        ? [...draft.values.labels, item.name]
                        : draft.values.labels.filter(
                            (name) => name !== item.name,
                          )
                      ).sort(),
                    )
                  }
                />
                {item.name}
              </label>
            ))}
        </div>
      );
    if (field === "status" || field === "priority" || field === "userId")
      return (
        <select
          aria-label={label}
          className={selectClass}
          value={value as string}
          disabled={disabled}
          onChange={(event) =>
            update(index, field, event.target.value as never)
          }
        >
          {field === "userId" && !value && (
            <option value="">{t("tasks:advancedEdit.unassigned")}</option>
          )}
          {field === "userId" &&
            value &&
            !members.some((member) => member.id === value) && (
              <option value={value as string}>
                {draft.task.assigneeName ?? (value as string)}
              </option>
            )}
          {field === "status" &&
            !columns.some((column) => column.slug === value) && (
              <option value={value as string}>{value as string}</option>
            )}
          {field === "status"
            ? columns.map((column) => (
                <option key={column.id} value={column.slug}>
                  {column.name}
                </option>
              ))
            : field === "priority"
              ? priorities.map((priority) => (
                  <option key={priority} value={priority}>
                    {getPriorityLabel(priority)}
                  </option>
                ))
              : members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
        </select>
      );
    if (field === "description")
      return (
        <textarea
          aria-label={label}
          className={`${selectClass} min-h-20`}
          value={value as string}
          disabled={disabled}
          onChange={(event) => update(index, field, event.target.value)}
        />
      );
    return (
      <Input
        aria-label={label}
        type={field === "startDate" || field === "dueDate" ? "date" : "text"}
        value={value as string}
        disabled={disabled}
        onChange={(event) => update(index, field, event.target.value)}
      />
    );
  }
  return (
    <>
      <DialogHeader className="shrink-0">
        <DialogTitle>{t("tasks:advancedEdit.title")}</DialogTitle>
        <DialogDescription>
          {t("tasks:advancedEdit.count", {
            count: drafts.length,
            changed: changedCount,
          })}
        </DialogDescription>
      </DialogHeader>
      <div className="px-6 pb-2 shrink-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              <Columns3 className="size-4" />
              {t("tasks:advancedEdit.visibleFields")} · {visible.length}
              <ChevronDown className="size-4 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            {fields.map((field) => (
              <DropdownMenuCheckboxItem
                key={field}
                checked={visible.includes(field)}
                closeOnClick={false}
                onCheckedChange={(checked) =>
                  setVisible((current) =>
                    checked
                      ? [...current, field]
                      : current.filter((item) => item !== field),
                  )
                }
                className="grid-cols-[1fr_1rem] gap-4 pe-2 [&>span.col-start-1]:col-start-2 [&>span.col-start-1]:row-start-1 [&>span.col-start-2]:col-start-1 [&>span.col-start-2]:row-start-1"
              >
                {fieldLabel(field)}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="px-6 pb-2 shrink-0 text-xs text-muted-foreground">
        {t("tasks:advancedEdit.parentWarning")}
      </div>
      <div className="flex-1 min-h-0 overflow-auto px-6">
        <table className="w-full text-sm border-collapse">
          <thead className="sticky top-0 z-10 bg-popover">
            <tr>
              <th scope="col" className="min-w-40 p-2 text-left align-middle">
                {t("tasks:advancedEdit.task")}
              </th>
              {fields
                .filter((field) => visible.includes(field))
                .map((field) => (
                  <th
                    scope="col"
                    key={field}
                    className="min-w-40 p-2 text-left align-middle"
                  >
                    {fieldLabel(field)}{" "}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={locked || !permitted(field)}
                      onClick={() =>
                        setDrafts((current) =>
                          current.map((draft, index) =>
                            index === 0 ||
                            (field === "userId" && draft.task.parentTask)
                              ? draft
                              : {
                                  ...draft,
                                  values: {
                                    ...draft.values,
                                    [field]: structuredClone(
                                      current[0].values[field],
                                    ),
                                  },
                                },
                          ),
                        )
                      }
                    >
                      {t("tasks:advancedEdit.applyFirst")}
                    </Button>
                  </th>
                ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {drafts.map((draft, index) => (
              <tr key={draft.task.id} className="border-t align-top">
                <th scope="row" className="p-2 text-left font-normal">
                  #{draft.task.number ?? draft.task.id} · {draft.task.title}
                  {error.includes(`Task ${draft.task.id}`) && (
                    <p className="text-destructive">{error}</p>
                  )}
                  {issues
                    .filter(
                      (issue) =>
                        issue.path.includes(
                          `tasks.${submittedIds.indexOf(draft.task.id)}.`,
                        ) ||
                        issue.path.includes(
                          `tasks[${submittedIds.indexOf(draft.task.id)}]`,
                        ) ||
                        issue.message.includes(draft.task.id),
                    )
                    .map((issue) => (
                      <p key={issue.path} className="text-destructive">
                        {issue.path}: {issue.message}
                      </p>
                    ))}
                </th>
                {fields
                  .filter((field) => visible.includes(field))
                  .map((field) => (
                    <td
                      key={field}
                      className={`p-2 ${fieldChanged(draft, field) ? "bg-primary/10" : ""} ${issues.some((issue) => (issue.path.includes(`tasks.${submittedIds.indexOf(draft.task.id)}.`) || issue.path.includes(`tasks[${submittedIds.indexOf(draft.task.id)}]`)) && issue.path.includes(`.${field}`)) ? "ring-1 ring-destructive" : ""}`}
                    >
                      {cell(draft, index, field)}
                    </td>
                  ))}
                <td className="p-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={locked || !Object.keys(changed[index]).length}
                    onClick={() =>
                      setDrafts((current) =>
                        current.map((item, i) =>
                          i === index
                            ? {
                                ...item,
                                values: structuredClone(item.original),
                              }
                            : item,
                        ),
                      )
                    }
                  >
                    {t("tasks:advancedEdit.reset")}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && (
        <div role="alert" className="px-6 text-sm text-destructive">
          {error}{" "}
          {issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ")}{" "}
          {uncertain && t("tasks:advancedEdit.uncertain")}
        </div>
      )}
      <DialogFooter className="shrink-0 border-t">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={requestClose}
        >
          {t("common:actions.cancel")}
        </Button>
        <Button
          type="button"
          disabled={busy || (!changedCount && !uncertain)}
          onClick={() => void save()}
        >
          {t(
            uncertain ? "tasks:advancedEdit.retry" : "tasks:advancedEdit.save",
          )}
        </Button>
      </DialogFooter>
    </>
  );
}
