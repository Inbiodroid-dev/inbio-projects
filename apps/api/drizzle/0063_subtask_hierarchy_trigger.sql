-- Enforces a single-level, single-parent subtask hierarchy in the database.
-- Validation-only: it checks rows written from now on and never rewrites or
-- deletes existing relations, so installations that already hold data outside
-- these rules can still upgrade. Existing violations are left untouched.
CREATE OR REPLACE FUNCTION enforce_subtask_hierarchy() RETURNS trigger AS $$
BEGIN
  IF NEW.relation_type <> 'subtask' THEN
    RETURN NEW;
  END IF;

  IF NEW.source_task_id = NEW.target_task_id THEN
    RAISE EXCEPTION 'subtask_hierarchy: a task cannot be its own subtask'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Serialize concurrent writers on the same tasks. Ordered by id so two
  -- sessions locking the same pair cannot deadlock.
  PERFORM 1 FROM task
    WHERE id IN (NEW.source_task_id, NEW.target_task_id)
    ORDER BY id
    FOR UPDATE;

  IF EXISTS (
    SELECT 1 FROM task_relation
    WHERE relation_type = 'subtask'
      AND target_task_id = NEW.source_task_id
      AND id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'subtask_hierarchy: a subtask cannot be the parent of another task'
      USING ERRCODE = 'check_violation';
  END IF;

  IF EXISTS (
    SELECT 1 FROM task_relation
    WHERE relation_type = 'subtask'
      AND source_task_id = NEW.target_task_id
      AND id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'subtask_hierarchy: a task with subtasks cannot become a subtask'
      USING ERRCODE = 'check_violation';
  END IF;

  IF EXISTS (
    SELECT 1 FROM task_relation
    WHERE relation_type = 'subtask'
      AND target_task_id = NEW.target_task_id
      AND id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'subtask_hierarchy: a subtask can only have one parent'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS task_relation_subtask_hierarchy ON task_relation;
--> statement-breakpoint
CREATE TRIGGER task_relation_subtask_hierarchy
  BEFORE INSERT OR UPDATE OF source_task_id, target_task_id, relation_type
  ON task_relation
  FOR EACH ROW EXECUTE FUNCTION enforce_subtask_hierarchy();
