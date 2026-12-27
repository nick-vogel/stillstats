# Pre-PR review: stillstats#671 purge dates and early renewal (adversarial)

**Branch:** `stillstats-671-purge-dates` vs `origin/main` (merge-base `94625eaf`)
**Reviewed at:** HEAD `247def3b` (`stillstats#671 pre-PR review 21`), clean working tree, 12 files total, +5325 / -12 (9 non-review files)
**Reviewed against:** `nick-vogel/stillstats#671` (items `#34`, `#47`, `#75`, and `#51`), `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                                              | Method                                                                                                                                                                                                                                                                                     | Result                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Baseline suite on branch head                                                                                                                      | `pnpm exec vitest run apps/api/src/add-block.test.ts apps/api/src/stripe-events.test.ts packages/database/test/subscriptions.test.ts packages/database/test/pro-grants.test.ts packages/database/test/pro-picks.test.ts packages/database/test/record-user-subscription-migration.test.ts` | Pass (6 files, 208 tests)     |
| Attack 1: `startCheckout` discovering a live `unpaid` subscription                                                                                 | Vitest repro (`docs/reviews/stillstats-671/repro/checkout-unpaid-backdated-purge.test.ts`)                                                                                                                                                                                                 | **Broke** (Finding 1, HIGH)   |
| Attack 2: Paid user turning to non-paid status without `purgeAfter` (`paused`, `trialing`, `incomplete_expired`, or SQL `ends_purge_after = NULL`) | Vitest repro (`docs/reviews/stillstats-671/repro/non-paid-transition-missing-purge.test.ts`)                                                                                                                                                                                               | **Broke** (Finding 2, MEDIUM) |
| Attack 3: `POST /api/me/blocks` response when Stripe answers `unpaid` or `canceled`                                                                | Vitest repro (`docs/reviews/stillstats-671/repro/add-block-ended-returns-200.test.ts`)                                                                                                                                                                                                     | **Broke** (Finding 3, MEDIUM) |
| Attack 4: Fall-back DST (`America/Los_Angeles` Nov 2027) and 30-min DST (`Australia/Lord_Howe` Oct 2027) across all three SQL functions            | Vitest scratch test (deleted after pass)                                                                                                                                                                                                                                                   | Held                          |
| Attack 5: Migration `0062` metadata preservation (all three functions) and `record_user_subscription` deploy-window lock rejection                 | Vitest scratch test migrating `0061` to `0062` (deleted after pass)                                                                                                                                                                                                                        | Held                          |
| Attack 6: Early renewal with `status = 'past_due'` followed by pending-removal cut with `status = 'past_due'`                                      | Vitest scratch test (deleted after pass)                                                                                                                                                                                                                                                   | Held                          |
| Attack 7: Pending-removal cut when `stored.current_period_end` is `NULL`                                                                           | Vitest scratch test (deleted after pass)                                                                                                                                                                                                                                                   | Held                          |
| Attack 8: `purgeOfUpdate` and `subscriptionEventOf` edge inputs (`ended_at` set, `null`, `undefined`; `canceled` vs `unpaid`)                      | Vitest scratch test (deleted after pass)                                                                                                                                                                                                                                                   | Held                          |
| Attack 9: Race between `POST /api/me/blocks` recording `unpaid` at second `T` and `customer.subscription.deleted` at `T`                           | Vitest scratch test (deleted after pass)                                                                                                                                                                                                                                                   | Held                          |
| Attack 10: `pro_ends_free_periods` trigger `left_at` after an early-renewal pending-removal cut                                                    | Vitest scratch test (deleted after pass)                                                                                                                                                                                                                                                   | Held                          |
| Attack 11: Mid-period quantity cut while `stored.removal_schedule_id IS NOT NULL`                                                                  | Executed scratch check + caller analysis (`routes/billing.ts`, `billing.ts`)                                                                                                                                                                                                               | Cleared                       |
| Attack 12: `subscriptionSnapshotOf` returning `null` inside `POST /api/me/blocks`                                                                  | Code inspection (`routes/billing.ts:366-369`)                                                                                                                                                                                                                                              | Cleared                       |
| Attack 13: Early renewal carrying `event_created > cut.event_created`                                                                              | Code inspection (`0062:228-235`)                                                                                                                                                                                                                                                           | Cleared                       |

**Overall:** The `interval '720 hours'` DST fix (`stillstats#34`), the `0062` migration metadata/lock safety (`stillstats#51`), and the early-renewal `cut_at` path (`stillstats#47`) held across all executed attacks. Three breaks were proved by execution: commit `7cb8b08f` introduced a HIGH regression in `startCheckout` that backdates and locks in an expired purge date when discovering a live `unpaid` subscription; `stillstats#75` remains open for non-paid transitions without `purgeAfter` (such as `paused`/`trialing`/`incomplete_expired` webhooks or an older API image during deploy); and `POST /api/me/blocks` still returns HTTP 200 `{ blocks: 2 }` after ending Pro on an `unpaid` or `canceled` answer. All three must be fixed before merge.

