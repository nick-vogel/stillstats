# Pre-PR review: stillstats#671 purge dates and early renewal (fresh)

**Branch:** `stillstats-671-purge-dates` vs `origin/main` (merge-base `94625eaf20e29ff1cf6d77cd1b961146abcbed9e`, `Merge pull request #777 from nick-vogel/stillstats-671-removal-settings`)
**Reviewed at:** HEAD `7a7b0cae0e51d38e3a48ad548bd2cdc5748c342d` (`stillstats#671 a test of an add no longer fails when its setup crosses into the next second`) + 0 files with uncommitted changes, 0 untracked files at start; 9 files total, +4861 / −12 (of which `packages/database/drizzle/meta/0062_snapshot.json` is 4,150 lines)
**Reviewed against:** `nick-vogel/stillstats#671` (epic), `#34`, `#47`, `#75`, `#51` (closed), `AGENTS.md`, `.claude/rules/*`, `~/.claude/rules/*`, `~/.claude/docs/review/rules/*`, `CONTEXT.md`, `docs/reviews/stillstats-17/pre-pr-review-4.md` (Finding 2 and Approach decisions), and the 5 commits on this branch (`7cb8b08f`, `42bbbc40`, `258a1e02`, `dcaf07c9`, `7a7b0cae`)
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

## What was verified and how

| Check                                                                                         | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Result                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace typecheck                                                                           | `pnpm typecheck`                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Passed (19/19 workspace projects)                                                                                                                                                                                                                   |
| Repo lint and test-limits guard                                                               | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and `pnpm exec biome check` on the 6 changed non-JSON/SQL files                                                                                                                                                                                                                                                                                                                                                                    | Passed (0 errors; 0 Biome diagnostics on the 6 changed files)                                                                                                                                                                                       |
| Public repository private-terms check                                                         | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                                                                                                                                                                                       | Passed (0 violations)                                                                                                                                                                                                                               |
| Changed and adjacent database + API suites                                                    | `pnpm exec vitest run packages/database/test/subscriptions.test.ts packages/database/test/pro-grants.test.ts packages/database/test/pro-picks.test.ts packages/database/test/block-removals.test.ts packages/database/test/free-periods.test.ts packages/database/test/record-user-subscription-migration.test.ts apps/api/src/add-block.test.ts apps/api/src/remove-block.test.ts apps/api/src/stripe-events.test.ts apps/api/src/subscription-events.test.ts apps/api/src/checkout.test.ts` | Passed (11/11 files, 343/343 tests)                                                                                                                                                                                                                 |
| Migrations, entitlements, retention-engine, and billing suites                                | `pnpm exec vitest run packages/database/test/migrations.test.ts packages/entitlements/ packages/retention-engine/ apps/api/src/billing-settings.test.ts apps/api/src/subscription-changes.test.ts apps/api/src/pro-picks.test.ts apps/api/src/delete-user.test.ts apps/api/src/admin-grants.test.ts`                                                                                                                                                                                          | Passed (9/9 files, 113/113 tests)                                                                                                                                                                                                                   |
| Drizzle snapshot semantic diff (`0061` vs `0062`)                                             | Python JSON comparison of `0061_snapshot.json` and `0062_snapshot.json`                                                                                                                                                                                                                                                                                                                                                                                                                       | Passed (only `id` and `prevId` differ; table schema unchanged)                                                                                                                                                                                      |
| Migration `0062` function metadata and deploy-window lock (`stillstats#51`)                   | Executed probe from `0061_pend_account_cancellation` applying `0062_purge_window_and_early_renewal.sql` under `LOCK TABLE user_subscriptions IN ACCESS EXCLUSIVE MODE`                                                                                                                                                                                                                                                                                                                        | Passed (`end_pro_grant`, `unpick_pro_channel`, and `record_user_subscription` keep exact owner, `SECURITY DEFINER`, `search_path`, and ACLs; waiting `record_user_subscription` call rejects with `cache lookup failed for function ...`)           |
| Finding 1 repro (`POST /api/me/blocks` answering `unpaid`)                                    | `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts docs/reviews/stillstats-671/repro/add-block-unpaid-returns-200.test.ts`                                                                                                                                                                                                                                                                                                                                     | Failed on HEAD as predicted (`expected 200 to be 409`, body `{ blocks: 2 }` while `blocksAfter` is `0` and 5th channel is `free` with purge date)                                                                                                   |
| Finding 2 repro (`record_user_subscription` paid-to-non-paid with `ends_purge_after IS NULL`) | `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts docs/reviews/stillstats-671/repro/paid-to-non-paid-without-purge-date.test.ts`                                                                                                                                                                                                                                                                                                                              | Failed on HEAD as predicted for both `trialing` and `paused` (`pro_ends` count `0`, `pro_picks` count `5`, 5th channel `{ tier: 'free', picked: true, purgeDate: null }`)                                                                           |
| Base-checkout test oracle (Phase 4.5)                                                         | Not run against a `$BASE` scratch worktree (non-Claude run keeps `git worktree add` out of the run, per `review-branch/SKILL.md`); every new/modified test was audited by reading against `$BASE` diffs (`0060_late_other_subscription.sql`, `0048_unpick_over_capacity_picks.sql`, `0044_pro_grants.sql`, and `$BASE:apps/api/src/stripe-events.ts`)                                                                                                                                         | Audited by reading (6 new tests red against `$BASE` logic; 1 new test in `subscriptions.test.ts:1212` passes at `$BASE` as an intentional guard on the new `stored.removal_schedule_id IS NOT NULL` condition; 0 removal tests; 0 tautology shapes) |

