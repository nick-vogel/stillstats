# Pre-PR review: stillstats#671 first grant and first subscription lock (adversarial)

**Branch:** `stillstats-671-user-lock` vs `origin/main` (merge-base `74aea47a8eaeead032569a2810dff00360539c05`, `Merge pull request #778 from nick-vogel/stillstats-671-purge-dates`)
**Reviewed at:** HEAD `e365a249ce2c310507f1afeb7acb656252284cf2` (`stillstats#671 pre-PR review 25`), clean working tree; 10 files total vs merge-base (+5287 / -47); code commit `f8cb3e29361ecb8bd970d4b597da594ce3f392b4` (`stillstats#49 stillstats#60 two first grants, or a first grant and a first subscription, of one user take turns`, 7 files, +4749 / -47)
**Reviewed against:** `nick-vogel/stillstats#671`, `nick-vogel/stillstats#49`, `nick-vogel/stillstats#60`, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `row-level-security-tests.md`, `testing.md`, `youtube-test-limits.md`), `README.md`, `packages/database/drizzle/0063_first_grant_lock.sql`, `packages/database/drizzle/0062_purge_window_and_early_renewal.sql`, `packages/database/drizzle/0048_unpick_over_capacity_picks.sql`, `packages/database/drizzle/0044_pro_grants.sql`, `packages/database/drizzle/0045_block_removal.sql`, `packages/entitlements/src/entitlements.ts`, `packages/accounts/src/accounts.ts`, `apps/api/src/routes/admin-grants.ts`, `apps/api/src/routes/billing.ts`, `apps/api/src/app.ts`, and `apps/worker/src/jobs.ts` (prior review doc `pre-pr-review-25.md` skipped per `/break-branch`)
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                                                                  | Method                                                                                                                                                                                   | Result                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing lock, migration, and deletion-race suites                                                                                                                     | `pnpm exec vitest run packages/database/test/pro-picks-locks.test.ts packages/database/test/record-user-subscription-migration.test.ts apps/api/src/delete-user-races.test.ts`           | Passed (3/3 files, 18/18 tests)                                                                                                                                                                                                                                                              |
| Existing grants, picks, subscriptions, and admin API suites                                                                                                            | `pnpm exec vitest run packages/database/test/pro-grants.test.ts packages/database/test/pro-picks.test.ts packages/database/test/subscriptions.test.ts apps/api/src/admin-grants.test.ts` | Passed (4/4 files, 131/131 tests)                                                                                                                                                                                                                                                            |
| Typecheck, lint, and private-terms checks                                                                                                                              | `pnpm typecheck`, `pnpm lint`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`                                                                                      | Passed (19/19 workspace projects typecheck; `pnpm lint` exited 0, noting 1 unused `type SQL` import warning at `packages/entitlements/src/entitlements.ts:15`; both `check:private` checks exited 0)                                                                                         |
| Attack 1: `end_pro_grant` vs first `record_user_subscription` on a granted user without a subscription row                                                             | `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/adv-end-grant-vs-first-subscription.test.ts`                | **Broke** (HIGH): `end_pro_grant` read stale `stored = NULL` before blocking on `pro_grants`, stamped `pro_ends` onto still-Pro channels 1-4, omitted `pro_ends` on newly-Free channels 5-8 (dropping `historyReadable` to `false`), and left channels 5-8 as over-capacity `pro_picks` rows |
| Attack 2: `create_pro_grant` vs account deletion (`requestAccountCancellation` + `DELETE FROM users`)                                                                  | `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/adv-create-grant-vs-delete-user.test.ts`                    | **Broke** (MEDIUM): `create_pro_grant` waited on the advisory lock after resolving `users.id`, woke up after `users` was deleted, and crashed with unhandled `23503 foreign_key_violation` (`pro_grants_user_id_users_id_fk`) instead of returning `no_user`                                 |
| Attack 3: `pick_pro_channel` / `fillFreeSlot` vs first `record_user_subscription` on a granted user without a subscription row                                         | `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/adv-pick-channel-vs-first-subscription.test.ts`             | **Broke** (MEDIUM): `pick_pro_channel` read stale `stored = NULL` before blocking on `pro_grants`, waited for the first paid subscription to commit 4 new slots, and still refused channel 5 with `no_free_slot`                                                                             |
| Attack 4: `create_pro_grant` vs legacy-channel `record_user_subscription` (`userId = null`) in both directions                                                         | Executed in scratch Vitest suite on `migrationDatabase` (deleted after pass)                                                                                                             | Held (both directions waited on the advisory lock and filled 4 + 4 = 8 slots)                                                                                                                                                                                                                |
| Attack 5: legacy-channel `record_user_subscription` (`userId = null`) vs account deletion (`requestDeletion` + `requestAccountCancellation` + `DELETE FROM users`)     | Executed in scratch Vitest suite on `migrationDatabase` (deleted after pass)                                                                                                             | Held (`record_user_subscription` waited on the advisory lock, caught `foreign_key_violation`, and returned `no_user`)                                                                                                                                                                        |
| Attack 6: migration `0063` `create_pro_grant` `pg_proc` metadata (`owner`, `SECURITY DEFINER`, `search_path`, `volatility`, `acl`) and scope guards                    | Executed in scratch Vitest suite migrating `0062` -> `0063` (deleted after pass)                                                                                                         | Held (all metadata matched `0062`, `owner = app_pro_grant`, non-admin scopes rejected)                                                                                                                                                                                                       |
| Attack 7: two concurrent grants on a user with 6 stale over-capacity picks from an ended subscription                                                                  | Executed in scratch Vitest suite on `migrationDatabase` (deleted after pass)                                                                                                             | Held (serialized cleanly, 8 distinct `turned_pro`, 0 over-capacity picks)                                                                                                                                                                                                                    |
| Attack 8: three concurrent firsts (2 grants + 1 active sub) and incomplete sub + grant                                                                                 | Executed in scratch Vitest suite on `migrationDatabase` (deleted after pass)                                                                                                             | Held (12 distinct `turned_pro` for 3-way race; 4 Pro for incomplete sub + grant)                                                                                                                                                                                                             |
| Attack 9: `create_pro_grant` vs `end_pro_grant` in both directions for a granted user with no subscription                                                             | Executed in scratch Vitest suite on `migrationDatabase` (deleted after pass)                                                                                                             | Held (both directions serialized via `pro_grants`, consistent `pro_state`, `pro_picks`, and `pro_ends`)                                                                                                                                                                                      |
| Attack 10: `create_pro_grant` edge inputs (`NULL` email, unknown email, mixed-case concurrent grants)                                                                  | Executed in scratch Vitest suite on `migrationDatabase` (deleted after pass)                                                                                                             | Held (`NULL` returned `no_user`; mixed-case grants resolved the same `user_key` and serialized to 8 slots)                                                                                                                                                                                   |
| Attack 11: rolling-deploy re-entrancy (old TS `pg_advisory_xact_lock` + new SQL `0063` `pg_advisory_xact_lock` in one transaction)                                     | Executed in scratch Vitest suite on `migrationDatabase` (deleted after pass)                                                                                                             | Held (re-entrant lock did not self-deadlock and returned `recorded` with 4 `turned_pro`)                                                                                                                                                                                                     |
| Attack 12: `0063_snapshot.json` and `_journal.json` consistency + cleared angles (`unpick_pro_channel`, `schedule_block_removal`, `cancel_block_removal`, `README.md`) | `diff -u` on `0062_snapshot.json` vs `0063_snapshot.json`, journal inspection, and code-path audit of `0062:86-150` and `0045:321-403`                                                   | Held / Cleared (snapshot differs only in `id`/`prevId`; `unpick_pro_channel` computes `pro_state` after locking `pro_grants`; removal functions require an existing paid `user_subscriptions` row before reaching SQL)                                                                       |

**Overall:** Migration `0063_first_grant_lock.sql` closes the two-first-grants and first-grant-vs-first-subscription races (`stillstats#49`, `stillstats#60`), including legacy channels and rolling-deploy re-entrancy, and all 7 existing related suites pass (149/149 tests). However, adversarial execution proved 3 real concurrency breaks: 1 HIGH (`end_pro_grant` racing with a first subscription corrupts `pro_ends` and leaves over-capacity `pro_picks`) and 2 MEDIUM (`create_pro_grant` crashes with unhandled `23503` when waiting on an account deletion; `pick_pro_channel` / `fillFreeSlot` refuses a newly connected channel with `no_free_slot` after waiting for a first subscription to commit). All 3 must be fixed before merging.

