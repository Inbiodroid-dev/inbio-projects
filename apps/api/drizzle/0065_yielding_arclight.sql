ALTER TABLE "project" ADD COLUMN "lead_id" text;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_lead_id_user_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "project_lead_id_idx" ON "project" USING btree ("lead_id");--> statement-breakpoint
-- Existing projects get their workspace's owner (earliest to join, if several)
-- as lead; projects in a workspace without an owner stay unassigned.
UPDATE "project" SET "lead_id" = (
	SELECT wm."user_id" FROM "workspace_member" wm
	WHERE wm."workspace_id" = "project"."workspace_id"
		AND 'owner' = ANY(string_to_array(replace(wm."role", ' ', ''), ','))
	ORDER BY wm."joined_at", wm."id"
	LIMIT 1
) WHERE "lead_id" IS NULL;
