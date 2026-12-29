# Pre-PR review: stillstats#671 two first grants, or a first grant and a first subscription, of one user take turns (#49, #60)

**Branch:** `stillstats-671-user-lock` vs `origin/main` (merge-base `74aea47a8eaeead032569a2810dff00360539c05`, `Merge pull request #778 from nick-vogel/stillstats-671-purge-dates`)
**Reviewed at:** HEAD `f8cb3e29361ecb8bd970d4b597da594ce3f392b4` (`stillstats#49 stillstats#60 two first grants, or a first grant and a first subscription, of one user take turns`) + 0 files with uncommitted changes, 0 untracked files at start, 7 files total, +4749 / -47
**Reviewed against:** `nick-vogel/stillstats#671` (epic), sub-issues `stillstats#49`, `stillstats#60`, and `stillstats#51`; `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), `~/.claude/rules/` (`tests-can-go-red.md`, `measured-claims.md`), `~/.claude/docs/review/rules/`, `docs/adr/0024-pro-in-blocks-of-4-channels-on-the-users-subscription.md`, `README.md`, and migrations `0044`, `0045`, `0048`, `0049`, `0062`, and `0063`
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high) + verify pass

## What was verified and how

| Check                                                  | Method                                                                                                                                                                                                                                                                                                                                                                                   | Result                                                                                                                                                                                                                                                         |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace typecheck                                    | `pnpm typecheck`                                                                                                                                                                                                                                                                                                                                                                         | Passed (19/19 workspace projects)                                                                                                                                                                                                                              |
| Repo lint and test-limits check                        | `pnpm lint` and `pnpm exec biome check packages/database/test/pro-picks-locks.test.ts packages/database/test/record-user-subscription-migration.test.ts packages/entitlements/src/entitlements.ts packages/database/drizzle/meta/_journal.json packages/database/drizzle/meta/0063_snapshot.json`                                                                                        | `pnpm lint` exited 0; Biome reported 1 introduced warning (`lint/correctness/noUnusedImports` on `type SQL` at `packages/entitlements/src/entitlements.ts:15`)                                                                                                 |
| Public repository private-terms check                  | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                                                                                  | Passed (0 findings)                                                                                                                                                                                                                                            |
| Changed and direct-caller Postgres suites              | `pnpm exec vitest run packages/database/test/pro-picks-locks.test.ts packages/database/test/record-user-subscription-migration.test.ts packages/database/test/pro-grants.test.ts packages/database/test/pro-picks.test.ts packages/database/test/subscriptions.test.ts packages/entitlements apps/api/src/delete-user-races.test.ts apps/api/src/admin-grants.test.ts`                   | Passed (7/7 test files, 149/149 tests; `packages/entitlements` has no `.test.ts` files of its own)                                                                                                                                                             |
| Adjacent database and account-deletion suites          | `pnpm exec vitest run packages/database/test/migrations.test.ts packages/database/test/pro-grant-policies.test.ts packages/database/test/pro-pick-policies.test.ts packages/database/test/block-removals.test.ts packages/database/test/free-periods.test.ts packages/database/test/account-cancellations.test.ts packages/database/test/roles.test.ts apps/api/src/delete-user.test.ts` | Passed (8/8 test files, 43/43 tests)                                                                                                                                                                                                                           |
| SQL function diffs and `create_pro_grant` metadata     | Exact diff of `create_pro_grant` (`0048` vs `0063`) and `record_user_subscription` (`0062` vs `0063`), `diff -u` of `0062_snapshot.json` vs `0063_snapshot.json`, plus `pg_proc` metadata query across `0062` -> `0063` in a scratch Vitest run under `mktemp -d`                                                                                                                        | Both SQL bodies differ from their predecessors by the single `pg_advisory_xact_lock` line; `0063_snapshot.json` differs only in `id`/`prevId`; `create_pro_grant` keeps owner `app_pro_grant`, `SECURITY DEFINER`, `search_path`, volatility, and ACL verbatim |
| Phase 4.5 tautology audit against base schema (`0062`) | Executed all 3 new concurrency cases from `packages/database/test/pro-picks-locks.test.ts` against `migrationDatabase('verify_0062', '0062_purge_window_and_early_renewal')` in a scratch Vitest run under `mktemp -d` (no `git worktree add`, per non-Claude reviewer rules)                                                                                                            | All 3 cases failed red on `0062` (`proCount: 4` instead of `8`, `second.turnedPro` did not match `ids.slice(4, 8)`); `record-user-subscription-migration.test.ts`'s added `0063` row exercises `0063_first_grant_lock.sql` under a migration lock              |
| Phase 5 concurrency repros and disprove checks         | Executed preserved repros under `docs/reviews/stillstats-671/repro/` (`end-grant-and-pick-first-sub-race.test.ts`, `create-grant-delete-user-race.test.ts`) and scratch disprove test (`end_pro_grant` vs second `create_pro_grant`) on `0063`                                                                                                                                           | Confirmed Findings 1 and 2 red (3/3 repro assertions failed); disproved `end_pro_grant` vs second `create_pro_grant` (4 picks left, `pro_ends` on `ids.slice(4, 8)` only)                                                                                      |
| Full `$BASE` checkout test run                         | Not run: non-Claude reviewer rules forbid `git worktree add`; base schema behaviour was checked via `migrationDatabase(..., '0062_purge_window_and_early_renewal')` instead                                                                                                                                                                                                              | Recorded as not run                                                                                                                                                                                                                                            |

**Overall:** Migration `0063_first_grant_lock.sql` cleanly closes the two-first-grants and first-grant-vs-first-subscription races from `#49` and `#60` (all 3 new tests go red on `0062` and green on `0063`, `record_user_subscription` keeps `DROP`/`CREATE` deploy-window safety, and `delete-user-races.test.ts` stays green). However, moving the user-level serialization lock to `pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))` exposed two concurrency defects that block opening the PR: (1) the remaining functions in the `user_subscriptions -> pro_grants -> pro_picks` lock family (`end_pro_grant`, `pick_pro_channel`, and siblings) still lock `user_subscriptions FOR UPDATE` without the advisory lock, so an `end_pro_grant` racing a granted user's first subscription caches `stored = NULL` and corrupts `pro_ends`, `free_periods`, and `pro_picks` (and a concurrent `pick_pro_channel` wrongly refuses `no_free_slot`), and (2) `create_pro_grant` now waits behind `requestAccountCancellation`'s advisory lock during account deletion and crashes with `23503 foreign_key_violation` instead of returning `no_user`. Fix Findings 1 and 2 (and clean up the unused `type SQL` import in Finding 3) before opening the PR.

