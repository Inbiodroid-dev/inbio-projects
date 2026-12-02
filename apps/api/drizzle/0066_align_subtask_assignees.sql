-- A subtask takes its parent's assignee. Only subtasks in the same project as
-- their parent are aligned, because the parent's assignee is known to be able
-- to open that project; the rest are aligned the next time the parent's
-- assignee is set. Whoever held a subtask stays on it as a collaborator, so
-- nobody loses sight of work they were doing.
INSERT INTO "task_collaborator" ("id", "task_id", "user_id")
SELECT gen_random_uuid()::text, child."id", child."assignee_id"
FROM "task_relation" r
JOIN "task" parent ON parent."id" = r."source_task_id"
JOIN "task" child ON child."id" = r."target_task_id"
WHERE r."relation_type" = 'subtask'
	AND child."project_id" = parent."project_id"
	AND parent."assignee_id" IS NOT NULL
	AND child."assignee_id" IS NOT NULL
	AND child."assignee_id" <> parent."assignee_id"
ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "task" AS child
SET "assignee_id" = parent."assignee_id"
FROM "task_relation" r
JOIN "task" parent ON parent."id" = r."source_task_id"
WHERE r."target_task_id" = child."id"
	AND r."relation_type" = 'subtask'
	AND child."project_id" = parent."project_id"
	AND parent."assignee_id" IS NOT NULL
	AND child."assignee_id" IS DISTINCT FROM parent."assignee_id";--> statement-breakpoint
-- Nobody is both the assignee and a collaborator of the same task.
DELETE FROM "task_collaborator" tc
USING "task" t
WHERE tc."task_id" = t."id" AND tc."user_id" = t."assignee_id";