## Confirmed Issues

### 1. `end_pro_grant` racing with a user's first `record_user_subscription` stamps purge dates onto still-Pro channels, omits purge dates on newly-Free channels, and leaves over-capacity picks — HIGH

- **Location:** `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:35-49` (missing `pg_advisory_xact_lock` before reading `user_subscriptions`, left untouched by `packages/database/drizzle/0063_first_grant_lock.sql`)
- **Attribution:** Pre-existing, untouched — `git show 74aea47a:packages/database/drizzle/0062_purge_window_and_early_renewal.sql` lines 29-37 confirm `end_pro_grant` already ran `SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE` before `PERFORM 1 FROM pro_grants ... FOR UPDATE` without taking the per-user advisory lock on `$BASE`. It belongs to the same missing-`user_subscriptions`-row locking surface addressed by `0063_first_grant_lock.sql` and touches payments/entitlements and schema with a real user path (never LOW).
- **Real-world trigger:** A creator with 1 Pro grant (4 slots, 8 owned channels, channels 1-4 picked) and no subscription yet purchases their first 1-block paid subscription (`POST /api/me/checkout` -> Stripe webhook `record_user_subscription` inserts `user_subscriptions`, locks `pro_grants`, fills channels 5-8, and enqueues 4 `ensureReportingJob` jobs in the same transaction). In that window, either the grant's `proGrantEnd` worker job fires (`apps/worker/src/jobs.ts:136`) or Nick removes the grant on `/app/admin/grants` (`DELETE /api/admin/grants/:id`, `apps/api/src/routes/admin-grants.ts:107`), calling `end_pro_grant`.

