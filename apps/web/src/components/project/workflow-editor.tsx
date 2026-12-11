import { useTranslation } from "react-i18next";
import { useGetColumns } from "@/hooks/queries/column/use-get-columns";
import { useGetWorkflowRules } from "@/hooks/queries/workflow-rule/use-get-workflow-rules";
import WorkflowRuleRow from "./workflow-rule-row";

const EVENT_TYPES = [
  "branch_push",
  "pr_opened",
  "pr_merged",
  "pr_closed",
  "issue_opened",
  "issue_closed",
  "issue_reopened",
] as const;

// Only the GitHub plugin acts on a pull request closed without merging.
const GITHUB_ONLY_EVENT_TYPES: ReadonlyArray<string> = ["pr_closed"];

type WorkflowEditorProps = {
  projectId: string;
};

export default function WorkflowEditor({ projectId }: WorkflowEditorProps) {
  const { t } = useTranslation();
  const { data: columns, isLoading: columnsLoading } = useGetColumns(projectId);
  const { data: rules, isLoading: rulesLoading } =
    useGetWorkflowRules(projectId);

  if (columnsLoading || rulesLoading) {
    return (
      <div className="text-sm text-muted-foreground">
        {t("settings:workflowEditor.loading")}
      </div>
    );
  }

  if (!columns || columns.length === 0) {
    return (
      <div className="text-sm text-muted-foreground">
        {t("settings:workflowEditor.createColumnsFirst")}
      </div>
    );
  }

  const renderRuleSection = (
    integrationType: "github" | "gitea" | "gitlab",
    headingKey: "githubHeading" | "giteaHeading" | "gitlabHeading",
    hintKey: "githubHint" | "giteaHint" | "gitlabHint",
  ) => (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-medium">
          {t(`settings:workflowEditor.${headingKey}`)}
        </h3>
        <p className="text-xs text-muted-foreground">
          {t(`settings:workflowEditor.${hintKey}`)}
        </p>
      </div>

      <div className="space-y-2">
        {EVENT_TYPES.filter(
          (eventType) =>
            integrationType === "github" ||
            !GITHUB_ONLY_EVENT_TYPES.includes(eventType),
        ).map((eventType) => (
          <WorkflowRuleRow
            key={`${integrationType}-${eventType}`}
            projectId={projectId}
            integrationType={integrationType}
            eventType={eventType}
            columns={columns}
            rule={rules?.find(
              (r) =>
                r.integrationType === integrationType &&
                r.eventType === eventType,
            )}
          />
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-10">
      {renderRuleSection("github", "githubHeading", "githubHint")}
      {renderRuleSection("gitea", "giteaHeading", "giteaHint")}
      {renderRuleSection("gitlab", "gitlabHeading", "gitlabHint")}
    </div>
  );
}
