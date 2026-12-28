# Pre-PR review: stillstats#57 Store pending cancellation and clear externally released block removals

**Branch:** `stillstats-57-subscription-ending` vs `origin/main` (merge-base `f26ff564`, "Merge pull request #819 from nick-vogel/stillstats-671-running-worker-check")
**Reviewed at:** HEAD `6800c1d9` ("stillstats#57 keep a removal made while \"Keep the block\" ends the one before it"; prior commit `601ecfc9`, "stillstats#57 say the day a cancelled subscription ends, and clear a block removal released at Stripe") + 0 files with uncommitted changes, 37 files total, +5285 / −54 (36 non-snapshot files, +1120 / −54)
**Reviewed against:** issue `nick-vogel/stillstats#57` and parent epic `nick-vogel/stillstats#671` (read via `gh`), `AGENTS.md`, `CONTEXT.md`, `docs/adr/0024-pro-in-blocks-of-4-channels-on-the-users-subscription.md`, the global rules in `~/.claude/rules/` and `~/.claude/docs/review/rules/`, and `.claude/rules/` (`public-repository.md`, `row-level-security-tests.md`, `testing.md`, `youtube-test-limits.md`). Fresh whole-branch review (`--fresh`).
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                                                   | Method                                                                                                                                                                                                                                                                                                                                                                                                                         | Result                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public-repository privacy check                                         | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                                                                                                                        | green (exit 0 for both; re-run after adding review files)                                                                                                                                                                                               |
| Typecheck                                                               | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                                                                                                                                                                                         | green (exit 0 across all 19 workspace projects)                                                                                                                                                                                                         |
| Lint                                                                    | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and `pnpm exec biome check <30 changed TS/TSX files>`                                                                                                                                                                                                                                                                                                               | green (exit 0; 0 errors, 0 `test-limits` violations; only 2 pre-existing `useMathMinMax` warnings on untouched lines of `apps/site/test/screenshot/stub-api.ts`)                                                                                        |
| Web production build                                                    | `pnpm --filter @creator-analytics/web build`                                                                                                                                                                                                                                                                                                                                                                                   | green (exit 0; Vite built in 2.47s)                                                                                                                                                                                                                     |
| Changed-package & billing suites (batch 1)                              | `pnpm exec vitest run packages/api-types/test/suite-flags.test.ts apps/web/src/settings.test.ts apps/web/src/app-screens.test.ts apps/web/src/can-upgrade.test.ts apps/web/src/components.test.ts packages/database/test/subscription-ending.test.ts packages/database/test/record-user-subscription-migration.test.ts apps/api/src/remove-block.test.ts apps/api/src/checkout.test.ts apps/api/src/delete-user-races.test.ts` | green: 10 files passed, 491/491 tests passed                                                                                                                                                                                                            |
| Related billing, DB, flag, worker & web-bundle suites (batch 2)         | `pnpm exec vitest run apps/api/src/add-block.test.ts apps/api/src/flag-values.test.ts apps/api/src/flags.test.ts apps/api/src/stripe-events.test.ts apps/api/src/subscription-changes.test.ts apps/api/src/subscription-events.test.ts packages/database/test/subscriptions.test.ts packages/database/test/block-removals.test.ts apps/worker/test/reporting-jobs.test.ts apps/web/test/`                                      | green: 12 files passed, 308/308 tests passed (including `apps/web/test/initial-javascript.test.ts`, 8/8)                                                                                                                                                |
| Finding 1 proof (pooled Postgres TOCTOU repro)                          | `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts docs/reviews/stillstats-57/repro/keep-block-toctou.test.ts`                                                                                                                                                                                                                                                                                   | confirmed red: replacement schedule stays `active` at Stripe while `afterDelete.removal` becomes `null`, leaving marks clear, and Stripe's cut drops newest picks `[4, 5]` instead of chosen `[0, 2]`                                                   |
| Finding 2 proof (non-Stillstats `subscription_schedule.released` repro) | `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts docs/reviews/stillstats-57/repro/foreign-schedule-released.test.ts`                                                                                                                                                                                                                                                                           | confirmed red: seeded non-Stillstats schedule triggers 1 Stripe retrieve + 1 anonymous DB call (`expected 1 to be +0`), and an absent/inaccessible foreign schedule ID returns `500` (`expected 500 to be 200`)                                         |
| Finding 3 proof (non-US locale run)                                     | `LC_ALL=en_GB.UTF-8 pnpm exec vitest run apps/web/src/app-screens.test.ts -t "a cancelled subscription of"`                                                                                                                                                                                                                                                                                                                    | confirmed red: 2/4 cases failed (`expected [] to have a length of 1 but got +0`) because `'January 17, 2027'` does not match `'17 January 2027'`                                                                                                        |
| `clear_released_removal` RLS & role permissions                         | Real Postgres probe in `mktemp -d` calling `clearReleasedRemoval` via `web.asAdmin`, `worker.forChannel`, and `worker.asSystem`                                                                                                                                                                                                                                                                                                | held: `web.asAdmin` threw `clear_released_removal runs only in the anonymous scope`; both worker scopes threw `permission denied for function clear_released_removal`                                                                                   |
| Base-checkout oracle (Phase 4.5 — web tests)                            | In-memory Vite `load()` plugin in `mktemp -d` serving `$BASE` (`f26ff564`) versions of `Settings.tsx`, `App.tsx`, `pro-section.ts` (with stubbed `subscriptionEndsTextOf`), `subscribe.ts`, `block-removal.ts`, and `BlockRemoval.tsx`                                                                                                                                                                                         | confirmed red-to-green: all 4 `settings.test.ts` cases failed against stubbed base; both `flag: true` cases of `app-screens.test.ts` failed (`expected [] to have a length of 1 but got +0`), and the 2 `flag: false` cases guard flag-off preservation |
| Base-checkout oracle (Phase 4.5 — DB & API tests)                       | Not run: requires a full `$BASE` checkout and migrated base database (`git worktree add` stays out of non-Claude runs); verified by code inspection against `$BASE` (`f26ff564`) that `cancels_at`, `clear_released_removal`, `pending_schedule`, and `releasedScheduleOf` did not exist at `$BASE`                                                                                                                            | not run (full base checkout unavailable without `git worktree add`)                                                                                                                                                                                     |
| Full `pnpm test`, `pnpm test:tooling`, `pnpm test:browser`              | Not run: unrelated non-billing/non-web suites and headless Chrome browser walk left for final pre-push gate                                                                                                                                                                                                                                                                                                                    | not run                                                                                                                                                                                                                                                 |

