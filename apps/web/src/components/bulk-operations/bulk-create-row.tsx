import { Copy, Trash2 } from "lucide-react";
import { getPriorityLabel } from "@/lib/i18n/domain";
import { useTranslation } from "react-i18next";
import { CreateTaskCollaboratorsPicker } from "@/components/shared/modals/create-task-collaborators-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Field, Option, Row } from "./types";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground";
type Props = {
  row: Row;
  index: number;
  columns: { slug: string; name: string }[];
  members: Option[];
  labels: { id: string; name: string }[];
  fields: Field[];
  disabled: boolean;
  canDuplicate: boolean;
  canRemove: boolean;
  onChange: (row: Row) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onApply: () => void;
};
export function BulkCreateRow({
  row,
  index,
  columns,
  members,
  labels,
  fields,
  disabled,
  canDuplicate,
  canRemove,
  onChange,
  onDuplicate,
  onRemove,
  onApply,
}: Props) {
  const { t } = useTranslation();
  const set = (change: Partial<Row>) => onChange({ ...row, ...change });
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3 rounded-lg border border-border bg-card p-3"
    >
      <div className="flex items-center gap-2">
        <span className="w-7 text-sm text-muted-foreground">{index + 1}</span>
        <Input
          aria-label={t("common:bulkCreate.titleRow", { number: index + 1 })}
          value={row.title}
          onChange={(e) => set({ title: e.target.value })}
          placeholder={t("common:bulkCreate.title")}
          maxLength={500}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={!canDuplicate}
          onClick={onDuplicate}
          aria-label={t("common:bulkCreate.duplicateRow", {
            number: index + 1,
          })}
        >
          <Copy className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={!canRemove}
          onClick={onRemove}
          aria-label={t("common:bulkCreate.removeRow", { number: index + 1 })}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-xs">
          {t("common:bulkCreate.status")}
          <select
            className={selectClass}
            value={row.status}
            onChange={(e) => set({ status: e.target.value })}
          >
            <option value="">{t("common:bulkCreate.select")}</option>
            {columns.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t("common:bulkCreate.priority")}
          <select
            className={selectClass}
            value={row.priority}
            onChange={(e) =>
              set({ priority: e.target.value as Row["priority"] })
            }
          >
            {["no-priority", "low", "medium", "high", "urgent"].map((p) => (
              <option key={p} value={p}>
                {getPriorityLabel(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t("common:bulkCreate.assignee")} *
          <select
            className={selectClass}
            value={row.userId}
            onChange={(e) =>
              set({
                userId: e.target.value,
                collaboratorIds: row.collaboratorIds.filter(
                  (id) => id !== e.target.value,
                ),
              })
            }
          >
            <option value="">{t("common:bulkCreate.select")}</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-muted-foreground">
          {t("common:bulkCreate.details")}
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-xs sm:col-span-2">
            {t("common:bulkCreate.description")}
            <textarea
              className="min-h-16 w-full rounded-md border border-input bg-background p-2 text-sm"
              value={row.description}
              onChange={(e) => set({ description: e.target.value })}
            />
          </label>
          <label className="text-xs">
            {t("common:bulkCreate.startDate")}
            <Input
              type="date"
              value={row.startDate}
              onChange={(e) => set({ startDate: e.target.value })}
            />
          </label>
          <label className="text-xs">
            {t("common:bulkCreate.dueDate")}
            <Input
              type="date"
              value={row.dueDate}
              onChange={(e) => set({ dueDate: e.target.value })}
            />
          </label>
          <div>
            <span className="text-xs">
              {t("common:bulkCreate.collaborators")}
            </span>
            <CreateTaskCollaboratorsPicker
              options={members}
              assigneeId={row.userId}
              value={row.collaboratorIds}
              onChange={(collaboratorIds) => set({ collaboratorIds })}
            />
          </div>
          <fieldset>
            <legend className="text-xs">{t("common:bulkCreate.labels")}</legend>
            <div className="max-h-28 overflow-auto">
              {labels.map((l) => (
                <label
                  key={l.id}
                  className="mr-3 inline-flex items-center gap-1 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={row.labelIds.includes(l.id)}
                    onChange={(e) =>
                      set({
                        labelIds: e.target.checked
                          ? [...row.labelIds, l.id]
                          : row.labelIds.filter((id) => id !== l.id),
                      })
                    }
                  />
                  {l.name}
                </label>
              ))}
            </div>
          </fieldset>
          {fields.map((field) => (
            <label key={field.id} className="text-xs">
              {field.name}
              {field.required ? " *" : ""}
              {field.type === "dropdown" || field.type === "boolean" ? (
                <select
                  className={selectClass}
                  value={row.customFields[field.id] ?? ""}
                  onChange={(e) =>
                    set({
                      customFields: {
                        ...row.customFields,
                        [field.id]: e.target.value,
                      },
                    })
                  }
                >
                  <option value="">{t("common:bulkCreate.select")}</option>
                  {(field.type === "boolean"
                    ? ["true", "false"]
                    : (field.options ?? [])
                  ).map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              ) : field.type === "multiselect" ? (
                <select
                  multiple
                  className="min-h-20 w-full rounded-md border border-input bg-background p-2 text-sm"
                  value={(() => {
                    try {
                      return JSON.parse(
                        row.customFields[field.id] || "[]",
                      ) as string[];
                    } catch {
                      return [];
                    }
                  })()}
                  onChange={(e) =>
                    set({
                      customFields: {
                        ...row.customFields,
                        [field.id]: JSON.stringify(
                          Array.from(e.target.selectedOptions, (o) => o.value),
                        ),
                      },
                    })
                  }
                >
                  {(field.options ?? []).map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  type={
                    field.type === "date" || field.type === "number"
                      ? field.type
                      : "text"
                  }
                  value={row.customFields[field.id] ?? ""}
                  onChange={(e) =>
                    set({
                      customFields: {
                        ...row.customFields,
                        [field.id]: e.target.value,
                      },
                    })
                  }
                />
              )}
            </label>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={onApply}>
            {t("common:bulkCreate.applyAll")}
          </Button>
        </div>
      </details>
    </fieldset>
  );
}
