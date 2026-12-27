# Pre-PR review: stillstats#671 record a test's subscription at the time it runs (adversarial)

**Branch:** `stillstats-671-dated-test` vs `origin/main` (merge-base `0ad498028328b7fad46d2e83e362bf0c11852f65`, Merge pull request #774 from nick-vogel/stillstats-671-unknown-user-alerts-only)
**Reviewed at:** HEAD `7e74720f5d8d0b6c2e3ac0c720bd650989cb04e5` (stillstats#671 record what the finding's fix changed) + 0 files with uncommitted changes, 2 files total, +73 / −5
**Reviewed against:** [stillstats#671](https://github.com/nick-vogel/stillstats/issues/671), commit `b425e2ae0a58ebf9f9dc1626f5c98954dc4f1fe4` (stillstats#671 record a test's subscription at the time it runs), `AGENTS.md`, `.claude/rules/*`, `~/.claude/rules/*`, `~/.claude/docs/review/rules/*`, `.github/workflows/ci.yml`, `biome.json`, `packages/database/drizzle/0060_late_other_subscription.sql`, and `packages/database/drizzle/0061_pend_account_cancellation.sql`
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                   | Method                                                                                                                                                                      | Result                                                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Setup: branch suite                     | Ran `pnpm exec vitest run packages/database/test/account-cancellations.test.ts` on HEAD `7e74720f`.                                                                         | Passed (5/5 tests).                                                                                           |
| Setup: typecheck, private, tooling      | Ran `pnpm typecheck`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `node lint/test-limits.mjs`, and `pnpm test:tooling`.                           | All passed (19/19 packages typechecked; 10/10 tooling files, 283/283 tests).                                  |
| Attack 1: CI lint gate                  | Ran `pnpm lint` and `pnpm exec biome check docs/reviews/stillstats-671/pre-pr-review-13.md` on HEAD `7e74720f` and on `b8a07b36`.                                           | **Broke (MEDIUM):** `7e74720f` breaks `pnpm lint` on `pre-pr-review-13.md:66-68` (`b8a07b36` exited 0).       |
| Attack 2: backward wall-clock step      | Ran `account-cancellations.test.ts` (`never pends a subscription a user holds`) with `repro/account-cancellations-clock-step-back.mjs` stepping `Date` back 10ms per scope. | **Broke (LOW):** fails at line 73 (`expected true to be false`) because `clock` is unpinned.                  |
| Attack 3: future clocks (+45d, +400d)   | Ran `packages/database/test/account-cancellations.test.ts` with `Date` shifted +45 days and +400 days.                                                                      | Held (5/5 passed under both shifts).                                                                          |
| Attack 4: frozen and past clocks        | Ran `packages/database/test/account-cancellations.test.ts` with `Date` frozen at `2020-01-01T00:00:00.000Z` and `2027-02-10T12:00:00.000Z` (`T2 === T1`).                   | Held (5/5 passed under both fixed clocks).                                                                    |
| Attack 5: base failure & ignored return | Extracted `$BASE` (`0ad49802`) `account-cancellations.test.ts` and ran it on current wall clock.                                                                            | Held (`never pends a subscription a user holds` failed at line 73: `expected true to be false`).              |
| Attack 6: whole-surface +45d suite run  | Ran all 66 `apps/api`, 52 `packages/database`/`apps/worker`/server-package, and 221 client/shared-package test files with `Date` shifted +45 days.                          | Held (339/339 files passed: 8,818 passed, 2 expected fail).                                                   |
| Attack 7: publication & lint rules      | Verified `pnpm check:private --range origin/main..HEAD`, `node lint/test-limits.mjs`, and `pnpm exec biome check packages/database/test/account-cancellations.test.ts`.     | Held (all exited 0).                                                                                          |
| Attack 8: `subscriptionOf` callers      | Checked all callers with `git grep -n subscriptionOf` and `pnpm typecheck`.                                                                                                 | Cleared (file-local helper with 2 callers, both updated).                                                     |
| Attack 9: migration 0061 test paths     | Traced `account-cancellations.test.ts:166-186` against `record_user_subscription` (`0060_late_other_subscription.sql:59-75`) and `account_cancellations_web_insert` policy. | Cleared (pinned `clock = () => pendedAt`, empty `user_subscriptions` insert path, RLS guards silent failure). |
| Attack 10: concurrency & RLS isolation  | Traced `harness.ts:138-184` and `migration-database.ts:81-130` against `.claude/rules/row-level-security-tests.md`.                                                         | Cleared (per-test rolled-back transactions with `turnQueueOf`, UUID-suffixed migration DB, `app` role).       |

**Overall:** The functional fix in `packages/database/test/account-cancellations.test.ts` resolves the wall-clock failure on `origin/main`, and all 339 workspace test files pass with the clock shifted 45 days ahead. However, commit `7e74720f` left an unformatted remediation table in `docs/reviews/stillstats-671/pre-pr-review-13.md` that makes `pnpm lint` (and therefore CI) fail with exit code 1. A secondary low-severity finding remains in `never pends a subscription a user holds`, which leaves its `clock` fixture unpinned and fails if the system clock steps backward between `seedChannel` and `recordUserSubscription`. Format `pre-pr-review-13.md` before merging.

## Confirmed Issues

### 1. `pnpm lint` fails CI on `docs/reviews/stillstats-671/pre-pr-review-13.md` — MEDIUM

- **Location:** `docs/reviews/stillstats-671/pre-pr-review-13.md:66-68`
- **Attribution:** Introduced by `7e74720f5d8d0b6c2e3ac0c720bd650989cb04e5` (`stillstats#671 record what the finding's fix changed`). `docs/reviews/stillstats-671/pre-pr-review-13.md` does not exist on `$BASE` (`0ad49802`). Running `pnpm exec biome check` against `git show b8a07b36:docs/reviews/stillstats-671/pre-pr-review-13.md` exits 0; running it against HEAD `7e74720f` exits 1 on lines 66–68.
- **Real-world trigger:** Every pull request push runs `pnpm lint` (`biome check . && node lint/test-limits.mjs`) in `.github/workflows/ci.yml:85`, and `biome.json` includes all markdown files under `**` including `docs/reviews/`. On HEAD `7e74720f`, CI fails immediately on `pnpm lint` and blocks merge.

**Evidence** — `docs/reviews/stillstats-671/pre-pr-review-13.md:64-68`:

```markdown
## Remediation — 2026-12-27

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (LOW) | `4ce75d2a` The comment says the event is created at the time given | read against both callers | 0 new, 1 corrected | fixed |
```

**Failure mode** — Running `pnpm lint` or `pnpm exec biome check docs/reviews/stillstats-671/pre-pr-review-13.md` fails with exit code 1 (`Found 1 error`: `Formatter would have printed the following content`), failing the required CI lint check in `.github/workflows/ci.yml:85`.

**Recommended fix** — Format the remediation table to match Biome's markdown formatter (or run `pnpm exec biome check --write docs/reviews/stillstats-671/pre-pr-review-13.md`):

```diff
-| Finding | Commit | Proof | Comments added | Verify verdict |
-| --- | --- | --- | --- | --- |
-| 1 (LOW) | `4ce75d2a` The comment says the event is created at the time given | read against both callers | 0 new, 1 corrected | fixed |
+| Finding | Commit                                                             | Proof                     | Comments added     | Verify verdict |
+| ------- | ------------------------------------------------------------------ | ------------------------- | ------------------ | -------------- |
+| 1 (LOW) | `4ce75d2a` The comment says the event is created at the time given | read against both callers | 0 new, 1 corrected | fixed          |
```

**Remediation brief**

- **Design intent:** `biome.json` enforces formatting across `**` (excluding only drizzle metadata, saved Google fixtures, eval prompts, and lint fixtures), and `.github/workflows/ci.yml:85` gates every PR on `pnpm lint`. Every committed markdown review doc, including appended remediation closure tables, must pass `biome check`.
- **Full surface:** `docs/reviews/stillstats-671/pre-pr-review-13.md:66-68` (verified `packages/database/test/account-cancellations.test.ts` already passes `pnpm exec biome check`). When appending a remediation closure table to `docs/reviews/stillstats-671/pre-pr-review-14.md`, format that file with Biome too so `pnpm lint` stays green.
- **Must preserve:** All existing sections, prose, and remediation rows in `docs/reviews/stillstats-671/pre-pr-review-13.md`; `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, and `pnpm typecheck`.
- **Do not touch:** `packages/database/test/account-cancellations.test.ts:166-186` (cleared: already pins `clock = () => pendedAt`) and earlier review docs in `docs/reviews/stillstats-671/`.
- **Proof:** `pnpm exec biome check docs/reviews/stillstats-671/pre-pr-review-13.md` and `pnpm lint` (both exit 1 on HEAD `7e74720f` and must exit 0 after the fix).

### 2. Unpinned wall clock in `never pends a subscription a user holds` fails on a backward clock step — LOW

- **Location:** `packages/database/test/account-cancellations.test.ts:67-75`
- **Attribution:** Introduced by `b425e2ae0a58ebf9f9dc1626f5c98954dc4f1fe4` (`stillstats#671 record a test's subscription at the time it runs`). On `$BASE` (`0ad49802`), `subscriptionOf` hardcoded `eventCreated: pendedAt` (`2026-12-27T12:00:00.000Z`), failing deterministically after noon UTC on 2026-12-27. Commit `b425e2ae` switched line 70 to `scope.now` without pinning the test's `clock` fixture, leaving the test dependent on `Date.now()` staying non-decreasing across two separate scopes.
- **Real-world trigger:** An OS/NTP backward wall-clock step or VM time sync during the ~10ms window between `seedChannel` (which stamps `user_subscriptions.updated_at` with `scope.now`) and line 69's `web.asAnonymous` scope makes `event_created < stored.updated_at`. Because this is a test-only file (no production auth, payments, schema, deploys, or secrets path) with a narrow trigger window, severity is LOW.

**Evidence** — `packages/database/test/account-cancellations.test.ts:67-75`:

```ts
  test('never pends a subscription a user holds', async ({ web, worker }) => {
    await seedChannel(web, worker, ownerId)
    await web.asAnonymous((scope) =>
      recordUserSubscription(scope, subscriptionOf('sub_test_owned', scope.now)),
    )

    expect(await web.asAnonymous(pend('sub_test_owned'))).toBe(false)
    expect(await worker.asSystem(readPended)).toEqual([])
  })
```

**Failure mode** — When the wall clock steps back between `seedChannel` (`T1`) and line 69 (`T2 < T1`), `record_user_subscription` (`packages/database/drizzle/0060_late_other_subscription.sql:102,112-115`) returns `late_other_subscription` instead of replacing the seeded canceled subscription, leaving `sub_test_owned` absent from `user_subscriptions`. Line 73's `pend('sub_test_owned')` then returns `true` instead of `false`. Proved with `docs/reviews/stillstats-671/repro/account-cancellations-clock-step-back.mjs`: `AssertionError: expected true to be false` at `packages/database/test/account-cancellations.test.ts:73:59`.

**Recommended fix** — Pin the test's injected `clock` fixture at test start, matching `.claude/rules/testing.md` rule 4 and the sibling test at line 168:

```diff
-  test('never pends a subscription a user holds', async ({ web, worker }) => {
+  test('never pends a subscription a user holds', async ({ web, worker, clock }) => {
+    clock.set(pendedAt)
     await seedChannel(web, worker, ownerId)
     await web.asAnonymous((scope) =>
       recordUserSubscription(scope, subscriptionOf('sub_test_owned', scope.now)),
```

**Remediation brief**

- **Design intent:** `packages/database/test/harness.ts:66-85,173` injects a per-test `TestClock` whose `now()` falls back to `new Date()` until `clock.set(...)` pins it. Pinning `clock.set(pendedAt)` makes both `seedChannel` and `recordUserSubscription` read the exact same deterministic `scope.now`, which `record_user_subscription` accepts via its non-strict `event_created >= stored.updated_at` check (`packages/database/drizzle/0060_late_other_subscription.sql:102`), removing any wall-clock sensitivity.
- **Full surface:** `packages/database/test/account-cancellations.test.ts:67-75` (checked line 168 in the same file, which already passes `clock = () => pendedAt`; checked `packages/database/test/pro.ts:89`, where `subscribeOwner` already guards with `Math.max(scope.now.getTime(), newest)`).
- **Must preserve:** All 5 tests in `packages/database/test/account-cancellations.test.ts` (including future/past wall-clock independence and RLS coverage as `app`), `pnpm lint`, and `pnpm typecheck`.
- **Do not touch:** `packages/database/test/account-cancellations.test.ts:166-186` (already pinned) and `packages/database/test/account-cancellations.test.ts:39-48` (`subscriptionOf` signature and comment).
- **Proof:** `NODE_OPTIONS='--import ./docs/reviews/stillstats-671/repro/account-cancellations-clock-step-back.mjs' pnpm exec vitest run packages/database/test/account-cancellations.test.ts -t "never pends a subscription a user holds"` (fails at line 73 on HEAD `7e74720f`; must pass after the fix), plus `pnpm exec vitest run packages/database/test/account-cancellations.test.ts`.

## Reviewed and Dismissed

- held: `packages/database/test/account-cancellations.test.ts` passed all 5 tests with `Date` shifted +45 days (`2027-02-10`) and +400 days (`2028-02-01`).
- held: `packages/database/test/account-cancellations.test.ts` passed all 5 tests with `Date` frozen at `2020-01-01T00:00:00.000Z` and `2027-02-10T12:00:00.000Z`, confirming identical-millisecond scopes (`T2 === T1`) succeed under `record_user_subscription`'s `event_created >= stored.updated_at` check.
- held: Running `$BASE` (`0ad49802`) `packages/database/test/account-cancellations.test.ts` on current wall clock failed `never pends a subscription a user holds` at line 73 (`expected true to be false`), proving both the regression `$BASE` carried and that ignoring `{ outcome }` at line 70 cannot silently false-pass the test.
- held: Shifting `Date` +45 days across the whole workspace passed all 66 `apps/api` files (1,652 passed, 1 expected fail), all 52 `packages/database`/`apps/worker`/server-package files (565 passed, 1 expected fail), and all 221 remaining `apps/web`/`apps/extension`/`apps/site`/shared-package files (6,601 passed), confirming commit `b425e2ae`'s whole-surface claim.
- held: `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `node lint/test-limits.mjs`, `pnpm typecheck`, `pnpm test:tooling` (283/283), and `pnpm exec biome check packages/database/test/account-cancellations.test.ts` all exited 0.
- cleared: `packages/database/test/account-cancellations.test.ts:40,70,173`, `subscriptionOf` is file-local (not exported) and both of its call sites were updated to pass `(subscription, scope.now)`, verified with `git grep -n subscriptionOf` and `pnpm typecheck`.
- cleared: `packages/database/test/account-cancellations.test.ts:166-186`, the migration 0061 test pins `clock = () => pendedAt`, seeds no prior `user_subscriptions` row so line 173 takes the `IF NOT FOUND` insert branch of `record_user_subscription` (`packages/database/drizzle/0060_late_other_subscription.sql:59-75`), and relies on `account_cancellations_web_insert` (`packages/database/src/retention.ts:147-152`) which would reject line 176's insert if line 173 failed to write the row.
- cleared: `packages/database/test/harness.ts:138-184` and `packages/database/test/migration-database.ts:81-130`, per-test rolled-back transactions serialized via `turnQueueOf` and a UUID-suffixed isolated migration database dropped in `afterAll` prevent cross-test interference, and both modified tests run as the non-owner `app` login role in real Postgres per `.claude/rules/row-level-security-tests.md`.

## Verdict

**2 proven breaks: 1 MEDIUM (merge blocker), 1 LOW (follow-up).**

- **Merge blocker:** Finding 1 (MEDIUM) — `docs/reviews/stillstats-671/pre-pr-review-13.md:66-68` fails `pnpm lint` and blocks CI (`.github/workflows/ci.yml:85`). Format the file with Biome before merging.
- **Follow-up:** Finding 2 (LOW) — `packages/database/test/account-cancellations.test.ts:67-75` leaves its `clock` fixture unpinned and fails if the host clock steps backward between `seedChannel` and `recordUserSubscription`.

## Remediation — 2026-12-27

| Finding    | Commit                                                 | Proof                                                        | Comments added | Verify verdict      |
| ---------- | ------------------------------------------------------ | ------------------------------------------------------------ | -------------- | ------------------- |
| 1 (MEDIUM) | `0926784b` The record is formatted, and so is this one | `pnpm lint` fails before and passes after                    | 0              | proved by execution |
| 2 (LOW)    | `a76eb64c` The test pins its clock to the event's time | red→green: `repro/account-cancellations-clock-step-back.mjs` | 0              | proved by execution |

## Approach decisions

- Finding 2: with the clock pinned, the event can keep its fixed time, so the helper's new argument from the first commit is taken back and the change against `main` is two lines.
