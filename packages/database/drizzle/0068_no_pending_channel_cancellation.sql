-- The end of the channel deletion's subscription cancellation, stillstats#52. Since the release of
-- blocks (0041), only an account deletion cancels a subscription, and no code writes
-- subscription_cancellations. From this release on, no worker reads it either, so a row still
-- there would name a subscription that nothing cancels: Stripe would keep charging for a deleted
-- channel, with no alarm. This stops the release while one is pending, and the images that still
-- drain the table keep running. It changes nothing. A later release drops the table.
--
-- Staging and production force row-level security on the table and no policy admits the migration
-- role, so it reads with that lifted, as 0051's fill did. A stopped migration rolls that back too.
-- The message counts the rows and names none, since a release's log is public.
ALTER TABLE subscription_cancellations NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
DECLARE
  pending integer;
BEGIN
  SELECT count(*) INTO pending FROM subscription_cancellations;
  IF pending > 0 THEN
    RAISE EXCEPTION 'subscription_cancellations holds % pending row(s), so this release stops here and changed nothing', pending
      USING HINT = 'Each row names a subscription that a deleted channel paid for. Cancel and refund each one in Stripe, delete its row, then run the release again (stillstats#52).';
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE subscription_cancellations FORCE ROW LEVEL SECURITY;