**Overall:** The `#34` (`interval '720 hours'` across all three PL/pgSQL functions) and `#47` (`cut_at` falling back to `least(cut_at, event_created)` when a pending removal's stored `current_period_end` was already moved by an earlier renewal) fixes are solid and well tested, and `0062` preserves function metadata and passes the `#51` migration-lock deploy check. Two MEDIUM payments/entitlements defects remain open on the `#75` path: (1) `POST /api/me/blocks` still returns `200 { blocks: 2 }` after recording an `unpaid` or `canceled` snapshot that ended Pro, causing the web app to fire `block_added` and show a `"Block added"` success toast as Pro disappears; and (2) `record_user_subscription` still gates its end path on `ELSIF ends_purge_after IS NOT NULL`, so turning a paid subscription to any non-paid status without an explicit purge date (such as `trialing` or `paused` on `customer.subscription.updated`) leaves `pro_ends` empty and keeps over-capacity `pro_picks` rows, leaving the SQL half of `#75` unclosed. Fix both MEDIUM findings before opening the PR.

## Approach decisions

- Capacity invariant (`docs/reviews/stillstats-17/pre-pr-review-4.md`, Finding 2): while a user holds live capacity (`> 0`), every counting pick in `pro_picks` sits inside capacity (`picked === (tier === 'paid')`), enforced at every database write where capacity shrinks, including `record_user_subscription`'s end path when `granted_slots > 0`.
- Deploy-window safety for `record_user_subscription` (`stillstats#51`, migrations `0059`, `0060`, and `0062`): every migration that modifies `record_user_subscription` drops and recreates it in one transaction (preserving signature, `SECURITY DEFINER`, `search_path`, `app_billing` owner, and `app_web` execute grant) so calls waiting on the migration lock fail and Stripe redelivers to the new body.
- Paid-status single source of truth (`packages/entitlements/src/entitlements.ts:35`): `paidStatuses` (`active`, `past_due`) is defined once in `@creator-analytics/entitlements` alongside `endedStatuses` and shared with API routes rather than duplicated as inline string checks.

## Confirmed Issues

### 1. `POST /api/me/blocks` returns `200 { blocks: 2 }` after recording an `unpaid` or `canceled` Stripe snapshot that ended Pro — MEDIUM

- **Location:** `apps/api/src/routes/billing.ts:365-372`
- **Attribution:** pre-existing, exposed — `git show 94625eaf:apps/api/src/routes/billing.ts` shows line 371 (`return c.json({ blocks: recorded.quantity ?? requested.blocks } satisfies BlockAddAnswer)`) already existed at `$BASE`; commit `7cb8b08f` (`stillstats#75 an add Stripe answers as unpaid or canceled ends Pro as the webhook's event does`) makes `POST /api/me/blocks` end Pro on an `unpaid` or `canceled` update answer and adds `apps/api/src/add-block.test.ts:694-743` exercising that path without asserting the HTTP response.
- **Real-world trigger:** The exact user path of `stillstats#75`: a user's subscription turns `unpaid` at Stripe after failed-payment retries exhaust, before Stripe's webhook is delivered, and the owner confirms "Add a block" in Settings (`POST /api/me/blocks`). Stripe accepts the update and answers with `status: 'unpaid'` (grounded via `docs.stripe.com`: `POST /v1/subscriptions/:id` accepts item updates on `unpaid` subscriptions). The API records the end (`blocks: 0`, channels past granted capacity unpicked with a purge date), then answers `200 { blocks: 2 }`. In `apps/web/src/App.tsx:1074-1079`, the web app treats `200` as a successful purchase: it clears alerts, sends `block_added` (`{ blocks: 2 }`) to OpenPanel, and shows the success toast `"Block added. You now have N Pro slots."` (`0 Pro slots` without a grant) right as Settings redraws showing Pro has ended.

**Evidence** — `apps/api/src/routes/billing.ts:364-372`:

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

**Failure mode** — Proved by execution (`docs/reviews/stillstats-671/repro/add-block-unpaid-returns-200.test.ts`): with 1 paid block + 1 granted block, 5 Pro channels, and Stripe holding `status: 'unpaid'`, `POST /api/me/blocks` with `{ blocks: 2, prorationDate }` commits the end (`entitlements.blocks === 0`, 5th channel `tier: 'free', picked: false, purgeDate: answeredAt + 30d`), yet answers HTTP `200` with `{"blocks":2}` instead of `409 { "refusal": "not_subscribed" }`.

**Recommended fix**

Export `paidStatuses` from `packages/entitlements/src/entitlements.ts` and `packages/entitlements/src/index.ts` (matching `endedStatuses`), then refuse `not_subscribed` in `apps/api/src/routes/billing.ts` after recording the ended snapshot:

```diff
--- a/packages/entitlements/src/entitlements.ts
+++ b/packages/entitlements/src/entitlements.ts
@@ -32,7 +32,7 @@ export type Plan = (typeof subscriptionPlans)[number]
 // A failed payment changes nothing until Stripe's retries end the subscription (ADR 0022): Stripe
 // holds it `past_due` while it retries. record_user_subscription and pro_state hold the same two
 // (migration 0041).
-const paidStatuses = new Set(['active', 'past_due'])
+export const paidStatuses = new Set(['active', 'past_due'])
```

```diff
--- a/packages/entitlements/src/index.ts
+++ b/packages/entitlements/src/index.ts
@@ -26,6 +26,7 @@ export {
   holdSubscriptionForAccountDeletion,
   lockSubscriptionOf,
   type Plan,
+  paidStatuses,
   pickProChannel,
   portalCustomerOf,
   proAccountOf,
```

```diff
--- a/apps/api/src/routes/billing.ts
+++ b/apps/api/src/routes/billing.ts
@@ -16,6 +16,7 @@ import {
   entitlementOf,
   heldChannelsOf,
   pickProChannel,
+  paidStatuses,
   portalCustomerOf,
   proAccountOf,
   recordSubscription,
@@ -368,6 +369,9 @@ export function billingRoute(
       await recordSubscription(tx, fields)
       return fields
     })
+    if (recorded.status !== null && !paidStatuses.has(recorded.status)) {
+      return refuse(c, 'not_subscribed')
+    }
     return c.json({ blocks: recorded.quantity ?? requested.blocks } satisfies BlockAddAnswer)
   })
```

**Remediation brief**

- **Design intent:** `POST /api/me/blocks` must still record Stripe's `unpaid` or `canceled` snapshot first (so `pro_ends` purge dates and over-capacity unpicks commit even when Stripe's own webhook arrives later with an older timestamp, `stillstats#75`), and then refuse the add with `409 not_subscribed` so the client refreshes entitlements without emitting `block_added` or displaying a `"Block added"` success toast (`apps/web/src/App.tsx:1068-1079`). Checking `recorded.status !== null && !paidStatuses.has(recorded.status)` mirrors `record_user_subscription` (`incomplete` maps to `recorded.status === null` and leaves the stored paid status alone).
- **Full surface:**
  - `packages/entitlements/src/entitlements.ts:35` (export `paidStatuses`)
  - `packages/entitlements/src/index.ts:29` (re-export `paidStatuses`)
  - `apps/api/src/routes/billing.ts:19,371` (return `refuse(c, 'not_subscribed')` when `recorded.status !== null && !paidStatuses.has(recorded.status)`)
  - `apps/api/src/add-block.test.ts:723-743` (capture the response of `addBlock(...)` and assert `409` with `{ refusal: 'not_subscribed' }`)