## Approach decisions

- **Single user-level advisory lock across the entire `user_subscriptions -> pro_grants -> pro_picks` lock family:** `pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))` is the top of the lock hierarchy for every function that locks a user's subscription, grants, or picks (`record_user_subscription`, `create_pro_grant`, `end_pro_grant`, `pick_pro_channel`, `unpick_pro_channel`, `schedule_block_removal`, `cancel_block_removal`, and `requestAccountCancellation`), keeping one strict total lock order (`advisory -> user_subscriptions -> pro_grants -> pro_picks -> pro_ends`) so no sibling can read `user_subscriptions` before an in-flight first subscription commits.
- **Missing-user handling on `create_pro_grant` insert mirrors `record_user_subscription`:** Catch `foreign_key_violation` around `INSERT INTO pro_grants` and return `outcome := 'no_user'`, matching `record_user_subscription` (`0063_first_grant_lock.sql:167-180`).
- **Amend unmerged `0063_first_grant_lock.sql` in place:** Because `0063_first_grant_lock.sql` is introduced on this branch and has not merged, its SQL fixes belong in `0063_first_grant_lock.sql` rather than a separate `0064` migration.

## Confirmed Issues

### 1. `end_pro_grant` and `pick_pro_channel` skip the `user_subscriptions` advisory lock, corrupting `pro_ends`, `free_periods`, and `pro_picks` (or refusing free slots) when racing a granted user's first subscription — HIGH

