-- Every task is a parent task or a subtask. A task with neither mark used to be
-- valid; it is now relabelled as a parent task so nothing existing is rejected.
UPDATE "task" SET "is_parent_task" = true
WHERE "is_parent_task" = false
  AND NOT EXISTS (
    SELECT 1 FROM "task_relation" "relation"
    WHERE "relation"."relation_type" = 'subtask'
      AND "relation"."target_task_id" = "task"."id"
  );
--> statement-breakpoint
-- The subtask link lives in task_relation, so a partial index or CHECK on task
-- cannot see it. A deferred constraint trigger checks at commit instead, after
-- a task and its link have both been written in the same transaction.
CREATE FUNCTION "task_require_parent_or_subtask"() RETURNS trigger AS $$
DECLARE
  checked_id text;
BEGIN
  IF TG_TABLE_NAME = 'task' THEN
    checked_id := NEW."id";
  ELSE
    IF OLD."relation_type" <> 'subtask' THEN
      RETURN NULL;
    END IF;
    checked_id := OLD."target_task_id";
  END IF;
  IF EXISTS (
    SELECT 1 FROM "task" "t"
    WHERE "t"."id" = checked_id
      AND NOT "t"."is_parent_task"
      AND NOT EXISTS (
        SELECT 1 FROM "task_relation" "relation"
        WHERE "relation"."relation_type" = 'subtask'
          AND "relation"."target_task_id" = "t"."id"
      )
  ) THEN
    RAISE EXCEPTION 'A task must be a parent task or a subtask'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'task_parent_or_subtask';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "task_parent_or_subtask"
  AFTER INSERT OR UPDATE OF "is_parent_task" ON "task"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "task_require_parent_or_subtask"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "task_relation_keeps_parent"
  AFTER DELETE ON "task_relation"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "task_require_parent_or_subtask"();
