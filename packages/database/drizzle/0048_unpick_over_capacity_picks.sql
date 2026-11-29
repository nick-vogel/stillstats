-- While the user holds capacity, every pick of theirs sits inside it (stillstats#17 pre-PR review
-- 4, finding 2). 0044 and 0047 left the picks that fell outside a shrinking capacity picked, so a
-- channel read Free and picked at once: Settings offered to take it out of Pro, an unpick of a Pro
-- channel turned the oldest of them Pro in the freed slot instead of leaving the slot free (ADR
-- 0024), and the owner could pick no other channel into it.
--
-- Each function below keeps its signature, owner, grants and every other rule of its newest body
-- (0044, 0044, 0047), and unpicks the picks ranked outside the capacity it leaves whenever that
-- capacity is above 0: the end of a grant, a grant to a user whose stored picks outnumber its
-- slots, and record_user_subscription's turn to paid, raise, cut, and end while a grant holds
-- slots. An unpick keeps the channel's pro_ends row, so its purge date stands. With no capacity
-- left the picks stay, so a return or a grant takes back the channels picked before it.
CREATE OR REPLACE FUNCTION end_pro_grant(ended_grant uuid, ends_purge_after timestamptz, OUT outcome text)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  paid_statuses constant text[] := array['active', 'past_due'];
  purge_window constant interval := interval '30 days';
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

  INSERT INTO pro_grants (user_id, blocks, ends_at, created_at)
  VALUES (user_key, granted, ends, made_at)
  RETURNING id INTO grant_id;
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
CREATE OR REPLACE FUNCTION record_user_subscription(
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
  purge_window constant interval := interval '30 days';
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
      AND (stored.status <> 'incomplete' OR event_created >= stored.updated_at) THEN
      next.stripe_customer_id := customer;
      next.stripe_subscription_id := subscription;
      next.plan := chosen_plan;
      next.status := coalesce(subscription_status, 'incomplete');
      next.quantity := coalesce(chosen_quantity, 1);
      next.current_period_end := period_end;
    ELSIF was_paid AND subscription_status IS DISTINCT FROM 'canceled' THEN
      outcome := 'other_subscription';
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
      -- none), whatever the delivery's delay. The picks Pro before rank inside the granted and the
      -- stored paid slots.
      cut_at := coalesce(stored.current_period_end, event_created);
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
$$;
