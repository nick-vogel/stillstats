-- The channel summary's two new preferences, stillstats#276: whether each metric card shows its
-- change against the earlier range, and how the charts group their days. One migration for both,
-- so no two tickets of stillstats#245 add one each. A null column means the default, on and by
-- day, which the API's answer fills in, so a user from before this needs no fill. The columns are
-- new, so the previous release's images, which never name them, keep working, and no remove
-- release follows.
ALTER TABLE "preferences" ADD COLUMN "compare_to_earlier_range" boolean;--> statement-breakpoint
ALTER TABLE "preferences" ADD COLUMN "chart_grouping" text;--> statement-breakpoint
ALTER TABLE "preferences" ADD CONSTRAINT "preferences_chart_grouping" CHECK ("preferences"."chart_grouping" in ('day', 'week', 'month', 'quarter'));