- **Location:** `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:35` (`end_pro_grant`), `packages/database/drizzle/0044_pro_grants.sql:360` (`pick_pro_channel`), and lock-family siblings `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:118` (`unpick_pro_channel`), `packages/database/drizzle/0045_block_removal.sql:341` (`schedule_block_removal`), `packages/database/drizzle/0045_block_removal.sql:379` (`cancel_block_removal`), missed by `packages/database/drizzle/0063_first_grant_lock.sql` (`whole-surface-of-a-change`)
- **Attribution:** Pre-existing, untouched at `$BASE` (`git show 74aea47a:packages/database/drizzle/0062_purge_window_and_early_renewal.sql` lines 35-37 and `git show 74aea47a:packages/database/drizzle/0044_pro_grants.sql` lines 360-362 confirm neither took `pg_advisory_xact_lock` at `$BASE`), and missed as part of the lock family when `0063_first_grant_lock.sql` established `pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))` as the top lock for first-subscription serialization (`stillstats#60`, `whole-surface-of-a-change`).
- **Real-world trigger:** A creator holding a Pro grant with no subscription row buys their first paid block at the same moment their grant ends (`proGrantEnd` worker job or Nick removing the grant on `/app/admin/grants`) or connects and picks a new channel in Settings.

**Evidence** — `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:35-49` (`end_pro_grant`) and `packages/database/drizzle/0044_pro_grants.sql:360-377` (`pick_pro_channel`):

```sql
  SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
  PERFORM 1 FROM pro_grants WHERE user_id = user_key ORDER BY id FOR UPDATE;
  PERFORM 1 FROM pro_picks WHERE user_id = user_key ORDER BY channel_id FOR UPDATE;
...
  capacity_before := slots_per_block * granted_blocks(user_key);
  IF stored.user_id IS NOT NULL AND stored.status = ANY (paid_statuses) THEN
    capacity_before := capacity_before + slots_per_block * stored.quantity;
  END IF;
  capacity_after := capacity_before - slots_per_block * ending.blocks;
```

**Failure mode** — User holds 1 grant (4 slots, channels 1-4 picked), 8 owned channels, and no `user_subscriptions` row. `record_user_subscription` (first active 1-block subscription) takes the advisory lock, inserts the uncommitted `user_subscriptions` row, locks `pro_grants` and `pro_picks`, fills channels 5-8, and enqueues downloads before commit. Concurrently, `end_pro_grant` runs without the advisory lock: `SELECT * INTO stored FROM user_subscriptions ... FOR UPDATE` sees 0 rows under READ COMMITTED (`stored.user_id IS NULL`), then `end_pro_grant` blocks on `pro_grants FOR UPDATE`. After `record_user_subscription` commits (leaving 8 slots and 8 picks), `end_pro_grant` wakes up with its stale `stored.user_id = NULL`, computes `capacity_before = 4` and `capacity_after = 0` (instead of `8` and `4`), and:

