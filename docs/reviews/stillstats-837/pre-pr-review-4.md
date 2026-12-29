# Pre-PR review: stillstats#837 Split refunds on account deletion (adversarial)

**Branch:** `stillstats-837-split-payment-refund` vs `origin/main` (merge-base `7a10175f480ee8a8da74284948f2d49d0294f7a9`, Merge pull request #829 from nick-vogel/t3/purge-slow-flaky-tests)
**Reviewed at:** HEAD `5b438b6894836ea107d39aa68109c2ebb43d9193` (stillstats#837 pre-PR review 3 remediation), clean tree at start, 13 files total, +1275 / -95
**Delta under review:** Recheck of [pre-pr-review-3.md](pre-pr-review-3.md), added in `900190c0` (stillstats#837 pre-PR review 3, adversarial pass). Both fix commits match its closure table.
**Reviewed against:** [stillstats#837](https://github.com/nick-vogel/stillstats/issues/837), ADRs 0022 and 0024, the two prior findings and their preservation requirements
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The scope is `0ef9991b` (stillstats#837 pre-PR review 3 finding 1: a retry moves an unresolved refund to another payment under a fresh key) and `b2daa3d8` (stillstats#837 pre-PR review 3 finding 2: a rollback closes a partial refund and silences its alarm). Together they change `README.md` (+1 / -1), `packages/retention-engine/src/subscription-cancellation.ts` (+39 / -34) and its test (+63 / -0).

## What was verified and how

| Check                                       | Method                                                                                                                                | Result                                                                                                                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout                                    | Compared origin, local rules, branch, verified commits and closure table                                                              | Stillstats #837, two fixes                                                                                                                                                                  |
| Project tests                               | `pnpm test`                                                                                                                           | 8,338 passed, 2 expected failures and one 5-second timeout at `apps/worker/test/retention-curves.test.ts:391` on Node 24.16.0 (engine warning). All 30 in that file passed alone on 24.22.1 |
| Focused tests                               | `pnpm exec vitest run --config docs/reviews/stillstats-837/repro/vitest.rollback.config.ts --root .`                                  | 48 passed across three files on Node 24.16.0                                                                                                                                                |
| Regression tests                            | Ran the same five tests on Node 24.22.1 with a separate cache per writer after a shared cache gave stale results                      | All five failed before the fixes. The first two passed after fix 1. All five passed on HEAD                                                                                                 |
| Cached error and change of payment          | `pnpm exec node docs/reviews/stillstats-837/repro/retry-target.mjs` and both held-payment tests                                       | Held. The parent issued another 250 cents. HEAD kept the same key and the fake refused the changed target                                                                                   |
| Earlier release and reopened balance        | Ran `across-release.mjs` and `reopened-balance.mjs` in the same folder on each parent and HEAD                                        | Held. Cached 500, zero accepted. The separate balance case returned 150, 400 and 150 exactly once                                                                                           |
| Original rollback and alarm                 | `pnpm exec node docs/reviews/stillstats-837/repro/rollback.mjs` and the focused Postgres test                                         | Held. Both older workers kept both jobs pending. One row and one alarm report for the outside payment                                                                                       |
| Rollback after funds become available again | Compared the second fix's parent and HEAD with the tagged and merge-base workers, then repeated the transaction failure with Postgres | Broke, finding 1                                                                                                                                                                            |
| Release check                               | Ran the rollback command against this checkout and temporary app notes                                                                | The checkout allows the tag. A later unmarked note also allowed it. A marked note blocked it with exit 1 and allowed its own version                                                        |

**Overall:** The two original failures no longer reproduce. The second fix introduces a separate overpayment on rollback. Block merge until an incompatible worker cannot process those retries.

## Prior-review closure

Both original findings are fixed for their stated triggers, none partially fixed or untouched. Finding 1 now rejects a switch of payment for the same unresolved share. Finding 2 keeps the partial refund pending when its payment stays full. The assumption that this payment stays full does not hold after cancellation of a manual refund.

## Confirmed Issues

### 1. An older worker can pay the whole unused amount again after a manual refund is canceled — MEDIUM

- **Location:** `packages/retention-engine/src/subscription-cancellation.ts:46-50,147-169`, `packages/retention-engine/src/retention-engine.ts:308-325`
- **Attribution:** Introduced by `b2daa3d8`. Its parent tagged every refund at line 148, so the released reader stopped on the first one. `git show 7a10175f:packages/retention-engine/src/subscription-cancellation.ts` shows the same stop at line 107. `git log --oneline --reverse -S'finishes ? cancellationMetadataKey' 7a10175f..HEAD -- packages/retention-engine/src/subscription-cancellation.ts` identifies the change.
- **Real-world trigger:** A creator deletes their account halfway through a split billing period while a manual refund is pending. The worker loses its database transaction after sending the refunds, or gets a 503 on the second payment. The manual refund is canceled and a rollback puts the previous worker in charge of the retry. [Stripe allows cancellation of eligible refunds](https://docs.stripe.com/refunds#cancel-refund) and [multiple refunds up to the amount left on a charge](https://docs.stripe.com/api/refunds/create). This requires several events together and [split automatic invoices](https://docs.stripe.com/invoicing/partial-payments). The local server proves accepted requests, with no evidence of production frequency or live settlement.

**Evidence**

```ts
const finishes = index === planned.length - 1 && uncovered <= 0
// ...
[finishes ? cancellationMetadataKey : partMetadataKey]: cancellationId,
```

The reader at tag `2026.12.26.1` (`b726940a`, Merge pull request #737 from nick-vogel/release-2026.12.26.1) checks only the first payment for the old tag at lines 90-104. It cannot see the completion tag on the second payment.

**Failure mode**

Of a 700-cent invoice paid in 500 and 200, 350 is unused. A manual refund holds 350 on the first payment. The new worker sends 150 and 200. Aborting the database transaction leaves the row pending. Canceling the manual refund frees 350 on the first payment. The tagged worker sends 350 there, deletes the row and reports nothing at 12 hours. The same input on the parent stops at 350 total. On HEAD both older readers reach 700. With a 503 before the second installment they reach 500 instead. HEAD retrying its own work reaches 350 in both cases.

**Recommended fix**

Use the existing rollback check to exclude workers that cannot read split refunds. Add the requirement to the release checklist and deployment instructions now. Mark the first app release that writes them with `removes: true` and verify refusal against that release's actual content before deployment. There is no shipping note for this change yet. A compatible reader must precede split writes if rollback across the boundary is required.

**Remediation brief**

- **Design intent:** A database transaction can undo deletion of the pending row after the external refund has succeeded. Every worker allowed to retry it must count prior installments across the invoice. A payment that was full at write time can have room later.
- **Full surface:** Record the boundary at `docs/release-notes.md:63-69` and `docs/deploy.md:70-92`, and set the flag in the first shipping app note under `packages/releases/notes/`. Check `packages/releases/src/rollback-check.ts:18-44` and `.github/workflows/rollback.yml:65-71` before images move. Both the channel and account handlers at `packages/retention-engine/src/retention-engine.ts:285-295,304-325` consume the writer. A change confined to the new reader cannot protect a rollback to the tag.
- **Must preserve:** Keep the retry key, both refund tags, the original pending-row and alarm checks, and same-version recovery in `packages/retention-engine/src/subscription-cancellation.test.ts:829-933,1017-1033`. On a missing note or failed check, stop deployment before image movement. Continue to allow compatible targets as tested in `packages/releases/test/rollback-check-cli.test.ts:47-66`.
- **Do not touch:** Keep the cached-error and manual balance behavior verified below. Restoring the old tag on every installment would reopen review 3 finding 2.
- **Proof:** `pnpm exec node docs/reviews/stillstats-837/repro/rollback-reopened.mjs` compares both writers and three readers. `pnpm exec vitest run --config docs/reviews/stillstats-837/repro/vitest.transaction.config.ts --root .` exercises the aborted transaction and the released reader. Both fail on HEAD. They deliberately bypass a deployment guard, so with that fix they remain evidence for the boundary. Verify `pnpm --filter @creator-analytics/releases rollback-check --version 2026.12.26.1` exits 1 naming the first shipping release, then check the same command with that release as target succeeds.

## Reviewed and Dismissed

- held: A first or middle payment freed by a canceled refund could not take over the unchanged refund after a cached 500.
- held: The earlier single-payment key replayed its error, and the reopened balance still returned exactly 700 cents in three installments.
- held: The original 503 and outside-payment rollback cases stayed pending. The released worker's alarm reported the outside share once.

## Verdict

0 CRITICAL, 0 HIGH, 1 MEDIUM, 0 LOW. Finding 1 blocks merge.

## Approach decisions

- The rollback is closed by the release, not by the writer. The first app release that ships this sets `removes: true`, so the rollback workflow refuses every worker that cannot read a split refund. The same release already needs the flag for the routes #810 removed, so no rollback is lost that was still possible. This replaces review 3's second and third decisions, which said a rollback stays possible and that an older worker cannot pay twice.
- Both tags stay. They keep a retry by the new worker right, and restoring the old tag on every part would reopen review 3 finding 2.

## Remediation — 2026-12-28

| Finding    | Commit                                                                                             | Proof                                                                                                                                                                                                                                                                                       | Comments added                 | Verify verdict                          |
| ---------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------- |
| 1 (MEDIUM) | `6814bc55` an older worker can pay the whole unused amount again after a manual refund is canceled | `rollback-check --version 2026.12.26.1` on a copy of the notes with a sample next note: exit 1 naming that note with `removes: true`, exit 0 with `false`. With the sample release itself as the target: exit 0. No code path changed, so there is no new test, and one test has a new name | 0, the tag's comment corrected | fixed, to verify again on the real note |

The two probes in `repro/` still show the older worker's double refund, since they bypass the rollback check. The full suite passed on this commit: 8,339 tests, 2 expected failures.

### Known regressions, deferred

None.
