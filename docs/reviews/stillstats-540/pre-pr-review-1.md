# Pre-PR review: stillstats#540 Scope clocks in Postgres (adversarial)

**Branch:** `stillstats-540-scope-clock-in-postgres` vs `origin/main` (merge-base `e368f404d8d35cb0a72fe44e83dc4781a4740486` Merge pull request #550 from nick-vogel/stillstats-500-flip)
**Reviewed at:** HEAD `940d649876dcd170f44c37f9aa333f258f1443f3` (stillstats#540 pre-PR review 1 finding 2: One helper connects each channel at its own minute), clean working tree, 15 files total, +4446 / −231
**Reviewed against:** `nick-vogel/stillstats#540`, `AGENTS.md`, `.claude/rules/`, `tests-can-go-red`, `whole-surface-of-a-change`, `test-every-fallback-path`
**Date:** 2026-12-17
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The diff covers seven API suites (add-block, admin-grants, disconnect, preferences, pro-picks, remove-block, subscription-events), `apps/api/src/preferences.ts`, `apps/api/test/flows.ts`, migration 0056 with its snapshot and journal, and the database global setup, jobs and scopes tests.

## What was verified and how

| Check                               | Method                                                                                                                                                                                                                                                     | Result                                                                                                                                             |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and range                  | Checked origin, instructions, branch, merge base, HEAD, status and the file-by-file diff. Compared snapshots 0055 and 0056.                                                                                                                                | Correct repository and head, no initial changes. Only the snapshot IDs changed and the journal advances to 0056.                                   |
| Public history                      | `pnpm check:private --range origin/main..HEAD` and `git diff --check origin/main...HEAD`                                                                                                                                                                   | Both exited 0.                                                                                                                                     |
| HEAD suites                         | `env -u TEST_DATABASE_ADMIN_URL pnpm exec vitest run $(git diff --name-only origin/main...HEAD \| grep -E '\.test\.ts$') apps/worker/test/reach-history.test.ts` with Postgres in Testcontainers                                                           | 276 tests passed in 10 files. Local Node was v26.3.0, outside the declared 24.x range.                                                             |
| Proof files                         | `pnpm exec biome check docs/reviews/stillstats-540/repro`                                                                                                                                                                                                  | Both files passed.                                                                                                                                 |
| Upgrade and competing writers       | Migrated a separate database from 0055 under forced RLS. Compared function ownership, grants and definer status, raced two users for one channel, replayed the winner, tried anonymous access and raced two partial preference saves through the app pool. | Held. One owner, one refusal, unchanged timestamps on replay, no rows for the loser, anonymous claim rejected, both dismissal times retained.      |
| Failed membership insert            | Claimed as a missing user, then claimed the same channel as a seeded user one millisecond later.                                                                                                                                                           | Held. The retry created both rows at the retry time.                                                                                               |
| Nested scope returning successfully | Sent a throttled job twice around a nested worker scope, then separately claimed a channel after a nested user read. Only the inner scope opened in the next minute.                                                                                       | Broke, finding 1. Both writes used the inner time.                                                                                                 |
| Daily boundary and rewind           | Sent a scheduled reporting job one millisecond before UTC midnight on leap day, submitted twice at midnight through the serial harness, then returned to the previous day.                                                                                 | Held. One job per day, both explicit start times preserved, rewind suppressed.                                                                     |
| Failed nested scope                 | Threw after the child enqueued, retried in the parent, then sent in the next minute.                                                                                                                                                                       | Held. The failed savepoint left neither a job nor a changed parent clock.                                                                          |
| Missing clock                       | Queried the job clock from the app pool without a scope. Cleared the setting inside a user scope for a job clock read and a claim.                                                                                                                         | Held. Both functions fell back to transaction time.                                                                                                |
| Dismissal updates and failure       | Dismissed both prompts after moving the clock inside a scope, rolled back a reset, sent an empty patch, dismissed one again, reset and tried invalid input.                                                                                                | Held. The pinned times survived rollback, only the repeated field changed, reset cleared both and validation refused client times, null and false. |
| Connect helper                      | Ran zero, one and three connects across midnight and rejected the second callback in a separate run.                                                                                                                                                       | Held. The successful runs ended at the supplied reading. The rejection propagated and stopped the loop.                                            |
| Six API callers                     | Traced all calls with `git grep`, searched for manual membership timestamp updates and ran the six affected suites in the HEAD run.                                                                                                                        | Held. All six use the shared helper and no API test still patches membership creation times.                                                       |
| Regression sensitivity              | Ran the three new clock tests with the merge base's setup, migrations and preference writer from a temporary archive. Compared with HEAD.                                                                                                                  | Held. The old throttle returned null and all four timestamp fields showed transaction time. All three assertions passed on HEAD.                   |

**Overall:** Separate scopes now follow the injected clock across throttle windows, claims and prompt dismissals. A successful nested scope can still change the time used by subsequent SQL in its parent. The two failing examples share one cause in the test harness.

## Confirmed Issues

### 1. A successful nested scope leaves its clock in the parent (LOW)

- **Location:** `packages/database/test/global-setup.ts:45-55`, `packages/database/drizzle/0056_claim_channel_scope_clock.sql:16,28-36`, `packages/database/src/scopes.ts:75-96`, `packages/database/test/turn-queue.ts:22`.
- **Attribution:** Pre-existing, exposed. `git show origin/main:packages/database/src/scopes.ts` lines 77-85 already set the transaction-local clock on entry without restoring it on return. The base setup left pg-boss on transaction time and `0015_claim_channel_disconnecting.sql:25-31` used column defaults. Both `git log --oneline --reverse -S'readScopeClockInJobs' origin/main..HEAD` and the same search for `claimed_at timestamptz` identify `6a1fd392` (stillstats#540 Read the scope's clock for throttle slots, prompt dismissals and claimed channels). The base replay stored one job with the database creation time. HEAD stored two. The base claim also used database time, while HEAD took the child's reading.
- **Real-world trigger:** A test advances its clock, awaits a nested helper that opens a scope, then resumes work in the original scope. The harness explicitly supports nesting in `packages/database/test/scopes.test.ts:682`. LOW cap because only the harness was shown to share the transaction. Reassess if a deployed caller passes an existing transaction into the scope factories and resumes the parent after a nested call. Check `git grep -nE '(webDatabase|workerDatabase)\\(' -- apps packages` and trace the handle. The product entry points at `packages/database/src/open.ts:60,68` use a pool.

**Evidence**

```ts
if (activeTurn.getStore()?.running) return runTurn()
```

```sql
claimed_at timestamptz := coalesce(nullif(current_setting('app.now', true), '')::timestamptz, now());
```

**Failure mode**

The harness releases a successful savepoint on its shared connection. Postgres keeps the child's local setting. The outer scope still holds 04:05:06.789 UTC in JavaScript, but SQL reads 04:06:06.789 UTC. A second send for the same key in the same outer scope gets a new slot and a creation time one minute after its default start. A claim after a nested read also stamps both rows one minute late. The repro keeps the channel or user identical across nesting to isolate time from identity.

**Recommended fix**

Keep a shared record of the active scope's pinned reading for the web and worker fixtures on each test transaction. On a nested entry, capture the parent's reading. After successful child work, restore that reading with transaction-local `set_config` inside the child's savepoint before returning its result. Use the parent's entry time even when the injected clock has advanced. An outermost call needs no restoration. Keep the production factories and both SQL clock readers unchanged.

**Remediation brief**

- **Design intent:** The injected clock may move while a scope runs. A later scope sees the new reading. The current scope keeps its entry reading for SQL writes and the default job start. A successful child keeps its data, and a failed child rolls back to the parent.
- **Full surface:** Share the nesting context across `packages/database/test/harness.ts:172-187` for all three web and both worker entry points, using the same transaction lifetime as `packages/database/test/turn-queue.ts:18-33,40-46`. Wrap the callbacks passed to the scope factories so restoration runs before `packages/database/src/scopes.ts:85-96` resolves. Cover both directions and more than one nesting level in `packages/database/test/scopes.test.ts:682` and the duplicate send in `packages/database/test/jobs.test.ts:86-112`. The affected readers are the job clock at `packages/database/test/global-setup.ts:45-55,81` and the claim function at `packages/database/drizzle/0056_claim_channel_scope_clock.sql:16,28-36`, called from `packages/accounts/src/accounts.ts:105` and `apps/api/test/flows.ts:125`.
- **Must preserve:** Keep immediate nested entry, serialization of unrelated turns, isolation of work left running after teardown, and the original child error on failure. Let rollback restore the setting on failed work. If restoration itself fails, propagate that error and let the child savepoint roll back before returning control. Test that failure and a subsequent parent read. Keep the original result on success, explicit job starts, per-key throttling and unscoped fallback. Run `pnpm exec vitest run packages/database/test/scopes.test.ts packages/database/test/jobs.test.ts apps/api/src/preferences.test.ts` plus the proof below.
- **Do not touch:** Leave the clock injected into later scopes advanced. Keep the daily slot calculation, the fallback and the preferences writer as verified below.
- **Proof:** `env -u TEST_DATABASE_ADMIN_URL pnpm exec vitest run --config docs/reviews/stillstats-540/repro/vitest.config.ts --root .` runs `docs/reviews/stillstats-540/repro/nested-clock.test.ts`. Both tests failed twice on HEAD and should pass after the fix.

## Reviewed and Dismissed

- held: Upgrading from 0055 preserved the claim function's privileges, one winner under contention, owner-only visibility, replay timestamps and concurrent partial preference writes.
- held: A failed owner insert left the channel available for a successful claim at a later time.
- held: Daily throttling admitted the first send at midnight and retained explicit start times across a rewind.
- held: A rejected child rolled back its enqueue and restored its parent's clock.
- held: The job clock used transaction time for missing and empty settings, as did a claim with an empty setting.
- held: Simultaneous prompt dismissals, patches, rollback, repeated dismissal, reset and invalid input preserved the server timestamp contract.
- held: Empty, single and multiple connect batches kept their order and final time on success. A rejected callback stopped the batch and surfaced its error.
- held: All six changed API callers passed with the shared helper and no manual membership timestamp overrides.
- held: All three new clock regression tests failed on the corresponding base behavior and passed on HEAD.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW. Finding 1 is a test harness follow-up. No merge blocker was proved.
