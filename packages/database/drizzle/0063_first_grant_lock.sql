-- stillstats#49 and stillstats#60: a user with no subscription row gives a first subscription no row
-- to lock, so a grant, a grant's end or a pick made beside it read the user as not subscribed.
-- Each now takes the user's advisory lock before it reads, as account deletion does
-- (requestAccountCancellation in packages/entitlements). unpick_pro_channel and the block removals
-- need no such lock: the first reads the slots only after its locks, and the others act only on a
-- subscription already recorded.
CREATE OR REPLACE FUNCTION create_pro_grant(
  grantee_email text,
  granted integer,
  ends timestamptz,
  OUT outcome text,
  OUT grant_id uuid,
  OUT turned_pro uuid[]
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  paid_statuses constant text[] := array['active', 'past_due'];
  slots_per_block constant integer := 4;
  made_at constant timestamptz :=
    coalesce(nullif(current_setting('app.now', true), '')::timestamptz, now());
  user_key text;
  stored user_subscriptions%ROWTYPE;
  capacity integer;
  pro_before uuid[];
BEGIN
  IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'create_pro_grant runs only in the admin scope';
  END IF;
  turned_pro := array[]::uuid[];

  SELECT u.id INTO user_key FROM users u
    WHERE lower(u.email) = lower(grantee_email)
    ORDER BY (u.email = grantee_email) DESC, u.id
    LIMIT 1;
  IF user_key IS NULL THEN
    outcome := 'no_user';
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
  SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
  PERFORM 1 FROM pro_grants WHERE user_id = user_key ORDER BY id FOR UPDATE;
  PERFORM 1 FROM pro_picks WHERE user_id = user_key ORDER BY channel_id FOR UPDATE;

  capacity := slots_per_block * granted_blocks(user_key);
  IF stored.user_id IS NOT NULL AND stored.status = ANY (paid_statuses) THEN
    capacity := capacity + slots_per_block * stored.quantity;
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
    WHERE rank <= capacity;

  BEGIN
    INSERT INTO pro_grants (user_id, blocks, ends_at, created_at)
    VALUES (user_key, granted, ends, made_at)
    RETURNING id INTO grant_id;
  EXCEPTION WHEN foreign_key_violation THEN
    -- Their account was deleted while the grant waited for the lock.
    outcome := 'no_user';
    RETURN;
  END;
  capacity := capacity + slots_per_block * granted;

  INSERT INTO pro_picks (channel_id, user_id, picked_at)
    SELECT m.channel_id, user_key, made_at
    FROM memberships m
    WHERE m.user_id = user_key AND m.role = 'owner'
      AND NOT EXISTS (
        SELECT 1 FROM pro_picks p WHERE p.channel_id = m.channel_id AND p.user_id = user_key
      )
    ORDER BY m.created_at, m.channel_id
    LIMIT greatest(capacity - (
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
    WHERE rank <= capacity AND NOT (channel_id = ANY (pro_before));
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
    WHERE rank > capacity
  );
  outcome := 'granted';
END
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION end_pro_grant(ended_grant uuid, ends_purge_after timestamptz, OUT outcome text)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  paid_statuses constant text[] := array['active', 'past_due'];
  purge_window constant interval := interval '720 hours';
  slots_per_block constant integer := 4;
  user_key text;
  stored user_subscriptions%ROWTYPE;
  ending pro_grants%ROWTYPE;
  capacity_before integer;
  capacity_after integer;
BEGIN
  IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'admin'
    AND nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'system' THEN
    RAISE EXCEPTION 'end_pro_grant runs only in the admin and system scopes';
  END IF;

  SELECT g.user_id INTO user_key FROM pro_grants g WHERE g.id = ended_grant;
  IF user_key IS NULL THEN
    outcome := 'no_grant';
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
  SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
  PERFORM 1 FROM pro_grants WHERE user_id = user_key ORDER BY id FOR UPDATE;
  PERFORM 1 FROM pro_picks WHERE user_id = user_key ORDER BY channel_id FOR UPDATE;

  -- A removal and an end of the same grant at once: the second finds it gone once the first ends.
  SELECT * INTO ending FROM pro_grants WHERE id = ended_grant;
  IF NOT FOUND THEN
    outcome := 'no_grant';
    RETURN;
  END IF;

  capacity_before := slots_per_block * granted_blocks(user_key);
  IF stored.user_id IS NOT NULL AND stored.status = ANY (paid_statuses) THEN
    capacity_before := capacity_before + slots_per_block * stored.quantity;
  END IF;
  capacity_after := capacity_before - slots_per_block * ending.blocks;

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
    WHERE rank > capacity_after AND rank <= capacity_before
    ORDER BY channel_id
  ON CONFLICT (channel_id) DO UPDATE
    SET ended_at = excluded.ended_at, purge_after = excluded.purge_after;
  IF capacity_after > 0 THEN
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
      WHERE rank > capacity_after
    );
  END IF;

  DELETE FROM pro_grants WHERE id = ended_grant;
  outcome := 'ended';
END
$$;--> statement-breakpoint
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

  INSERT INTO pro_picks (channel_id, user_id, picked_at)
  VALUES (picked_channel, user_key, picked_at_now)
  ON CONFLICT (channel_id) DO UPDATE
    SET user_id = excluded.user_id, picked_at = excluded.picked_at;
  IF pro_state(picked_channel) THEN
    DELETE FROM pro_ends WHERE channel_id = picked_channel;
    turned_pro := array[picked_channel];
  END IF;
  outcome := 'picked';
END
$$;--> statement-breakpoint
-- Drop and create, as in 0059 and 0060: a call waiting on the migration lock fails, and Stripe
-- delivers the event again to the new function (stillstats#51).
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
  OUT outcome text,
  OUT turned_pro uuid[]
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
        current_period_end, updated_at
      )
      VALUES (
        user_key, customer, subscription, chosen_plan, coalesce(subscription_status, 'incomplete'),
        coalesce(chosen_quantity, 1), period_end, event_created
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
      RETURN;
    ELSIF stored.stripe_subscription_id = subscription THEN
      next.stripe_customer_id := customer;
      next.plan := coalesce(chosen_plan, stored.plan);
      next.status := CASE WHEN stored.status = 'canceled' THEN 'canceled'
        ELSE coalesce(subscription_status, stored.status) END;
      next.quantity := coalesce(chosen_quantity, stored.quantity);
      next.current_period_end := coalesce(period_end, stored.current_period_end);
    ELSIF NOT was_paid
      AND subscription_status IS DISTINCT FROM 'canceled'
      AND event_created >= stored.updated_at THEN
      next.stripe_customer_id := customer;
      next.stripe_subscription_id := subscription;
      next.plan := chosen_plan;
      next.status := coalesce(subscription_status, 'incomplete');
      next.quantity := coalesce(chosen_quantity, 1);
      next.current_period_end := period_end;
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

    row_changed := (next.stripe_customer_id, next.stripe_subscription_id, next.plan, next.status,
        next.quantity, next.current_period_end)
      IS DISTINCT FROM (stored.stripe_customer_id, stored.stripe_subscription_id, stored.plan,
        stored.status, stored.quantity, stored.current_period_end);
    -- Any change of quantity, and any turn to a status that is not paid, ends a pending block
    -- removal: the cut it scheduled has landed, or the subscription it cut has ended.
    removal_cleared := stored.removal_schedule_id IS NOT NULL
      AND (next.quantity IS DISTINCT FROM stored.quantity
        OR NOT (next.status = ANY (paid_statuses)));
    IF row_changed THEN
      UPDATE user_subscriptions SET
        stripe_customer_id = next.stripe_customer_id,
        stripe_subscription_id = next.stripe_subscription_id,
        plan = next.plan,
        status = next.status,
        quantity = next.quantity,
        current_period_end = next.current_period_end,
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
REVOKE ALL ON FUNCTION record_user_subscription(text, uuid, text, text, text, text, timestamptz, integer, timestamptz, timestamptz) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION record_user_subscription(text, uuid, text, text, text, text, timestamptz, integer, timestamptz, timestamptz) TO app_web;--> statement-breakpoint
-- As in 0030 and 0043: the migration role gives a function away only to a role it can SET ROLE to,
-- and only when that role may create in the schema. The CREATE privilege is needed for this step
-- alone.
GRANT CREATE ON SCHEMA public TO app_billing;--> statement-breakpoint
ALTER FUNCTION record_user_subscription(text, uuid, text, text, text, text, timestamptz, integer, timestamptz, timestamptz) OWNER TO app_billing;--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM app_billing;