**Overall:** The core cancellation storage (`cancels_at`), rollback-safe 12-argument `record_user_subscription`, `clear_released_removal`, flag-gated Settings display (`release_subscription_ending`), and initial-JS split (`block-removal.ts`) are well structured and pass all 799 tests run across 22 suites. Two MEDIUM defects and one LOW test-portability defect were confirmed by execution: (1) commit `6800c1d9`'s guard in `DELETE /api/me/block-removal` checks the pending schedule in a lockless `SELECT` before calling `cancel_block_removal()`, leaving a Postgres `READ COMMITTED` TOCTOU window that wipes a concurrent replacement removal while its schedule stays active at Stripe; (2) `releasedScheduleOf` does not filter `subscription_schedule.released` by `stillstats_block_removal` metadata, so unrelated schedules on the shared Stripe account trigger outbound Stripe API calls and Postgres scans (and 500 if unreadable); and (3) the new `app-screens.test.ts` test hardcodes `'January 17, 2027'` and fails under non-US locales such as `en_GB`. Fix the two MEDIUM findings before opening the PR.

## Approach decisions

- Rollback-safe SQL function changes in migration `0065_subscription_ending.sql` append optional arguments with `DEFAULT` values (as `record_user_subscription` does for `says_cancel` and `cancel_time`), so pre-0065 API images and rollbacks keep calling the old arity without error.
- Webhook event readers in `apps/api/src/stripe-events.ts` reject non-Stillstats objects on the shared Stripe account from the event's own metadata before any Stripe API call or Postgres transaction (mirroring `paidTipOf`, `subscriptionEventOf`, and `subscriptionPaymentOf`).

## Confirmed Issues

### 1. `DELETE /api/me/block-removal` checks the pending schedule outside the lock, letting a concurrent replacement removal be wiped — MEDIUM

