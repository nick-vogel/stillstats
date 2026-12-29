-- RPM as a Year report metric, stillstats#698: a stored choice of metrics can name rpm. The check on
-- the names is replaced by one with the same names and that one more, in the migration's own
-- transaction, so no choice is ever stored unchecked. Every stored choice passes it as it is, and no
-- row is written. The release before never names rpm in a save, so its saves pass too, and it draws
-- no card for one it reads, as after a rollback.
ALTER TABLE "year_report_metrics" DROP CONSTRAINT "year_report_metrics_metrics";--> statement-breakpoint
ALTER TABLE "year_report_metrics" ADD CONSTRAINT "year_report_metrics_metrics" CHECK (cardinality("year_report_metrics"."metrics") > 0 and "year_report_metrics"."metrics" <@ array['estimatedRevenue', 'engagedViews', 'estimatedMinutesWatched', 'rpm', 'views', 'netSubscribers', 'averageViewDuration', 'averageViewPercentage', 'likes', 'comments', 'shares', 'subscribersGained']::text[]);