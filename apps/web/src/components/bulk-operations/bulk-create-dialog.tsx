import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getInitialTaskColumn } from "@/components/shared/modals/initial-task-column";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import useBulkCreateTasks from "@/hooks/mutations/task/use-bulk-create-tasks";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import useGetCustomFieldsByProject from "@/hooks/queries/custom-field/use-get-custom-fields-by-project";
import useGetLabelsByProject from "@/hooks/queries/label/use-get-labels-by-project";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { HttpError } from "@/lib/http-error";
import type { BulkCreateTasksRequest } from "@/fetchers/task/bulk-create-tasks";
import { BulkCreateRow } from "./bulk-create-row";
import type { Row } from "./types";
import {
  addRow,
  duplicateRow,
  isValidRow,
  MAX_TASKS,
  newRow,
  toTask,
} from "./utils";

type Execution = Extract<BulkCreateTasksRequest, { idempotencyKey: string }>;
export default function BulkCreateDialog({
  projectId,
  onClose,
  canEditFields = true,
  canEditLabels = true,
}: {
  projectId: string;
  onClose: () => void;
  canEditFields?: boolean;
  canEditLabels?: boolean;
}) {
  const { t } = useTranslation();
  const { data: workspace } = useActiveWorkspace();
  const columns = useGetColumns(projectId, { refreshOnMount: true });
  const members = useGetProjectMembers({
    workspaceId: workspace?.id ?? "",
    projectId,
  });
  const labels = useGetLabelsByProject(projectId);
  const fields = useGetCustomFieldsByProject(projectId);
  const mutation = useBulkCreateTasks();
  const fieldList = (fields.data ?? []).map((field) => ({
    ...field,
    options: Array.isArray(field.options)
      ? field.options.filter(
          (option): option is string => typeof option === "string",
        )
      : null,
  }));
  const editableFields = canEditFields ? fieldList : [];
  const initialRow = useRef<Row | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [validated, setValidated] = useState(false);
  const [attempt, setAttempt] = useState<Execution | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [created, setCreated] = useState<number | null>(null);
  const busy = useRef(false);
  const ready =
    !!columns.data &&
    !!members.data &&
    !!labels.data &&
    !!fields.data &&
    !columns.isFetching;
  if (ready && !initialRow.current)
    initialRow.current = newRow(
      getInitialTaskColumn(columns.data)?.slug ?? "",
      editableFields,
    );
  const current = rows ?? (initialRow.current ? [initialRow.current] : []);
  const change = (next: Row[]) => {
    setRows(next);
    setValidated(false);
    setError(null);
  };
  const valid =
    ready &&
    current.length > 0 &&
    current.length <= MAX_TASKS &&
    current.every(
      (row) =>
        isValidRow(row, members.data ?? [], editableFields) &&
        (canEditFields ||
          fieldList.every(
            (field) => !field.required || Boolean(field.defaultValue?.trim()),
          )) &&
        columns.data?.some((column) => column.slug === row.status),
    );
  const close = () => {
    if (busy.current || attempt) return;
    if (
      created !== null ||
      !rows ||
      window.confirm(t("common:bulkCreate.discard"))
    )
      onClose();
  };
  const validate = async () => {
    if (!valid || busy.current) return;
    busy.current = true;
    setError(null);
    try {
      const result = await mutation.mutateAsync({
        projectId,
        body: { tasks: current.map(toTask), dryRun: true },
      });
      setValidated(result.dryRun);
    } catch (e) {
      setError(e);
      setValidated(false);
    } finally {
      busy.current = false;
    }
  };
  const execute = async () => {
    if (busy.current || (!validated && !attempt)) return;
    const operation: Execution = attempt ?? {
      projectId,
      body: { tasks: current.map(toTask), dryRun: false },
      idempotencyKey: crypto.randomUUID(),
    };
    setAttempt(operation);
    busy.current = true;
    setError(null);
    try {
      const result = await mutation.mutateAsync(operation);
      if (!result.dryRun) {
        setCreated(result.createdCount);
        setAttempt(null);
      }
    } catch (e) {
      setError(e);
      if (
        e instanceof HttpError &&
        e.status >= 400 &&
        e.status < 500 &&
        e.status !== 408 &&
        e.status !== 409 &&
        e.status !== 429
      ) {
        setAttempt(null);
        setValidated(false);
      }
    } finally {
      busy.current = false;
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="max-w-5xl"
        showCloseButton={!attempt && !mutation.isPending}
      >
        <DialogHeader>
          <DialogTitle>{t("common:bulkCreate.heading")}</DialogTitle>
          <DialogDescription>
            {t("common:bulkCreate.descriptionHelp")}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-3 overflow-y-auto px-1 py-2">
          {created !== null ? (
            <p role="status">
              {t("common:bulkCreate.created", { count: created })}
            </p>
          ) : (
            <>
              {!ready && (
                <p role="status">
                  {columns.isError ||
                  members.isError ||
                  labels.isError ||
                  fields.isError
                    ? t("common:bulkCreate.loadError")
                    : t("common:bulkCreate.loading")}
                </p>
              )}
              {current.map((row, index) => (
                <BulkCreateRow
                  key={row.clientId}
                  row={row}
                  index={index}
                  columns={columns.data ?? []}
                  members={members.data ?? []}
                  labels={
                    canEditLabels
                      ? (labels.data ?? []).filter(
                          (label) => label.taskId === null,
                        )
                      : []
                  }
                  fields={editableFields}
                  disabled={mutation.isPending || !!attempt}
                  canDuplicate={current.length < MAX_TASKS}
                  canRemove={current.length > 1}
                  onChange={(next) =>
                    change(
                      current.map((r) =>
                        r.clientId === row.clientId ? next : r,
                      ),
                    )
                  }
                  onDuplicate={() =>
                    change(addRow(current, duplicateRow(row), index + 1))
                  }
                  onRemove={() =>
                    change(current.filter((r) => r.clientId !== row.clientId))
                  }
                  onApply={() =>
                    change(
                      current.map((r) =>
                        r.clientId === row.clientId
                          ? r
                          : {
                              ...structuredClone(row),
                              clientId: r.clientId,
                              title: r.title,
                            },
                      ),
                    )
                  }
                />
              ))}
              {ready && (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      current.length >= MAX_TASKS ||
                      mutation.isPending ||
                      !!attempt
                    }
                    onClick={() =>
                      change(
                        addRow(
                          current,
                          newRow(
                            getInitialTaskColumn(columns.data)?.slug ?? "",
                            editableFields,
                          ),
                        ),
                      )
                    }
                  >
                    <Plus className="size-4" />
                    {t("common:bulkCreate.add")}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {t("common:bulkCreate.count", { count: current.length })}
                  </span>
                  {!valid && (
                    <span className="text-xs text-muted-foreground">
                      {t("common:bulkCreate.required")}
                    </span>
                  )}
                </div>
              )}
              {validated && !attempt && (
                <p role="status" className="text-sm text-foreground">
                  {t("common:bulkCreate.validated", { count: current.length })}
                </p>
              )}
              {error != null && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 p-3 text-sm text-destructive"
                >
                  <p>
                    {error instanceof Error
                      ? error.message
                      : t("common:bulkCreate.error")}
                  </p>
                  {error instanceof HttpError &&
                    error.issues?.map((issue) => (
                      <p key={`${issue.path}-${issue.message}`}>
                        {issue.path}: {issue.message}
                      </p>
                    ))}
                  {attempt && <p>{t("common:bulkCreate.uncertain")}</p>}
                </div>
              )}
            </>
          )}
        </div>
        <DialogFooter>
          {created !== null ? (
            <Button onClick={onClose}>{t("common:bulkCreate.done")}</Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={close}
                disabled={mutation.isPending || !!attempt}
              >
                {t("common:actions.cancel")}
              </Button>
              {attempt ? (
                <Button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={() => void execute()}
                >
                  {t("common:bulkCreate.retry")}
                </Button>
              ) : validated ? (
                <Button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={() => void execute()}
                >
                  {t("common:bulkCreate.confirm")}
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={!valid || mutation.isPending}
                  onClick={() => void validate()}
                >
                  {t("common:bulkCreate.validate")}
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
