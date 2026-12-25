-- The Year report's metric choice, stillstats#678: one row per channel with the metric names its Year
-- report shows, which any member of the channel reads and writes (ADR 0002). It holds no number, and
-- it cascades from its channel. The migration only adds, so the release before it keeps working: its
-- deletion finds the table by the foreign key. The new table needs no fill: migrate-cli forces
-- row-level security on it, and 0001's default privileges grant it to app_web and app_worker.
CREATE TABLE "year_report_metrics" (
	"metrics" text[] NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"channel_id" uuid NOT NULL,
	CONSTRAINT "year_report_metrics_pkey" PRIMARY KEY("channel_id"),
	CONSTRAINT "year_report_metrics_metrics" CHECK (cardinality("year_report_metrics"."metrics") > 0 and "year_report_metrics"."metrics" <@ array['estimatedRevenue', 'engagedViews', 'estimatedMinutesWatched', 'views', 'netSubscribers', 'averageViewDuration', 'averageViewPercentage', 'likes', 'comments', 'shares', 'subscribersGained']::text[])
);
--> statement-breakpoint
ALTER TABLE "year_report_metrics" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "year_report_metrics" ADD CONSTRAINT "year_report_metrics_channel_id_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."channels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "year_report_metrics_web" ON "year_report_metrics" AS PERMISSIVE FOR ALL TO "app_web" USING ((nullif(current_setting('app.scope', true), '') = 'user' and "year_report_metrics"."channel_id" in (select m.channel_id from memberships m where m.user_id = nullif(current_setting('app.user_id', true), '')))) WITH CHECK ((nullif(current_setting('app.scope', true), '') = 'user' and "year_report_metrics"."channel_id" in (select m.channel_id from memberships m where m.user_id = nullif(current_setting('app.user_id', true), ''))));--> statement-breakpoint
CREATE POLICY "year_report_metrics_worker" ON "year_report_metrics" AS PERMISSIVE FOR ALL TO "app_worker" USING ((nullif(current_setting('app.scope', true), '') = 'channel' and "year_report_metrics"."channel_id" = nullif(current_setting('app.channel_id', true), '')::uuid)) WITH CHECK ((nullif(current_setting('app.scope', true), '') = 'channel' and "year_report_metrics"."channel_id" = nullif(current_setting('app.channel_id', true), '')::uuid));