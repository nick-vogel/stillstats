-- The layout preference, stillstats#126: the creator's current layout, from which the web app reads
-- the metric set and the Audience and Retention switches. This is an expand release
-- (docs/deploy.md): the view column stays, as the previous release's images read it, and a later
-- remove release drops it. Each user who exists now gets a layout: Revenue only for a Revenue only
-- view, Everything for every other user, a never-set view and a user with no preferences row
-- included. A user created after this has none, and the web app asks them to choose one.
ALTER TABLE "preferences" ADD COLUMN "layout" jsonb;--> statement-breakpoint
ALTER TABLE "preferences" ADD CONSTRAINT "preferences_layout" CHECK (jsonb_typeof("preferences"."layout") = 'object');--> statement-breakpoint
-- The JSON is the shared built-in layouts' (packages/api-types/src/layouts.ts), which
-- test/layout-migration.test.ts keeps in step. Staging and production force row-level security on
-- users and preferences and no policy admits the migration role, so the fill runs with it lifted,
-- as 0049's copy did.
ALTER TABLE users NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE preferences NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
INSERT INTO preferences (user_id, layout)
SELECT u.id, CASE WHEN p.view = 'revenue'
  THEN '{"version":1,"cards":[{"type":"revenue","width":4},{"type":"getMoreViews","width":4},{"type":"charts","width":12},{"type":"numbersTable","width":12}],"audience":false,"retention":false,"from":{"builtIn":"revenue_only"}}'
  ELSE '{"version":1,"cards":[{"type":"engagedViews","width":4},{"type":"watchTime","width":4},{"type":"revenue","width":4},{"type":"views","width":4},{"type":"subscribersGained","width":4},{"type":"averageViewDuration","width":4},{"type":"impressions","width":6},{"type":"ctr","width":6},{"type":"getMoreViews","width":4},{"type":"charts","width":12},{"type":"numbersTable","width":12}],"audience":true,"retention":true,"from":{"builtIn":"everything"}}'
  END::jsonb
FROM users u LEFT JOIN preferences p ON p.user_id = u.id
ON CONFLICT (user_id) DO UPDATE SET layout = excluded.layout;--> statement-breakpoint
ALTER TABLE preferences FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE users FORCE ROW LEVEL SECURITY;