**Evidence** — `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:35-49`:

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

**Failure mode** — Under Postgres `READ COMMITTED`, `record_user_subscription` takes `pg_advisory_xact_lock('user_subscriptions', user_key)`, inserts the new uncommitted `user_subscriptions` row, locks `pro_grants`, and fills channels 5-8. Because `end_pro_grant` does not take `pg_advisory_xact_lock`, its `SELECT * INTO stored FROM user_subscriptions ... FOR UPDATE` sees zero rows (`stored.user_id IS NULL`) and does not block; it then blocks on `PERFORM 1 FROM pro_grants ... FOR UPDATE`. When `record_user_subscription` commits (capacity = 8, picks = 1-8), `end_pro_grant` resumes with stale `stored.user_id IS NULL` and computes `capacity_before = 4, capacity_after = 0` instead of `8` and `4`. Executed proof (`adv-end-grant-vs-first-subscription.test.ts`):

- `purges` became `[2027-01-31, 2027-01-31, 2027-01-31, 2027-01-31, null, null, null, null]` instead of `[null, null, null, null, 2027-01-31, 2027-01-31, 2027-01-31, 2027-01-31]`: still-Pro channels 1-4 received `pro_ends` purge dates, while newly-Free channels 5-8 received none.
- `readable` (`historyReadable(entitlementOf(...))`) became `[true, true, true, true, false, false, false, false]` instead of all `true`: newly-Free channels 5-8 immediately lost their 30-day history grace window (and have no `pro_ends` row for `historyPurgeRoster` to purge).
- `pickedIds` kept all 8 channels instead of unpicking channels 5-8 because `IF capacity_after > 0` evaluated `0 > 0` as false, violating migration 0048's invariant that every pick sits inside positive capacity.

