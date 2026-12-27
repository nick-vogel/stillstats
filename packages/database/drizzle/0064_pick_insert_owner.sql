-- app_pro_pick, the role of pick_pro_channel, unpick_pro_channel, schedule_block_removal and
-- cancel_block_removal, could write a pick of the scope user's own for any channel, owned or not;
-- only pick_pro_channel's own checks refused one (stillstats#55). A new pick is now of a channel
-- the scope user owns, by policy too. The policy is restrictive, so pro_picks_pro_pick_all still
-- applies beside it, and it is for inserts alone: schedule_block_removal and cancel_block_removal
-- update every pick of the user, and a disconnected channel's pick stays, with no owner, until the
-- worker deletes the channel.
CREATE POLICY "pro_picks_pro_pick_insert_owned" ON "pro_picks" AS RESTRICTIVE FOR INSERT TO "app_pro_pick" WITH CHECK ("pro_picks"."channel_id" in (select m.channel_id from memberships m where m.user_id = nullif(current_setting('app.user_id', true), '') and m.role = 'owner'));--> statement-breakpoint
-- An update may write only the columns the functions write: a pick that takes over an earlier
-- owner's sets the user and the time, and a block removal the mark. So no update moves a pick to
-- another channel. A revoke on the table takes its column grants too, so the grant comes after.
REVOKE UPDATE ON pro_picks FROM app_pro_pick;--> statement-breakpoint
GRANT UPDATE (user_id, picked_at, leaves_with_removal) ON pro_picks TO app_pro_pick;--> statement-breakpoint
-- pick_pro_channel keeps its signature, its owner, its grants and every rule of 0063. One change:
-- the policy refuses the insert when the user's ownership ended after the function read it, as a
-- disconnect can while the pick waits for its locks, so the pick reads it again and answers
-- 'not_connected' or 'not_owner'. Any other refusal is raised as it is. The membership is not
-- locked: an account deletion deletes it before it takes the user's lock.
CREATE OR REPLACE FUNCTION pick_pro_channel(picked_channel uuid, OUT outcome text, OUT turned_pro uuid[])
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  paid_statuses constant text[] := array['active', 'past_due'];
  slots_per_block constant integer := 4;
  user_key constant text := nullif(current_setting('app.user_id', true), '');
  picked_at_now constant timestamptz :=
    coalesce(nullif(current_setting('app.now', true), '')::timestamptz, now());
  held_role text;
  stored user_subscriptions%ROWTYPE;
  capacity integer;
  counting integer;
BEGIN
  IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'user' OR user_key IS NULL THEN
    RAISE EXCEPTION 'pick_pro_channel runs only in the user scope';
  END IF;
  turned_pro := array[]::uuid[];
  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));

  SELECT m.role INTO held_role FROM memberships m
    WHERE m.channel_id = picked_channel AND m.user_id = user_key;
  IF NOT FOUND THEN
    outcome := 'not_connected';
    RETURN;
  END IF;
  IF held_role <> 'owner' THEN
    outcome := 'not_owner';
    RETURN;
  END IF;

  SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
  PERFORM 1 FROM pro_grants WHERE user_id = user_key ORDER BY id FOR UPDATE;
  PERFORM 1 FROM pro_picks WHERE user_id = user_key ORDER BY channel_id FOR UPDATE;

  IF EXISTS (
    SELECT 1 FROM pro_picks p WHERE p.channel_id = picked_channel AND p.user_id = user_key
  ) THEN
    outcome := 'unchanged';
    RETURN;
  END IF;
  capacity := slots_per_block * granted_blocks(user_key);
  IF stored.user_id IS NOT NULL AND stored.status = ANY (paid_statuses) THEN
    capacity := capacity + slots_per_block * stored.quantity;
  END IF;
  SELECT count(*) INTO counting FROM pro_picks p
    JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
      AND o.role = 'owner'
  WHERE p.user_id = user_key;
  IF counting >= capacity THEN
    outcome := 'no_free_slot';
    RETURN;
  END IF;

  BEGIN
    INSERT INTO pro_picks (channel_id, user_id, picked_at)
    VALUES (picked_channel, user_key, picked_at_now)
    ON CONFLICT (channel_id) DO UPDATE
      SET user_id = excluded.user_id, picked_at = excluded.picked_at;
  EXCEPTION WHEN insufficient_privilege THEN
    SELECT m.role INTO held_role FROM memberships m
      WHERE m.channel_id = picked_channel AND m.user_id = user_key;
    IF held_role = 'owner' THEN
      RAISE;
    END IF;
    outcome := CASE WHEN held_role IS NULL THEN 'not_connected' ELSE 'not_owner' END;
    RETURN;
  END;
  IF pro_state(picked_channel) THEN
    DELETE FROM pro_ends WHERE channel_id = picked_channel;
    turned_pro := array[picked_channel];
  END IF;
  outcome := 'picked';
END
$$;