## Confirmed Issues

### 1. `startCheckout` recording a discovered `unpaid` live subscription stamps `purgeAfter` from `subscription.created`, backdating and locking in an expired purge date — HIGH

- **Location:** `apps/api/src/stripe-events.ts:192-198` (`subscriptionSnapshotOf`) and `apps/api/src/routes/billing.ts:256-271` (`startCheckout`)
- **Attribution:** **Introduced** by this branch in `7cb8b08f` (`stillstats#75 an add Stripe answers as unpaid or canceled ends Pro as the webhook's event does`). At merge-base `94625eaf`, `git show 94625eaf:apps/api/src/stripe-events.ts` line 195 called `subscriptionFieldsOf(subscription, null)`, so `startCheckout` passed `purgeAfter: null` when stamping discovered subscriptions at `subscription.created`.
- **Real-world trigger:** A returning creator had an earlier subscription canceled and purged (so their channel remains in `pro_picks` and `pro_ends.purge_after` is `NULL`). They hold a newer Stripe subscription created weeks or months earlier whose webhooks have not landed locally yet, and that subscription turns `unpaid`. Before the `unpaid` webhook arrives, the creator clicks Subscribe (`POST /api/me/checkout`). `billing.startCheckout` calls `liveSubscriptionsOf`, which includes `unpaid` subscriptions (`apps/api/src/billing.ts:744`), and `startCheckout` records each discovered subscription via `subscriptionSnapshotOf(subscription, new Date(subscription.created * 1000))`.

**Evidence** — `apps/api/src/stripe-events.ts:192-198` and `apps/api/src/routes/billing.ts:256-264`:

```ts
export function subscriptionSnapshotOf(
  subscription: Stripe.Subscription,
  at: Date,
): SubscriptionFields | null {
  const read = subscriptionFieldsOf(subscription, purgeOfUpdate(subscription, at))
  if (read.kind !== 'fields') return null
  return { ...read.fields, eventCreated: at }
}
```
```ts
    const recordAll = async (stamp: (subscription: (typeof subscriptions)[number]) => Date) => {
      for (const subscription of subscriptions) {
        const fields = subscriptionSnapshotOf(subscription, stamp(subscription))
```
```ts
    await recordAll((subscription) => new Date(subscription.created * 1000))
```

