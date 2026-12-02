-- A subtask can only be helped by people who also collaborate on its parent.
-- Collaborators on subtasks (such as the previous holders left by migration
-- 0066) who are missing from the parent are added to it. Only subtasks in the
-- parent's own project are handled: those people are known to be able to open
-- it. The parent's assignee is never added as a collaborator.
INSERT INTO "task_collaborator" ("id", "task_id", "user_id")
SELECT gen_random_uuid()::text, missing."parent_id", missing."user_id"
FROM (
	SELECT DISTINCT r."source_task_id" AS "parent_id", tc."user_id"
	FROM "task_relation" r
	JOIN "task" parent ON parent."id" = r."source_task_id"
	JOIN "task" child ON child."id" = r."target_task_id"
	JOIN "task_collaborator" tc ON tc."task_id" = child."id"
	WHERE r."relation_type" = 'subtask'
		AND child."project_id" = parent."project_id"
		AND tc."user_id" IS DISTINCT FROM parent."assignee_id"
		AND NOT EXISTS (
			SELECT 1 FROM "task_collaborator" pc
			WHERE pc."task_id" = parent."id" AND pc."user_id" = tc."user_id"
		)
) missing
ON CONFLICT DO NOTHING;