- **Location:** `apps/api/src/routes/billing.ts:411-415` (calling `blockRemovalOf` in `packages/entitlements/src/entitlements.ts:343-369` and `cancelBlockRemoval` in `packages/entitlements/src/entitlements.ts:396-403` -> `cancel_block_removal()` in `packages/database/drizzle/0045_block_removal.sql:361-391`)
- **Attribution:** **Introduced** — `git show f26ff564:apps/api/src/routes/billing.ts` had no `held?.schedule === removal.schedule` check and no webhook path clearing a released removal; `git log --oneline --reverse -S 'held?.schedule' f26ff564..HEAD` shows `6800c1d9` ("stillstats#57 keep a removal made while \"Keep the block\" ends the one before it") added the lockless check specifically to guard the race opened by `601ecfc9`.
- **Real-world trigger:** The owner clicks "Keep the block" in Tab 1 (`DELETE /api/me/block-removal`), releasing `sched_1` at Stripe and entering the `asUser` transaction. `blockRemovalOf(tx)` reads `user_subscriptions` with a lockless `SELECT` (`app_web` holds no `UPDATE` privilege on `user_subscriptions` and takes no `FOR UPDATE`), then runs sequential `pro_state` queries for every picked channel. While that runs, Stripe's `subscription_schedule.released` webhook clears `sched_1` via `clear_released_removal` and the owner confirms a new removal (`sched_2`) in Tab 2 (`POST /api/me/block-removal`). Tab 1 then calls `cancelBlockRemoval(tx)`, whose `cancel_block_removal()` takes `FOR UPDATE` on the newly committed row (`sched_2`) and wipes `removal_schedule_id`, `removal_quantity`, and every `leaves_with_removal` mark without checking which schedule it is clearing.

**Evidence** — `apps/api/src/routes/billing.ts:411-415`:

```ts
    const answer = await database.asUser(userId, async (tx) => {
      // The release's own event can clear this removal first, and the owner can then make another.
      const held = await blockRemovalOf(tx)
      if (held?.schedule === removal.schedule) await cancelBlockRemoval(tx)
      return entitlementsAnswerOf(tx, billing)
    })
```

And `packages/database/drizzle/0045_block_removal.sql:375-389`:

```sql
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
```

**Failure mode** — Tab 1's `blockRemovalOf(tx)` sees `held.schedule === sched_1`; on separate Postgres connections under `READ COMMITTED`, `subscription_schedule.released` clears `sched_1` and Tab 2 commits `sched_2` with chosen leaving channels `[owned[0], owned[2]]`; Tab 1 then runs `cancel_block_removal()`, which wipes `sched_2` and all `leaves_with_removal` marks in Postgres while `sched_2` remains `active` at Stripe. Settings hides the pending removal and "Keep the block", the Customer Portal remains blocked by Stripe's active schedule, and when `sched_2` cuts at period end Stillstats drops the newest picks `[owned[4], owned[5]]` instead of the owner's chosen `[owned[0], owned[2]]`. Proved by execution in `docs/reviews/stillstats-57/repro/keep-block-toctou.test.ts` (observed `afterDelete.removal = null`, `stripeSched2.status = 'active'`, and tiers after cut `['paid','paid','paid','paid','free','free']` instead of `['free','paid','free','paid','paid','paid']`).