**Failure mode** — When `startCheckout` discovers a live `unpaid` subscription created on `2026-11-01` that turned `unpaid` on `2027-01-01`, `subscriptionSnapshotOf` passes `at = 2026-11-01` into `purgeOfUpdate`, producing `purgeAfter = 2026-12-01` (already expired). `record_user_subscription` replaces the old canceled row (`was_paid = false`) and writes `pro_ends.ended_at = 2026-11-01, purge_after = 2026-12-01` into the channel's cleared `pro_ends` row (and opens `free_periods.left_at = 2026-11-01`). When Stripe's real `customer.subscription.updated (status: 'unpaid', created: 2027-01-01)` webhook then lands, `was_paid` is now `false` and `pro_ends.purge_after` is no longer `NULL`, so `ON CONFLICT (channel_id) DO UPDATE ... WHERE pro_ends.purge_after IS NULL OR pro_ends.channel_id = ANY (pro_before)` refuses to update it. The expired purge date stays locked in permanently, making the creator's history immediately unreadable (`purgeDate: null`) and eligible for immediate deletion at the next 03:00 UTC `historyPurge` run. Proved by `docs/reviews/stillstats-671/repro/checkout-unpaid-backdated-purge.test.ts` (received `endedAt: 2026-11-01T12:00:00.000Z, purgeAfter: 2026-12-01T12:00:00.000Z` instead of `2027-01-01` / `2027-01-31`).

**Recommended fix** — Keep `purgeOfUpdate` only for an update snapshot (like `POST /me/blocks`), and pass `purgeAfter: null` when `startCheckout` backfills a discovered subscription stamped at `created` or `checkedAt`:

```diff
--- a/apps/api/src/stripe-events.ts
+++ b/apps/api/src/stripe-events.ts
@@ -192,8 +192,12 @@ function subscriptionFieldsOf(
 export function subscriptionSnapshotOf(
   subscription: Stripe.Subscription,
   at: Date,
+  { includeEnd = true }: { includeEnd?: boolean } = {},
 ): SubscriptionFields | null {
-  const read = subscriptionFieldsOf(subscription, purgeOfUpdate(subscription, at))
+  const read = subscriptionFieldsOf(
+    subscription,
+    includeEnd ? purgeOfUpdate(subscription, at) : null,
+  )
   if (read.kind !== 'fields') return null
   return { ...read.fields, eventCreated: at }
 }
--- a/apps/api/src/routes/billing.ts
+++ b/apps/api/src/routes/billing.ts
@@ -255,7 +255,9 @@ export function billingRoute(
     const withoutUser = new Set<string>()
     const recordAll = async (stamp: (subscription: (typeof subscriptions)[number]) => Date) => {
       for (const subscription of subscriptions) {
-        const fields = subscriptionSnapshotOf(subscription, stamp(subscription))
+        const fields = subscriptionSnapshotOf(subscription, stamp(subscription), {
+          includeEnd: false,
+        })
         if (!fields) continue
         const outcome = await database.asAnonymous((tx) => recordSubscription(tx, fields))
         if (outcome === 'no_user') withoutUser.add(fields.subscription)
```

**Remediation brief**

- **Design intent:** `startCheckout` stamps discovered live Stripe subscriptions at `subscription.created` (pass 1) so that later webhooks (including `unpaid` and `deleted`) remain `>= updated_at` and still land. `subscription.created` is when the subscription started, never when it ended or became `unpaid`. By contrast, `POST /me/blocks` stamps `at` from Stripe's HTTP `Date` on the update response, which is when the update observation occurred. Because `checkoutCheck` requires `!account.subscribed`, `was_paid` is `false` in `startCheckout`, so passing `purgeAfter: null` avoids inventing a backdated `pro_ends` row and lets the real `unpaid` webhook write the true 30-day window.
- **Full surface:**
  - `apps/api/src/stripe-events.ts:192-198` (`subscriptionSnapshotOf` signature and call to `subscriptionFieldsOf`)
  - `apps/api/src/routes/billing.ts:258` (`startCheckout` pass 1 and pass 2 via `recordAll`)
  - `apps/api/src/routes/billing.ts:366` (`POST /me/blocks`, keeps default `includeEnd: true`)
  - `apps/api/src/checkout.test.ts` (add regression test covering `startCheckout` discovering a live `unpaid` subscription created earlier, followed by the real `unpaid` webhook)
