CREATE TABLE "task_recurrence" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"created_by" text,
	"frequency" text NOT NULL,
	"interval" integer DEFAULT 1 NOT NULL,
	"weekdays" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"month_day" integer,
	"time_zone" text DEFAULT 'UTC' NOT NULL,
	"start_time" text DEFAULT '00:00' NOT NULL,
	"anchor_at" timestamp NOT NULL,
	"duration_minutes" integer NOT NULL,
	"template" jsonb NOT NULL,
	"next_run_at" timestamp NOT NULL,
	"last_run_at" timestamp,
	"occurrences_created" integer DEFAULT 0 NOT NULL,
	"ends_at" timestamp,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "task_recurrence_interval_positive" CHECK ("task_recurrence"."interval" >= 1),
	CONSTRAINT "task_recurrence_month_day_range" CHECK ("task_recurrence"."month_day" is null or "task_recurrence"."month_day" = -1 or "task_recurrence"."month_day" between 1 and 31)
);
--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "recurrence_id" text;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "recurrence_occurrence" timestamp;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "pending_setup" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "task_recurrence" ADD CONSTRAINT "task_recurrence_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "task_recurrence" ADD CONSTRAINT "task_recurrence_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "task_recurrence_projectId_idx" ON "task_recurrence" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "task_recurrence_due_idx" ON "task_recurrence" USING btree ("next_run_at") WHERE "task_recurrence"."enabled";--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_recurrence_id_task_recurrence_id_fk" FOREIGN KEY ("recurrence_id") REFERENCES "public"."task_recurrence"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "task_recurrenceId_idx" ON "task" USING btree ("recurrence_id");--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_recurrence_occurrence_unique" UNIQUE("recurrence_id","recurrence_occurrence");