**Recommended fix** — Add `CREATE OR REPLACE FUNCTION end_pro_grant` to `packages/database/drizzle/0063_first_grant_lock.sql` (preserving the exact body from `0062_purge_window_and_early_renewal.sql:8-84`, including `interval '720 hours'` and `IF capacity_after > 0 THEN DELETE FROM pro_picks`) and acquire the user's advisory lock immediately after resolving `user_key` and before `SELECT * INTO stored FROM user_subscriptions ... FOR UPDATE`:

```diff
   SELECT g.user_id INTO user_key FROM pro_grants g WHERE g.id = ended_grant;
   IF user_key IS NULL THEN
     outcome := 'no_grant';
     RETURN;
   END IF;
 
+  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
   SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
   PERFORM 1 FROM pro_grants WHERE user_id = user_key ORDER BY id FOR UPDATE;
   PERFORM 1 FROM pro_picks WHERE user_id = user_key ORDER BY channel_id FOR UPDATE;
```

**Remediation brief**

- **Design intent:** Every SQL function that locks and mutates a user's Pro capacity (`record_user_subscription`, `create_pro_grant`, `end_pro_grant`, `pick_pro_channel`, and `requestAccountCancellation`) shares one top-of-hierarchy per-user lock: `pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))`, followed by `user_subscriptions`, then `pro_grants`, then `pro_picks`, then `pro_ends`. Taking the advisory lock before reading `user_subscriptions` ensures a missing subscription row never lets a reader slip past an in-flight first `INSERT INTO user_subscriptions` and resume later with a stale `stored = NULL`. If `deleteUser` ran first and deleted the user (cascading `pro_grants`), `end_pro_grant`'s existing post-lock `SELECT * INTO ending FROM pro_grants WHERE id = ended_grant; IF NOT FOUND THEN outcome := 'no_grant'; RETURN; END IF;` cleanly returns `no_grant`.
- **Full surface:**
  - `packages/database/drizzle/0063_first_grant_lock.sql` (add `CREATE OR REPLACE FUNCTION end_pro_grant(...)` copied from `packages/database/drizzle/0062_purge_window_and_early_renewal.sql:8-84` with `PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));` before `SELECT * INTO stored FROM user_subscriptions`)
  - `packages/database/test/pro-picks-locks.test.ts` (add regression test for `end_pro_grant` racing with a first `record_user_subscription` on a granted user without a subscription row)
- **Must preserve:**
  - `end_pro_grant` signature `(uuid, timestamptz) -> text`, `OWNER TO app_pro_grant`, `SECURITY DEFINER`, `SET search_path = pg_catalog, public`, `app_web` and `app_worker` execute grants, and scope guard (`admin` and `system` only).
  - `purge_window constant interval := interval '720 hours'` (from migration `0062`, not `'30 days'` from `0048`) and `IF capacity_after > 0 THEN DELETE FROM pro_picks ...` (from migrations `0048`/`0062`).
  - Existing lock serialization tests in `packages/database/test/pro-picks-locks.test.ts`, grant tests in `packages/database/test/pro-grants.test.ts`, and API tests in `apps/api/src/admin-grants.test.ts`.
