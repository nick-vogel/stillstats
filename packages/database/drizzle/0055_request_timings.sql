CREATE TABLE "request_timings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"finished_at" timestamp with time zone NOT NULL,
	"method" text NOT NULL,
	"route" text NOT NULL,
	"status" integer NOT NULL,
	"total_ms" double precision NOT NULL,
	"reads" jsonb NOT NULL,
	CONSTRAINT "request_timings_total_ms" CHECK ("request_timings"."total_ms" >= 0),
	CONSTRAINT "request_timings_reads" CHECK (jsonb_typeof("request_timings"."reads") = 'array')
);
--> statement-breakpoint
ALTER TABLE "request_timings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "request_timings_finished_at_idx" ON "request_timings" USING btree ("finished_at");--> statement-breakpoint
CREATE POLICY "request_timings_anonymous_insert" ON "request_timings" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK ((nullif(current_setting('app.scope', true), '') = 'anonymous'));--> statement-breakpoint
CREATE POLICY "request_timings_admin_select" ON "request_timings" AS PERMISSIVE FOR SELECT TO "app_web" USING ((nullif(current_setting('app.scope', true), '') = 'admin'));--> statement-breakpoint
CREATE POLICY "request_timings_worker_system_delete" ON "request_timings" AS PERMISSIVE FOR DELETE TO "app_worker" USING ((nullif(current_setting('app.scope', true), '') = 'system' and "request_timings"."finished_at" < ((nullif(current_setting('app.now', true), '')::timestamptz at time zone 'UTC') - interval '30 days') at time zone 'UTC'));