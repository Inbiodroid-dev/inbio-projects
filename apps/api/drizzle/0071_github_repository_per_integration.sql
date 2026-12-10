ALTER TABLE "integration" DROP CONSTRAINT "integration_project_type_unique";--> statement-breakpoint
ALTER TABLE "integration" ADD COLUMN "repository_id" bigint;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "integration_id" text;--> statement-breakpoint
-- The repository ID lives in the integration's JSON config, which is stored as
-- text and is not guaranteed to parse. A pattern match copies it without
-- casting the whole config, so one malformed row cannot fail the migration.
-- Legacy integrations that were never re-verified have no repository ID and
-- stay null until a repository administrator reconnects them.
UPDATE "integration"
SET "repository_id" = substring("config" from '"repositoryId"[[:space:]]*:[[:space:]]*([0-9]{1,18})[^0-9]')::bigint
WHERE "type" = 'github'
	AND "config" ~ '"repositoryId"[[:space:]]*:[[:space:]]*[0-9]{1,18}[^0-9]';--> statement-breakpoint
-- A task that already has a GitHub issue belongs to that issue's repository.
-- If a task somehow has issues from more than one integration, the oldest link
-- wins; only integrations of the task's own project are considered.
UPDATE "task" AS t
SET "integration_id" = link."integration_id"
FROM (
	SELECT DISTINCT ON (el."task_id") el."task_id", el."integration_id"
	FROM "external_link" el
	JOIN "integration" i ON i."id" = el."integration_id"
	JOIN "task" lt ON lt."id" = el."task_id"
	WHERE el."resource_type" = 'issue'
		AND i."type" = 'github'
		AND i."project_id" = lt."project_id"
	ORDER BY el."task_id", el."created_at", el."id"
) AS link
WHERE t."id" = link."task_id";--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_integration_id_integration_id_fk" FOREIGN KEY ("integration_id") REFERENCES "public"."integration"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "integration_project_type_unique" ON "integration" USING btree ("project_id","type") WHERE "integration"."type" <> 'github';--> statement-breakpoint
CREATE UNIQUE INDEX "integration_project_repository_unique" ON "integration" USING btree ("project_id","repository_id") WHERE "integration"."type" = 'github';--> statement-breakpoint
CREATE INDEX "task_integrationId_idx" ON "task" USING btree ("integration_id");
