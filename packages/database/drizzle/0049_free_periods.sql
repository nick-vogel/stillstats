-- A return to Pro no longer fills the days a channel was Free (stillstats#17, Nick's decision of
-- 2026-11-28). An unpicked channel's history stays readable for 30 days, and a pick resumed the
-- download from the newest report stored, so a user with 8 channels and one Block could swap 4 out
-- and 4 in every 28 days and keep a whole history on all 8 from the 60 days of reports Google
-- holds. free_periods keeps each time a channel was Free after being Pro, past the return that
-- deletes its pro_ends row and past the history purge, and the worker stores no report of a day
-- inside one.
--
-- Every leave of Pro writes the channel's pro_ends row and every return deletes it: the pick, the
-- unpick and its promotion, a grant's fill and end, and a subscription's turn to paid, cut and end
-- (0044, 0045, 0047, 0048), each in its own scope and definer role. A trigger on pro_ends records
-- the period in every one of them, with no copy of their bodies, and in any later one:
--   - An insert, or a new ended_at, opens a period at ended_at, unless the channel has one open.
--     ended_at is the time Pro ended: the unpick's clock, Stripe's end, the grant's end date.
--   - A delete closes the open period at the scope's clock, app.now, the time of the turn, not of
--     the pick: a pick kept through an end turns Pro again with its old picked_at. A channel's
--     deletion cascades its periods away with it.
--   - The history purge updates only purge_after, so it fires nothing.
--   - Each write deletes the channel's periods that closed more than 60 days before it, since
--     Google holds a report 60 days, and no report of an older period's days is still listed.
CREATE ROLE "app_free_period";--> statement-breakpoint
CREATE TABLE "free_periods" (
	"left_at" timestamp with time zone NOT NULL,
	"returned_at" timestamp with time zone,
	"channel_id" uuid NOT NULL,
	CONSTRAINT "free_periods_returned" CHECK ("free_periods"."returned_at" >= "free_periods"."left_at")
);
--> statement-breakpoint
ALTER TABLE "free_periods" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "free_periods" ADD CONSTRAINT "free_periods_channel_id_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."channels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "free_periods_channel_id_idx" ON "free_periods" USING btree ("channel_id");--> statement-breakpoint
CREATE UNIQUE INDEX "free_periods_open_idx" ON "free_periods" USING btree ("channel_id") WHERE "free_periods"."returned_at" is null;--> statement-breakpoint
CREATE POLICY "free_periods_web" ON "free_periods" AS PERMISSIVE FOR ALL TO "app_web" USING ((nullif(current_setting('app.scope', true), '') = 'user' and "free_periods"."channel_id" in (select m.channel_id from memberships m where m.user_id = nullif(current_setting('app.user_id', true), '')))) WITH CHECK ((nullif(current_setting('app.scope', true), '') = 'user' and "free_periods"."channel_id" in (select m.channel_id from memberships m where m.user_id = nullif(current_setting('app.user_id', true), ''))));--> statement-breakpoint
CREATE POLICY "free_periods_worker" ON "free_periods" AS PERMISSIVE FOR ALL TO "app_worker" USING ((nullif(current_setting('app.scope', true), '') = 'channel' and "free_periods"."channel_id" = nullif(current_setting('app.channel_id', true), '')::uuid)) WITH CHECK ((nullif(current_setting('app.scope', true), '') = 'channel' and "free_periods"."channel_id" = nullif(current_setting('app.channel_id', true), '')::uuid));--> statement-breakpoint
CREATE POLICY "free_periods_free_period" ON "free_periods" AS PERMISSIVE FOR ALL TO "app_free_period" USING (true) WITH CHECK (true);--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON free_periods TO app_free_period;--> statement-breakpoint
CREATE FUNCTION record_free_period()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  google_hold constant interval := interval '60 days';
  changed_at constant timestamptz :=
    coalesce(nullif(current_setting('app.now', true), '')::timestamptz, now());
  period_channel uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    period_channel := OLD.channel_id;
    UPDATE free_periods SET returned_at = greatest(left_at, changed_at)
      WHERE channel_id = period_channel AND returned_at IS NULL;
  ELSE
    period_channel := NEW.channel_id;
    INSERT INTO free_periods (channel_id, left_at) VALUES (period_channel, NEW.ended_at)
      ON CONFLICT (channel_id) WHERE returned_at IS NULL DO NOTHING;
  END IF;
  DELETE FROM free_periods
    WHERE channel_id = period_channel AND returned_at < changed_at - google_hold;
  RETURN NULL;
END
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION record_free_period() FROM PUBLIC;--> statement-breakpoint
-- As in 0030: the migration role gives the function away only to a role it can SET ROLE to, and
-- only when that role may create in the schema. The CREATE privilege is needed for this step alone.
GRANT app_free_period TO app_migrator;--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO app_free_period;--> statement-breakpoint
ALTER FUNCTION record_free_period() OWNER TO app_free_period;--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM app_free_period;--> statement-breakpoint
CREATE TRIGGER pro_ends_free_periods
  AFTER INSERT OR DELETE OR UPDATE OF ended_at ON pro_ends
  FOR EACH ROW EXECUTE FUNCTION record_free_period();--> statement-breakpoint
-- A channel Free now opens its period at the end its pro_ends row holds. Staging and production
-- force row-level security on pro_ends and no policy admits the migration role, so the copy runs
-- with it lifted, as 0040's did. A channel whose purge date the purge cleared before 0040 holds no
-- row, and none can: Pro first shipped on 2026-11-19 (release 2026.11.19), so no history is 30
-- days past its end before this release.
ALTER TABLE pro_ends NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
INSERT INTO free_periods (channel_id, left_at) SELECT channel_id, ended_at FROM pro_ends;--> statement-breakpoint
ALTER TABLE pro_ends FORCE ROW LEVEL SECURITY;