- **Do not touch:** `create_pro_grant` vs `end_pro_grant` ordering (already held; see Reviewed and Dismissed), `unpick_pro_channel` (recomputes `pro_state` dynamically after locking `pro_grants`; see Reviewed and Dismissed), and `0062_purge_window_and_early_renewal.sql` (already merged on `main`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/adv-end-grant-vs-first-subscription.test.ts` (fails on HEAD with inverted `purges`, `readable: [..., false, false, false, false]`, and 8 `pickedIds`; must pass after fix).

---

### 2. `create_pro_grant` crashes with unhandled `23503 foreign_key_violation` when racing with account deletion — MEDIUM

- **Location:** `packages/database/drizzle/0063_first_grant_lock.sql:35-68`
- **Attribution:** Pre-existing, exposed (widened) — `git show 74aea47a:packages/database/drizzle/0048_unpick_over_capacity_picks.sql` lines 119-149 show `create_pro_grant` already inserted into `pro_grants` without catching `foreign_key_violation`. `git log --oneline --reverse -S"PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))" 74aea47a..HEAD` (`f8cb3e29`) shows this branch added `PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))` at `0063_first_grant_lock.sql:42`, sharing the advisory lock held by `requestAccountCancellation` (`packages/entitlements/src/entitlements.ts:503`) across the entire locked deletion transaction (subscription check, `account_cancellations` insert, two job enqueues, and `DELETE FROM users`). Whereas on `$BASE` a grant arriving during `requestAccountCancellation` committed and was cascaded away by `DELETE FROM users`, on `HEAD` `create_pro_grant` explicitly waits on `deleteUser`'s advisory lock and is then guaranteed to wake up after `users` is deleted and crash with `23503`.
- **Real-world trigger:** Nick submits `POST /api/admin/grants` (`apps/api/src/routes/admin-grants.ts:86-98`) for a creator's email at the same moment that creator deletes their account (`DELETE /api/me`, `apps/api/src/app.ts:383-386`, which runs `requestAccountCancellation` then `DELETE FROM users`). `create_pro_grant` resolves `user_key` before the advisory lock, blocks on `requestAccountCancellation`'s lock until `DELETE FROM users` commits, and then crashes `POST /api/admin/grants` with HTTP 500 instead of returning `no_user` (HTTP 404 `unknown_email`).

**Evidence** — `packages/database/drizzle/0063_first_grant_lock.sql:35-45,65-67`:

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

**Failure mode** — `deleteUser` holds `pg_advisory_xact_lock('user_subscriptions', user_key)`, `create_pro_grant` reads `user_key` while the `users` row is still visible, blocks on the advisory lock, and wakes up after `deleteUser` deletes `users` and commits. `INSERT INTO pro_grants` then throws `23503: insert or update on table "pro_grants" violates foreign key constraint "pro_grants_user_id_users_id_fk"` (`Key is not present in table "users"`). Executed proof (`adv-create-grant-vs-delete-user.test.ts`): `createProGrant` rejected with Postgres error `23503` on `pro_grants_user_id_users_id_fk` instead of returning `{ ok: false, refusal: 'no_user' }`.

**Recommended fix** — In `packages/database/drizzle/0063_first_grant_lock.sql` inside `create_pro_grant`, verify the user still exists immediately after acquiring the advisory lock and also catch `foreign_key_violation` on `INSERT INTO pro_grants` (mirroring `record_user_subscription` at `0063_first_grant_lock.sql:167-180`):

```diff
   PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
+  IF NOT EXISTS (SELECT 1 FROM users WHERE id = user_key) THEN
+    outcome := 'no_user';
+    RETURN;
+  END IF;
   SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
   PERFORM 1 FROM pro_grants WHERE user_id = user_key ORDER BY id FOR UPDATE;
   PERFORM 1 FROM pro_picks WHERE user_id = user_key ORDER BY channel_id FOR UPDATE;
@@ -62,9 +66,14 @@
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

- **Design intent:** `create_pro_grant` resolves `user_key` from `users` before taking the per-user advisory lock, so any `deleteUser` already holding that lock can delete the `users` row before `create_pro_grant` resumes. `app_pro_grant` holds `SELECT (id, email) ON users` (`0044_pro_grants.sql:33,46`). Re-checking `users` right after taking the advisory lock avoids unnecessary `FOR UPDATE` scans when the user disappeared while waiting, and the `EXCEPTION WHEN foreign_key_violation` block on `INSERT INTO pro_grants` is the backstop if any non-advisory-locked deletion removes the `users` row between the check and the insert; either path returns `outcome = 'no_user'`, `grant_id = NULL`, `turned_pro = '{}'`, so `createProGrant` returns `{ ok: false, refusal: 'no_user' }` and `POST /api/admin/grants` returns HTTP 404 `unknown_email`. Once `INSERT INTO pro_grants` succeeds, Postgres holds a `FOR KEY SHARE` lock on `users` for the rest of the transaction, so `INSERT INTO pro_picks` cannot hit a missing user.
- **Full surface:**
  - `packages/database/drizzle/0063_first_grant_lock.sql:42-68` (`create_pro_grant`)
  - `packages/database/test/pro-picks-locks.test.ts` (add regression test for `create_pro_grant` waiting on `requestAccountCancellation` + `DELETE FROM users` returning `no_user`)
