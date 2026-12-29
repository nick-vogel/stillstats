# Pre-PR review: stillstats#837 Split refunds on account deletion (adversarial)

**Branch:** `stillstats-837-split-payment-refund` vs `origin/main` (merge-base `7a10175f480ee8a8da74284948f2d49d0294f7a9`, Merge pull request #829 from nick-vogel/t3/purge-slow-flaky-tests)
**Reviewed at:** HEAD `bbad34312962a2b9948ef6b77aaaf5a0d0330ade` (stillstats#837 pre-PR review 2), clean tree, 8 files total, +852 / -95
**Reviewed against:** [stillstats#837](https://github.com/nick-vogel/stillstats/issues/837), ADRs 0022 and 0024, `AGENTS.md`, `.claude/rules/`, `README.md:93` and the rollback procedure in `docs/deploy.md:70-92`
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The change covers `README.md` (+1 / -1), `packages/fake-stripe/src/index.ts` (+137 / -45), `packages/retention-engine/src/subscription-cancellation.ts` (+105 / -44) and `packages/retention-engine/src/subscription-cancellation.test.ts` (+275 / -5). The remaining four files are `pre-pr-review-1.md`, `pre-pr-review-2.md`, `repro/across-release.mjs` and `repro/reopened-balance.mjs` under `docs/reviews/stillstats-837/` (+334). Those records are outside the attack surface.

## What was verified and how

| Check                                   | Method                                                                                                                                     | Result                                                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                      | Checked origin, loaded rules, issue, base, commit types and working tree                                                                   | Stillstats, issue 837, clean at start                                                                                                        |
| Project tests                           | `pnpm test`                                                                                                                                | 363 files passed, 8,336 tests passed and 2 expected failures. Node 24.16.0 raised an engine warning. The focused run and probes used 24.22.1 |
| Focused tests                           | Ran the cancellation and fake Stripe test files alongside the rollback test on Node 24.22.1                                                | 44 existing tests passed. Only the new rollback test failed                                                                                  |
| Retry after a cached error              | Let a manual refund release a different payment after a 500 and one cached replay                                                          | Broke, finding 1                                                                                                                             |
| Rollback during a split refund          | Ran the base and last tagged cancellers after a partial success, then checked the recorded-only case in Postgres with the worker and alarm | Broke, finding 2                                                                                                                             |
| Duplicate delivery                      | Started three retries together after a 503 on the first payment                                                                            | Held, two accepted amounts of 300 and 167 cents                                                                                              |
| Repeated cancellation                   | Replayed the finished job concurrently with another cancellation ID and checked channel metadata                                           | Held, two refunds total with the original channel                                                                                            |
| Partial read                            | Failed page two of the second payment's 101 refunds                                                                                        | Held, no writes before recovery                                                                                                              |
| Invoice payment pagination              | Put 100 open or canceled attempts ahead of both paid attempts                                                                              | Held, two list pages and only the paid attempts refunded                                                                                     |
| Prior cancellation on the later payment | Seeded 400 cents tagged on payment two and ran twice                                                                                       | Held, 67 cents on payment one                                                                                                                |
| Outside payment only                    | Repeated a paid invoice with no Stripe collection                                                                                          | Held, both runs raised 467 cents outstanding                                                                                                 |
| Last refundable cent                    | Left one cent on payment two with 1,852 seconds unused out of 30 days                                                                      | Held, one cent once                                                                                                                          |
| Just below rounding                     | Reduced unused time to 1,851 seconds                                                                                                       | Held, no refund                                                                                                                              |

**Overall:** The normal split, per-payment caps and stable retries held. A change in which payment can cover the balance bypassed a cached error. A rollback erased the pending row while the creator was still owed money. Both block merge.

All amounts are synthetic. The tests use the repository's Stripe server and the installed SDK. They demonstrate worker decisions, accepted requests at the fake and real database state. They cannot establish whether Stripe later settles an ambiguous request or whether any live invoice uses partial payments. [Stripe's partial payment documentation](https://docs.stripe.com/invoicing/partial-payments) describes the private preview for automatically charged subscriptions.

## Approach decisions

- A refund's key names the cancellation, the amount and what the cancellation returned before across the invoice. It names no payment, so the same share on another payment meets the same key and Stripe refuses it. This replaces the payment in the key from review 1.
- The rollback break is closed in the writer, not by `removes: true`. A refund that leaves more to return carries `stillstats_partial_cancellation_id`, which no older worker reads, so a rollback stays possible and `docs/deploy.md` needs no new rule. Both tags count as refunds of ours.
- A partial refund takes all the room its payment has, so an older worker that asks for the whole unused part there is refused and cannot pay twice.

## Confirmed Issues

### 1. A retry moves an unresolved refund to another payment under a fresh key — MEDIUM

- **Location:** `packages/retention-engine/src/subscription-cancellation.ts:115-157`, `README.md:93`
- **Attribution:** Introduced. `git show 7a10175f:packages/retention-engine/src/subscription-cancellation.ts` lines 90-93 and 116-135 used one payment and one key per amount. `git log -S'const uncovered = Math.min' 7a10175f..HEAD` identifies `d7beee23` (stillstats#837 Refund a deleted account across every payment of its invoice) as the split writer. The base cannot reassign the same outstanding amount to a second payment.
- **Real-world trigger:** A creator deletes their account halfway through a split period. A pending refund by hand ties up the middle payment. The last refund request returns 500 and the manual refund is canceled before the next retry. [Stripe documents this cancellation path](https://docs.stripe.com/refunds#cancel-refund).

**Evidence**

```ts
if (refundedBefore === 0) open.push({ paymentIntent, left, refundedBefore })
const payment = paymentIntent === firstListed ? '' : `${paymentIntent}-`
{ idempotencyKey: `refund-${cancellationId}-${payment}${amount}${after}` },
```

**Failure mode**

Of 350 cents due on payments of 100, 300 and 300, the worker issued 100, skipped the reserved middle payment and got a cached 500 on the last 250. Clearing the outage still replayed 500. Canceling the manual refund changed only the available payment. The next run sent 250 on the middle payment with a new key and reported success. This bypasses the promised reconciliation step for an unchanged amount. [Stripe treats a 500 as indeterminate](https://docs.stripe.com/error-low-level#server-errors). The run proves a fresh request and completion. The possibility of a second settlement remains unverified, which limits the rating to MEDIUM. Check for two settled refunds covering the same remaining share before rating actual overpayment higher.

**Recommended fix**

Identify a refund installment by the cancellation, cumulative amount already returned for that cancellation across the invoice and requested amount. Keep the compatible first key for the original first payment. Once a payment has succeeded, the cumulative amount distinguishes even equal installments. For the same outstanding installment, a different target must replay the original operation or fail closed on a parameter mismatch under the same key. Protect the initial installment too when the first payment is temporarily unavailable. Do not silently issue a new request on a conflict. [Stripe's idempotency rules](https://docs.stripe.com/api/idempotent_requests) describe the parameter check.

**Remediation brief**

- **Design intent:** An unchanged amount after an ambiguous result must wait for reconciliation before another payment can cover it. Reconstruct progress from all tagged refunds before choosing a target. Preserve the existing distinction between a genuinely smaller request and an unchanged one.
- **Full surface:** `packages/retention-engine/src/subscription-cancellation.ts:91-99,115-157` computes progress and keys for both callers in `packages/retention-engine/src/retention-engine.ts:289-295,308-312`. Add the failing sequence beside `packages/retention-engine/src/subscription-cancellation.test.ts:819-871`. Keep `README.md:93` accurate. The fake already supports the required replay, mismatch and cancellation at `packages/fake-stripe/src/index.ts:1400-1435,1553-1557,1591-1593`.
- **Must preserve:** The single-payment key and smaller retry at test lines 716-802, 503 recovery, equal installments, manual refunds releasing room, failed worker refunds reserved for human payout and both metadata fields. Keep the pending row if the replay or a read fails again, surface the failure to `apps/worker/src/jobs.ts:148-168` and let the 12-hour alarm run. Check both a skipped first payment and a skipped middle one.
- **Do not touch:** The read-before-write behavior verified under partial read below. The fake's cached response is necessary to distinguish a retry from a fresh request.
- **Proof:** `pnpm exec node docs/reviews/stillstats-837/repro/retry-target.mjs` fails on the extra 250-cent refund. After the fix only 100 should be accepted and the job should remain unresolved.

### 2. A rollback closes a partial refund and silences its alarm — MEDIUM

- **Location:** `packages/retention-engine/src/subscription-cancellation.ts:146-169`, `packages/retention-engine/src/retention-engine.ts:308-325`
- **Attribution:** Introduced. The same base read at lines 107 and 125-135 returned on a tagged refund and only ever wrote one refund. `git log -S'if (refund.metadata?.[cancellationMetadataKey]) return' 7a10175f..HEAD` points to `d7beee23` (stillstats#837 Refund a deleted account across every payment of its invoice). The new writer puts that completion signal on a partial refund before the remaining requests can succeed.
- **Real-world trigger:** The first release with split refunds is rolled back between an account deletion and its hourly retry. The earlier worker consumes the pending job. This requires both a split invoice and a rollback during the retry window. The error is reproducible with the actual tagged canceller from `2026.12.26.1` (`b726940a`, Merge pull request #737 from nick-vogel/release-2026.12.26.1) and the merge-base. The test does not claim a production rollback has occurred.

**Evidence**

```ts
[cancellationMetadataKey]: cancellationId,
```

The tagged worker's read at lines 100-104 treats that value as completion.

```ts
if (
  refunds.data.some((refund) => refund.metadata?.[cancellationMetadataKey] === cancellationId)
)
  return
```

**Failure mode**

HEAD refunded 300 of 467 cents and threw because the second payment was unavailable. Both older workers returned success on retry with only 300 refunded, for both a 503 and a payment collected outside Stripe. In the outside-payment run the real system scope held one pending row before retry and zero after. The alarm at 12 hours sent zero reports. The creator loses the remaining 167 cents unless someone finds the discrepancy separately.

**Recommended fix**

Prevent a worker that interprets one tagged refund as completion from consuming partially paid jobs. The existing release mechanism is the narrowest guard. Record this incompatibility in the release checklist now and require `removes: true` on the first app release that writes split refunds. Verify the actual release check refuses an older target before deploy. If rollback must remain available, ship a compatible reader before enabling split writes and ensure every allowed rollback target understands them. A change to the new reader alone cannot change a released binary.

**Remediation brief**

- **Design intent:** The pending row is the alarm's record of unpaid work. A refund on one payment proves only that part was returned. The rollback rule in `docs/release-notes.md:63-69` covers state earlier code cannot consume safely.
- **Full surface:** Document the incompatibility in `docs/release-notes.md:63-69` and `docs/deploy.md:70-92`, and check the first shipping app note under `packages/releases/notes/` when cut. `packages/releases/src/rollback-check.ts:19-44` and `.github/workflows/rollback.yml:65-71` already enforce the marker. Both callers at `packages/retention-engine/src/retention-engine.ts:285-295,304-325` delete pending rows after success. The account worker and alarm are wired at `apps/worker/src/jobs.ts:79-95`. The handler source is identical at the tag and HEAD.
- **Must preserve:** The 300-cent partial payment, same-version retry of only the missing amount, existing metadata recognition and the outside-payment alarm in `packages/retention-engine/src/subscription-cancellation.test.ts:819-839,955-968`. A failed compatibility check must stop deployment before image movement. Keep rollback to compatible versions available, covered by `packages/releases/test/rollback-check-cli.test.ts:47-66`.
- **Do not touch:** The single-payment legacy key or the existing policy that a failed worker refund needs human reconciliation. Removing the metadata could make an older worker send money twice.
- **Proof:** `pnpm exec node docs/reviews/stillstats-837/repro/rollback.mjs` demonstrates all four false completions. `pnpm exec vitest run --config docs/reviews/stillstats-837/repro/vitest.rollback.config.ts --root .` verifies the lost row and alarm. A compatible reader must keep the row and report once for the outside share. With a rollout guard the direct probes deliberately bypass it and remain evidence of incompatibility. Verify the guard with `pnpm --filter @creator-analytics/releases rollback-check --version 2026.12.26.1` against the first shipping release content and require an explicit refusal naming the new release. No shipping release note exists on this branch yet.

## Reviewed and Dismissed

- held: Three concurrent retries after the first payment failed with 503 issued 300 and 167 cents once each.
- held: Concurrent replay after completion, including another cancellation ID, sent nothing more and retained the original channel metadata.
- held: Failure reading the later payment's second refund page blocked every write. Recovery returned 300 and 167 cents.
- held: Two pages with 100 unsuccessful attempts before the paid pair produced refunds only on entries 101 and 102.
- held: A prior tagged 400 cents on the later payment left exactly 67 for the earlier payment across two runs.
- held: Two runs with only an outside payment raised the entire 467-cent balance and issued no refund.
- held: At 1,852 seconds left, a fully refunded first payment and one cent available on the second yielded one cent exactly once.
- held: At 1,851 seconds left, the unused share rounded to zero and issued no refund.

## Verdict

0 CRITICAL, 0 HIGH, 2 MEDIUM, 0 LOW. Both findings block merge. Keep the original retry protected when the eligible payment changes and rule out a rollback that loses partial refunds.

## Remediation — 2026-12-28

| Finding    | Commit                                                                             | Proof                                                                                                                                                     | Comments added                         | Verify verdict |
| ---------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | -------------- |
| 1 (MEDIUM) | `0ef9991b` a retry moves an unresolved refund to another payment under a fresh key | red to green: `node docs/reviews/stillstats-837/repro/retry-target.mjs` and two new tests, with the first payment held and with a later one held          | 0, the key's comment rewritten         | fixed          |
| 2 (MEDIUM) | `b2daa3d8` a rollback closes a partial refund and silences its alarm               | red to green: `node docs/reviews/stillstats-837/repro/rollback.mjs`, `rollback-alarm.test.ts` with the released worker, one new test and one stronger one | 3 lines, on why a part has its own tag | fixed          |

A random run of 2,014 cases, on one to four payments with refunds by hand and a failure in between, found no overpayment, no finished job with money still owed that Stripe could refund, and no older worker that finished after a part. The code from before finding 2's fix failed it on that last point, in 96 of the cases of one of its three seeds. The run does not reach finding 1. The script is not kept.

### Known regressions, deferred

None.