- **Must preserve:**
  - `POST /me/blocks` still computes `purgeOfUpdate(added.subscription, at)` when Stripe answers `unpaid` or `canceled` (`apps/api/src/add-block.test.ts`).
  - `startCheckout` pass 1 (`subscription.created`) and pass 2 (`checked.checkedAt` floored to the second) still refuse with `409 already_subscribed`, record discovered `active`/`past_due`/`unpaid` subscriptions, and report `no_user` subscriptions (`apps/api/src/checkout.test.ts`).
  - If `startCheckout` falls through to pass 2 (`at = checkedAt`) for an `unpaid` subscription whose `unpaid` webhook had `created < checkedAt`, `pro_ends` stays untouched rather than writing an expired `created + 30d` date; when a live `active` subscription is discovered, `purgeOfUpdate` already returned `null`, so behavior is unchanged.
  - Interacts cleanly with Finding 2: because `was_paid` is `false` in `startCheckout`, `ELSIF ends_purge_after IS NOT NULL OR was_paid` in `record_user_subscription` will not fabricate a purge date when `startCheckout` passes `purgeAfter: null`.
- **Do not touch:** `apps/api/src/billing.ts:744` (`liveSubscriptionsOf` must keep including `unpaid` subscriptions so users cannot open a second Checkout while an `unpaid` subscription can still be charged).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/checkout-unpaid-backdated-purge.test.ts`

### 2. Paid user turning to a non-paid status without a purge date (`paused`, `trialing`, `incomplete_expired`, or `ends_purge_after = NULL`) dates and unpicks nothing — MEDIUM

- **Location:** `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:444-483` (`record_user_subscription`) and `apps/api/src/stripe-events.ts:207-212` (`purgeOfUpdate`)
- **Attribution:** **Pre-existing, exposed / unclosed promise** of `stillstats#75`. At merge-base `94625eaf`, `packages/database/drizzle/0060_late_other_subscription.sql:291` already gated the end path on `ELSIF ends_purge_after IS NOT NULL THEN`, and `apps/api/src/stripe-events.ts:206-212` already returned `null` for non-paid statuses other than `canceled` and `unpaid`. Issue `stillstats#75` explicitly named `record_user_subscription`'s `ELSIF ends_purge_after IS NOT NULL` branch and defined Done as: "A paid user whose recorded status turns to one that is not paid gets the same purge dates and unpicks as the end path gives." This branch claims to close `stillstats#75` (`7cb8b08f`, `258a1e02`) and replaces `record_user_subscription` in `0062`, but left the SQL branch unchanged.
- **Real-world trigger:** (1) An operator pauses a paid creator's subscription in the Stripe Dashboard (`status: 'paused'`) or changes it to `trialing`, or Stripe sends `customer.subscription.updated` with `status: 'incomplete_expired'`. `purgeOfUpdate` returns `null`, and `record_user_subscription` receives `ends_purge_after = NULL`. (2) During the rolling deploy window of migration `0062`, the previous API image's `subscriptionSnapshotOf` still passes `purgeAfter: null` when `POST /me/blocks` records an `unpaid` or `canceled` answer.

**Evidence** — `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:444-455`:

```sql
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
```

**Failure mode** — When a paid user (`was_paid = true`, 1 paid block + 1 granted block, 5 picked channels) receives `customer.subscription.updated` with `status` set to `paused`, `trialing`, or `incomplete_expired` (or a direct `record_user_subscription` call with `status = 'unpaid'` and `ends_purge_after = NULL`), `user_subscriptions.status` updates to the non-paid status, channel 5 immediately flips to `tier: 'free'`, and `ELSIF ends_purge_after IS NOT NULL` is skipped completely. Channel 5 gets `purgeDate: null` (making its paid history immediately unreadable instead of readable for 30 days, and preventing `historyPurge` from ever deleting the stored history) and stays `picked: true` past the 4 granted slots. Proved by `docs/reviews/stillstats-671/repro/non-paid-transition-missing-purge.test.ts` (all 4 cases failed: `paused`, `trialing`, `incomplete_expired` returned `{ tier: 'free', picked: true, purgeDate: null }`, and direct SQL `unpaid` with `ends_purge_after = NULL` wrote 0 `pro_ends` rows and kept channel 5 picked).