1. Writes `pro_ends` rows and opens `free_periods` rows on channels 1-4 (which remain Pro under the paid subscription; `record_free_period`'s `ON CONFLICT DO NOTHING` keeps that backdated `left_at` if they later leave Pro, marking paid days as free).
2. Writes no `pro_ends` and no `free_periods` rows on channels 5-8 (which actually lost Pro), immediately stripping their 30-day readable history window (`entitlementOf(ids[4])` returns `{ tier: 'free', purgeDate: null }`), skipping ADR 0006's 30-day purge, and bypassing the free-period gap guard.
3. Skips `IF capacity_after > 0 THEN DELETE FROM pro_picks ...`, leaving all 8 picks in `pro_picks` on a 4-slot subscription (breaking ADR 0024 / migration 0048's invariant so Settings shows channels 5-8 picked while Free and unpicking channel 1 auto-promotes channel 5).

Under the same lock gap, `pick_pro_channel` racing a granted user's first subscription caches `stored = NULL`, waits on `pro_grants`, and answers `no_free_slot` after the subscription commits 4 new paid slots.

Executed proof (`docs/reviews/stillstats-671/repro/end-grant-and-pick-first-sub-race.test.ts`):

- Test 1 failed with 8 rows in `pro_picks` (expected 4), `pro_ends` and open `free_periods` on `ids.slice(0, 4)` instead of `ids.slice(4, 8)`, and `entitlementOf(ids[4])` returning `{ tier: 'free', purgeDate: null }`.
- Test 2 failed with `pickProChannel` returning `{ ok: false, refusal: 'no_free_slot' }` instead of `{ ok: true, changed: true }`.

**Recommended fix** — Add `CREATE OR REPLACE FUNCTION` definitions to `packages/database/drizzle/0063_first_grant_lock.sql` for `end_pro_grant` (from `0062`), `pick_pro_channel` (from `0044`), `unpick_pro_channel` (from `0062`), `schedule_block_removal` (from `0045`), and `cancel_block_removal` (from `0045`), each adding `PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));` immediately before its `user_subscriptions ... FOR UPDATE` statement:

```diff
--- a/end_pro_grant (from 0062)
+++ b/packages/database/drizzle/0063_first_grant_lock.sql
@@
   IF user_key IS NULL THEN
     outcome := 'no_grant';
     RETURN;
   END IF;
 
+  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
   SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
```
```diff
--- a/pick_pro_channel (from 0044)
+++ b/packages/database/drizzle/0063_first_grant_lock.sql
@@
   IF held_role <> 'owner' THEN
     outcome := 'not_owner';
     RETURN;
   END IF;
 
+  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
   SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
```
```diff
--- a/unpick_pro_channel (from 0062)
+++ b/packages/database/drizzle/0063_first_grant_lock.sql
@@
   IF held_role <> 'owner' THEN
     outcome := 'not_owner';
     RETURN;
   END IF;
 
+  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
   PERFORM 1 FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
```
```diff
--- a/schedule_block_removal and cancel_block_removal (from 0045)
+++ b/packages/database/drizzle/0063_first_grant_lock.sql
@@
   IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'user' OR user_key IS NULL THEN
     RAISE EXCEPTION 'schedule_block_removal runs only in the user scope';
   END IF;
 
+  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
   SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
```
(Same single `PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));` line before `SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;` in `cancel_block_removal`.)

**Remediation brief**

- **Design intent:** Every function that reads or mutates a user's `user_subscriptions`, `pro_grants`, and `pro_picks` shares one strict lock order: `pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))` -> `user_subscriptions` -> `pro_grants` -> `pro_picks` -> `pro_ends`. Locking the user's advisory key before querying `user_subscriptions` prevents any sibling from observing `stored = NULL` under READ COMMITTED while a concurrent `record_user_subscription` is inserting the user's first subscription row, and prevents lock-order inversion against `deleteUser` (`requestAccountCancellation`).
- **Full surface:**
  - `packages/database/drizzle/0063_first_grant_lock.sql`: add `CREATE OR REPLACE FUNCTION` for `end_pro_grant` (latest body at `0062_purge_window_and_early_renewal.sql:8-84`), `pick_pro_channel` (latest body at `0044_pro_grants.sql:327-392`), `unpick_pro_channel` (latest body at `0062_purge_window_and_early_renewal.sql:86-148`), `schedule_block_removal` (latest body at `0045_block_removal.sql:321-358`), and `cancel_block_removal` (latest body at `0045_block_removal.sql:364-391`), taking `pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))` first.
  - `packages/database/test/pro-picks-locks.test.ts`: add concurrency regression tests for `end_pro_grant` racing a granted user's first `record_user_subscription` and `pick_pro_channel` racing a granted user's first `record_user_subscription`.
- **Must preserve:**
  - Exact function signatures, owners (`app_pro_grant` for `end_pro_grant`; `app_pro_pick` for the other four), `SECURITY DEFINER`, `SET search_path = pg_catalog, public`, and `GRANT EXECUTE` ACLs (`CREATE OR REPLACE FUNCTION` preserves all of these).
  - The 720-hour `purge_window` in `end_pro_grant` and `unpick_pro_channel` from `0062` (do not accidentally copy `interval '30 days'` from `0044`/`0048`).
  - Clean no-op outcomes if a concurrent `deleteUser` commits while a sibling waits on the advisory lock (`end_pro_grant` -> `'no_grant'`, `pick_pro_channel` -> `'no_free_slot'`, `unpick_pro_channel` -> `'unchanged'`, `schedule_block_removal` -> `'not_subscribed'`, `cancel_block_removal` -> `'unchanged'`).
  - Passing suites: `packages/database/test/pro-picks-locks.test.ts`, `packages/database/test/pro-grants.test.ts`, `packages/database/test/pro-picks.test.ts`, `packages/database/test/block-removals.test.ts`, `packages/database/test/free-periods.test.ts`, `packages/database/test/subscriptions.test.ts`, `packages/database/test/pro-grant-policies.test.ts`, `packages/database/test/pro-pick-policies.test.ts`, `apps/api/src/delete-user-races.test.ts`.
- **Do not touch:** `purgeDueOf` (`packages/entitlements/src/entitlements.ts:110`), which locks only `pro_ends` and never takes the advisory lock or any upstream table lock (see Reviewed and Dismissed). `record_user_subscription`'s `DROP`/`CREATE` structure and `app_billing` ownership transfer in `0063_first_grant_lock.sql:114-477`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/end-grant-and-pick-first-sub-race.test.ts` (fails 2/2 red now; must pass 2/2 green after the fix).

### 2. `create_pro_grant` crashes with unhandled `23503 foreign_key_violation` when waiting behind a concurrent account deletion — MEDIUM

- **Location:** `packages/database/drizzle/0063_first_grant_lock.sql:62-64`
- **Attribution:** Pre-existing, exposed (widened): `git show 74aea47a:packages/database/drizzle/0048_unpick_over_capacity_picks.sql` lines 147-149 already inserted into `pro_grants` without catching `foreign_key_violation`, and `0063_first_grant_lock.sql:42` adds `pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))`, joining `create_pro_grant` to `requestAccountCancellation`'s lock (`packages/entitlements/src/entitlements.ts:503`). Any grant arriving while `DELETE /api/me` holds that lock across cancellation pending, job enqueue, and `DELETE FROM users` now deterministically queues behind the deletion and crashes with `23503` once the user row is gone, whereas `record_user_subscription` (`0063:167-180`) catches `foreign_key_violation` and returns `'no_user'`.
- **Real-world trigger:** Nick submits a grant on `/app/admin/grants` (`POST /api/admin/grants`) while that user is deleting their account (`DELETE /api/me`). Touches payments/entitlements and schema (`pro_grants`) with a real operator+user path, so MEDIUM (never LOW).

**Evidence** — `packages/database/drizzle/0063_first_grant_lock.sql:33-64`:

```sql
  SELECT u.id INTO user_key FROM users u
    WHERE lower(u.email) = lower(grantee_email)
    ORDER BY (u.email = grantee_email) DESC, u.id
    LIMIT 1;
  IF user_key IS NULL THEN
    outcome := 'no_user';
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
...
  INSERT INTO pro_grants (user_id, blocks, ends_at, created_at)
  VALUES (user_key, granted, ends, made_at)
  RETURNING id INTO grant_id;
```

**Failure mode** — `deleteUser` acquires `pg_advisory_xact_lock('user_subscriptions', user_id)` inside `requestAccountCancellation`. `create_pro_grant` resolves `user_key` from `users` (still visible before `deleteUser` commits), then blocks on `pg_advisory_xact_lock`. `deleteUser` deletes the `users` row and commits. `create_pro_grant` wakes up and executes `INSERT INTO pro_grants (user_id, ...)`, throwing `23503 foreign_key_violation` on `pro_grants_user_id_users_id_fk`. Neither `createProGrant` nor `POST /api/admin/grants` catches it, returning HTTP 500 instead of `outcome = 'no_user'` (`404 { error: 'unknown_email' }`).

Executed proof (`docs/reviews/stillstats-671/repro/create-grant-delete-user-race.test.ts`):

- Rejected with `code: '23503'`, `constraint: 'pro_grants_user_id_users_id_fk'` instead of resolving `{ ok: false, refusal: 'no_user' }`.

**Recommended fix** — Wrap the `INSERT INTO pro_grants` in `packages/database/drizzle/0063_first_grant_lock.sql:62-64` with `EXCEPTION WHEN foreign_key_violation`, mirroring `record_user_subscription` (`0063:167-180`):

```diff
--- a/packages/database/drizzle/0063_first_grant_lock.sql
+++ b/packages/database/drizzle/0063_first_grant_lock.sql
@@ -59,9 +59,14 @@ BEGIN
     ) counted
     WHERE rank <= capacity;
 
-  INSERT INTO pro_grants (user_id, blocks, ends_at, created_at)
-  VALUES (user_key, granted, ends, made_at)
-  RETURNING id INTO grant_id;
+  BEGIN
+    INSERT INTO pro_grants (user_id, blocks, ends_at, created_at)
+    VALUES (user_key, granted, ends, made_at)
+    RETURNING id INTO grant_id;
+  EXCEPTION WHEN foreign_key_violation THEN
+    outcome := 'no_user';
+    RETURN;
+  END;
   capacity := capacity + slots_per_block * granted;
```

**Remediation brief**

- **Design intent:** `create_pro_grant` shares `pg_advisory_xact_lock('user_subscriptions', user_key)` with `requestAccountCancellation` (`deleteUser`). If the user row was deleted while `create_pro_grant` waited on the advisory lock, the first write (`INSERT INTO pro_grants`) fails `pro_grants_user_id_users_id_fk` and must return `outcome := 'no_user'` (leaving `grant_id = NULL`, `turned_pro = '{}'`, and zero writes) so `createProGrant` answers `{ ok: false, refusal: 'no_user' }` and `POST /api/admin/grants` answers `404 unknown_email`, exactly as `record_user_subscription` does for a deleted user.
- **Full surface:**
  - `packages/database/drizzle/0063_first_grant_lock.sql:62-64`: wrap `INSERT INTO pro_grants` in `BEGIN ... EXCEPTION WHEN foreign_key_violation THEN outcome := 'no_user'; RETURN; END;`.
  - `packages/database/test/pro-picks-locks.test.ts` (or `apps/api/src/delete-user-races.test.ts`): add a regression test proving a grant waiting on `requestAccountCancellation`'s advisory lock returns `no_user` once the deletion commits.
- **Must preserve:**
  - `pro_grants` has only one foreign key (`pro_grants_user_id_users_id_fk` -> `users(id)`); `pro_grants_blocks` is a `CHECK` constraint (`23514 check_violation`), which must still raise if `granted < 1`.
  - Zero writes happen before line 62; `grant_id` remains `NULL` and `turned_pro` remains `array[]::uuid[]` on `no_user`.
  - Passing suites: `packages/database/test/pro-grants.test.ts`, `packages/database/test/pro-picks-locks.test.ts`, `apps/api/src/admin-grants.test.ts`, `apps/api/src/delete-user-races.test.ts`.
- **Do not touch:** `packages/entitlements/src/entitlements.ts:705-722` (`createProGrant` already maps `outcome === 'no_user'` to `{ ok: false, refusal: 'no_user' }`) and `apps/api/src/routes/admin-grants.ts:91-97` (already maps `!granted.ok` to `404 unknown_email`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/create-grant-delete-user-race.test.ts` (fails 1/1 red now with `23503`; must pass 1/1 green after the fix).

### 3. Unused `type SQL` import left in `packages/entitlements/src/entitlements.ts` — LOW

- **Location:** `packages/entitlements/src/entitlements.ts:15`
- **Attribution:** Introduced by `f8cb3e29` (`git show 74aea47a:packages/entitlements/src/entitlements.ts | grep -n 'SQL'` confirms `type SQL` was used only by the removed `lockSubscriptionOf(tx, userId: string | SQL)` helper).
- **Real-world trigger:** Lint warning on every `pnpm lint` / Biome check of `packages/entitlements/src/entitlements.ts` (`leave-the-code-better`).

**Evidence** — `packages/entitlements/src/entitlements.ts:15`:

```ts
import { and, asc, desc, eq, notInArray, type SQL, sql } from 'drizzle-orm'
```

**Failure mode** — `pnpm exec biome check packages/entitlements/src/entitlements.ts` emits `lint/correctness/noUnusedImports` warning for `type SQL`.

**Recommended fix** — Remove `type SQL` from the import list:

```diff
--- a/packages/entitlements/src/entitlements.ts
+++ b/packages/entitlements/src/entitlements.ts
@@ -12,7 +12,7 @@ import {
   proPicks,
   userSubscriptions,
 } from '@creator-analytics/database'
-import { and, asc, desc, eq, notInArray, type SQL, sql } from 'drizzle-orm'
+import { and, asc, desc, eq, notInArray, sql } from 'drizzle-orm'
```

**Remediation brief**

- **Design intent:** Keep `packages/entitlements/src/entitlements.ts` free of unused imports introduced by removing `lockSubscriptionOf`.
- **Full surface:** `packages/entitlements/src/entitlements.ts:15`.
- **Must preserve:** `pnpm typecheck` and `pnpm exec biome check packages/entitlements/src/entitlements.ts`.
- **Do not touch:** Other imports on line 15 (`and`, `asc`, `desc`, `eq`, `notInArray`, `sql`) remain in use.
- **Proof:** `pnpm exec biome check packages/entitlements/src/entitlements.ts && pnpm --filter @creator-analytics/entitlements typecheck` (Biome reports 1 warning now; must report 0 warnings after the fix).

### 4. Comment hygiene — LOW (aggregated)

- `packages/entitlements/src/entitlements.ts:699` — `through the create_pro_grant function (migration 0044).` -> `through the create_pro_grant function (migrations 0044, 0048 and 0063).`

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `CREATE OR REPLACE FUNCTION create_pro_grant` preserving owner and grants across `0062 -> 0063` — verified via `pg_proc` metadata query in Postgres: `owner` (`app_pro_grant`), `securityDefiner` (`true`), `volatility` (`v`), `config` (`search_path=pg_catalog, public`), and `acl` (`app_pro_grant=X/app_pro_grant`, `app_web=X/app_pro_grant`) are identical before and after `0063`.
- `CREATE OR REPLACE FUNCTION create_pro_grant` vs `DROP`/`CREATE` deploy window (`stillstats#51`) — `stillstats#51` requires `DROP`/`CREATE` for `record_user_subscription` because Stripe auto-retries a 500 webhook against the new body; `0063` follows that rule for `record_user_subscription` and tests it in `record-user-subscription-migration.test.ts`, whereas `create_pro_grant` is an admin-only interactive call with no DDL table lock in `0063`.
- `end_pro_grant` concurrent with a second `create_pro_grant` (user has 1 grant, no subscription row) — disproved by execution on `0063`: `end_pro_grant` blocks on `pro_grants FOR UPDATE` (grant 1) and calls `granted_blocks(user_key)` after waking up, which sees grant 2 under READ COMMITTED, leaving 4 picks and `pro_ends` on `ids.slice(4, 8)` only.
- Moving `lockSubscriptionOf` from TypeScript (`recordSubscription`) into SQL (`record_user_subscription`) during deploy and for `legacyChannelId` — verified safe: an old API image running against `0063` calls `pg_advisory_xact_lock` in TS and again inside `record_user_subscription` with the identical `(hashtext('user_subscriptions'), hashtext(user_key))` keys (re-entrant in Postgres), `apps/api/src/delete-user-races.test.ts` (4/4) confirms deletion serialization still holds, and resolving `legacy_channel` before locking in SQL strictly improves legacy-channel serialization.
- Deadlock between `purgeDueOf` (`pro_ends FOR UPDATE`) and the advisory lock — cleared: `purgeDueOf` locks only `pro_ends` and reads `pro_state` without taking the advisory lock or any upstream row lock, keeping the lock order strictly `advisory -> user_subscriptions -> pro_grants -> pro_picks -> pro_ends`.
- `record_user_subscription`'s `ON CONFLICT (user_id) DO NOTHING` fallback (`0063:175-187`) — defensive SQL kept from `0041` through `0062`; harmless alongside the advisory lock and does not alter outcomes.
- `0063_snapshot.json` and `_journal.json` consistency — verified `diff -u` of `0062_snapshot.json` vs `0063_snapshot.json` changes only `id` and `prevId`, `_journal.json` appends `idx: 63`, and `packages/database/test/migrations.test.ts` (5/5) passes.
- `README.md:192` documentation line — accurate for `create_pro_grant` and `record_user_subscription`, contains no em-dashes, and passes `pnpm check:private`.

## Minor / nits

- In `packages/database/test/pro-picks-locks.test.ts:127`, `seenWaiting`'s JSDoc still says "waits on a lock in a pick or an unpick" even though callers pass `call` patterns for `end_pro_grant`, `create_pro_grant`, and `record_user_subscription` (pre-existing since `#24`).

## Test quality

- Tests added: 3 parameterized cases in `packages/database/test/pro-picks-locks.test.ts` (`two grants`, `a grant, then a subscription`, `a subscription, then a grant`) and 1 migration-lock entry (`0063_first_grant_lock`) in `packages/database/test/record-user-subscription-migration.test.ts`.
- Green against `$BASE` (assert nothing new): 0. All 3 new `pro-picks-locks.test.ts` cases failed red when executed against `0062_purge_window_and_early_renewal` (`proCount: 4` instead of `8`, `second.turnedPro` did not match `ids.slice(4, 8)`). Note that `answers.waited` was already `true` on `0062` because the second call blocked on `pro_picks`'s unique constraint during `ON CONFLICT DO UPDATE`; the load-bearing red assertions are `second.turnedPro` and `proStatesOf`. The `0063` deploy-window test in `record-user-subscription-migration.test.ts` directly verifies `0063_first_grant_lock.sql` uses `DROP`/`CREATE` on `record_user_subscription`.
- Tautology shapes or removal tests found: 0.

## Before opening the PR

- **CI readiness:** `pnpm typecheck` (19/19), `pnpm lint`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, and all 15 related database/API test files (192 tests) pass; remove the unused `type SQL` import in `packages/entitlements/src/entitlements.ts:15` so Biome emits 0 warnings on changed files.
- **Commit hygiene:** Working tree had 0 uncommitted files at start; this review added `docs/reviews/stillstats-671/pre-pr-review-25.md` and two preserved repros under `docs/reviews/stillstats-671/repro/`. Amend `0063_first_grant_lock.sql` in place for Findings 1 and 2 rather than adding a `0064` migration.
- **Likely reviewer asks:** Permanent regression tests in `packages/database/test/pro-picks-locks.test.ts` covering `end_pro_grant` vs first `record_user_subscription`, `pick_pro_channel` vs first `record_user_subscription`, and `create_pro_grant` vs `deleteUser`.

## Verdict

**Not ready to open a PR.** Fix Finding 1 (HIGH) and Finding 2 (MEDIUM) before opening the PR; Finding 3 (LOW) and Finding 4 (LOW, comment hygiene) are one-line cleanups that can be fixed in the same pass.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                                                                                              | Proof                                                                                                                                              | Comments added                                  | Verify verdict                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (HIGH)   | `e0790d74`, `9082804f` A grant's end and a pick take the user's lock before they read the subscription, and an account deletion ends the user's open consents first | red→green: two tests in `packages/database/test/pro-picks-locks.test.ts`, one in `apps/api/src/delete-user-races.test.ts`, and the preserved repro | the migration's header, 2 lines in `deleteUser` | an agent told to disprove it: fixed, in 396 pairs of operations run beside each other. It found a side effect: a connect and an account deletion at the same moment met in a deadlock, and the deletion could win it and answer that Google access was revoked while the new connection's was not. Reworked in `9082804f`. A second agent: fixed, over the real routes, with 120 random timings that all deleted the account, where `main` failed 72 |
| 2 (MEDIUM) | `a18f4954` A grant that waited for its user's account deletion answers `no_user`                                                                                    | red→green: a test in `apps/api/src/delete-user-races.test.ts` with the real deletion, and the preserved repro                                      | 1 line                                          | the same agent: fixed                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 3 (LOW)    | `9699adec` Drop the unused import                                                                                                                                   | `biome check` no longer names it                                                                                                                   | 0                                               | read                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 4 (LOW)    | `9699adec` Name migrations 0048 and 0063 in the comment                                                                                                             | read against the migrations                                                                                                                        | 0                                               | read                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## Approach decisions

- Finding 1: `end_pro_grant` and `pick_pro_channel` take the lock. `unpick_pro_channel`, `schedule_block_removal` and `cancel_block_removal`, which the brief also lists, do not: review 26 cleared them by reading and running them. The unpick keeps no read from before its locks, and a block removal acts only on a subscription already recorded, whose row is the lock.
- Finding 1: the pick takes it before it reads the membership, as review 26 asks, so a pick that waited for an account deletion answers `not_connected`.
- Finding 1: the connect callback claims a channel and then picks in one transaction. A fill in a transaction of its own was built and left out, since it adds a way for a connected channel to stay Free and the race still failed one side. The deletion waits for the connect instead, on the row of its consent.
- Finding 2: the insert's foreign key alone decides, as in `record_user_subscription`. The second read of the user that review 26 adds before it answers nothing more.

## Rework briefs

- Finding 1: a deletion beside a connect in progress must neither deadlock nor leave the new connection's access at Google live. It must keep the order of the deletion's other steps, with the subscription's lock after the last call to Google. Proof: "a deletion beside a connect waits for it, and ends the channel it connected" in `apps/api/src/delete-user-races.test.ts`.

## Left as LOW

- A user who starts a new connect after their account deletion began, and whose callback lands in the moment between the deletion's lock and its end, still meets the deadlock. The callback fails and the deletion succeeds, without a revoke of that new access. On `main` the deletion failed there. The deletion calls Google before it takes the lock, not after, so the moment is short.
- A connect that fails after Google gave it access, while a deletion waits for it, leaves that access live. `main` does the same.
- A deletion can wait for a connect that is still asking Google, at most about 20 seconds by its two time limits. Nothing else waited behind it in the runs.