- **Must preserve:**
  - Recording of the `unpaid`/`canceled` snapshot (purge date and over-capacity unpick) before answering `409` (`apps/api/src/add-block.test.ts:694-743`).
  - Answering `200 { blocks }` when Stripe answers `active` or `past_due`, including when a newer `deleted` webhook landed while the Stripe update was in flight (`apps/api/src/add-block.test.ts:654-689`, where `added.subscription.status` is `'active'`).
  - All other `add-block.test.ts` cases (50/50 tests) and `apps/web/src/app.test.ts` add-block tests (`not_subscribed` refusal handling in `App.tsx:1068-1073`).
- **Do not touch:** `blockOf` in `apps/api/src/billing.ts:357-387` (shared with `wasReleasedAfterCut`, which reads released subscriptions regardless of status); the `idempotent-replayed` branch in `apps/api/src/billing.ts:909-913` (it does not write a newer timestamp ahead of the webhook).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts docs/reviews/stillstats-671/repro/add-block-unpaid-returns-200.test.ts` (red on HEAD: `expected 200 to be 409`; must pass after the fix).

---

### 2. `record_user_subscription` still skips purge dates and over-capacity unpicks when a paid user turns to a non-paid status with `ends_purge_after IS NULL` — MEDIUM

- **Location:** `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:445-486`
- **Attribution:** pre-existing, untouched — `git show 94625eaf:packages/database/drizzle/0060_late_other_subscription.sql` has the identical `ELSIF ends_purge_after IS NOT NULL THEN` guard at line 291; this branch claims to close `stillstats#75` (whose `Where` explicitly names both `record_user_subscription`'s `ELSIF ends_purge_after IS NOT NULL` branch and `apps/api/src/stripe-events.ts:196`) by fixing only `subscriptionSnapshotOf` in `stripe-events.ts` and leaving the SQL guard unchanged in `0062`.
- **Real-world trigger:** An operator extends or adds a trial to an active subscription in the Stripe Dashboard (which Stillstats explicitly supports in `stillstats#48`, `apps/api/src/billing.ts:973`, `README.md:101`), causing Stripe to emit `customer.subscription.updated` with `status: 'trialing'`, or a trialing subscription transitions to `status: 'paused'` when a trial ends without a payment method (grounded via `docs.stripe.com`). Because `purgeOfUpdate` (`apps/api/src/stripe-events.ts:207-213`) returns `null` for every status except `canceled` and `unpaid`, `record_user_subscription` receives `ends_purge_after = NULL` while `was_paid = true` and `next.status` is not in `paid_statuses`. It updates `user_subscriptions.status` to non-paid (so every paid channel immediately becomes `free` via `pro_state`), skips `pro_ends` (so stored history becomes unreadable immediately with no 30-day grace window, and `pro_ends_free_periods` opens no `free_periods` row), and skips the `DELETE FROM pro_picks` above `granted_slots` (leaving Free channels picked when the user holds a Pro grant, violating `pre-pr-review-4` Finding 2's invariant so a subsequent unpick silently promotes an over-capacity pick instead of freeing a slot).

**Evidence** — `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:445-467`:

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
    INSERT INTO pro_ends (channel_id, ended_at, purge_after)
      SELECT channel_id, ends_purge_after - purge_window, ends_purge_after
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-671/repro/paid-to-non-paid-without-purge-date.test.ts`): on a user with 1 paid block + 1 granted block and 5 Pro channels, delivering `customer.subscription.updated` with `status: 'trialing'` or `status: 'paused'` yields `entitlements.blocks === 0`, `pro_ends` length `0` (expected `1`), `pro_picks` length `5` (expected `4`), and the 5th channel reading `{ tier: 'free', picked: true, purgeDate: null }` instead of `{ tier: 'free', picked: false, purgeDate: changedAt + 30d }`.

**Recommended fix**

Edit the unmerged migration `packages/database/drizzle/0062_purge_window_and_early_renewal.sql` in place so `record_user_subscription` always runs the end path whenever `was_paid` turns to a non-paid status, defaulting the purge date to `event_created + purge_window` (`720 hours`) when `ends_purge_after IS NULL`:

```diff
--- a/packages/database/drizzle/0062_purge_window_and_early_renewal.sql
+++ b/packages/database/drizzle/0062_purge_window_and_early_renewal.sql
@@ -183,6 +183,7 @@ DECLARE
   ends_written integer := 0;
   written integer;
   cut_at timestamptz;
+  effective_purge timestamptz;
   removal_cleared boolean := false;
 BEGIN
   IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'anonymous' THEN
@@ -442,7 +443,8 @@ BEGIN
         WHERE rank > granted_slots + slots_per_block * next.quantity
       );
     END IF;