**Recommended fix** — Handle `was_paid` turning non-paid inside `record_user_subscription` by defaulting `effective_purge_after` to `event_created + purge_window` when `ends_purge_after` is `NULL`:

```diff
--- a/packages/database/drizzle/0062_purge_window_and_early_renewal.sql
+++ b/packages/database/drizzle/0062_purge_window_and_early_renewal.sql
@@ -183,6 +183,7 @@ DECLARE
   ends_written integer := 0;
   written integer;
   cut_at timestamptz;
+  effective_purge_after timestamptz;
   removal_cleared boolean := false;
 BEGIN
   IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'anonymous' THEN
@@ -441,7 +442,8 @@ BEGIN
         WHERE rank > granted_slots + slots_per_block * next.quantity
       );
     END IF;
-  ELSIF ends_purge_after IS NOT NULL THEN
+  ELSIF ends_purge_after IS NOT NULL OR was_paid THEN
+    effective_purge_after := coalesce(ends_purge_after, event_created + purge_window);
     IF was_paid THEN
       SELECT coalesce(array_agg(channel_id), array[]::uuid[]) INTO pro_before
         FROM (
@@ -453,7 +455,7 @@ BEGIN
         WHERE rank <= granted_slots + slots_per_block * stored.quantity;
     END IF;
     INSERT INTO pro_ends (channel_id, ended_at, purge_after)
-      SELECT channel_id, ends_purge_after - purge_window, ends_purge_after
+      SELECT channel_id, effective_purge_after - purge_window, effective_purge_after
       FROM (
         SELECT p.channel_id,
           row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
```

**Remediation brief**

- **Design intent:** `record_user_subscription` is the single database write gate enforcing the invariant that leaving Pro (`was_paid = true` to `next.status NOT IN ('active', 'past_due')`) always writes `pro_ends` for the leaving paid picks (using `purge_window = interval '720 hours'`) and unpicks picks outside `granted_slots` when `granted_slots > 0`. Enforcing the fallback inside `record_user_subscription` covers every non-paid Stripe status (including `paused`, `trialing`, `incomplete_expired`, and any future status) and older API callers during rolling deploys without falsely writing `pro_ends` when a never-paid subscription (`was_paid = false`) receives `incomplete` or `incomplete_expired`.
- **Full surface:**
  - `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:185,444-456` (update `record_user_subscription` in-place while `0062` is unmerged; keep `DROP FUNCTION` + `CREATE FUNCTION` + grants/owner unchanged)
  - `packages/database/test/subscriptions.test.ts` (add test for `was_paid = true` turning to a non-paid status with `ends_purge_after = NULL`, including with a Pro grant)
  - `apps/api/src/subscription-changes.test.ts` (add webhook test for a paid user turning `paused` getting a 30-day purge date and unpicking over-grant picks)
- **Must preserve:**
  - When `was_paid = false` and `ends_purge_after IS NULL` (such as a newly created `incomplete` subscription, an `incomplete_expired` subscription that was never paid, or `startCheckout` passing `purgeAfter: null` per Finding 1), the `ELSIF` branch must NOT run (`packages/database/test/subscriptions.test.ts`, `apps/api/src/checkout.test.ts`).
  - When `ends_purge_after IS NOT NULL` (normal `deleted` or `unpaid` event), `coalesce(ends_purge_after, event_created + purge_window)` uses `ends_purge_after` unchanged (`packages/database/test/subscriptions.test.ts`, `apps/api/src/subscription-changes.test.ts`).
  - `record_user_subscription` metadata, grants, `app_billing` owner, and `DROP`/`CREATE` deploy-window behavior (`packages/database/test/record-user-subscription-migration.test.ts`).
  - Failure check on the fix itself: `event_created` is always non-null (`user_subscriptions.updated_at` is `NOT NULL` and already written before this branch), and `(event_created + interval '720 hours') - interval '720 hours'` equals `event_created` in every session `TimeZone`.
