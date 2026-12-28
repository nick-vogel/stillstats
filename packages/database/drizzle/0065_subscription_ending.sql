-- stillstats#57: the day Stripe will end a subscription set to cancel, for Settings to show, and a
-- block removal that is cleared once its schedule is released outside Stillstats, and undone by its
-- owner only while it is the one they released.
--
-- record_user_subscription takes two more arguments, both with a default, so the API image that
-- runs before this deploy, or after a rollback, keeps calling it with ten. says_cancel tells an
-- event that carries no cancellation, such as a Checkout, which keeps the stored day, from one that
-- says the subscription renews, which clears it. It also answers the schedule of the block removal
-- still pending after the write, and whether another event of the same second disagrees on the
-- cancellation, for the webhook to ask Stripe about.
ALTER TABLE "user_subscriptions" ADD COLUMN "cancels_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD COLUMN "released_schedule_id" text;--> statement-breakpoint
DROP FUNCTION record_user_subscription(text, uuid, text, text, text, text, timestamptz, integer, timestamptz, timestamptz);--> statement-breakpoint
CREATE FUNCTION record_user_subscription(
  subscriber text,
  legacy_channel uuid,
  customer text,
  subscription text,
  chosen_plan text,
  subscription_status text,
  period_end timestamptz,
  chosen_quantity integer,
  ends_purge_after timestamptz,
  event_created timestamptz,
  says_cancel boolean DEFAULT false,
  cancel_time timestamptz DEFAULT NULL,
  OUT outcome text,
  OUT turned_pro uuid[],
  OUT pending_schedule text,
  OUT cancel_conflict boolean
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  paid_statuses constant text[] := array['active', 'past_due'];
  purge_window constant interval := interval '720 hours';
  slots_per_block constant integer := 4;
  picked_at_now constant timestamptz :=
    coalesce(nullif(current_setting('app.now', true), '')::timestamptz, now());
  user_key text := subscriber;
  stored user_subscriptions%ROWTYPE;
  next user_subscriptions%ROWTYPE;
  was_paid boolean := false;
  pro_before uuid[] := array[]::uuid[];
  granted_slots integer := 0;
  row_changed boolean := true;
  ends_written integer := 0;
  written integer;
  cut_at timestamptz;
  removal_cleared boolean := false;
BEGIN
  IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'anonymous' THEN
    RAISE EXCEPTION 'record_user_subscription runs only in the anonymous scope';
  END IF;
  turned_pro := array[]::uuid[];
  cancel_conflict := false;

  IF user_key IS NULL AND legacy_channel IS NOT NULL THEN
    SELECT m.user_id INTO user_key FROM memberships m
      WHERE m.channel_id = legacy_channel AND m.role = 'owner';
  END IF;
  IF user_key IS NULL THEN
    outcome := 'no_user';
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
  SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
  IF NOT FOUND THEN
    BEGIN
      INSERT INTO user_subscriptions (
        user_id, stripe_customer_id, stripe_subscription_id, plan, status, quantity,
        current_period_end, updated_at, cancels_at
      )
      VALUES (
        user_key, customer, subscription, chosen_plan, coalesce(subscription_status, 'incomplete'),
        coalesce(chosen_quantity, 1), period_end, event_created,
        CASE WHEN subscription_status = ANY (paid_statuses) THEN cancel_time END
      )
      ON CONFLICT (user_id) DO NOTHING;
      GET DIAGNOSTICS written = ROW_COUNT;
    EXCEPTION WHEN foreign_key_violation THEN
      outcome := 'no_user';
      RETURN;
    END;
    IF written = 1 THEN
      SELECT * INTO STRICT next FROM user_subscriptions WHERE user_id = user_key;
      outcome := 'recorded';
    ELSE
      -- Another delivery inserted the row first; it is read as any stored row.
      SELECT * INTO STRICT stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
    END IF;
  END IF;

  IF outcome IS NULL THEN
    was_paid := stored.status = ANY (paid_statuses);
    next := stored;
    IF stored.stripe_subscription_id = subscription AND event_created < stored.updated_at THEN
      UPDATE user_subscriptions SET
        plan = coalesce(plan, chosen_plan),
        current_period_end = coalesce(current_period_end, period_end)
      WHERE user_id = user_key
        AND ((plan IS NULL AND chosen_plan IS NOT NULL)
          OR (current_period_end IS NULL AND period_end IS NOT NULL));
      GET DIAGNOSTICS written = ROW_COUNT;
      outcome := CASE WHEN written = 1 THEN 'recorded' ELSE 'unchanged' END;
      pending_schedule := stored.removal_schedule_id;
      RETURN;
    ELSIF stored.stripe_subscription_id = subscription THEN
      next.stripe_customer_id := customer;
      next.plan := coalesce(chosen_plan, stored.plan);
      next.status := CASE WHEN stored.status = 'canceled' THEN 'canceled'
        ELSE coalesce(subscription_status, stored.status) END;
      next.quantity := coalesce(chosen_quantity, stored.quantity);
      next.current_period_end := coalesce(period_end, stored.current_period_end);
      -- Stripe stamps an event with a second, so of two in one second that disagree neither is
      -- known to be the later: the stored one stays, and the webhook asks Stripe.
      cancel_conflict := says_cancel AND next.status = ANY (paid_statuses)
        AND event_created = stored.updated_at AND cancel_time IS DISTINCT FROM stored.cancels_at;
      next.cancels_at := CASE WHEN says_cancel AND NOT cancel_conflict THEN cancel_time
        ELSE stored.cancels_at END;
    ELSIF NOT was_paid
      AND subscription_status IS DISTINCT FROM 'canceled'
      AND event_created >= stored.updated_at THEN
      next.stripe_customer_id := customer;
      next.stripe_subscription_id := subscription;
      next.plan := chosen_plan;
      next.status := coalesce(subscription_status, 'incomplete');
      next.quantity := coalesce(chosen_quantity, 1);
      next.current_period_end := period_end;
      next.cancels_at := cancel_time;
    ELSIF was_paid AND subscription_status IS DISTINCT FROM 'canceled' THEN
      outcome := 'other_subscription';
      RETURN;
    ELSIF NOT was_paid AND event_created < stored.updated_at
      AND subscription_status = ANY (paid_statuses) THEN
      outcome := 'late_other_subscription';
      RETURN;
    ELSE
      outcome := 'unchanged';
      RETURN;
    END IF;

    IF NOT (next.status = ANY (paid_statuses)) THEN
      next.cancels_at := NULL;
    END IF;

    row_changed := (next.stripe_customer_id, next.stripe_subscription_id, next.plan, next.status,
        next.quantity, next.current_period_end, next.cancels_at)
      IS DISTINCT FROM (stored.stripe_customer_id, stored.stripe_subscription_id, stored.plan,
        stored.status, stored.quantity, stored.current_period_end, stored.cancels_at);
    -- Any change of quantity, and any turn to a status that is not paid, ends a pending block
    -- removal: the cut it scheduled has landed, or the subscription it cut has ended.
    removal_cleared := stored.removal_schedule_id IS NOT NULL
      AND (next.quantity IS DISTINCT FROM stored.quantity
        OR NOT (next.status = ANY (paid_statuses)));
    pending_schedule := CASE WHEN removal_cleared THEN NULL ELSE stored.removal_schedule_id END;
    IF row_changed THEN
      UPDATE user_subscriptions SET
        stripe_customer_id = next.stripe_customer_id,
        stripe_subscription_id = next.stripe_subscription_id,
        plan = next.plan,
        status = next.status,
        quantity = next.quantity,
        current_period_end = next.current_period_end,
        cancels_at = next.cancels_at,
        updated_at = event_created,
        removal_schedule_id = CASE WHEN removal_cleared THEN NULL ELSE removal_schedule_id END,
        removal_quantity = CASE WHEN removal_cleared THEN NULL ELSE removal_quantity END
      WHERE user_id = user_key;
    ELSIF event_created > stored.updated_at THEN
      UPDATE user_subscriptions SET updated_at = event_created WHERE user_id = user_key;
    END IF;
  END IF;

  PERFORM 1 FROM pro_grants WHERE user_id = user_key ORDER BY id FOR UPDATE;
  PERFORM 1 FROM pro_picks WHERE user_id = user_key ORDER BY channel_id FOR UPDATE;
  granted_slots := slots_per_block * granted_blocks(user_key);
  -- A Checkout stamps what it finds at the subscription's start, so an end with no date given counts
  -- from now at the earliest: a date in the past would delete the history at once, for good.
  IF was_paid AND NOT (next.status = ANY (paid_statuses)) THEN
    ends_purge_after :=
      coalesce(ends_purge_after, greatest(event_created, picked_at_now) + purge_window);
  END IF;

  IF next.status = ANY (paid_statuses) THEN
    IF NOT was_paid OR next.quantity > stored.quantity THEN
      -- The picks Pro before: inside the granted slots, and on a raise inside the stored paid
      -- ones too.
      SELECT coalesce(array_agg(channel_id), array[]::uuid[]) INTO pro_before
        FROM (
          SELECT p.channel_id,
            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
          FROM pro_picks p
            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
              AND o.role = 'owner'
          WHERE p.user_id = user_key
        ) counted
        WHERE rank <= granted_slots
          + CASE WHEN was_paid THEN slots_per_block * stored.quantity ELSE 0 END;
      -- The free slots, filled with the owned channels no pick of the user's holds, oldest owner
      -- membership first, on a turn to paid and on a raise while paid alike. A pick of the
      -- channel by an earlier owner counts for no one, so it is taken over.
      INSERT INTO pro_picks (channel_id, user_id, picked_at)
        SELECT m.channel_id, user_key, picked_at_now
        FROM memberships m
        WHERE m.user_id = user_key AND m.role = 'owner'
          AND NOT EXISTS (
            SELECT 1 FROM pro_picks p WHERE p.channel_id = m.channel_id AND p.user_id = user_key
          )
        ORDER BY m.created_at, m.channel_id
        LIMIT greatest(granted_slots + slots_per_block * next.quantity - (
          SELECT count(*) FROM pro_picks p
            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
              AND o.role = 'owner'
          WHERE p.user_id = user_key
        ), 0)
      ON CONFLICT (channel_id) DO UPDATE
        SET user_id = excluded.user_id, picked_at = excluded.picked_at;
      SELECT coalesce(array_agg(channel_id ORDER BY rank), array[]::uuid[]) INTO turned_pro
        FROM (
          SELECT p.channel_id,
            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
          FROM pro_picks p
            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
              AND o.role = 'owner'
          WHERE p.user_id = user_key
        ) counted
        WHERE rank <= granted_slots + slots_per_block * next.quantity
          AND NOT (channel_id = ANY (pro_before));
      DELETE FROM pro_ends WHERE channel_id = ANY (turned_pro);
      DELETE FROM pro_picks
      WHERE user_id = user_key AND channel_id IN (
        SELECT channel_id
        FROM (
          SELECT p.channel_id,
            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
          FROM pro_picks p
            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
              AND o.role = 'owner'
          WHERE p.user_id = user_key
        ) counted
        WHERE rank > granted_slots + slots_per_block * next.quantity
      );
    ELSIF was_paid AND next.quantity < stored.quantity THEN
      -- A cut while paid, at the period end the stored row holds (the event's time when it holds
      -- none), whatever the delivery's delay. That end is not the closed period's when an event of
      -- the renewal was recorded first, so a pending removal's cut finds the next period's end
      -- there, or when a renewal was never recorded, so the cut's own period ends more than one
      -- period later. The cut's own time is then when the closed one ended. The picks Pro before
      -- rank inside the granted and the stored paid slots.
      cut_at := coalesce(stored.current_period_end, event_created);
      IF stored.removal_schedule_id IS NOT NULL AND period_end <= cut_at THEN
        cut_at := least(cut_at, event_created);
      ELSIF period_end > cut_at
        + (CASE next.plan WHEN 'annual' THEN interval '367 days' ELSE interval '32 days' END) THEN
        cut_at := greatest(cut_at, event_created);
      END IF;
      SELECT coalesce(array_agg(channel_id), array[]::uuid[]) INTO pro_before
        FROM (
          SELECT p.channel_id,
            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
          FROM pro_picks p
            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
              AND o.role = 'owner'
          WHERE p.user_id = user_key
        ) counted
        WHERE rank <= granted_slots + slots_per_block * stored.quantity;
      -- The picks the owner chose to leave with the removal are unpicked, as an unpick at the
      -- period end, and each that was Pro starts its 30 days then.
      WITH leaving AS (
        DELETE FROM pro_picks
        WHERE user_id = user_key AND leaves_with_removal
        RETURNING channel_id
      )
      INSERT INTO pro_ends (channel_id, ended_at, purge_after)
        SELECT channel_id, cut_at, cut_at + purge_window
        FROM leaving
        WHERE channel_id = ANY (pro_before)
        ORDER BY channel_id
      ON CONFLICT (channel_id) DO UPDATE
        SET ended_at = excluded.ended_at, purge_after = excluded.purge_after;
      GET DIAGNOSTICS ends_written = ROW_COUNT;
      -- Each pick that was Pro and now ranks outside the capacity, the newest first, gets the
      -- purge date and is unpicked below: one picked after the removal was confirmed, or every one
      -- of a cut made outside Stillstats.
      INSERT INTO pro_ends (channel_id, ended_at, purge_after)
        SELECT channel_id, cut_at, cut_at + purge_window
        FROM (
          SELECT p.channel_id,
            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
          FROM pro_picks p
            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
              AND o.role = 'owner'
          WHERE p.user_id = user_key
        ) counted
        WHERE rank > granted_slots + slots_per_block * next.quantity
          AND channel_id = ANY (pro_before)
        ORDER BY channel_id
      ON CONFLICT (channel_id) DO UPDATE
        SET ended_at = excluded.ended_at, purge_after = excluded.purge_after;
      GET DIAGNOSTICS written = ROW_COUNT;
      ends_written := ends_written + written;
      -- The picks Pro after and not before, once more picks left than the cut needed.
      SELECT coalesce(array_agg(channel_id ORDER BY rank), array[]::uuid[]) INTO turned_pro
        FROM (
          SELECT p.channel_id,
            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
          FROM pro_picks p
            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
              AND o.role = 'owner'
          WHERE p.user_id = user_key
        ) counted
        WHERE rank <= granted_slots + slots_per_block * next.quantity
          AND NOT (channel_id = ANY (pro_before));
      DELETE FROM pro_ends WHERE channel_id = ANY (turned_pro);
      DELETE FROM pro_picks
      WHERE user_id = user_key AND channel_id IN (
        SELECT channel_id
        FROM (
          SELECT p.channel_id,
            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
          FROM pro_picks p
            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
              AND o.role = 'owner'
          WHERE p.user_id = user_key
        ) counted
        WHERE rank > granted_slots + slots_per_block * next.quantity
      );
    END IF;
  ELSIF ends_purge_after IS NOT NULL THEN
    IF was_paid THEN
      SELECT coalesce(array_agg(channel_id), array[]::uuid[]) INTO pro_before
        FROM (
          SELECT p.channel_id,
            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
          FROM pro_picks p
            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
              AND o.role = 'owner'
          WHERE p.user_id = user_key
        ) counted
        WHERE rank <= granted_slots + slots_per_block * stored.quantity;
    END IF;
    INSERT INTO pro_ends (channel_id, ended_at, purge_after)
      SELECT channel_id, ends_purge_after - purge_window, ends_purge_after
      FROM (
        SELECT p.channel_id,
          row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
        FROM pro_picks p
          JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
            AND o.role = 'owner'
        WHERE p.user_id = user_key
      ) counted
      WHERE rank > granted_slots AND rank <= granted_slots + slots_per_block
        * CASE WHEN was_paid THEN greatest(stored.quantity, next.quantity) ELSE next.quantity END
      ORDER BY channel_id
    ON CONFLICT (channel_id) DO UPDATE
      SET ended_at = excluded.ended_at, purge_after = excluded.purge_after
      WHERE pro_ends.purge_after IS NULL OR pro_ends.channel_id = ANY (pro_before);
    GET DIAGNOSTICS ends_written = ROW_COUNT;
    IF granted_slots > 0 THEN
      DELETE FROM pro_picks
      WHERE user_id = user_key AND channel_id IN (
        SELECT channel_id
        FROM (
          SELECT p.channel_id,
            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
          FROM pro_picks p
            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
              AND o.role = 'owner'
          WHERE p.user_id = user_key
        ) counted
        WHERE rank > granted_slots
      );
    END IF;
  END IF;

  IF removal_cleared THEN
    UPDATE pro_picks SET leaves_with_removal = false
      WHERE user_id = user_key AND leaves_with_removal;
  END IF;

  IF outcome IS NULL THEN
    outcome := CASE WHEN row_changed OR ends_written > 0 THEN 'recorded' ELSE 'unchanged' END;
  END IF;
END
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION record_user_subscription(text, uuid, text, text, text, text, timestamptz, integer, timestamptz, timestamptz, boolean, timestamptz) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION record_user_subscription(text, uuid, text, text, text, text, timestamptz, integer, timestamptz, timestamptz, boolean, timestamptz) TO app_web;--> statement-breakpoint
-- The webhook stores what Stripe answered after such a conflict, in the anonymous scope only, while
-- the row is still that subscription's as of that second. A newer event says more, and stays.
CREATE FUNCTION settle_cancellation(
  subscription text,
  as_of timestamptz,
  cancel_time timestamptz,
  OUT settled boolean
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'anonymous' THEN
    RAISE EXCEPTION 'settle_cancellation runs only in the anonymous scope';
  END IF;

  UPDATE user_subscriptions SET cancels_at = cancel_time
    WHERE stripe_subscription_id = subscription AND updated_at = as_of
      AND status IN ('active', 'past_due');
  settled := FOUND;
END
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION settle_cancellation(text, timestamptz, timestamptz) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION settle_cancellation(text, timestamptz, timestamptz) TO app_web;--> statement-breakpoint
-- The webhook clears a block removal whose schedule was released outside Stillstats, in the
-- anonymous scope only, as cancel_block_removal does for its owner, with the same locks. It names
-- the schedule, so a removal made since is left alone. A release told before the owner's request
-- has recorded the removal finds none, so the subscription it released keeps the schedule, and
-- schedule_block_removal, which locks the same row, then records nothing for it.
CREATE FUNCTION clear_released_removal(
  schedule text,
  released_subscription text,
  OUT cleared boolean
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  stored user_subscriptions%ROWTYPE;
BEGIN
  IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'anonymous' THEN
    RAISE EXCEPTION 'clear_released_removal runs only in the anonymous scope';
  END IF;

  SELECT * INTO stored FROM user_subscriptions
    WHERE removal_schedule_id = schedule OR stripe_subscription_id = released_subscription
    FOR UPDATE;
  cleared := coalesce(stored.removal_schedule_id = schedule, false);
  IF NOT cleared THEN
    UPDATE user_subscriptions SET released_schedule_id = schedule WHERE user_id = stored.user_id;
    RETURN;
  END IF;
  PERFORM 1 FROM pro_grants WHERE user_id = stored.user_id ORDER BY id FOR UPDATE;
  PERFORM 1 FROM pro_picks WHERE user_id = stored.user_id ORDER BY channel_id FOR UPDATE;
  UPDATE user_subscriptions SET removal_schedule_id = NULL, removal_quantity = NULL
    WHERE user_id = stored.user_id;
  UPDATE pro_picks SET leaves_with_removal = false
    WHERE user_id = stored.user_id AND leaves_with_removal;
END
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION clear_released_removal(text, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION clear_released_removal(text, text) TO app_web;--> statement-breakpoint
-- As in 0045, and it answers 'released', and records nothing, for a schedule the webhook has already
-- been told was released. An API image from before this migration, or after a rollback, takes that
-- as it takes 'not_subscribed'.
DROP FUNCTION schedule_block_removal(text, integer, uuid[]);--> statement-breakpoint
CREATE FUNCTION schedule_block_removal(
  schedule text,
  next_quantity integer,
  leaving uuid[],
  OUT outcome text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  paid_statuses constant text[] := array['active', 'past_due'];
  user_key constant text := nullif(current_setting('app.user_id', true), '');
  stored user_subscriptions%ROWTYPE;
BEGIN
  IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'user' OR user_key IS NULL THEN
    RAISE EXCEPTION 'schedule_block_removal runs only in the user scope';
  END IF;

  SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
  PERFORM 1 FROM pro_grants WHERE user_id = user_key ORDER BY id FOR UPDATE;
  PERFORM 1 FROM pro_picks WHERE user_id = user_key ORDER BY channel_id FOR UPDATE;
  IF stored.user_id IS NULL OR NOT (stored.status = ANY (paid_statuses)) THEN
    outcome := 'not_subscribed';
    RETURN;
  END IF;
  IF stored.released_schedule_id = schedule THEN
    outcome := 'released';
    RETURN;
  END IF;

  UPDATE user_subscriptions SET removal_schedule_id = schedule, removal_quantity = next_quantity
    WHERE user_id = user_key;
  UPDATE pro_picks p SET leaves_with_removal = p.channel_id = ANY (leaving)
    AND EXISTS (
      SELECT 1 FROM memberships o
      WHERE o.channel_id = p.channel_id AND o.user_id = p.user_id AND o.role = 'owner'
    )
    WHERE p.user_id = user_key;
  outcome := 'scheduled';
END
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION schedule_block_removal(text, integer, uuid[]) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION schedule_block_removal(text, integer, uuid[]) TO app_web;--> statement-breakpoint
-- "Keep the block" now names the schedule it released, as the webhook can clear that one first and
-- the owner can then make another removal, which stays. An API image from before this migration, or
-- after a rollback, names none, which clears whichever is pending, as before.
DROP FUNCTION cancel_block_removal();--> statement-breakpoint
CREATE FUNCTION cancel_block_removal(
  released_schedule text DEFAULT NULL,
  OUT outcome text,
  OUT schedule text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  user_key constant text := nullif(current_setting('app.user_id', true), '');
  stored user_subscriptions%ROWTYPE;
BEGIN
  IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'user' OR user_key IS NULL THEN
    RAISE EXCEPTION 'cancel_block_removal runs only in the user scope';
  END IF;

  SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
  PERFORM 1 FROM pro_grants WHERE user_id = user_key ORDER BY id FOR UPDATE;
  PERFORM 1 FROM pro_picks WHERE user_id = user_key ORDER BY channel_id FOR UPDATE;
  IF stored.removal_schedule_id IS NULL
    OR stored.removal_schedule_id <> released_schedule THEN
    outcome := 'unchanged';
    RETURN;
  END IF;

  schedule := stored.removal_schedule_id;
  UPDATE user_subscriptions SET removal_schedule_id = NULL, removal_quantity = NULL
    WHERE user_id = user_key;
  UPDATE pro_picks SET leaves_with_removal = false
    WHERE user_id = user_key AND leaves_with_removal;
  outcome := 'cancelled';
END
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION cancel_block_removal(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cancel_block_removal(text) TO app_web;--> statement-breakpoint
-- As in 0030 and 0043: the migration role gives a function away only to a role it can SET ROLE to,
-- and only when that role may create in the schema. The CREATE privilege is needed for this step
-- alone.
GRANT CREATE ON SCHEMA public TO app_billing, app_pro_pick;--> statement-breakpoint
ALTER FUNCTION record_user_subscription(text, uuid, text, text, text, text, timestamptz, integer, timestamptz, timestamptz, boolean, timestamptz) OWNER TO app_billing;--> statement-breakpoint
ALTER FUNCTION clear_released_removal(text, text) OWNER TO app_billing;--> statement-breakpoint
ALTER FUNCTION settle_cancellation(text, timestamptz, timestamptz) OWNER TO app_billing;--> statement-breakpoint
ALTER FUNCTION schedule_block_removal(text, integer, uuid[]) OWNER TO app_pro_pick;--> statement-breakpoint
ALTER FUNCTION cancel_block_removal(text) OWNER TO app_pro_pick;--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM app_billing, app_pro_pick;