-  ELSIF ends_purge_after IS NOT NULL THEN
+  ELSIF ends_purge_after IS NOT NULL OR was_paid THEN
+    effective_purge := coalesce(ends_purge_after, event_created + purge_window);
     IF was_paid THEN
       SELECT coalesce(array_agg(channel_id), array[]::uuid[]) INTO pro_before
         FROM (
@@ -456,7 +458,7 @@ BEGIN
         WHERE rank <= granted_slots + slots_per_block * stored.quantity;
     END IF;
     INSERT INTO pro_ends (channel_id, ended_at, purge_after)
-      SELECT channel_id, ends_purge_after - purge_window, ends_purge_after
+      SELECT channel_id, effective_purge - purge_window, effective_purge
       FROM (
         SELECT p.channel_id,
           row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
```

Update the two test helpers that previously relied on `recordUserSubscription(..., status: 'canceled')` (without `purgeAfter`) writing no `pro_ends` row before seeding a purged `pro_ends` row (`purgeAfter: null`):

```diff
--- a/apps/api/src/delete-user.test.ts
+++ b/apps/api/src/delete-user.test.ts
@@ -289,7 +289,10 @@ describe('account deletion', () => {
       await recordUserSubscription(tx, { ...event, status: 'canceled' })
     })
     await worker.forChannel(channelId, (tx) =>
-      tx.sql.insert(proEnds).values({ channelId, endedAt: tx.now, purgeAfter: null }),
+      tx.sql
+        .insert(proEnds)
+        .values({ channelId, endedAt: tx.now, purgeAfter: null })
+        .onConflictDoUpdate({ target: proEnds.channelId, set: { endedAt: tx.now, purgeAfter: null } }),
     )
```

```diff
--- a/packages/database/test/seed.ts
+++ b/packages/database/test/seed.ts
@@ -134,7 +134,10 @@ export async function seedChannel(
       scope.sql
         .insert(proEnds)
         .values({ channelId: picked, endedAt: scope.now, purgeAfter: null })
-        .onConflictDoNothing(),
+        .onConflictDoUpdate({
+          target: proEnds.channelId,
+          set: { endedAt: scope.now, purgeAfter: null },
+        }),
     )
   }
```

**Remediation brief**

- **Design intent:** `record_user_subscription` is the database boundary for subscription state transitions. Whenever `was_paid` is `true` and `next.status` is not in `paid_statuses` (`active`, `past_due`), every channel that was Pro through the subscription loses Pro immediately, so `record_user_subscription` must always write `pro_ends` (opening a `free_periods` row and granting the 30-day history grace window via `coalesce(ends_purge_after, event_created + purge_window)`) and delete picks above `granted_slots` when `granted_slots > 0`. When `was_paid` is `false` and `ends_purge_after IS NULL` (such as an `incomplete` subscription replacing an ended one), the branch stays skipped so existing `pro_ends` rows are untouched.
- **Full surface:**
  - `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:185,445-461` (`effective_purge`, `ELSIF ends_purge_after IS NOT NULL OR was_paid`)
  - `apps/api/src/delete-user.test.ts:288-294` (upsert `proEnds` with `purgeAfter: null` instead of plain `insert`, which would otherwise fail on PK conflict)
  - `packages/database/test/seed.ts:132-139` (upsert `proEnds` with `purgeAfter: null` instead of `onConflictDoNothing`, so seeded channels keep `purgeAfter: null` as documented)
  - `packages/database/test/subscriptions.test.ts` (add a test asserting a paid user with a grant turned to a non-paid status with `purgeAfter: null` gets `endedAt: eventCreated`, `purgeAfter: eventCreated + 720h`, and over-capacity picks deleted)
  - `apps/api/src/subscription-events.test.ts` (add a test asserting `customer.subscription.updated` with `status: 'trialing'` or `'paused'` dates and unpicks channels past granted capacity)
- **Must preserve:**
  - Non-paid replacement without a purge date keeping the existing purge date (`packages/database/test/subscriptions.test.ts:299-325`, `was_paid = false, ends_purge_after = NULL`).
  - Capacity-0 end keeping all `pro_picks` rows so a returning subscriber restores them (`packages/database/test/subscriptions.test.ts`, `packages/database/test/pro-grants.test.ts`).
  - `packages/database/test/pro.ts:105-115` (`seedPaidChannel` canceling a prior paid sub before creating a new active sub: the immediate active call deletes the `pro_ends` row and closes a zero-width `[t, t]` free period covering no full Pacific day; re-run `packages/database/test/free-periods.test.ts` and `apps/worker/test/reach-history.test.ts` to verify).
  - `apps/api/src/delete-user.test.ts`, `packages/database/test/migrations.test.ts`, `packages/database/test/record-user-subscription-migration.test.ts`, and `packages/database/test/subscriptions.test.ts`.
- **Do not touch:** `purgeOfUpdate` in `apps/api/src/stripe-events.ts:207-213` (keeping `null` for `trialing`/`paused`/`incomplete_expired` ensures a brand-new subscription that was never paid, `was_paid = false`, does not get a spurious `pro_ends` row); `apps/api/src/routes/billing.ts:258-275` (`startCheckout`, see Dismissed below).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts docs/reviews/stillstats-671/repro/paid-to-non-paid-without-purge-date.test.ts` (red on HEAD: `expected [] to have a length of 1`; must pass after the fix).

---

### 3. `record-user-subscription-migration.test.ts` does not exercise `0062_purge_window_and_early_renewal` under a migration lock — LOW

- **Location:** `packages/database/test/record-user-subscription-migration.test.ts:212-215`
- **Attribution:** introduced — `42bbbc40` added `0062_purge_window_and_early_renewal.sql` dropping and recreating `record_user_subscription` (citing `stillstats#51`), without adding `0062` to the `describe.for` lock suite in `record-user-subscription-migration.test.ts`.
- **Real-world trigger:** No live deploy break today: Probe 3 executed `0062` from `0061` under `LOCK TABLE user_subscriptions IN ACCESS EXCLUSIVE MODE` and confirmed waiting calls reject with `cache lookup failed for function ...`, `record-user-subscription-migration.test.ts:74-127` already verifies `0062`'s final metadata/ACLs, and `migrations.test.ts:62-77` already fails if any migration from `0059` onward uses `CREATE OR REPLACE`. Rated LOW as a test-coverage gap against `stillstats#51`'s rule ("Every migration that changes `record_user_subscription` drops and creates it, and a test holds a migration open").

**Evidence** — `packages/database/test/record-user-subscription-migration.test.ts:212-215`:

```ts
describe.for([
  { previous: '0058_year_report_metrics_rpm', migration: migration59 },
  { previous: migration59, migration: migration60 },
])('$migration under a migration lock (stillstats#51)', ({ previous, migration }) => {
```

**Failure mode** — If `0062_purge_window_and_early_renewal.sql` (or a later migration redefining `record_user_subscription`) broke deploy-window lock behavior in a way `migrations.test.ts`'s regex does not catch (such as a missing `statement-breakpoint` or a DDL error on upgrade from `0061`), the hardcoded `[migration59, migration60]` matrix would not run it.

**Recommended fix**

Add `{ previous: '0061_pend_account_cancellation', migration: '0062_purge_window_and_early_renewal' }` (or derive the list from `packages/database/drizzle/meta/_journal.json` for every entry from `idx >= 59` whose `.sql` file redefines `record_user_subscription`) to `describe.for` in `packages/database/test/record-user-subscription-migration.test.ts:212-215`.

**Remediation brief**

- **Design intent:** Every migration from `0059` onward that replaces `record_user_subscription` must be proven under a real Postgres migration lock so in-flight calls from the previous API image reject on commit and Stripe redelivers to the new body (`stillstats#51`).
- **Full surface:** `packages/database/test/record-user-subscription-migration.test.ts:15-24,212-215`.
- **Must preserve:** Both existing `0059` and `0060` lock cases and the `0058` → HEAD metadata/running-API-shape suite.
- **Do not touch:** `packages/database/test/migrations.test.ts:62-77`.
- **Proof:** `pnpm exec vitest run packages/database/test/record-user-subscription-migration.test.ts` (must pass with `0062_purge_window_and_early_renewal` included in the lock suite).

---

### 4. Comment hygiene — LOW (aggregated)

- `README.md:101` — `gives the same date to any other pick that was Pro and now ranks outside the capacity, the newest first, which stays picked` → `gives the same date to any other pick that was Pro and now ranks outside the capacity, the newest first, and unpicks it` (pre-existing since `0048_unpick_over_capacity_picks.sql`, walked past in the exact sentence `dcaf07c9` edited; `leave-the-code-better`)
- `README.md:103` — `` `record_user_subscription` (migrations 0033, 0041, 0059 and 0060) `` → `` `record_user_subscription` (migrations 0033, 0041, 0059, 0060 and 0062) ``
- `packages/entitlements/src/entitlements.ts:604` — `record_user_subscription function (migrations 0041 and 0060)` → `record_user_subscription function (migrations 0041, 0060 and 0062)`
- `packages/database/test/record-user-subscription-migration.test.ts:15` — `0059 and 0060 each drop and create` → `0059, 0060 and 0062 each drop and create`

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/api/src/routes/billing.ts:258-275` (`startCheckout` calling `subscriptionSnapshotOf(subscription, new Date(subscription.created * 1000))` on an `unpaid` subscription) — `checkoutCheck` only lets `startCheckout` run when the DB holds no live subscription, so either no `pro_picks` exist (brand-new user) or a prior ended subscription already holds its non-null `purge_after` (which `ON CONFLICT DO UPDATE WHERE pro_ends.purge_after IS NULL` protects) or was already purged; no active Pro history is prematurely expired.
- `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:389-391` (`cut_at` when `stored.removal_schedule_id IS NOT NULL` and a cut happens mid-period outside Stillstats) — `period_end <= stored.current_period_end` evaluates true and sets `cut_at = least(cut_at, event_created) = event_created`, which is correct because the channel actually turned Free at `event_created` rather than at the future `stored.current_period_end`.
- `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:389-391` (`period_end IS NULL` on a cut event) — `subscriptionFieldsOf` always populates `periodEnd` from `item.current_period_end` on subscription events, and `checkout.session.completed` carries `quantity: null`, so `next.quantity < stored.quantity` is unreachable with `period_end IS NULL`.
- `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:6,84` (`CREATE OR REPLACE FUNCTION` on `end_pro_grant` and `unpick_pro_channel`) — verified in Postgres (Probe 3) that `app_migrator` succeeds and preserves `owner` (`app_pro_grant` / `app_pro_pick`), `SECURITY DEFINER`, `search_path`, and `EXECUTE` ACLs; `stillstats#51`'s `DROP` + `CREATE` rule applies to `record_user_subscription`, which `0062` follows.
- `packages/database/drizzle/0049_free_periods.sql:45` (`google_hold constant interval := interval '60 days'`) — pre-existing, untouched pruning cutoff for closed free periods past Google's ~60-day report retention; separate from `#34`'s `ended_at` / `purge_after` window and out of scope here.
- `apps/api/src/stripe-events.ts:209` (`subscription.ended_at ? dateOf(subscription.ended_at) : at`) — truthy check safely handles both `null` and `undefined` (fixed in `258a1e02`), and Unix timestamp `0` (1970-01-01) is never a real Stripe `ended_at`.
- `apps/api/src/add-block.test.ts:638-639` (`7a7b0cae` advancing `recorded` by `+ 60_000`) — eliminates the 1-second boundary flake cleanly without weakening the test's assertions (`recorded - 1000` still precedes `recorded` and `subscriptionDeletedEvent` at `recorded` still lands).

## Minor / nits

None beyond Finding 4 (Comment hygiene).

## Test quality

- **Tests added:** 7 (`apps/api/src/add-block.test.ts:694`, `packages/database/test/pro-grants.test.ts:335`, `packages/database/test/pro-picks.test.ts:328`, `packages/database/test/subscriptions.test.ts:184,1212,1231,1367`), plus 1 flake fix (`apps/api/src/add-block.test.ts:638`).
- **Base-checkout oracle:** Not executed (non-Claude run keeps `git worktree add` out of the run). By code audit against `$BASE`: 6 of the 7 new tests would fail at `$BASE` (4 `#34` DST tests fail by 1 hour under `America/Los_Angeles`; 1 `#47` early-renewal test fails because `cut_at` was `nextPeriodEnd`; 1 `#75` `add-block.test.ts:694` test fails because `subscriptionSnapshotOf` passed `purgeAfter: null`). The 7th test (`packages/database/test/subscriptions.test.ts:1212`, external mid-period cut without a pending removal) passes at `$BASE` because it guards a preserved behaviour that would break if `stored.removal_schedule_id IS NOT NULL` were dropped from `0062:390`.
- **Removal tests found:** 0.
- **Tautology shapes found:** 0 (all 7 tests run against real Postgres through the non-owner `app` role or `startApi` + `FakeStripe`, assert exact dates/outcomes, and carry `// Limits:` where `FakeStripe` stands in for Stripe).
- **Coverage gap:** `apps/api/src/add-block.test.ts:694` discards the return value of `addBlock(...)`, which is why Finding 1 (`200 { blocks: 2 }` on an `unpaid` update answer) went unnoticed; remediating Finding 1 adds the `409 not_subscribed` assertion there.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, and all 20 targeted database, API, entitlements, and retention-engine test files (456/456 tests) pass on HEAD.
- **Commit hygiene:** Working tree was clean at review start; commit the remediation fixes for Findings 1 and 2 (and optionally 3 and 4), plus this review doc (`stillstats#671 pre-PR review 21`) and its `repro/` files.
- **Likely reviewer asks:** Confirm `POST /api/me/blocks` refuses `409 not_subscribed` after recording an ended snapshot (Finding 1), confirm `record_user_subscription` enforces the end path for any `was_paid` → non-paid turn even when `ends_purge_after IS NULL` (Finding 2), and confirm `0062` is included in `record-user-subscription-migration.test.ts`'s lock test (Finding 3).

## Verdict

**Not ready** to open a PR. Fix the **2 MEDIUM** findings before opening the PR:

1. **Finding 1 (MEDIUM):** `POST /api/me/blocks` returns `200 { blocks: 2 }` after recording an `unpaid`/`canceled` end snapshot (`apps/api/src/routes/billing.ts:371`).
2. **Finding 2 (MEDIUM):** `record_user_subscription` still skips `pro_ends` and over-capacity `pro_picks` deletion on a `was_paid` → non-paid transition when `ends_purge_after IS NULL` (`packages/database/drizzle/0062_purge_window_and_early_renewal.sql:445`).

Findings 3 (LOW, missing `0062` lock test entry) and 4 (LOW, comment/README hygiene) can be fixed in the same remediation pass or tracked as follow-ups.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                                                       | Proof                                                                                  | Comments added                    | Verify verdict                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------- |
| 1 (MEDIUM) | `178d3894` Refuse the add with `blocks_changed` once its end is recorded                                                     | red→green: the `stillstats#75` test in `apps/api/src/add-block.test.ts`                | 2 lines                           | the same agent: fixed                                                                   |
| 2 (MEDIUM) | `3f26ce71`, `d9de7618` Date an end that names no purge date by its event or by now, the later, in `record_user_subscription` | red→green: a test over four statuses in `packages/database/test/subscriptions.test.ts` | 2 lines in the migration's header | the same agent: fixed for every status, and nothing changes for a user who was not paid |
| 3 (LOW)    | `47fc2dea` Hold migration 0062 under a migration lock too                                                                    | the third case of the lock test passes                                                 | 0                                 | proved by execution                                                                     |
| 4 (LOW)    | `47fc2dea` Correct the README and two comments                                                                               | read against the migrations                                                            | 0                                 | read                                                                                    |

## Approach decisions

- Finding 1: the refusal is `blocks_changed`, where the brief names `not_subscribed`. Settings has a true, approved text for the first ("Your blocks changed since that price was shown.") and shows the bare code for the second. Review 12's finding 1 chose the same.
- Finding 2: the date is set at one place in the function, before the paths that use it, so the end path itself is unchanged. Two test seeds that counted on a cancellation with no date writing no row now clear the date on the row it writes.