- **Must preserve:**
  - `create_pro_grant` signature, `OWNER TO app_pro_grant`, `SECURITY DEFINER`, `search_path`, `app_web` execute grant, scope guard, case-insensitive email resolution, over-capacity pick cleanup, and `turned_pro` / `pro_ends` behavior.
  - `packages/database/test/pro-grants.test.ts`, `packages/database/test/pro-picks-locks.test.ts`, `apps/api/src/admin-grants.test.ts`, and `apps/api/src/delete-user-races.test.ts`.
- **Do not touch:** `record_user_subscription`'s `EXCEPTION WHEN foreign_key_violation` handling (`0063_first_grant_lock.sql:177-179`), which already handles both direct and legacy-channel deletion races cleanly (see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/adv-create-grant-vs-delete-user.test.ts` (fails on HEAD with Postgres `23503` on `pro_grants_user_id_users_id_fk`; must pass after fix).

---

### 3. `pick_pro_channel` / `fillFreeSlot` racing with a user's first `record_user_subscription` refuses with `no_free_slot` after waiting for the subscription to commit — MEDIUM

- **Location:** `packages/database/drizzle/0044_pro_grants.sql:357-377` (missing `pg_advisory_xact_lock` before reading `user_subscriptions`, left untouched by `packages/database/drizzle/0063_first_grant_lock.sql`)
- **Attribution:** Pre-existing, untouched — `git show 74aea47a:packages/database/drizzle/0044_pro_grants.sql` lines 360-362 confirm `pick_pro_channel` already read `SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE` before `PERFORM 1 FROM pro_grants ... FOR UPDATE` without taking `pg_advisory_xact_lock` on `$BASE`. It shares the exact same missing-`user_subscriptions`-row locking surface as Finding 1 and touches payments/entitlements and schema with a real user path (never LOW).
- **Real-world trigger:** A creator with 1 Pro grant (4 slots, 4 channels picked) and no subscription yet purchases their first 1-block paid subscription (`record_user_subscription` inserts `user_subscriptions`, locks `pro_grants`, sees all 4 existing channels are already picked, and is about to commit 4 free paid slots). At the same moment, the creator finishes connecting a 5th YouTube channel (`GET /api/oauth/callback` -> `accounts.claimChannel` + `fillFreeSlot` at `apps/api/src/app.ts:508-509`, which calls `pick_pro_channel`) or clicks "Make Pro" in Settings (`POST /api/me/pro-picks`).

**Evidence** — `packages/database/drizzle/0044_pro_grants.sql:360-377`:

```sql
  SELECT * INTO stored FROM user_subscriptions WHERE user_id = user_key FOR UPDATE;
  PERFORM 1 FROM pro_grants WHERE user_id = user_key ORDER BY id FOR UPDATE;
  PERFORM 1 FROM pro_picks WHERE user_id = user_key ORDER BY channel_id FOR UPDATE;
...
  capacity := slots_per_block * granted_blocks(user_key);
  IF stored.user_id IS NOT NULL AND stored.status = ANY (paid_statuses) THEN
    capacity := capacity + slots_per_block * stored.quantity;
  END IF;
  SELECT count(*) INTO counting FROM pro_picks p ...
  IF counting >= capacity THEN
    outcome := 'no_free_slot';
    RETURN;
  END IF;
```

**Failure mode** — `pick_pro_channel` does not take `pg_advisory_xact_lock`, so its `SELECT * INTO stored FROM user_subscriptions ... FOR UPDATE` sees zero rows (`stored.user_id IS NULL`) while `record_user_subscription`'s first insert is uncommitted, and then blocks on `PERFORM 1 FROM pro_grants ... FOR UPDATE`. After `record_user_subscription` commits (total capacity = 8, used = 4, free = 4), `pick_pro_channel` resumes with stale `stored.user_id IS NULL`, computes `capacity = 4`, sees `counting = 4 >= 4`, and returns `no_free_slot`. Executed proof (`adv-pick-channel-vs-first-subscription.test.ts`): `pickChannel(scope, fifth)` waited on `record_user_subscription` (`waited = true`) and still returned `{ outcome: 'no_free_slot', turnedPro: [] }` instead of `{ outcome: 'picked', turnedPro: [fifth] }`.

