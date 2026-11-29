-- A block removed from Settings at the end of the paid period (stillstats#23, ADR 0024). The
-- confirm attaches a Stripe subscription schedule that cuts the quantity at the period end, with
-- no proration, and records it here: the schedule and the blocks after the cut on the user's
-- subscription row, and a mark on each pick the owner chose to leave then. Stripe keeps the
-- quantity until the schedule's next phase, so the capacity and every pick stay until then. When
-- the webhook records the lower quantity, record_user_subscription unpicks the marked picks, with
-- their purge date 30 days after the period end, and gives the same date to any pick still
-- outside the capacity, the newest first; then it clears the pending removal.
--
-- The owner records and clears the removal through schedule_block_removal and
-- cancel_block_removal, as app_pro_pick in the user scope. 0042 said app_pro_pick updates no
-- subscription row; these two write the row's two removal columns and nothing else of it. The
-- locks are taken in the order of every other write: the user's subscription row, then their
-- grants, then their picks.
ALTER TABLE "pro_picks" ADD COLUMN "leaves_with_removal" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD COLUMN "removal_schedule_id" text;--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD COLUMN "removal_quantity" integer;--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_removal" CHECK (("user_subscriptions"."removal_schedule_id" is null and "user_subscriptions"."removal_quantity" is null) or ("user_subscriptions"."removal_schedule_id" is not null and "user_subscriptions"."removal_quantity" >= 1));--> statement-breakpoint
-- The cut unpicks the marked picks as app_billing, which 0041 gave no delete on them.
GRANT DELETE ON pro_picks TO app_billing;--> statement-breakpoint
-- record_user_subscription keeps its signature, its owner (app_billing), its grants and every rule
-- of 0041, 0043 and 0044. Two changes:
--   - A cut while paid, a stored paid row whose next quantity is below the stored one, unpicks the
--     picks marked to leave with a block removal and gives each that was Pro its pro_ends row,
--     ended at the stored period end (the event's time when it holds none) and purged 30 days
--     later, replacing any it held, as an unpick does; then each other pick that was Pro and now
--     ranks outside the granted and the remaining paid slots gets the same row and stays picked.
--     It answers in turned_pro the picks Pro after and not before, which only marks outnumbering
--     the cut's excess make, and deletes their rows. It does not read ends_purge_after for a cut.
--   - Any change of quantity, and any turn to a status that is not paid, clears the pending
--     removal and every mark of the user.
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
      -- Each pick that was Pro and now ranks outside the capacity, the newest first, stays picked
      -- with the same dates, as a pick left over at a subscription's end does: one picked after
      -- the removal was confirmed, or every one of a cut made outside Stillstats.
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
    END IF;
  ELSIF ends_purge_after IS NOT NULL THEN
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
      WHERE rank > granted_slots AND rank <= granted_slots + slots_per_block * next.quantity
      ORDER BY channel_id
    ON CONFLICT (channel_id) DO UPDATE
      SET ended_at = excluded.ended_at, purge_after = excluded.purge_after
      WHERE pro_ends.purge_after IS NULL;
    GET DIAGNOSTICS ends_written = ROW_COUNT;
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
-- The owner records the block removal Stripe has scheduled, in the user scope only: the schedule,
-- the blocks after the cut, and the picks that leave then. 'not_subscribed' without a paid
-- subscription, which records nothing. Else it replaces any pending removal and its marks, and
-- marks those of `leaving` that are the user's counting picks: a pick gone since the API checked
-- is skipped, since Stripe has already scheduled the cut, and the cut's rank rule covers the
-- rest. Answers 'scheduled'.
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
-- The owner clears their pending block removal once its schedule is released ("Keep the block"),
-- in the user scope only: 'unchanged' with none pending; else it answers the schedule it held,
-- clears it and every mark of the user's picks, and answers 'cancelled'. The locks are the
-- removal's.
CREATE FUNCTION cancel_block_removal(OUT outcome text, OUT schedule text)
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
  IF stored.removal_schedule_id IS NULL THEN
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
REVOKE ALL ON FUNCTION schedule_block_removal(text, integer, uuid[]) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION cancel_block_removal() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION schedule_block_removal(text, integer, uuid[]) TO app_web;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cancel_block_removal() TO app_web;--> statement-breakpoint
-- As in 0042: the migration role gives a function away only to a role it can SET ROLE to, and only
-- when that role may create in the schema. The CREATE privilege is needed for this step alone.
GRANT CREATE ON SCHEMA public TO app_pro_pick;--> statement-breakpoint
ALTER FUNCTION schedule_block_removal(text, integer, uuid[]) OWNER TO app_pro_pick;--> statement-breakpoint
ALTER FUNCTION cancel_block_removal() OWNER TO app_pro_pick;--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM app_pro_pick;