- **Do not touch:** `apps/api/src/stripe-events.ts:207-212` (`purgeOfUpdate` must continue returning `null` for `incomplete`, `active`, and `past_due`, and leaving `paused`/`trialing`/`incomplete_expired` as `null` avoids stamping `pro_ends` when `was_paid` is `false`; also see Dismissed bullet on `purgeOfUpdate` edge inputs).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/non-paid-transition-missing-purge.test.ts`

### 3. `POST /api/me/blocks` answers HTTP 200 `{ blocks: 2 }` when Stripe answers `unpaid` or `canceled` — MEDIUM

- **Location:** `apps/api/src/routes/billing.ts:364-371` (`POST /me/blocks`)
- **Attribution:** **Pre-existing, exposed** by this branch in `7cb8b08f` (`stillstats#75 an add Stripe answers as unpaid or canceled ends Pro as the webhook's event does`). At merge-base `94625eaf`, `apps/api/src/routes/billing.ts:366-371` already returned `c.json({ blocks: recorded.quantity ?? requested.blocks } satisfies BlockAddAnswer)` with status 200. Commit `7cb8b08f` explicitly makes `POST /me/blocks` end Pro on an `unpaid` or `canceled` Stripe answer (and tests it in `apps/api/src/add-block.test.ts:686-738` without asserting the HTTP status), exposing the contradictory 200 success response.
- **Real-world trigger:** A paid creator's subscription turns `unpaid` or `canceled` on Stripe before the webhook lands, and the creator confirms "Add a block" (`POST /api/me/blocks`). Stripe answers the subscription update with `status: 'unpaid'` (or `'canceled'`) and `pending_update: null`. Note: as `apps/api/src/add-block.test.ts:11-12` notes, whether live Stripe answers `subscriptions.update` with `status: 'unpaid'` rather than an error or pending update is unverified against live Stripe; capped at MEDIUM because DB state is recorded correctly while UI and analytics receive a false success.

**Evidence** — `apps/api/src/routes/billing.ts:364-371`:

```ts
    const at = new Date(Math.max(added.at.getTime(), block.updatedAt.getTime()))
    const recorded = await database.asAnonymous(async (tx) => {
      const fields = subscriptionSnapshotOf(added.subscription, at)
      if (!fields) throw new Error(`Stripe's answer to the add of a block is not a Stillstats one`)
      await recordSubscription(tx, fields)
      return fields
    })
    return c.json({ blocks: recorded.quantity ?? requested.blocks } satisfies BlockAddAnswer)
```

**Failure mode** — `POST /api/me/blocks` records the ended (`unpaid` or `canceled`) subscription, turning the creator's paid channels free and unpicking over-grant picks with purge dates, and then returns HTTP `200` with `{"blocks":2}`. The web app (`apps/web/src/App.tsx:1062-1079`) treats 200 as a successful purchase: it clears any error alert, sends `block_added` with `blocks: 2`, reloads entitlements, and displays a success toast (`"Block added. You now have 0 Pro slots."` or only the granted slots) right after the user's paid subscription ended. Proved by `docs/reviews/stillstats-671/repro/add-block-ended-returns-200.test.ts` (received HTTP `200` with `{"blocks":2}` for both `unpaid` and `canceled`).

**Recommended fix** — After committing `recordSubscription`, refuse with `409 not_subscribed` whenever Stripe's recorded status is not paid:

```diff
--- a/apps/api/src/routes/billing.ts
+++ b/apps/api/src/routes/billing.ts
@@ -368,6 +368,9 @@ export function billingRoute(
       await recordSubscription(tx, fields)
       return fields
     })
+    if (recorded.status !== null && recorded.status !== 'active' && recorded.status !== 'past_due') {
+      return refuse(c, 'not_subscribed')
+    }
     return c.json({ blocks: recorded.quantity ?? requested.blocks } satisfies BlockAddAnswer)
   })
