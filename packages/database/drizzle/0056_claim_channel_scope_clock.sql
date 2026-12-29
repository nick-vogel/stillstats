-- claim_channel as 0015 wrote it, with one change: the channel and its owner membership are created
-- at the scope's clock reading, app.now, not at Postgres's now() that the two columns' defaults read
-- (stillstats#540). Each scope pins its clock reading as app.now, so in production the two agree
-- but for the skew between the app host's clock and Postgres's, and a test that moves its clock
-- sees channels it claims at different times keep their order. Postgres's now() stays the fallback
-- for a call with no app.now, as in the later migrations that read it.
-- CREATE OR REPLACE keeps the function's owner, app_claim, and its grants from 0004.
CREATE OR REPLACE FUNCTION claim_channel(claimed_youtube_channel_id text)
RETURNS TABLE (outcome text, channel_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  claimant text := nullif(current_setting('app.user_id', true), '');
  claimed_at timestamptz := coalesce(nullif(current_setting('app.now', true), '')::timestamptz, now());
  claimed uuid;
BEGIN
  IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'user' OR claimant IS NULL THEN
    RAISE EXCEPTION 'claim_channel runs only in a user scope';
  END IF;

  SELECT c.id INTO claimed FROM channels c WHERE c.youtube_channel_id = claimed_youtube_channel_id;

  IF claimed IS NULL THEN
    claimed := gen_random_uuid();
    BEGIN
      INSERT INTO channels (id, youtube_channel_id, created_at)
      VALUES (claimed, claimed_youtube_channel_id, claimed_at);
    EXCEPTION WHEN unique_violation THEN
      -- Another claim of the same channel committed first.
      RETURN QUERY SELECT 'channel_held_elsewhere', NULL::uuid;
      RETURN;
    END;
    INSERT INTO memberships (user_id, channel_id, role, created_at)
    VALUES (claimant, claimed, 'owner', claimed_at);
    RETURN QUERY SELECT 'created', claimed;
  ELSIF EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.channel_id = claimed AND m.user_id = claimant AND m.role = 'owner'
  ) THEN
    RETURN QUERY SELECT 'held', claimed;
  ELSIF NOT EXISTS (
    SELECT 1 FROM memberships m WHERE m.channel_id = claimed AND m.role = 'owner'
  ) THEN
    RETURN QUERY SELECT 'channel_disconnecting', NULL::uuid;
  ELSE
    RETURN QUERY SELECT 'channel_held_elsewhere', NULL::uuid;
  END IF;
END
$$;
