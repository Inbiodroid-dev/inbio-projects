import { useTranslation } from "react-i18next";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDeleteWorkflowRule } from "@/hooks/mutations/workflow-rule/use-delete-workflow-rule";
import { useUpsertWorkflowRule } from "@/hooks/mutations/workflow-rule/use-upsert-workflow-rule";
import { toast } from "@/lib/toast";

const NO_RULE = "none";

type WorkflowRuleRowProps = {
  projectId: string;
  integrationType: string;
  eventType: string;
  columns: { id: string; name: string }[];
  rule: { id: string; columnId: string } | undefined;
};

/** One integration event and the column it moves tasks to, or none. */
export default function WorkflowRuleRow({
  projectId,
  integrationType,
  eventType,
  columns,
  rule,
}: WorkflowRuleRowProps) {
  const { t } = useTranslation();
  const { mutateAsync: upsertRule } = useUpsertWorkflowRule();
  const { mutateAsync: deleteRule } = useDeleteWorkflowRule();
  const label = t(`settings:workflowEditor.events.${eventType}`);
  const selected = columns.find((column) => column.id === rule?.columnId);

  const onChange = async (value: string | null) => {
    if (!value || value === (rule?.columnId ?? NO_RULE)) return;
    try {
      if (value === NO_RULE) {
        if (rule) await deleteRule({ id: rule.id, projectId });
        toast.success(t("settings:workflowEditor.toastCleared"));
        return;
      }
      await upsertRule({
        projectId,
        data: { integrationType, eventType, columnId: value },
      });
      toast.success(t("settings:workflowEditor.toastUpdated"));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:workflowEditor.toastError"),
      );
    }
  };

  return (
    <div className="flex items-center justify-between gap-4 p-3 border border-border rounded-md bg-sidebar">
      <span className="text-sm">{label}</span>
      <Select value={selected ? selected.id : NO_RULE} onValueChange={onChange}>
        <SelectTrigger className="w-48 h-8 text-sm" aria-label={label}>
          <SelectValue>
            {selected?.name ?? t("settings:workflowEditor.noRule")}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_RULE}>
            {t("settings:workflowEditor.noRule")}
          </SelectItem>
          {columns.map((column) => (
            <SelectItem key={column.id} value={column.id}>
              {column.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