```

**Remediation brief**

- **Design intent:** `POST /me/blocks` only returns HTTP 200 `BlockAddAnswer` when the user holds a paid subscription after recording Stripe's answer. When Stripe's answer reports that the subscription is no longer paid (`unpaid`, `canceled`, `paused`, etc.), the route must still commit `recordSubscription` (so the end, purge dates, and over-grant unpicks land before the older webhook arrives) and then answer `409 { refusal: 'not_subscribed' }`, matching the route's pre-check at `apps/api/src/routes/billing.ts:346` and `POST /me/block-removal` at `apps/api/src/routes/billing.ts:409`. On a 409 refusal, `apps/web/src/App.tsx:1068-1072` suppresses `block_added`, suppresses the success toast, alerts the user, and refreshes entitlements.
- **Full surface:**
  - `apps/api/src/routes/billing.ts:364-371` (`POST /me/blocks` status check after `recordSubscription`)
  - `apps/api/src/add-block.test.ts:716` (assert `409 { refusal: 'not_subscribed' }` on the `stillstats#75` `unpaid` test, plus add a `canceled` case)
  - Note: `apps/api/src/billing.ts:914` already guards idempotent replays (`if (current.status !== 'active' && current.status !== 'past_due') return { kind: 'blocks_changed' }`) and is unaffected.
- **Must preserve:**
  - `recordSubscription(tx, fields)` MUST still run and commit before returning `409 not_subscribed`, so the end status, purge dates, and over-grant unpicks persist (`apps/api/src/add-block.test.ts:686-738`).
  - Paid answers (`active`, `past_due`, or `null` when `incomplete` keeps the stored paid status) still return HTTP `200 { blocks: recorded.quantity ?? requested.blocks }` (`apps/api/src/add-block.test.ts`).
  - Failure check on the fix itself: if `recordSubscription` throws, the error still propagates as 500 without returning 409; if `recorded.status` is non-paid and `recordSubscription` succeeded, the transaction is already committed before `refuse(c, 'not_subscribed')` runs, so no partial write is rolled back.
