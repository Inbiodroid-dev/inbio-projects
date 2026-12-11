-- Until now an event without a saved rule fell back to a column chosen in
-- code, so the workflow editor showed nothing while tasks still moved. Rules
-- are now the only source: this migration saves, for every existing project,
-- the rule each event was already following, so behavior does not change.

-- Keep the most recently updated rule when an event was saved more than once.
DELETE FROM "workflow_rule" AS duplicate
USING "workflow_rule" AS kept
WHERE duplicate."project_id" = kept."project_id"
	AND duplicate."integration_type" = kept."integration_type"
	AND duplicate."event_type" = kept."event_type"
	AND (duplicate."updated_at", duplicate."id") < (kept."updated_at", kept."id");--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_rule_project_integration_event_unique" ON "workflow_rule" USING btree ("project_id","integration_type","event_type");--> statement-breakpoint
-- A repository's legacy statusTransitions override the built-in column for
-- the events they name. The config is text and may not parse, so the value is
-- read with a pattern; the oldest integration of each type wins.
WITH defaults ("integration_type", "event_type", "config_key", "slug") AS (
	VALUES
		('github', 'branch_push', 'onBranchPush', 'in-progress'),
		('github', 'pr_opened', 'onPROpen', 'in-review'),
		('github', 'pr_merged', 'onPRMerge', 'done'),
		('github', 'pr_closed', 'onPRClose', 'in-progress'),
		('github', 'issue_opened', NULL, 'to-do'),
		('github', 'issue_closed', NULL, 'done'),
		('github', 'issue_reopened', NULL, 'to-do'),
		('gitea', 'branch_push', 'onBranchPush', 'in-progress'),
		('gitea', 'pr_opened', 'onPROpen', 'in-review'),
		('gitea', 'pr_merged', 'onPRMerge', 'done'),
		('gitea', 'issue_opened', NULL, 'to-do'),
		('gitea', 'issue_closed', NULL, 'done'),
		('gitea', 'issue_reopened', NULL, 'to-do'),
		('gitlab', 'branch_push', 'onBranchPush', 'in-progress'),
		('gitlab', 'pr_opened', 'onPROpen', 'in-review'),
		('gitlab', 'pr_merged', 'onPRMerge', 'done'),
		('gitlab', 'issue_opened', NULL, 'to-do'),
		('gitlab', 'issue_closed', NULL, 'done'),
		('gitlab', 'issue_reopened', NULL, 'to-do')
),
first_integration AS (
	SELECT DISTINCT ON ("project_id", "type") "project_id", "type", "config"
	FROM "integration"
	ORDER BY "project_id", "type", "created_at", "id"
),
wanted AS (
	SELECT
		p."id" AS "project_id",
		d."integration_type",
		d."event_type",
		COALESCE(
			substring(
				i."config"
				from '"' || d."config_key" || '"[[:space:]]*:[[:space:]]*"([^"]+)"'
			),
			d."slug"
		) AS "slug"
	FROM "project" p
	CROSS JOIN defaults d
	LEFT JOIN first_integration i
		ON i."project_id" = p."id" AND i."type" = d."integration_type"
)
INSERT INTO "workflow_rule" ("id", "project_id", "integration_type", "event_type", "column_id")
SELECT gen_random_uuid()::text, w."project_id", w."integration_type", w."event_type", c."id"
FROM wanted w
JOIN "column" c ON c."project_id" = w."project_id" AND c."slug" = w."slug"
ON CONFLICT ("project_id", "integration_type", "event_type") DO NOTHING;
