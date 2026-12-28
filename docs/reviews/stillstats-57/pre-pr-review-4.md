# Pre-PR review: stillstats#57 Subscription ending and released removals (adversarial)

**Branch:** `stillstats-57-subscription-ending` vs `origin/main` (merge-base `f26ff5645b3a3082cd2ee3ff91e194dfc1416a85`, Merge pull request [#819](https://github.com/nick-vogel/stillstats/pull/819) from nick-vogel/stillstats-671-running-worker-check)  
**Reviewed at:** HEAD `65dd46e265a1cd4c4d1efdad6a33142c8e7aec78` (stillstats#57 pre-PR review 3) + 0 uncommitted changes, 0 untracked files at start; 49 files total, +6912 / −81.  
**Delta under review:** `--recheck` [pre-pr-review-2.md](pre-pr-review-2.md), added in `84cf4225` (stillstats#57 pre-PR review 2). Only these three commits matched `pre-PR review 2 finding` after that commit:

- `90e62316` stillstats#57 pre-PR review 2 finding 2: clear a block removal released at Stripe before it was recorded
- `dc97a68b` stillstats#57 pre-PR review 2 finding 3: ask Stripe when two events of one second disagree on the cancellation
- `e9706c58` stillstats#57 pre-PR review 2 finding 2, its other order: record no block removal whose cut landed first

**Scope difference:** Review 2's closure table also credits `ef2ce358` (stillstats#57 pre-PR review 1 finding 1 and review 2 finding 1: undo only the block removal whose schedule was released). Its subject lacks the second `pre-PR` prefix. I ran finding 1's proof and regression tests for closure, without adding that commit to the regression-review scope.  
**Reviewed against:** [stillstats#57](https://github.com/nick-vogel/stillstats/issues/57), review 2's three remediation briefs and closure table, `public-repository`, `testing`, `row-level-security-tests`, `youtube-test-limits`.  
**Date:** 2026-12-27  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                                           | Method                                                                                                                                                                                                                                                                                                                                                                                                             | Result                                                                                                                          |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Scope                                                           | Addition commit, subject filter, each matching diff, callers, commit types, starting status                                                                                                                                                                                                                                                                                                                        | Three matching fixes, one shared fix noted above.                                                                               |
| Preserved proofs                                                | `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts --maxWorkers=2 docs/reviews/stillstats-57/repro/ending-order.test.ts`                                                                                                                                                                                                                                                             | 3 passed.                                                                                                                       |
| Fix and caller suites                                           | `pnpm exec vitest run --maxWorkers=2 apps/api/src/{remove-block,keep-block-race,stripe-events,checkout,add-block,subscription-events,subscription-changes,delete-user-races}.test.ts packages/database/test/{block-removals,subscription-ending,record-user-subscription-migration}.test.ts packages/fake-stripe/src/fake-stripe.test.ts apps/web/src/app-screens.test.ts apps/worker/test/reporting-jobs.test.ts` | 445 passed in 14 files.                                                                                                         |
| Related callers                                                 | `pnpm exec vitest run --maxWorkers=2 packages/database/test/{subscriptions,pro-picks,pro-picks-locks,pro-pick-policies}.test.ts apps/api/src/{pro-picks,delete-user-checkout,subscription-retired-price,billing-settings,subscription-revenue}.test.ts apps/web/src/settings.test.ts`                                                                                                                              | 216 passed in 10 files. Node 26.3.0, outside the declared Node 24 range; Vitest 5.1.2.                                          |
| R1. Keep overlaps a replacement                                 | First preserved proof, Keep race and block-removal suites                                                                                                                                                                                                                                                                                                                                                          | Held: the replacement survived and only the two chosen picks became Free with purge dates.                                      |
| R2. Both release notifications beat the write                   | Second preserved proof and `remove-block.test.ts`                                                                                                                                                                                                                                                                                                                                                                  | Held: the successful post-write check returned 409 `no_removal`, cleared marks and allowed adds.                                |
| R3. Same order, post-write check fails, no further notification | New proof below; real API and Postgres harness, fake Stripe, injected clock and all product job queues                                                                                                                                                                                                                                                                                                             | **Broke:** after recovery the API still refused the add preview and there was no queued work.                                   |
| R4. A later subscription update does arrive after failure       | `remove-block.test.ts` supplies an unscheduled update after restoring Stripe                                                                                                                                                                                                                                                                                                                                       | Held: the error was reported, the committed removal survived the outage and that update cleared it.                             |
| R5. Cut before record and release after cut                     | `remove-block.test.ts`, including confirmation refusals and compensation                                                                                                                                                                                                                                                                                                                                           | Held: the already recorded cut returned 409 `block_ended` with no pending removal; a delayed cut still used the selected picks. |
| R6. Contradictory cancellation updates in one second            | Third preserved proof, both live outcomes, failed read and redelivery, newer or ended row, migration and synchronous caller suites                                                                                                                                                                                                                                                                                 | Held: the live day or renewal prevailed; an older correction could not replace a newer event.                                   |

**Overall:** All 664 existing checks passed. One additional proof reproduced the failure path explicitly called out in review 2, finding 2. This is incomplete closure, not a newly introduced regression. No live provider or production data was used.

## Prior-review closure

Two fully fixed (1 and 3), one partially fixed (2), none untouched. Finding 2's successful lookup and cut-before-record cases are closed. Its brief requires a durable retry independent of another webhook once both notifications have been acknowledged. Reporting the failure and waiting for the next subscription event does not meet that requirement.

## Confirmed Issues

### 1. A released removal still blocks adds if the post-write check fails — MEDIUM

- **Location:** `apps/api/src/routes/billing.ts:387–422`, `apps/api/src/routes/stripe-events.ts:163–179`. Review 2, finding 2, still open in part.
- **Attribution:** Pre-existing, untouched in this failure order. `git show f26ff564:apps/api/src/routes/billing.ts` at 384–399 records the schedule and returns without a retry. `git log --oneline --reverse -S'await scheduleBlockRemoval' f26ff564..HEAD -- apps/api/src/routes/billing.ts` is empty. The same search for `await clearIfReleased(scheduled.schedule` finds `90e62316` (stillstats#57 pre-PR review 2 finding 2: clear a block removal released at Stripe before it was recorded). That change fixes a successful lookup only.
- **Real-world trigger:** An operator releases a newly created schedule while the creator's confirmation is waiting to record it. Both notifications finish first. A temporary Stripe error then prevents the API from checking the schedule. The creator returns to Settings after recovery, before another subscription change. The ordering is narrow; the run does not measure its frequency.

**Evidence** — The failed check reports the error, then takes the same return path as a live schedule:

```ts
    const released = await clearIfReleased(scheduled.schedule, billing, database).catch(
      (error: unknown) => {
        reporter.report({
          message: 'A block removal could not be checked at Stripe after its record',
          context: { schedule: scheduled.schedule },
          error,
        })
        return false
      },
    )
```

**Failure mode** — Both webhooks returned 200, then the schedule endpoint failed with 500 and confirmation returned 200. After restoring Stripe and advancing the injected clocks one hour, a direct read said `released`. Entitlements still showed one block ending January 17 with `canAddBlock: false`. `GET /api/me/block-preview` returned 409 `removal_pending`. Comparing all pg-boss queues before and after showed zero new jobs. The test uses transaction savepoints and does not run a worker or wait an actual hour. It proves the refusal and absence of queued recovery, not permanent lockout: a later subscription event or manual Keep can clear it.

**Recommended fix** — Enqueue a delayed, schedule-specific check in the transaction that records the pending removal. Keep the immediate check for the normal response. Let the worker recheck independently of delivery, outside any database transaction, and clear only the same still-pending schedule when Stripe confirms a pre-cut release.

**Remediation brief**

- **Design intent:** The pending choice and its recovery work must commit together. The job needs an internal UUID that identifies the original removal, not just the owner and not a Stripe ID in the payload. A missing, replaced or already settled removal is a successful no-op. A still-live schedule or a post-cut release must retain its marks.
- **Full surface:** Enqueue beside `apps/api/src/routes/billing.ts:387–405` and `packages/entitlements/src/entitlements.ts:379–389` (UUID job precedent at 521–539). Register the queue and retry policy in `packages/database/src/jobs.ts:8–36,64–74`; wire `apps/worker/src/worker.ts:38–49,75` and `apps/worker/src/jobs.ts:57–68,90–137`. Share the release decision at `apps/api/src/billing.ts:476–497` with the worker, keeping `apps/api/src/released-removals.ts:9–16` and both webhook callers at `apps/api/src/routes/stripe-events.ts:163–179` consistent. Add a migration and schema mapping for the UUID and narrow worker operations, using `packages/database/src/subscriptions.ts:115` and `packages/database/drizzle/0065_subscription_ending.sql:421–449` as the schedule-keyed lock precedent. The existing clear is anonymous-only; do not give the worker a web scope. Update `README.md:101` and `docs/deploy.md:190,212` for the retry and worker's Stripe read requirements.
- **Must preserve:** On enqueue failure roll back and use the existing pre-commit abandonment path. After commit, report a failed read or clear, retain the choices and never abandon a live schedule. Have the worker surface failures for bounded retry with reporting on exhaustion; keep both webhook paths and manual Keep as backstops. Verify retry after replacement, missing owner, duplicate work, a failed clear and a cut between enqueue and execution in `apps/api/src/remove-block.test.ts:912–992`, `apps/worker/test/jobs.test.ts:72–132` and `packages/database/test/subscription-ending.test.ts`. Cover queue installation in `packages/database/test/jobs.test.ts:196–225` and worker wiring in `apps/worker/test/reporting-harness.ts:81` and `apps/worker/test/active-user-count.test.ts:26` if the handler signature changes.
- **Do not touch:** Keep's guarded write (R1), ordinary `no_removal` (R2), later webhook recovery (R4), the post-cut protection (R5) and cancellation settlement (R6). Do not turn an unmatched release into a webhook failure.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts --maxWorkers=2 docs/reviews/stillstats-57/repro/released-removal-retry.test.ts --reporter=verbose`. The preserved probe checks the necessary minimum: a still-blocked owner cannot have zero work queued. In the product regression test, run the specific queued handler after recovery without another webhook and require no removal, no leaving marks and a successful add preview. An unrelated job is not a fix.

## Reviewed and Dismissed

- held: R1 — Keep preserved the new schedule and its choices through renewal.
- held: R2 — a successful check cleared a release acknowledged before the local write.
- held: R4 — the next subscription event cleared the removal when one was delivered.
- held: R5 — the cut-first refusal and delayed cut both preserved the expected final state.
- held: R6 — conflicting cancellation dates settled from Stripe and stale corrections were ignored.

## Verdict

Not ready to merge: 0 CRITICAL, 0 HIGH, 1 MEDIUM, 0 LOW. Finding 1 blocks merge until recovery no longer depends on another notification or manual intervention. No regression attributable to the three selected fixes was proven.

## Remediation — 2026-12-27

| Finding                                                            | Commit     | Proof                                                                                                                                                                                                                                                                                                                                                                                                                 | Comments added                      | Verify verdict      |
| ------------------------------------------------------------------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------- |
| 1. A failed check after the record left a released removal pending | `14cfd406` | `remove-block.test.ts` (the release told before the record, with Stripe unavailable since, alone and with the subscription's update) and `subscription-ending.test.ts`, red before; the repro test passes with one line changed: it expected the confirm to answer 200, and the confirm is now refused 409 `no_removal`, so it takes either, and its last checks (no removal, adds allowed, a preview) are as written | 0 beyond the functions' own headers | proved by execution |

### Approach decisions

- Not the recommended worker job. The release's event is itself the durable retry: Stripe delivers it again until it is accepted, and it is accepted only once the release is stored. So the webhook keeps the released schedule in `user_subscriptions.released_schedule_id` when no removal of it is stored, and `schedule_block_removal`, which locks the same row, answers `released` for it. Either order ends the same, with no request to Stripe, no queue and no Stripe key use by the worker.
- The confirm's own check after its record stays, for a release that only the subscription's update told of, since that update names no schedule. That is the case only while the webhook endpoint does not listen for `subscription_schedule.released`, which `docs/deploy.md` asks for. If that check fails too, it is reported, and the subscription's next event or "Keep the block" clears the removal.