**Recommended fix** — Enforce the expected schedule atomically inside `cancel_block_removal` under `FOR UPDATE` in migration `0065_subscription_ending.sql` (mirroring `clear_released_removal(schedule)` and `record_user_subscription`'s `DEFAULT`-argument rollback compatibility), and drop the lockless `blockRemovalOf(tx)` read in `DELETE /me/block-removal`:

In `packages/database/drizzle/0065_subscription_ending.sql` (append before the final owner/grant block):

```sql
DROP FUNCTION cancel_block_removal();--> statement-breakpoint
CREATE FUNCTION cancel_block_removal(
  expected_schedule text DEFAULT NULL,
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
    OR (expected_schedule IS NOT NULL AND stored.removal_schedule_id IS DISTINCT FROM expected_schedule) THEN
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
GRANT CREATE ON SCHEMA public TO app_pro_pick;--> statement-breakpoint
ALTER FUNCTION cancel_block_removal(text) OWNER TO app_pro_pick;--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM app_pro_pick;
```

In `packages/entitlements/src/entitlements.ts`:

```diff
-export async function cancelBlockRemoval(tx: Scoped<'user'>): Promise<string | null> {
+export async function cancelBlockRemoval(
+  tx: Scoped<'user'>,
+  expectedSchedule?: string,
+): Promise<string | null> {
   const result = await tx.sql.execute<{
     outcome: 'cancelled' | 'unchanged'
     schedule: string | null
-  }>(sql`select outcome, schedule from cancel_block_removal()`)
+  }>(sql`select outcome, schedule from cancel_block_removal(${expectedSchedule ?? null}::text)`)
   const [answer] = result.rows
   if (!answer?.outcome) throw new Error('cancel_block_removal answered no outcome')
   return answer.outcome === 'cancelled' ? answer.schedule : null
 }
```

In `apps/api/src/routes/billing.ts`:

```diff
     const answer = await database.asUser(userId, async (tx) => {
-      // The release's own event can clear this removal first, and the owner can then make another.
-      const held = await blockRemovalOf(tx)
-      if (held?.schedule === removal.schedule) await cancelBlockRemoval(tx)
+      await cancelBlockRemoval(tx, removal.schedule)
       return entitlementsAnswerOf(tx, billing)
     })
```

**Remediation brief**

- **Design intent:** `user_subscriptions` and `pro_picks` writes are serialized in Postgres by `SECURITY DEFINER` functions locking `user_subscriptions FOR UPDATE`, then `pro_grants`, then `pro_picks`. `app_web` has read-only access to `user_subscriptions`, so any check-then-write in TypeScript is a TOCTOU race under `READ COMMITTED`. `cancel_block_removal` (owned by `app_pro_pick`, user scope) must verify the schedule under the row lock just as `clear_released_removal` (owned by `app_billing`, anonymous scope) does.
- **Full surface:**
  - `packages/database/drizzle/0065_subscription_ending.sql` (update `cancel_block_removal` with `expected_schedule text DEFAULT NULL`, owned by `app_pro_pick`)
  - `packages/entitlements/src/entitlements.ts:396-403` (`cancelBlockRemoval` passes `expectedSchedule ?? null`)
  - `apps/api/src/routes/billing.ts:411-415` (`DELETE /me/block-removal` passes `removal.schedule` and drops the redundant `blockRemovalOf(tx)`)
  - `packages/database/test/block-removals.test.ts` (verify 0-arg compatibility and add a test that passing another schedule leaves the pending removal and its marks untouched)
  - `apps/api/src/remove-block.test.ts:912-933` (existing test stays green)
- **Must preserve:**
  - 0-arg `cancel_block_removal()` calls from pre-0065 API images and rollbacks keep working identically (`packages/database/test/block-removals.test.ts`).
  - `cancel_block_removal` stays owned by `app_pro_pick` (never `app_billing`), `SECURITY DEFINER`, `SET search_path = pg_catalog, public`, `REVOKE ALL FROM PUBLIC`, `GRANT EXECUTE TO app_web` (no grant to `app_worker`), and checks `app.scope = 'user'` and `app.user_id IS NOT NULL`.
  - Lock acquisition order remains `user_subscriptions FOR UPDATE`, `pro_grants ORDER BY id FOR UPDATE`, `pro_picks ORDER BY channel_id FOR UPDATE`.
  - Failure of the fix itself: during migration 0065, an in-flight `DELETE /api/me/block-removal` waiting on `DROP/CREATE FUNCTION cancel_block_removal` rejects on commit (500); the user's retry is safe because `keepBlock` handles an already-released schedule idempotently (`apps/api/src/remove-block.test.ts`, 55 tests).
  - Removing `blockRemovalOf(tx)` inside the second `asUser` transaction removes only the lockless schedule check and its redundant per-pick `isPro` queries; `entitlementsAnswerOf(tx, billing)` still computes the returned `EntitlementsAnswer`.
- **Do not touch:** `clear_released_removal` in `packages/database/drizzle/0065_subscription_ending.sql:389-413` already filters `WHERE removal_schedule_id = schedule FOR UPDATE` atomically; `POST /me/block-removal` (`apps/api/src/routes/billing.ts:360-400`) is unaffected.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts docs/reviews/stillstats-57/repro/keep-block-toctou.test.ts` (currently fails with `expected null to deeply equal { blocks: 1, endsAt: '2027-02-17T12:00:00.000Z' }`; must pass after fix), plus `pnpm exec vitest run packages/database/test/block-removals.test.ts apps/api/src/remove-block.test.ts`.

---

### 2. `releasedScheduleOf` does not filter by `stillstats_block_removal` metadata, so unrelated Stripe schedules hit Stripe and Postgres — MEDIUM

- **Location:** `apps/api/src/stripe-events.ts:353-355` (called by `receiveReleasedSchedule` in `apps/api/src/routes/stripe-events.ts:170-177`; metadata key defined in `apps/api/src/billing.ts:220`)
- **Attribution:** **Introduced** — `git show f26ff564:apps/api/src/stripe-events.ts` had no `releasedScheduleOf`; `git log --oneline --reverse -S 'releasedScheduleOf' f26ff564..HEAD` shows it was introduced in `601ecfc9`.
- **Real-world trigger:** Stillstats shares a Stripe account with other products (`README.md:100`, `docs/deploy.md:212`). When another product on the same account (or a manual operator schedule unrelated to Stillstats) emits `subscription_schedule.released`, `POST /api/stripe/events` passes its ID to `clearIfReleased`, making an outbound `GET /v1/subscription_schedules/:id` call to Stripe and opening an anonymous Postgres transaction (`clear_released_removal`, which scans `user_subscriptions`), violating the shared-account isolation precedent of `paidTipOf`, `subscriptionEventOf`, and `subscriptionPaymentOf` (`nearest-in-repo-precedent`) and answering 500 whenever Stripe cannot retrieve the unrelated schedule.

**Evidence** — `apps/api/src/stripe-events.ts:353-355`:

```ts
export function releasedScheduleOf(event: Stripe.Event): string | null {
  return event.type === 'subscription_schedule.released' ? event.data.object.id : null
}
```

And `apps/api/src/routes/stripe-events.ts:170-177`:

```ts
async function receiveReleasedSchedule(
  event: Stripe.Event,
  billing: Billing,
  { database }: EventDependencies,
): Promise<void> {
  const schedule = releasedScheduleOf(event)
  if (schedule !== null) await clearIfReleased(schedule, billing, database)
}
```

**Failure mode** — Delivering `subscription_schedule.released` whose `data.object.metadata` lacks `stillstats_block_removal: 'true'` invokes `billing.isRemovalReleased(schedule)` (Stripe API retrieve) and `database.asAnonymous(tx => clearReleasedRemoval(tx, schedule))`, and returns HTTP 500 if Stripe returns 404/error for that unrelated schedule. Proved by execution in `docs/reviews/stillstats-57/repro/foreign-schedule-released.test.ts`: both assertions fail on HEAD (`anonymousCalls` was `1` instead of `0` on a seeded non-Stillstats schedule, and status was `500` instead of `200` on an absent foreign schedule ID).

**Recommended fix** — Export `removalMetadataKey` from `apps/api/src/billing.ts` beside `userMetadataKey` and `channelMetadataKey`, filter `releasedScheduleOf` on `event.data.object.metadata?.[removalMetadataKey] === 'true'`, and include that metadata by default in `scheduleReleasedEvent` in `apps/api/test/stripe.ts`:

In `apps/api/src/billing.ts`:

```diff
-const removalMetadataKey = 'stillstats_block_removal'
+export const removalMetadataKey = 'stillstats_block_removal'
```

In `apps/api/src/stripe-events.ts`:

```diff
-import { channelMetadataKey, planOfPrice, userMetadataKey } from './billing.ts'
+import { channelMetadataKey, planOfPrice, removalMetadataKey, userMetadataKey } from './billing.ts'
```
```diff
 export function releasedScheduleOf(event: Stripe.Event): string | null {
-  return event.type === 'subscription_schedule.released' ? event.data.object.id : null
+  if (event.type !== 'subscription_schedule.released') return null
+  const schedule = event.data.object
+  return schedule.metadata?.[removalMetadataKey] === 'true' ? schedule.id : null
 }
```

In `apps/api/test/stripe.ts`:

```diff
-export function scheduleReleasedEvent(schedule: string): string {
+export function scheduleReleasedEvent(
+  schedule: string,
+  metadata: Record<string, string> = { stillstats_block_removal: 'true' },
+): string {
   return eventOf('subscription_schedule.released', {
     id: schedule,
     object: 'subscription_schedule',
     status: 'released',
+    metadata,
   })
 }
```

**Remediation brief**

- **Design intent:** Every Stillstats webhook event reader (`paidTipOf`, `subscriptionEventOf`, `subscriptionPaymentOf`, `releasedScheduleOf`) identifies Stillstats objects from the verified event payload's metadata/link ID and ignores all other objects on the shared Stripe account with 200 before making outbound Stripe calls or database transactions. `removeBlock` (`apps/api/src/billing.ts:996`) always writes `metadata: { stillstats_block_removal: 'true' }` before `scheduleBlockRemoval` writes `removal_schedule_id` to Postgres, and `isFinishedRemoval` (`apps/api/src/billing.ts:414`) and `wasReleasedAfterCut` (`apps/api/src/billing.ts:474`) already rely on that marker.
- **Full surface:**
  - `apps/api/src/billing.ts:220` (export `removalMetadataKey`)
  - `apps/api/src/stripe-events.ts:5,353-355` (import `removalMetadataKey` and guard `releasedScheduleOf`)
  - `apps/api/test/stripe.ts:262-268` (add default `metadata: { stillstats_block_removal: 'true' }` to `scheduleReleasedEvent`)
  - `apps/api/src/remove-block.test.ts` (add a test that a `subscription_schedule.released` without `stillstats_block_removal` answers 200 and ignores it)
- **Must preserve:**
  - `receiveSubscription` (`apps/api/src/routes/stripe-events.ts:151-153`) still calls `clearIfReleased(pendingSchedule, billing, database)` directly (without `releasedScheduleOf`), serving as the backstop if an operator ever removed the `stillstats_block_removal` metadata in Stripe's dashboard before releasing a Stillstats schedule.
  - All existing tests in `apps/api/src/remove-block.test.ts` (55 tests) and `apps/api/src/stripe-events.test.ts` stay green.
- **Do not touch:** `failedRefundOf` (`apps/api/src/stripe-events.ts:362-364`) intentionally inspects every `refund.failed` on the account because refunds carry no Stillstats metadata (`docs/deploy.md:212`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts docs/reviews/stillstats-57/repro/foreign-schedule-released.test.ts` (currently fails 2/2; must pass 2/2 after fix), plus `pnpm exec vitest run apps/api/src/remove-block.test.ts apps/api/src/stripe-events.test.ts`.

---

### 3. New `app-screens.test.ts` cancellation test hardcodes US-locale date `'January 17, 2027'` and fails under non-US locales — LOW

- **Location:** `apps/web/src/app-screens.test.ts:2361`
- **Attribution:** **Introduced** — `git log --oneline --reverse -S 'January 17, 2027' f26ff564..HEAD` shows it was introduced in `601ecfc9`.
- **Real-world trigger:** Running `pnpm test` or `apps/web/src/app-screens.test.ts` on a developer machine or CI runner with a non-US locale (e.g. `LC_ALL=en_GB.UTF-8`, where `dayOf` renders `'17 January 2027'`) fails both `flag: true` cases of the new test.

**Evidence** — `apps/web/src/app-screens.test.ts:2350-2361`:

```ts
      api.entitlements = {
        ...api.entitlements,
        cancelsAt: new Date(2027, 0, 17, 12).toISOString(),
      }
      ...
      const lines = proSectionLinesIn(container)
      expect(lines.filter((line) => line?.includes('January 17, 2027'))).toHaveLength(flag ? 1 : 0)
```

**Failure mode** — `LC_ALL=en_GB.UTF-8 pnpm exec vitest run apps/web/src/app-screens.test.ts -t "a cancelled subscription of"` fails on both `flag: true` cases (`AssertionError: expected [] to have a length of 1 but got +0`) because `dayOf` formats the date using the runtime's default locale (`'17 January 2027'`).

**Recommended fix** — Compute the expected day independently via `Intl.DateTimeFormat` for the runtime locale (avoiding `subscriptionEndsTextOf` or `dayOf` so the assertion cannot become a self-computed identity):

```diff
+      const cancels = new Date(2027, 0, 17, 12)
       api.entitlements = {
         ...api.entitlements,
-        cancelsAt: new Date(2027, 0, 17, 12).toISOString(),
+        cancelsAt: cancels.toISOString(),
       }
       api.clientSettings = {
         ...api.clientSettings,
         flags: { ...api.clientSettings.flags, release_subscription_ending: flag },
       }
       const { container } = await render('settings')

+      const expectedDay = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(cancels)
       const lines = proSectionLinesIn(container)
-      expect(lines.filter((line) => line?.includes('January 17, 2027'))).toHaveLength(flag ? 1 : 0)
+      expect(lines.filter((line) => line?.includes(expectedDay))).toHaveLength(flag ? 1 : 0)
```

**Remediation brief**

- **Design intent:** `dayOf` formats ISO timestamps in the browser/runtime's locale (`dateStyle: 'long'`); tests in `app-screens.test.ts` must pass regardless of host `LC_ALL` and timezone.
- **Full surface:** `apps/web/src/app-screens.test.ts:2349-2361` (no other new tests hardcode a US date string; `apps/web/src/settings.test.ts:428` passes explicit `'en-GB'`).
- **Must preserve:** The test still fails if `Settings` omits the ending line when `flag: true` or renders it when `flag: false`, and does not call `dayOf` or `subscriptionEndsTextOf` to compute its expectation.
- **Do not touch:** `apps/web/src/settings.test.ts:422-441`, which explicitly passes `'en-GB'` to `subscriptionEndsTextOf`.
- **Proof:** `LC_ALL=en_GB.UTF-8 pnpm exec vitest run apps/web/src/app-screens.test.ts -t "a cancelled subscription of"` (fails 2/4 on HEAD; must pass 4/4 after fix), plus default-locale `pnpm exec vitest run apps/web/src/app-screens.test.ts`.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `packages/database/drizzle/0065_subscription_ending.sql:10-27` (rollback compatibility of `record_user_subscription` adding 2 input args with `DEFAULT` and 1 `OUT` arg `pending_schedule`) — verified by `packages/database/test/record-user-subscription-migration.test.ts` (7/7 passed) and `packages/database/test/subscription-ending.test.ts` (7/7 passed) that 10-arg pre-0065 callers keep working during and after migration 0065, keeping stored `cancels_at` intact.
- `packages/database/drizzle/0065_subscription_ending.sql:389-413` (`clear_released_removal` lock order and role/scope enforcement) — verified it locks `user_subscriptions FOR UPDATE`, then `pro_grants ORDER BY id FOR UPDATE`, then `pro_picks ORDER BY channel_id FOR UPDATE` (matching every other subscription/pick/grant writer, and never taking the advisory lock so no inversion with `record_user_subscription` is possible); real Postgres probe confirmed `web.asAdmin`, `worker.forChannel`, and `worker.asSystem` are all refused/denied.
- `packages/database/drizzle/0065_subscription_ending.sql:96-106` (older `event_created < stored.updated_at` branch not updating `cancels_at`) — intentional and necessary so stale events from before a cancellation or renewal cannot clobber newer `cancels_at`; also traced `startCheckout`'s `already_subscribed` snapshot (`apps/api/src/routes/billing.ts:242-255`), which converges in every event arrival order.
- `apps/api/src/routes/billing.ts:116-117` (`GET /api/me/entitlements` keeping `canRemoveBlock: true` when `cancelsAt` is set while `Settings.tsx:187` gates hiding on `release_subscription_ending`) — intentional while `release_subscription_ending` is `false` in `staging.json` and `production.json` awaiting copy approval; `GET`/`POST /api/me/block-removal` already refuse `409 cancellation_pending` from Stripe live.
- `apps/web/src/pro-section.ts:47-58` (`subscriptionEndsTextOf` comparing `Date.parse(endsAt) > Date.parse(cancelsAt)`) — verified in `apps/api/src/routes/admin-grants.ts:90` and `packages/entitlements/src/entitlements.ts:752` that grant `endsAt` is UTC midnight when `proGrantEnd` runs, so strict `>` accurately tells whether any grant remains live after `cancelsAt`.
- `apps/api/src/billing.ts:471-489` (`wasReleasedAfterCut` and `isRemovalReleased` when a schedule is released after phase 1 vs before phase 1) — verified `wasReleasedAfterCut` checks `released_at >= last.start_date` and live subscription `quantity <= cutTo`, so a release after Stripe cut keeps the pending removal until the cut event drops the chosen channels, while a release before the cut (or before Stripe transitioned quantity) clears it.
- `apps/web/src/block-removal.ts` & `apps/web/src/subscribe.ts` (moving `removeBlockText`, `keepBlockText`, `defaultLeavingOf` out of `subscribe.ts`) — verified via `apps/web/test/initial-javascript.test.ts` (8/8 passed) and `pnpm --filter @creator-analytics/web build` that initial bundle budgets hold and all imports updated cleanly.
- `packages/api-types/src/flags.ts:39` (`epic: 'stillstats#671'` on `release_subscription_ending`) — verified via `gh issue view 671` that `stillstats#671` is the active parent epic ("Follow-ups that need the full gates") carrying `stillstats#57`.
- `packages/database/drizzle/meta/0065_snapshot.json` — diffed against `0064_snapshot.json`; only `id`, `prevId`, and `user_subscriptions.cancels_at` (`timestamp with time zone`, nullable) changed, matching `packages/database/src/subscriptions.ts:122`.
- Em-dash copy check across all 36 non-snapshot changed files — `git diff f26ff564` added zero em-dashes or en-dashes.

## Minor / nits

- `README.md:100`: updated `GET /api/me/entitlements` with `cancelsAt` (and `docs/deploy.md:212` with `subscription_schedule.released`), while `README.md:100`'s block-removal paragraph does not yet mention clearing a removal released outside Stillstats via `clear_released_removal`.
- `packages/database/test/subscription-ending.test.ts:160-169`: `runs only in the anonymous scope` checks `web.asUser`, whereas `packages/database/test/subscriptions.test.ts:692-708` checks `web.asUser`, `web.asAdmin`, `worker.forChannel`, and `worker.asSystem` (verified all four are properly refused/denied in Postgres).

## Test quality

- **Tests added or modified:** 7 tests in `packages/database/test/subscription-ending.test.ts`, migration 0065 added to 2 suites in `packages/database/test/record-user-subscription-migration.test.ts`, 9 cases in `apps/api/src/remove-block.test.ts`, 4 cases in `apps/web/src/app-screens.test.ts`, 4 cases in `apps/web/src/settings.test.ts`, and 1 flag entry in `packages/api-types/test/suite-flags.test.ts`.
- **Green against `$BASE` (assert nothing new):** Full `$BASE` worktree not created (`git worktree add` stays out of non-Claude runs). Web tests verified red against `$BASE` via in-memory Vite `load()` plugin: all 4 `settings.test.ts` cases failed against stubbed `subscriptionEndsTextOf`, and both `flag: true` cases of `app-screens.test.ts` failed (`expected [] to have a length of 1 but got +0`) while the 2 `flag: false` cases guard flag-off preservation. DB and API tests assert new migration 0065 columns/functions and webhook endpoints absent at `$BASE`.
- **Tautology / removal-test shapes found:** 0 removal tests, 0 mocked units under test, 0 self-computed expectations, 0 copy-only tests (`settings.test.ts` observes both locale date formatting and the grant-outlasting branch). One test-portability bug found and reported as Finding 3 (`apps/web/src/app-screens.test.ts:2361`).

## Before opening the PR

- **CI readiness:** `pnpm check:private` (tree + commit range), `pnpm lint`, `pnpm typecheck`, `pnpm --filter @creator-analytics/web build`, and 22 targeted suites (799 tests) are green at HEAD; run full `pnpm test` after fixing Findings 1 and 2 (and Finding 3).
- **Commit hygiene:** Working tree had 0 uncommitted changes before this review; only `docs/reviews/stillstats-57/` was added by this review.
- **Likely reviewer asks:** Confirming Stripe's staging/production webhook endpoints have `subscription_schedule.released` enabled (noted in `docs/deploy.md:212`) and Nick's copy approval before turning on `release_subscription_ending`.

## Verdict

**Not ready to open a PR.** Gate: fix **Finding 1 (MEDIUM)** and **Finding 2 (MEDIUM)** before opening the PR; **Finding 3 (LOW)** can be fixed alongside them or tracked as a follow-up.

## Remediation — 2026-12-27

| Finding                                 | Commit     | Proof                                                                                                                                  | Comments added                     | Verify verdict                                      |
| --------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | --------------------------------------------------- |
| 1. Keep wipes a removal made since      | `ef2ce358` | `keep-block-race.test.ts` (two connections) and `block-removals.test.ts`, red before and with the new condition taken out, green after | 1 (why the argument has a default) | fixed (one `pr-review-finder`, told to disprove it) |
| 2. Another product's released schedule  | `d5a1f234` | `remove-block.test.ts`: 500 before, 200 with Stripe asked nothing after                                                                | 0                                  | proved by execution                                 |
| 3. A US date in the Settings test (LOW) | `1f507d4c` | passes under `en_GB` and `en_US`                                                                                                       | 0                                  | proved by execution                                 |

The same commit as finding 2 closes one more case, found by a test the first, stopped attack left behind: a release after the cut on a subscription priced by the week answered 500, and now answers 200.

### Approach decisions

- Two writers race over one row, so the database decides under its row lock: `cancel_block_removal` names the schedule it released, as `clear_released_removal` does, and `settle_cancellation` names the second it settles. Both changes to an existing function add an argument with a default or a trailing `OUT`, inside migration 0065, which no database has run yet.
- What only Stripe can say is asked outside a transaction, after the commit it follows, as `isSubscriptionLive` does. A webhook's failed read answers 500 and is delivered again. A confirm's failed read is reported and undoes nothing, since the subscription's next event asks again.
- `POST /api/me/blocks` and the Checkout recovery do not settle a conflict: the event that caused it still arrives, and the webhook settles it.
