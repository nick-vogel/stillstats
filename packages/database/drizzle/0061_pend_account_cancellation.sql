-- A subscription Stripe holds for a user who has deleted their account (stillstats#671): a Checkout
-- open at the deletion can still be paid, and nothing of the user is left to name it. The webhook,
-- and the deletion itself, pend its cancellation and refund in account_cancellations, as the
-- deletion pends the stored one's.
--
-- Pended once at a time: Stripe sends several events of one payment.
-- Two deletions at once could pend one subscription twice before this, so the oldest is kept. Staging
-- and production force row-level security, and no policy admits the migration role, so the delete
-- runs with it lifted, as in 0041, or it deletes nothing.
ALTER TABLE "account_cancellations" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DELETE FROM "account_cancellations" later
USING "account_cancellations" earlier
WHERE later.stripe_subscription_id = earlier.stripe_subscription_id
  AND (later.created_at, later.id) > (earlier.created_at, earlier.id);--> statement-breakpoint
ALTER TABLE "account_cancellations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "account_cancellations" ADD CONSTRAINT "account_cancellations_stripe_subscription_id_unique" UNIQUE("stripe_subscription_id");--> statement-breakpoint
CREATE POLICY "account_cancellations_billing" ON "account_cancellations" AS PERMISSIVE FOR INSERT TO "app_billing" WITH CHECK ((nullif(current_setting('app.scope', true), '') = 'anonymous'));--> statement-breakpoint
-- Runs as app_billing, which may only insert into the table, so the anonymous scope as app_web still
-- reads and writes no pending cancellation. It answers whether it pended one: false for a
-- subscription already pended, and for one a user's row names, whose owner is still here.
CREATE FUNCTION pend_account_cancellation(cancellation uuid, subscription text, pended_at timestamptz)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  written integer;
BEGIN
  IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'anonymous' THEN
    RAISE EXCEPTION 'pend_account_cancellation runs only in the anonymous scope';
  END IF;

  IF EXISTS (SELECT 1 FROM user_subscriptions WHERE stripe_subscription_id = subscription) THEN
    RETURN false;
  END IF;

  INSERT INTO account_cancellations (id, stripe_subscription_id, created_at)
  VALUES (cancellation, subscription, pended_at)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS written = ROW_COUNT;
  RETURN written = 1;
END
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION pend_account_cancellation(uuid, text, timestamptz) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION pend_account_cancellation(uuid, text, timestamptz) TO app_web;--> statement-breakpoint
GRANT INSERT ON account_cancellations TO app_billing;--> statement-breakpoint
-- As in 0030: the migration role gives the function away only to a role it can SET ROLE to, and
-- only when that role may create in the schema. The CREATE privilege is needed for this step alone.
GRANT CREATE ON SCHEMA public TO app_billing;--> statement-breakpoint
ALTER FUNCTION pend_account_cancellation(uuid, text, timestamptz) OWNER TO app_billing;--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM app_billing;
