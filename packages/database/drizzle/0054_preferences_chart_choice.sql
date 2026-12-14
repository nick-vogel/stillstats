-- The chart choice becomes a set, stillstats#289, the expand step. A null column means no set
-- saved, and the web app reads the old chart_card as a set of one. The database checks only that
-- the column holds an array; the API checks its chart names, so a new chart needs no migration.
-- The column is new, so the previous release's images, which never name it, keep working. The
-- web app keeps writing chart_card beside it until the contract step, stillstats#298.
ALTER TABLE "preferences" ADD COLUMN "chart_choice" jsonb;--> statement-breakpoint
ALTER TABLE "preferences" ADD CONSTRAINT "preferences_chart_choice" CHECK (jsonb_typeof("preferences"."chart_choice") = 'array');