- **Do not touch:** `apps/api/src/routes/billing.ts:346` (`not_subscribed` pre-check) and `apps/api/src/billing.ts:914` (idempotent replay check).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/add-block-ended-returns-200.test.ts`

## Reviewed and Dismissed

- held: Fall-back DST (`America/Los_Angeles`, Nov 2027) and 30-minute DST (`Australia/Lord_Howe`, Oct 2027) across `end_pro_grant`, `unpick_pro_channel`, and both the cut and end paths of `record_user_subscription` all produced the exact 720-hour window.
- held: Migration `0062_purge_window_and_early_renewal.sql` applied from `0061_pend_account_cancellation` preserved exact `owner`, `SECURITY DEFINER`, `volatility`, `search_path`, and `acl` for `end_pro_grant`, `unpick_pro_channel`, and `record_user_subscription`, and rejected an in-flight `record_user_subscription` waiting on the migration lock with `cache lookup failed for function` while the retry recorded cleanly.
- held: `record_user_subscription` early renewal with `status = 'past_due'` followed by a pending-removal cut with `status = 'past_due'` computed `cut_at = event_created` and unpicked the chosen channels.
- held: `record_user_subscription` pending-removal cut when `stored.current_period_end` is `NULL` fell back to `event_created` cleanly without `NULL` comparison issues.
- held: `purgeOfUpdate` and `subscriptionEventOf` edge inputs (`canceled` with `ended_at` set, `null`, and `undefined`; `unpaid` with `ended_at` set) all computed the expected purge date (`ended_at + 30d` for `canceled` when set, `at + 30d` otherwise).
- held: Concurrency check where `POST /api/me/blocks` records `unpaid` at Stripe's `Date` second `T` and `customer.subscription.deleted` arrives with `created = T` still updated status to `canceled` and preserved the purge date.
- held: `pro_ends_free_periods` trigger on an early-renewal pending-removal cut recorded `free_periods.left_at` at the cut event time (`cut_at`), not the moved next period end.
- cleared: `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:382-384` — an outside-Stillstats mid-period cut while `stored.removal_schedule_id IS NOT NULL` (`period_end = stored.current_period_end`, `event_created < stored.current_period_end`) sets `cut_at = event_created` rather than `stored.current_period_end`; no Stillstats route (`apps/api/src/routes/billing.ts:347,385`) or Customer Portal action (`apps/api/src/billing.ts:624`) can cut quantity mid-period while a schedule is attached, and counting 30 days from `event_created` reflects when the channel actually lost Pro rather than a future `ended_at`.
- cleared: `apps/api/src/routes/billing.ts:366-369` — `subscriptionSnapshotOf` returning `null` inside `POST /me/blocks` throws and answers 500 with no partial DB write, unchanged by this branch.
- cleared: `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:228-235` — an early renewal with `event_created > cut.event_created` would drop the older cut as stale, which cannot happen for a renewal event carrying the pre-cut quantity because Stripe advances the renewal before cutting quantity on the phase transition (`renewal.created <= cut.created`).

## Verdict

Not ready to merge: **3 proven breaks** — **1 HIGH** (Finding 1, introduced by this branch) and **2 MEDIUM** (Findings 2 and 3, pre-existing/unclosed promise exposed by this branch). All 3 are merge blockers and must be remediated before merging.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                                                              | Proof                                                                      | Comments added                       | Verify verdict                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (HIGH)   | `e1b9274b`, `b686446a`, `d9de7618` A snapshot names no purge date, and a date the database derives is never less than 30 days ahead | red→green: two tests in `apps/api/src/checkout.test.ts`, one for each path | 1 sentence, 2 lines in the migration | an agent told to disprove it: half-fixed, since a payment recorded during the press brought the past date back. Reworked in `d9de7618`. A second agent: fixed, in 216 cases run against the function before the rework. It found the same past date on the path of a cut, older than this change: a stored period end that renewals never recorded had left a month or more behind. That is fixed in `f1e5e536`, with a test over both plans that failed first, together with its two notes on the tests |
| 2 (MEDIUM) | `3f26ce71`, as finding 2 of review 21                                                                                               | as there                                                                   | as there                             | the same agent: fixed for every status, and nothing changes for a user who was not paid                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 3 (MEDIUM) | `178d3894`, as finding 1 of review 21                                                                                               | as there                                                                   | as there                             | the same agent: fixed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

## Approach decisions

- Finding 1: the brief adds an option that tells the two callers of `subscriptionSnapshotOf` apart. With finding 2 fixed in the database, no caller needs a date from the snapshot, so `apps/api/src/stripe-events.ts` goes back to what `main` has, plus one sentence. An add that Stripe answers as `canceled` is then dated by the answer and not by the subscription's own end, which is later by the seconds between them, never earlier.

## Rework briefs

- Finding 1: a purge date that `record_user_subscription` derives itself must be at least 720 hours from the present. It must keep a date the caller names as given, a user who was not paid untouched, and the end path's other writes. Proof: "an unpaid subscription whose first payment lands during the press" in `apps/api/src/checkout.test.ts`.

## Left as LOW

- A Checkout that finds an unpaid subscription older than the row's last end records it at the press time, on its second pass. An unpaid event Stripe made before the press then reads as older and gives no date. The subscription was never recorded as paid, so its channels hold no history from it. `main` does the same.
- A retried add that finds the subscription unpaid is refused, and the end is recorded by the webhook, not by the add. This is older than this change.
- Stripe may keep the raised block count on a subscription it answers as unpaid, so a user who pays later could be billed for it. Its docs do not say. The add does the same on `main`.
- News of a `paused` or `trialing` subscription that arrives late dates the end by its delivery and not by the event, so the history stays up to that delay longer. It is never deleted early.
