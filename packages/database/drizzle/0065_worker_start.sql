CREATE TABLE "worker_start" (
	"only_row" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"version" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	CONSTRAINT "worker_start_only_row" CHECK ("worker_start"."only_row")
);
--> statement-breakpoint
ALTER TABLE "worker_start" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "worker_start_worker_system_select" ON "worker_start" AS PERMISSIVE FOR SELECT TO "app_worker" USING ((nullif(current_setting('app.scope', true), '') = 'system'));--> statement-breakpoint
CREATE POLICY "worker_start_worker_system_insert" ON "worker_start" AS PERMISSIVE FOR INSERT TO "app_worker" WITH CHECK ((nullif(current_setting('app.scope', true), '') = 'system'));--> statement-breakpoint
CREATE POLICY "worker_start_worker_system_update" ON "worker_start" AS PERMISSIVE FOR UPDATE TO "app_worker" USING ((nullif(current_setting('app.scope', true), '') = 'system')) WITH CHECK ((nullif(current_setting('app.scope', true), '') = 'system'));--> statement-breakpoint
CREATE POLICY "worker_start_migrator_select" ON "worker_start" AS PERMISSIVE FOR SELECT TO "app_migrator" USING (true);