# Pre-PR review: stillstats#540 Scope clocks in Postgres (adversarial)

**Branch:** `stillstats-540-scope-clock-in-postgres` vs `origin/main` (merge-base `f0d0731ae8a0bdc709103b3b9b7a9ab5ccbc624c`, Merge pull request #554 from nick-vogel/stillstats-343-made-up-sample-id)
**Reviewed at:** HEAD `9f31b5358ff1553cf13fea3e62e5988016b1952b` (Merge remote-tracking branch 'origin/main' into stillstats-540-scope-clock-in-postgres), 0 uncommitted and 0 untracked files at the start, 20 files total, +4648 / −231.
**Delta under review:** Full branch after pass 1 at `940d6498` (stillstats#540 pre-PR review 1 finding 2: One helper connects each channel at its own minute). First checked `3089570f` (stillstats#540 A clock the test never set follows system time again after the connects) and the merge of #539's clock pin.
**Reviewed against:** [stillstats#540](https://github.com/nick-vogel/stillstats/issues/540), `AGENTS.md`, repository and global review rules.
**Date:** 2026-12-17
**Reviewer:** GPT-6.3-Astra (high), adversarial pass

**Files (+added/−removed)**

| Directory                     | Files                                                                                                                                                                                                                                               |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/src`                | `add-block.test.ts` +52/−67, `admin-grants.test.ts` +11/−24, `disconnect.test.ts` +7/−18, `preferences.test.ts` +32/−1, `preferences.ts` +10/−7, `pro-picks.test.ts` +28/−24, `remove-block.test.ts` +62/−68, `subscription-events.test.ts` +20/−21 |
| `apps/api/test`               | `flows.test.ts` +58, `flows.ts` +28                                                                                                                                                                                                                 |
| `packages/database/drizzle`   | `0056_claim_channel_scope_clock.sql` +51, `meta/0056_snapshot.json` +4055, `meta/_journal.json` +7                                                                                                                                                  |
| `packages/database/test`      | `global-setup.ts` +23, `harness.ts` +8, `jobs.test.ts` +29/−1, `scopes.test.ts` +38                                                                                                                                                                 |
| `docs/reviews/stillstats-540` | `pre-pr-review-1.md` +80, `repro/nested-clock.test.ts` +42, `repro/vitest.config.ts` +7                                                                                                                                                             |

## What was verified and how

| Check                             | Method                                                                                                                                                                                                              | Result                                                                                                                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and publication          | Checked origin, instructions, merge-base, HEAD, clean status, `git diff origin/main --check` and `pnpm check:private --range origin/main..HEAD`.                                                                    | Pass. The privacy check covers the branch range only.                                                                                                                                     |
| Setup                             | Node 26.3.0, outside the package's Node 24 range. Vitest 5.1.2 and disposable Postgres 18. Repeated the version comparisons with `--no-fsModuleCache` after a cached transform made the first comparison ambiguous. | All 283 tests passed across the ten changed test files, the migration suite and worker reach-history suite with the module cache off.                                                     |
| 1. Delayed Stripe cut             | Inserted 1.1 seconds before the cut event in the add after a failed release. Compared the previous helper and HEAD with the same delay.                                                                             | Held. The old helper stayed pinned and returned one block. HEAD advanced across the second and returned two.                                                                              |
| 2. Merge resolution               | Set system time to March 2032 for the cut and redelivery test, beyond the January 2027 purge.                                                                                                                       | Held. The two chosen channels kept the expected purge date. The other four stayed paid and the schedule was released once.                                                                |
| 3. Interrupted connects           | Tried empty and single batches and rejected a nested connect during step two of three with both moving and advanced clocks.                                                                                         | Held. The original error surfaced, step three never ran and the helper restored the initial clock mode and reading where pinned.                                                          |
| 4. Upgrade and competing claims   | Claimed before migrating from 0055, upgraded, then raced two app users at different times for a new channel on pooled connections. Retried the winner at the other time.                                            | Held. The prior claim survived. One new owner won, the loser got no ID and both creation times stayed at the winner's first reading. The release migration left pg-boss on database time. |
| 5. Prompt writes                  | Advanced the clock inside the scope before dismissing both prompts. Aborted a reset, retried one dismissal alongside an unrelated save and reset again. Checked another user and invalid inputs.                    | Held. Entry time survived the abort, only the retried prompt moved, the other user saw no row and the final reset cleared both times.                                                     |
| 6. Missing and malformed settings | Read the job clock before scope entry, forced a bad timestamp on a claim, then retried with an empty setting.                                                                                                       | Held. The failed savepoint left no partial claim. Both creation times and the job clock used transaction time with the empty setting.                                                     |
| 7. Throttle boundary              | Aborted a send, queued two same-key retries at the last millisecond of leap day, advanced one millisecond, then rewound. Used a future start time throughout.                                                       | Held. Two jobs in creation order, one per minute, both with the requested start.                                                                                                          |
| 8. Nested scope success           | Ran the two preserved tests against HEAD after an inner scope advanced one minute.                                                                                                                                  | **Broke.** The outer scope admitted an extra job and stamped both claim rows a minute late. Finding 1.                                                                                    |
| 9. Isolation controls             | Compared an inner failure and an inner success through the test transaction and through `openWebDatabase` on a pool. Repeated with the base clock readers.                                                          | Held for rollback and separate pool connections. Only successful release on the shared transaction changed the outer SQL reading, including with the base readers.                        |
| 10. Regression tests              | Substituted the base preferences writer, base global setup and the 0015 claim body in a disposable run of the new assertions.                                                                                       | Held. The second send returned null, both dismissals tied and all four claim timestamps tied. All three tests passed on HEAD.                                                             |
| Caller audit                      | Searched all helper users and API membership writes. Checked the migration journal and compared snapshots 0055 and 0056.                                                                                            | Cleared. All six caller suites await the helper. No API membership creation-time override remains. Only the two snapshot identifiers changed.                                             |

**Overall:** Both changes since pass 1 held under the timing conditions they address. The remaining failure requires a test to resume work on a shared transaction after a successful nested scope. The pooled control kept its original reading.

## Confirmed Issues

### 1. A successful nested test scope moves the outer scope's SQL clock (LOW)

- **Location:** `packages/database/test/turn-queue.ts:22`, `packages/database/test/harness.ts:180-195`, `packages/database/src/scopes.ts:75-95`.
- **Attribution:** Pre-existing, exposed. `git show origin/main:packages/database/test/turn-queue.ts` already runs inner work immediately. The base `packages/database/src/scopes.ts:77-84` already sets transaction-local values on entry. Path-limited `git log -S` for `activeTurn.getStore` and `set_config('app.now'` found no change to those sites. On the base, migration 0015 omitted both creation times and global setup left pg-boss's clock alone. Searches for `claimed_at timestamptz` and `readScopeClockInJobs` trace both new readers to `6a1fd392` (stillstats#540 Read the scope's clock for throttle slots, prompt dismissals and claimed channels).
- **Real-world trigger:** A test advances its clock, calls a helper that opens a scope and resumes its original scope to enqueue or claim. LOW because the shared savepoint path belongs to the test harness. Reassess if a production composition root starts passing one transaction to nested scopes. The current API and worker use pools at `apps/api/src/server.ts:44` and `apps/worker/src/worker.ts:40`.

**Evidence**

```ts
if (activeTurn.getStore()?.running) return runTurn()
```

```ts
set_config('app.now', ${now.toISOString()}, true)
```

**Failure mode**

Releasing the inner savepoint leaves its local settings in the transaction. The outer JavaScript scope still has 04:05:06.789 UTC. Its second enqueue starts at that time but gets a creation time of 04:06:06.789 and a new throttle slot. In the user case, the channel and owner membership both get 04:06:06.789 after an inner read. A failed inner scope rolled back to the correct time.

**Recommended fix**

In the test harness, carry the parent scope's entry settings with the active turn. Restore them inside the child savepoint after successful nested work and before release. Use the parent's pinned reading even if the test has since advanced its clock. Keep the production scope and clock readers unchanged.

**Remediation brief**

- **Design intent:** The harness shares a transaction so all writes can roll back at teardown. Nested calls must run immediately. On return, the caller should see its own role, scope kind, user, channel and time, just as it does on a separate pooled connection.
- **Full surface:** Coordinate `packages/database/test/turn-queue.ts:18-34` with the three web and two worker entries in `packages/database/test/harness.ts:180-195`. Mirror the entry settings at `packages/database/src/scopes.ts:79-84`. Cover the shared transaction helpers at `packages/database/test/feedback-rows.ts:13-22` and `packages/database/test/harness.ts:161-176` when testing queue behavior. Add both regression cases to `packages/database/test/scopes.test.ts:682` alongside nested entry, with mixed scope kinds, deeper nesting and rollback controls.
- **Must preserve:** Top-level serialization, immediate nested reads, work queued after a turn ends, teardown of timed-out tests, the live test clock and the parent's fixed job start. Keep the scope, job and feedback suites green. On child failure let rollback restore settings and preserve the original error. If restoration itself fails, reject before release so the savepoint rolls back. Test that the next turn still runs with its own settings.
- **Do not touch:** The helper's clock reset, the removal pins, preference writes, migration 0056 or the pg-boss test clock. See checks 1 to 7 and 9.
- **Proof:** Both assertions in `docs/reviews/stillstats-540/repro/nested-clock.test.ts` fail on HEAD and should pass after remediation. Run `pnpm exec vitest run --config docs/reviews/stillstats-540/repro/vitest.config.ts --root . --no-fsModuleCache` from the repository root.

## Reviewed and Dismissed

- held: The delayed Stripe event no longer causes the later block add to be dropped.
- held: The cut test retained its explicit dates when the system clock read 2032.
- held: Empty, singleton and interrupted nested connect batches restored both clock modes.
- held: Upgrading an existing claim and racing two pooled claimants preserved ownership and creation times.
- held: Combined dismissals, partial retry, rollback, invalid values, another user and reset behaved as expected.
- held: The missing and empty clock fallbacks used database time and a malformed claim rolled back.
- held: Rollback, queued retries, a one-millisecond slot crossing and a rewind kept one job per slot.
- held: Inner rollback and the pooled control retained the outer clock.
- held: The three new database assertions failed against the earlier writers and passed against HEAD.
- cleared: `apps/api/test/flows.ts:182-201` awaits each connect. Its six API callers use bounded counts and await each batch. No caller shares a clock across concurrent batches.

## Prior-review closure

The one prior LOW remains reproducible. The two tests for it are unchanged. This pass found no additional break.

## Verdict

Ready with one LOW follow-up. Zero CRITICAL, HIGH or MEDIUM findings. No merge blocker.
