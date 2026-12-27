# Pre-PR review: stillstats#671 record a test's subscription at the time it runs

**Branch:** `stillstats-671-dated-test` vs `origin/main` (merge-base `0ad498028328b7fad46d2e83e362bf0c11852f65`, `Merge pull request #774 from nick-vogel/stillstats-671-unknown-user-alerts-only`)
**Reviewed at:** HEAD `b425e2ae0a58ebf9f9dc1626f5c98954dc4f1fe4` (`stillstats#671 record a test's subscription at the time it runs`) + 0 files with uncommitted changes, 1 file total, +5 / −5
**Reviewed against:** `nick-vogel/stillstats#671`, commit `b425e2ae0a58ebf9f9dc1626f5c98954dc4f1fe4`, `AGENTS.md`, `.claude/rules/*`, `~/.claude/rules/*`, `~/.claude/docs/review/rules/*`, prior review docs (`docs/reviews/stillstats-671/pre-pr-review-1.md` through `pre-pr-review-10.md`), `packages/database/test/seed.ts`, `packages/database/test/harness.ts`, `packages/database/test/pro.ts`, `packages/database/drizzle/0041_user_subscriptions.sql`, `packages/database/drizzle/0060_late_other_subscription.sql`, and `packages/database/drizzle/0061_pend_account_cancellation.sql`
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

## What was verified and how

| Check                                                                 | Method                                                                                                                                                                                                                               | Result                                                                                                                                                                                                            |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Working surface & commit history                                      | `git merge-base origin/main HEAD`, `git diff --stat "$BASE"`, `git diff --name-status "$BASE"`, `git status --porcelain`, `git show b425e2ae`                                                                                        | Clean tree; 1 file changed (`packages/database/test/account-cancellations.test.ts`, +5 / −5); 0 uncommitted changes; 0 untracked files                                                                            |
| Typecheck                                                             | `pnpm typecheck`                                                                                                                                                                                                                     | Passed (19 workspace projects, 0 errors)                                                                                                                                                                          |
| Lint & test-limits                                                    | `pnpm lint` and `pnpm exec biome check packages/database/test/account-cancellations.test.ts`                                                                                                                                         | Passed (0 errors; 101 pre-existing warnings in unrelated historical files; 0 issues on the touched file)                                                                                                          |
| Private-terms check                                                   | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                       | Passed (0 findings)                                                                                                                                                                                               |
| Target test suite on HEAD                                             | `pnpm exec vitest run packages/database/test/account-cancellations.test.ts`                                                                                                                                                          | Passed (5/5 tests)                                                                                                                                                                                                |
| Full database package suite on HEAD                                   | `pnpm exec vitest run packages/database/test/`                                                                                                                                                                                       | Passed (33/33 files, 306/306 tests)                                                                                                                                                                               |
| Base failure reproduction                                             | Extracted `git show 0ad49802:packages/database/test/account-cancellations.test.ts` into a temporary folder outside the repo and ran it through Vitest against Postgres at current wall clock (`2026-12-27T12:48Z`)                   | Reproduced: `never pends a subscription a user holds` failed (`AssertionError: expected true to be false` at line 73) while the other 4 tests passed                                                              |
| Clock +45 days verification (database, worker, server packages)       | Ran Vitest with a temporary `Date` +45-day setup file outside the repo across `packages/database/test/`, `apps/worker/test/`, and server packages (`entitlements`, `retention-engine`, `accounts`, `youtube-gateway`, `token-vault`) | Passed (`packages/database/test/`: 33/33 files, 306/306 tests; worker + server packages: 17/17 files, 243 passed, 1 pre-existing `test.fails` in `packages/token-vault/src/token-vault.test.ts`)                  |
| Whole-surface scan for similar fixed-date tests                       | `git grep` across all `apps/` and `packages/` test files for `recordUserSubscription`, `seedChannel`, `clock.set`/`clock:`, and `2026`/`2027` date literals                                                                          | Confirmed `packages/database/test/account-cancellations.test.ts` was the only test file pairing unpinned `clock`, `packages/database/test/seed.ts`'s `seedChannel`, and `recordUserSubscription`                  |
| Full base-checkout test oracle (`git worktree add`)                   | Not run                                                                                                                                                                                                                              | Not run per non-Claude reviewer rules (`git worktree add` stays out of the run); additionally, zero production files changed so HEAD production code is identical to `$BASE`                                      |
| Full `apps/api` and browser suites (`pnpm test`, `pnpm test:browser`) | Not run                                                                                                                                                                                                                              | Not run in this review pass; static scan confirmed every `apps/api/src/*.test.ts` with a 2026/2027 `Date` literal pins its clock, and `apps/api/test/flows.ts`'s `seedChannel` writes no `user_subscriptions` row |