**Recommended fix** — Add `CREATE OR REPLACE FUNCTION pick_pro_channel` to `packages/database/drizzle/0063_first_grant_lock.sql` (preserving the exact body from `0044_pro_grants.sql:327-391`) and acquire `pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))` immediately after `turned_pro := array[]::uuid[];` and before reading `memberships` or `user_subscriptions`:

```diff
   IF nullif(current_setting('app.scope', true), '') IS DISTINCT FROM 'user' OR user_key IS NULL THEN
     RAISE EXCEPTION 'pick_pro_channel runs only in the user scope';
   END IF;
   turned_pro := array[]::uuid[];
+
+  PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));
 
   SELECT m.role INTO held_role FROM memberships m
     WHERE m.channel_id = picked_channel AND m.user_id = user_key;
```

**Remediation brief**

- **Design intent:** `pick_pro_channel` already knows `user_key` from `current_setting('app.user_id', true)` at function entry. Acquiring `pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key))` before `SELECT m.role INTO held_role FROM memberships` and `SELECT * INTO stored FROM user_subscriptions` both prevents the stale `stored = NULL` read against a first `record_user_subscription` and prevents a stale-membership race with `deleteUser` (if `deleteUser` committed while `pick_pro_channel` waited, `memberships` is gone and `pick_pro_channel` cleanly returns `not_connected`). It introduces no deadlock cycle with `unpick_pro_channel`, `schedule_block_removal`, or `cancel_block_removal` (none of which acquires the advisory lock after row locks), nor with `purgeDueOf` (which only locks `pro_ends` and reads `pro_state`).
- **Full surface:**
  - `packages/database/drizzle/0063_first_grant_lock.sql` (add `CREATE OR REPLACE FUNCTION pick_pro_channel(...)` copied from `packages/database/drizzle/0044_pro_grants.sql:327-391` with `PERFORM pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(user_key));` right after `turned_pro := array[]::uuid[];`)
  - `packages/database/test/pro-picks-locks.test.ts` (add regression test for `pick_pro_channel` racing with a first `record_user_subscription` on a granted user without a subscription row)
- **Must preserve:**
  - `pick_pro_channel` signature `(uuid) -> (text, uuid[])`, `OWNER TO app_pro_pick` (preserved by `CREATE OR REPLACE FUNCTION` as `app_migrator`, as in `0044_pro_grants.sql:327`), `SECURITY DEFINER`, `SET search_path = pg_catalog, public`, `app_web` execute grant, and all refusal outcomes (`not_connected`, `not_owner`, `unchanged`, `no_free_slot`, `picked`).
  - `packages/database/test/pro-picks.test.ts` and `packages/database/test/pro-picks-locks.test.ts`.
