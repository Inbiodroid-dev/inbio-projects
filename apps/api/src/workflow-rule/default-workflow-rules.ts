import db from "../database";
import { workflowRuleTable } from "../database/schema";

type Database = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

type DefaultRule = { eventType: string; slug: string };

const SHARED_RULES: DefaultRule[] = [
  { eventType: "branch_push", slug: "in-progress" },
  { eventType: "pr_opened", slug: "in-review" },
  { eventType: "pr_merged", slug: "done" },
  { eventType: "issue_opened", slug: "to-do" },
  { eventType: "issue_closed", slug: "done" },
  { eventType: "issue_reopened", slug: "to-do" },
];

// Every project starts with these rules saved, so the workflow editor shows
// what actually happens. Migration 0072 seeds them for existing projects.
export const DEFAULT_WORKFLOW_RULES: Record<string, DefaultRule[]> = {
  github: [...SHARED_RULES, { eventType: "pr_closed", slug: "in-progress" }],
  gitea: SHARED_RULES,
  gitlab: SHARED_RULES,
};

export async function seedDefaultWorkflowRules(
  database: Database,
  projectId: string,
  columns: { id: string; slug: string }[],
) {
  const columnIds = new Map(columns.map((column) => [column.slug, column.id]));
  const rows = Object.entries(DEFAULT_WORKFLOW_RULES).flatMap(
    ([integrationType, rules]) =>
      rules.flatMap(({ eventType, slug }) => {
        const columnId = columnIds.get(slug);
        return columnId
          ? [{ projectId, integrationType, eventType, columnId }]
          : [];
      }),
  );
  if (rows.length === 0) return;
  await database.insert(workflowRuleTable).values(rows).onConflictDoNothing();
}