**Overall:** The branch fixes a real wall-clock failure that broke `packages/database/test/account-cancellations.test.ts` starting at `2026-12-27T12:00:00Z` because `seedChannel` stamped `user_subscriptions.updated_at` with `scope.now` while `subscriptionOf` hardcoded `pendedAt` (`2026-12-27T12:00:00Z`), causing `record_user_subscription` to return `late_other_subscription`. Passing `scope.now` to `subscriptionOf` resolves the failure cleanly, keeps all 306 database tests and 243 worker/server-package tests green with the clock 45 days ahead, and introduces zero behavioural defects. Only one minor comment-hygiene mismatch was found on the edited JSDoc line.

## Confirmed Issues

### 1. Comment hygiene — LOW (aggregated)

- `packages/database/test/account-cancellations.test.ts:39` — `/** The owner's paid subscription, as an event of Stripe's created now records it. */` → `/** The owner's paid subscription, as a Stripe event created at \`eventCreated\` records it. */`(Introduced by`b425e2ae`: `subscriptionOf(subscription, eventCreated)`accepts`eventCreated: Date`as a parameter rather than reading`now`, and the second caller at line 173 passes a pinned `pendedAt`clock rather than wall-clock`now`.)

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `packages/database/test/account-cancellations.test.ts:67-75` (leaving `clock` unpinned in `never pends a subscription a user holds` instead of calling `clock.set(pendedAt)`) — cleared: `seedChannel` and line 70 both read `scope.now` from the same `testClock()`, `record_user_subscription` (`packages/database/drizzle/0060_late_other_subscription.sql:104`) uses non-strict `event_created >= stored.updated_at` so same-millisecond scopes succeed, `pend_account_cancellation` (`packages/database/drizzle/0061_pend_account_cancellation.sql:33-41`) does not compare `pended_at` against `updated_at`, and passing `scope.now` matches in-repo precedent in `packages/database/test/free-periods.test.ts:46` and `apps/api/src/delete-user.test.ts:286`.
- `packages/database/test/account-cancellations.test.ts:70,173` (ignoring `{ outcome }` returned by `recordUserSubscription`) — cleared: at line 70, any non-recording outcome leaves `'sub_test_owned'` absent from `user_subscriptions` and immediately fails line 73 (`pend('sub_test_owned')` returns `true`, proved by executing `$BASE`'s file); at line 173, `user_subscriptions` starts empty and RLS policy `account_cancellations_web_insert` (`packages/database/drizzle/0041_user_subscriptions.sql:54`) would reject line 176's insert if `'sub_test_own'` were not written.
- Whole-surface check for sibling fixed-date failures across `packages/` and `apps/` — cleared: static scan across all test files confirmed `account-cancellations.test.ts` was the sole file combining unpinned `clock`, `packages/database/test/seed.ts`'s `seedChannel`, and `recordUserSubscription`; executing all 33 `packages/database/test/` suites (306 tests) and 17 worker/server-package suites (243 passed, 1 expected fail) with `Date` shifted +45 days produced zero failures.
- Row-level security test conformance (`.claude/rules/row-level-security-tests.md`) — cleared: both modified tests continue to run against real Postgres through `harness.ts` / `migrationDatabase` as the non-owner `app` role inside real scopes.

## Minor / nits

None.

## Test quality

Tests added: 0 · tests modified: 2 (`packages/database/test/account-cancellations.test.ts:67-75` and `packages/database/test/account-cancellations.test.ts:165-187`) · green against `$BASE` (assert nothing new): not run via `git worktree add` per non-Claude reviewer rules (and zero production code changed; running `$BASE`'s extracted test file proved `never pends a subscription a user holds` fails on current wall clock while HEAD passes now and at +45 days) · removal tests: 0 · tautology shapes found: 0. Both modified tests assert positive database/RLS outcomes against real Postgres and fail if the subscription write or `pend_account_cancellation` guard breaks.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, and `packages/database/test/` (33/33 files, 306/306 tests) pass on `b425e2ae`. Run the full `pnpm test` suite before merge per repo merge rules.
- **Commit hygiene:** Clean single-commit branch (`b425e2ae`); if cleaning up Finding 1 (LOW comment hygiene), keep it tidy and run `pnpm check:private --range origin/main..HEAD` before pushing.
- **Likely reviewer asks:** None beyond confirming CI is green.

## Verdict

**Ready to open a PR as-is** (0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW).

**Gate:** Zero blocking findings. Finding 1 (LOW, comment hygiene on `packages/database/test/account-cancellations.test.ts:39`) is non-blocking and can be fixed in place or skipped.

## Remediation — 2026-12-27

| Finding | Commit                                                             | Proof                     | Comments added     | Verify verdict |
| ------- | ------------------------------------------------------------------ | ------------------------- | ------------------ | -------------- |
| 1 (LOW) | `4ce75d2a` The comment says the event is created at the time given | read against both callers | 0 new, 1 corrected | fixed          |