- **Do not touch:** `0044_pro_grants.sql` (already merged on `main`) and `unpick_pro_channel` (see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/adv-pick-channel-vs-first-subscription.test.ts` (fails on HEAD with `{ outcome: 'no_free_slot', turnedPro: [] }`; must pass after fix).

## Reviewed and Dismissed

- held: Attack 4 (`create_pro_grant` vs legacy-channel `record_user_subscription` with `userId = null`) - executed in scratch Vitest suite in both directions; both waited on `pg_advisory_xact_lock` and filled 4 + 4 = 8 distinct channels.
- held: Attack 5 (legacy-channel `record_user_subscription` with `userId = null` vs account deletion) - executed in scratch Vitest suite with `requestDeletion` + `requestAccountCancellation` + `DELETE FROM users`; `record_user_subscription` waited on the advisory lock, caught `foreign_key_violation`, and returned `no_user`.
- held: Attack 6 (migration `0063` `create_pro_grant` metadata and scope guards) - executed in scratch Vitest suite migrating `0062` -> `0063`; `owner` (`app_pro_grant`), `SECURITY DEFINER`, `volatility`, `search_path`, `acl` (`app_pro_grant=X/app_pro_grant`, `app_web=X/app_pro_grant`), and non-admin scope refusals were preserved verbatim.
- held: Attack 7 (two concurrent first grants with 6 stale over-capacity picks from an ended subscription) - executed in scratch Vitest suite; serialized cleanly with 8 distinct `turned_pro` channels and 0 over-capacity picks left.
- held: Attack 8 (three concurrent firsts: 2 grants + 1 active sub, and incomplete sub + grant) - executed in scratch Vitest suite; all 3 serialized to 12 distinct `turned_pro` channels and incomplete sub + grant left 4 Pro channels.
- held: Attack 9 (`create_pro_grant` vs `end_pro_grant` in both directions for a granted user without a subscription) - executed in scratch Vitest suite; both directions serialized via `pro_grants` with consistent `pro_state`, `pro_picks`, and `pro_ends`.
- held: Attack 10 (`create_pro_grant` edge inputs: `NULL` email and mixed-case concurrent grants) - executed in scratch Vitest suite; `NULL` returned `no_user` and mixed-case emails resolved the same `user_key` and serialized to 8 slots.
- held: Attack 11 (rolling-deploy re-entrancy of old TS `pg_advisory_xact_lock` + new SQL `0063` `pg_advisory_xact_lock`) - executed in scratch Vitest suite; re-entrant lock succeeded without self-deadlock.
- held: Attack 12 (Drizzle snapshot and journal integrity + existing suites, typecheck, lint, and private-terms check) - `0063_snapshot.json` matches `0062_snapshot.json` except `id`/`prevId`, `_journal.json` entry 63 is monotonic, all 7 related test files passed (149/149 tests), and typecheck, lint, and `check:private` exited 0.
- cleared: `unpick_pro_channel` (`0062_purge_window_and_early_renewal.sql:120-149`) vs first `record_user_subscription` - unlike `end_pro_grant` and `pick_pro_channel`, `unpick_pro_channel` does not cache `stored` from `user_subscriptions` before blocking on `pro_grants`; it computes `pro_state(...)` after locking `pro_grants` and `pro_picks`, reading a fresh committed snapshot.
- cleared: `schedule_block_removal` and `cancel_block_removal` (`0045_block_removal.sql:321-403`) vs first `record_user_subscription` - both routes (`apps/api/src/routes/billing.ts:380-450`) require an already-committed `user_subscriptions` row before reaching SQL, so the missing-row race is unreachable from any user path.

## Verdict

**Not ready to merge:** 3 proven breaks — **1 HIGH, 2 MEDIUM, 0 LOW** (all 3 are merge blockers):

- Finding 1 (**HIGH**, merge blocker): `end_pro_grant` racing with a first `record_user_subscription` corrupts `pro_ends` and leaves over-capacity `pro_picks`.
- Finding 2 (**MEDIUM**, merge blocker): `create_pro_grant` crashes with unhandled `23503 foreign_key_violation` when racing with account deletion.
- Finding 3 (**MEDIUM**, merge blocker): `pick_pro_channel` / `fillFreeSlot` racing with a first `record_user_subscription` refuses with `no_free_slot` after waiting for the subscription to commit.

## Remediation — 2026-12-27

| Finding    | Commit                                               | Proof                             | Comments added | Verify verdict |
| ---------- | ---------------------------------------------------- | --------------------------------- | -------------- | -------------- |
| 1 (HIGH)   | `e0790d74` and `9082804f`, as finding 1 of review 25 | as there, and this review's repro | as there       | as there       |
| 2 (MEDIUM) | `a18f4954`, as finding 2 of review 25                | as there, and this review's repro | as there       | as there       |
| 3 (MEDIUM) | `e0790d74` and `9082804f`, as finding 1 of review 25 | as there, and this review's repro | as there       | as there       |

The approach decisions are in `pre-pr-review-25.md`.
