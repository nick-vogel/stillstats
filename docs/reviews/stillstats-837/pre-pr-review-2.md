# Pre-PR review: stillstats#837 Split refunds on account deletion

**Branch:** `stillstats-837-split-payment-refund` vs `origin/main` (merge-base `7a10175f`, Merge pull request #829 from nick-vogel/t3/purge-slow-flaky-tests)

**Reviewed at:** HEAD `49949cc982261438133cfc580ef5bea5c53e274b` (Merge remote-tracking branch 'origin/main' into stillstats-837-split-payment-refund). Clean tree at start, 0 untracked files. The branch changes 7 files, +776 / -95.

**Delta under review:** Recheck of [review 1](pre-pr-review-1.md). The two commits below match its remediation table and together change 4 files, +160 / -18.

- `39d2b621` stillstats#837 pre-PR review 1 finding 1: a deployment bypasses the previous worker's cached refund failure
- `995b5ace` stillstats#837 pre-PR review 1 finding 2: a retry can finish short when a manual refund is canceled

**Reviewed against:** [stillstats#837](https://github.com/nick-vogel/stillstats/issues/837), ADRs 0022 and 0024, review 1's two remediation briefs and saved repros.

**Date:** 2026-12-28

**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check                  | Method                                                                                                                                                                                                                                                          | Result                                                                                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Scope                  | Read both fix diffs and compared the worker, fake and test file with HEAD after the merge. Checked the refund paragraph in the README.                                                                                                                          | All three files and the paragraph still match the second fix.                                                                                                                              |
| Finding 1              | `node docs/reviews/stillstats-837/repro/across-release.mjs` with the worker and fake from each parent in a temporary directory, then at HEAD.                                                                                                                   | Before fix 1 the retry used a new key and one refund went through. After fix 1 and at HEAD both requests used `refund-deletion-233`. The retry returned 500 and zero refunds went through. |
| Finding 2              | `node docs/reviews/stillstats-837/repro/reopened-balance.mjs` on the same three versions.                                                                                                                                                                       | Both parents stopped at 550 cents. HEAD returned 150, 400 and 150 cents with three distinct keys. Another run added nothing.                                                               |
| Regression comparison  | Ran `pnpm test` on `packages/retention-engine/src/subscription-cancellation.test.ts` filtered to the Stripe canceller and worker key groups. A temporary two-worker config selected each parent worker in turn and kept the current fake for its status setter. | 19 passed and 4 failed before fix 1, 20 passed and 3 failed before fix 2, 23 passed at HEAD. All 18 existing cases passed on every version.                                                |
| Fake and manual payout | Ran `packages/fake-stripe/src/fake-stripe.test.ts` with the same focused config. In a temporary copy, removed the reservation for failed worker refunds from the per-payment balance.                                                                           | All 9 fake tests passed. The reservation test caught an extra 100 cents in the modified copy.                                                                                              |
| Contract               | Checked Stripe's [idempotent requests](https://docs.stripe.com/api/idempotent_requests), [invoice payments](https://docs.stripe.com/api/invoice-payment/object) and [refunds](https://docs.stripe.com/refunds) in the official docs (rung 3).                   | The fake exercises cached errors and partial refunds. No live Stripe operations.                                                                                                           |
| Local checks           | Node 24.22.1, pnpm 10.13.1. Ran `pnpm --filter @creator-analytics/retention-engine --filter @creator-analytics/fake-stripe typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD` and `git diff --check` on each fix.                          | Passed. Lint reported warnings. A separate branch-wide whitespace check flagged Markdown line breaks in review 1, lines 3 to 6. Neither fix touched that file.                             |
| Database coverage      | The default test setup provisions Postgres. The review protocol excludes starting infrastructure.                                                                                                                                                               | Skipped the 12 database-backed cancellation cases and the full suite.                                                                                                                      |

**Overall:** Both fixes close their original findings. No previously passing case regressed. This recheck clears both review blockers.

## Prior-review closure

| Finding                                            | Verdict | Evidence                                                                                                                                                                                                             |
| -------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Cached failure across a deployment (MEDIUM)     | Fixed   | The worker selects the legacy key from the embedded invoice before allocating refunds. The previous worker's unchanged request replays its failure. Equal amounts on different payments still succeed.               |
| 2. Canceled manual refund during recovery (MEDIUM) | Fixed   | Both canceled and failed manual refunds release capacity. A failed attempt to use that capacity still rejects. The next attempt pays the missing installment once, with the earlier installment included in its key. |

Two fully fixed, zero partially fixed, zero untouched, zero resolved through documentation alone.

## Approach decisions

- Keep the previous worker's key for the first listed PaymentIntent. Other payments include their identity. A further installment includes the amount already refunded on that payment.
- Count all cancellation refunds before sending any more. Use untouched payments first, then the balance released by manual refunds, capped by the unpaid share and the payment's remainder. Reserve failed worker refunds for manual payout as in #671.

## Confirmed Issues

None.

## Needs Further Investigation

None for the two fixes.

## Reviewed and Dismissed

- A second 150-cent refund on the first payment is intentional. It covers the released balance. The distinct key ends in `-after-150`, and the completed retry sends nothing more.
- The outside-payment case still rejects with 167 cents outstanding on both attempts. Only one 300-cent refund goes through.

## Minor / nits

None in the fix commits.

## Test quality

Five new cases. Four failed against their respective parent workers. The fifth protects an existing manual payout rule and caught the extra payment when that reservation was removed. All five pass at HEAD.

## Before opening the PR

- **CI readiness:** Both package typechecks, lint and 32 focused tests passed. The full suite remains a separate gate.
- **Commit hygiene:** Only this review document was added during the recheck. No product edits or commits.
- **Likely reviewer asks:** The two saved repros demonstrate the unchanged retry key across a release and the distinct keys for equal installments on the same payment.

## Verdict

Ready to open a PR from this recheck. Zero critical, zero high, zero medium, zero low. Neither prior finding needs further work.
