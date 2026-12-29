-- The old single chart card becomes a chart choice, stillstats#628: a creator who has not pressed a
-- chart since the set arrived (0054) holds only chart_card, so theirs is written as a set of one.
-- An empty chart_choice is a choice, every chart turned off, so only a null one is filled.
--
-- From this release on, no code names chart_card, and its column and check are gone from the
-- Drizzle schema and from this migration's snapshot, so that a later release can drop them while
-- this one's images run. They stay in the database until then, for the images this release
-- replaces and for a rollback to them. `drizzle-kit generate` no longer sees them: the drop is a
-- migration written by hand, and it repeats this fill first, for a card saved while this one ran.
--
-- Staging and production force row-level security on preferences and no policy admits the migration
-- role, so the fill runs with it lifted, as 0051's did.
ALTER TABLE preferences NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE preferences SET chart_choice = jsonb_build_array(chart_card)
WHERE chart_choice IS NULL AND chart_card IS NOT NULL;--> statement-breakpoint
ALTER TABLE preferences FORCE ROW LEVEL SECURITY;
