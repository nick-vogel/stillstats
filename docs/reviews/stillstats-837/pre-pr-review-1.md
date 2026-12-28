# Pre-PR review: stillstats#837 Split refunds on account deletion

**Branch:** `stillstats-837-split-payment-refund` vs `origin/main` (merge-base `128748e11572db32cee8d954019c061e0b199982`, Merge pull request #833 from nick-vogel/stillstats-801-web-code-lines)  
**Reviewed at:** HEAD `c327181fa980f9497af42b0b7d459cebc93fd3ad` (Merge remote-tracking branch 'origin/main' into stillstats-837-split-payment-refund), 0 uncommitted files, 0 untracked files at start, 4 files total, +376 / -95  
**Reviewed against:** [stillstats#837](https://github.com/nick-vogel/stillstats/issues/837), ADRs 0022 and 0024, the refund decisions in [#646 review 2](../stillstats-646/pre-pr-review-2.md) and [#671 review 4](../stillstats-671/pre-pr-review-4.md). Fresh review. No separate brief or plan found.  
**Date:** 2026-12-28  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check                                   | Method                                                                                                                                                                                                                                                                                | Result                                                                                                                                                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and attribution                   | Local merge-base, working diff, status, commit log, `git show` and `git log -S`                                                                                                                                                                                                       | Both changes below first appear in `d7beee23` (stillstats#837 Refund a deleted account across every payment of its invoice). HEAD and the starting tree stayed unchanged through verification.                             |
| Toolchain                               | Node 24.22.1, pnpm 10.13.1, source exports for both packages. `pnpm --filter @creator-analytics/retention-engine --filter @creator-analytics/fake-stripe typecheck`, `pnpm lint`, `git diff --check 128748e1`, `pnpm check:private --range origin/main..HEAD`                         | Passed. Lint reported warnings outside the changes.                                                                                                                                                                        |
| Focused tests                           | Temporary Vitest config with two workers and no database setup. Ran `pnpm test` with that config for `packages/fake-stripe/src/fake-stripe.test.ts` and for `packages/retention-engine/src/subscription-cancellation.test.ts` filtered to the Stripe canceller and worker key groups. | 9 fake tests and 18 canceller/key tests passed, including all six new direct tests.                                                                                                                                        |
| Test audit                              | Same six new direct tests with the base canceller from `git show` substituted via a temporary alias, branch fake retained                                                                                                                                                             | All six red. Two assertion failures and four Stripe refusals. Read all seven additions for removal tests and self-fulfilling assertions.                                                                                   |
| Pagination and prior refunds            | Real worker and SDK against the fake, two runs with 101 canceled attempts before the two paid ones. Separately seeded an earlier tagged refund on the second payment.                                                                                                                 | Two list pages per run, 300 and 167 cents once. With 300 already tagged on the later payment, only 167 went to the first. A failed tagged refund kept the same reservation for manual payout.                              |
| Deployment and recovery                 | Ran the base and branch workers in sequence on one fake. Ran each version twice as controls. Repeated with [the old request](repro/across-release.mjs).                                                                                                                               | Only the mixed run bypassed the cached 500. Finding 1.                                                                                                                                                                     |
| Manual refund canceled between attempts | [Two snapshots](repro/reopened-balance.mjs) with the first worker refund carried forward. The fake has no in-place cancellation of a refund.                                                                                                                                          | Worker completed 150 cents short. Finding 2.                                                                                                                                                                               |
| Integration and live behavior           | Read the worker, queue settings, alarm and failed-refund webhook. Checked Stripe's official documentation (rung 3) on [invoice payments](https://docs.stripe.com/api/invoice-payment/object), [refunds](https://docs.stripe.com/api/refunds/create) and the rules linked below.       | No live Stripe operations. The full suite and 12 database-backed tests, including the new account deletion test, were not run because global setup provisions Postgres. No full base checkout under the reviewer protocol. |

**Overall:** The ordinary split, per-payment caps, unpaid attempts and outside-payment alarm path work in the direct tests. Two retries can break the cancellation contract. Both are MEDIUM and block opening the PR.

## Approach decisions

- Preserve #646's key for the original payment and amount across releases. Use the payment identity to distinguish additional payments and a stable record of prior cancellation refunds to distinguish a genuine additional installment on the same payment. An attempt counter would defeat the cached-error protection.
- Reconcile all payments before writing. Keep the #671 manual payout reservation for failed cancellation refunds. A canceled manual refund carries no such reservation. Keep the existing single-payment duplicate guard.
- The first PaymentIntent the embedded invoice lists keeps the key without a PaymentIntent, since the worker on main picked that one. Every other key names its own.
- A payment refunded before is refunded again only for what a refund by hand on it gave back, after every payment not refunded yet. A refund of ours keeps its amount on its payment whatever its status.
- This holds for an invoice one payment paid as well. The duplicate guard stays: every refund of ours lowers the unused part, and nothing more is sent when no refund by hand gave room back.

## Confirmed Issues

### 1. A deployment bypasses the previous worker's cached refund failure — MEDIUM

- **Location:** `packages/retention-engine/src/subscription-cancellation.ts:123-142`, `README.md:93`
- **Attribution:** Introduced. Base line 134 used `refund-${cancellationId}-${amount}`. The range search for `refund-${cancellationId}-${paymentIntent}` identifies `d7beee23` above.
- **Real-world trigger:** The old worker receives a 500 on an ordinary single-payment refund. The next hourly attempt runs on the new release before Stripe has exposed a refund. No manual change to the payment is necessary.

**Evidence**

```ts
{ idempotencyKey: `refund-${cancellationId}-${paymentIntent}-${amount}` },
```

**Failure mode**

On a $7 invoice with ten of thirty days left, the old worker sent `refund-deletion-233`. The new worker sent `refund-deletion-pi_fake_2-233` for the same payment, amount and cancellation. The fake accepted a new $2.33 refund and the job returned success. Each same-version control replayed the 500 and accepted zero refunds. [Stripe's server-error guidance](https://docs.stripe.com/error-low-level#server-errors) explains why the first result can still have side effects. The repro proves a fresh request before reconciliation. It does not establish that Stripe paid twice.

**Recommended fix**

Keep the previous key for the initial refund against the PaymentIntent the previous worker selected from the embedded invoice. Determine that identity before filtering or subtracting refunds. Only issue a refund when the new paid-status and balance checks pass. Use separate payment-specific keys for other intents, even when amounts match. Selecting the first remaining candidate on each retry would move the old key to another payment.

**Remediation brief**

- **Design intent:** The cancellation row survives a failed job and a release. The next attempt must reuse the key for an unchanged request, including an indeterminate 500. A changed amount still needs a distinct key. The job retries eleven times an hour apart (`packages/database/src/jobs.ts:68`).
- **Full surface:** `packages/retention-engine/src/subscription-cancellation.ts:85-91,120-142,164-178` owns the expanded invoice, allocation and only production refund POST. Update its key explanation and `README.md:93`. Extend `packages/retention-engine/src/subscription-cancellation.test.ts:716-740,757-791` with a prior-version cached failure. The fake already supports this at `packages/fake-stripe/src/index.ts:1399-1434`.
- **Must preserve:** Equal split amounts on distinct payments, exclusion of open and canceled payments, lower amounts after manual refunds, cancellation and legacy channel metadata, and the fake's cached-error and parameter-conflict test at `packages/fake-stripe/src/fake-stripe.test.ts:44-132`. A replayed failure must still propagate before the pending row is removed, leaving the 12-hour alarm intact.
- **Do not touch:** The queue, expiry policy and failed-refund webhook. See the dismissals below. Do not rotate keys on each retry.
- **Proof:** `node docs/reviews/stillstats-837/repro/across-release.mjs` fails with one accepted refund. It must pass with zero accepted and the original 500. Run `pnpm test packages/retention-engine/src/subscription-cancellation.test.ts packages/fake-stripe/src/fake-stripe.test.ts` with the database harness.

### 2. A retry can finish short when a manual refund is canceled — MEDIUM

- **Location:** `packages/retention-engine/src/subscription-cancellation.ts:98-120,142-150`
- **Attribution:** Introduced for split invoices. The base at lines 90-107 returned on the first tagged payment and had no split allocation. The range search for `if (!refundedByUs)` identifies `d7beee23` above. This branch creates the partial first installment and then drops its newly available balance on retry.
- **Real-world trigger:** A manual refund is pending on one payment when an account is deleted. The worker refunds the remaining balance on that payment and encounters an outage on the next. The operator [cancels the manual refund](https://docs.stripe.com/refunds#cancel-refund) before retry. This needs a split invoice and a status change during recovery, a narrow path.

**Evidence**

```ts
if (refund.metadata?.[cancellationMetadataKey]) {
  due -= refund.amount
  refundedByUs = true
}
if (refund.status !== 'failed' && refund.status !== 'canceled') left -= refund.amount
// ...
if (!refundedByUs) open.push({ paymentIntent, left })
```

**Failure mode**

The full $7 was unused. A pending $1.50 manual refund left $1.50 of the first $3 available. The worker sent that $1.50, then received a 503 on the $4 payment. With the manual refund canceled, the next run calculated $1.50 available on the first payment but excluded it because of its earlier worker refund. It sent $4, returned success and did the same accounting on a further run. Only $5.50 went back. Both payments were through Stripe, so `elsewhere` was zero. On success `retention-engine.ts:311-312` deletes the row the alarm checks at line 320.

**Recommended fix**

For a split invoice, retain a previously used payment's newly available balance when an untagged refund has been canceled. Count prior worker amounts once against the target. Use remaining untouched payments first, then cover any shortage from released balances, capped by the per-payment remainder and the still-unpaid share. Distinguish a second installment from the first using the prior tagged amount on that payment in its key. Both installments here are $1.50, so a key based only on payment and amount could replay the first success.

**Remediation brief**

- **Design intent:** A prior worker refund reserves its own amount. A canceled manual refund frees capacity. Only an outstanding share that requires a payment outside Stripe should trigger the outside-payment error. A Stripe read or write error must leave the job pending.
- **Full surface:** `packages/retention-engine/src/subscription-cancellation.ts:98-118,120-154` computes the two balances, allocates and checks the remainder. Cover the transition beside `packages/retention-engine/src/subscription-cancellation.test.ts:757-807`. The existing `addRefund` at `packages/fake-stripe/src/index.ts:1534-1548` can seed the retry state. Update the key description in `README.md:93` alongside finding 1.
- **Must preserve:** All refund pages read before any POST, the single-payment duplicate case at `subscription-cancellation.test.ts:523-551`, the manual cap and status tests at lines 654-714, and the outside share at lines 839-853. A failure during the added installment must still throw. A retry of that same installment keeps its key until a new tagged refund appears. Repeating the completed job must pay nothing more.
- **Do not touch:** Keep a failed tagged refund reserved for manual payout. Do not remove the per-payment balance cap or make every positive shortfall an outside-payment error.
- **Proof:** `node docs/reviews/stillstats-837/repro/reopened-balance.mjs` fails at 550 versus 700. It must return 700 across distinct accepted keys, with no increase on another run. Run the same two suites as finding 1.

## Needs Further Investigation

None required for these two findings. Live incident reconciliation and the availability of split payments on the deployed account were not measured.

## Reviewed and Dismissed

- A failed refund with cancellation metadata stays reserved. The webhook hands the payout to a person at `apps/api/src/routes/stripe-events.ts:212-224`, as recorded in #671 review 4, attack 9. Refunding that amount again automatically would bypass the handoff.
- An unchanged request replaying a cached 500 within one version is deliberate. Both controls confirmed it. The alarm is the backstop.
- Earlier manual refunds limit the available balance on their own payment. Deducting them from the invoice's unused target as well would break the small partial refund case.
- The direct outside-payment test checks that the unpaid 167 cents still cause rejection on retry. The existing worker only removes the row after success. No new alarm or migration is needed.

## Minor / nits

None.

## Test quality

Seven tests added. Six ran against the base module and all six failed. The remaining account deletion test needs Postgres. It checks the accepted amounts, pending row and reports. No removal-only tests, self-computed expectations, mocked units or copy assertions found. The 14-payment test crosses the embedded list boundary. A separate 103-attempt run also crossed the SDK page boundary.

## Before opening the PR

- **CI readiness:** Focused tests, package typechecks and lint passed. Run the database-backed checks and full suite after remediation.
- **Commit hygiene:** Review files only under this ticket. No product edits or commits by the reviewer.
- **Likely reviewer asks:** Show the same cached result across upgrades and a second equal installment on the same payment without a duplicate on replay.

## Verdict

Not ready. Fix findings 1 and 2 before opening the PR. Zero critical, zero high, two medium, zero low.

## Remediation — 2026-12-28

| Finding    | Commit                                                                       | Proof                                                                                                                                                                                          | Comments added                                     | Verify verdict |
| ---------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------- |
| 1 (MEDIUM) | `39d2b621` a deployment bypasses the previous worker's cached refund failure | red to green: `node docs/reviews/stillstats-837/repro/across-release.mjs` and the new test on the canceller                                                                                    | 2 lines, on why one key names no PaymentIntent     | fixed          |
| 2 (MEDIUM) | `995b5ace` a retry can finish short when a manual refund is canceled         | red to green: `node docs/reviews/stillstats-837/repro/reopened-balance.mjs` and three new tests. A fourth new test, on the amount a failed refund of ours keeps, fails when the fix drops that | 5 lines, on Stripe's statuses, the cap and the key | fixed          |

### Known regressions, deferred

None.
