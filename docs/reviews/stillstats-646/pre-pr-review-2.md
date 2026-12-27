# Pre-PR review: stillstats#646 Refund what is left on account deletion (adversarial)

**Branch:** `stillstats-646-refund-what-is-left` vs `origin/main` (merge-base `d96407a03bc1aa9da911d0b427c2214a9b8ca48e`, Merge pull request #768 from nick-vogel/stillstats-671-payment-alerts)
**Reviewed at:** HEAD `994d5cf3b20a441733dfd9d4731c8a49ce83a19c` (stillstats#646 pre-PR review 1), clean start, 6 files total, +394 / −52
**Reviewed against:** stillstats#646, stillstats#671, ADR 0022, ADR 0024, the repository rules and Stripe's API v1 documentation
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The diff covers `README.md` (+1/−1), `packages/fake-stripe/src/index.ts` (+105/−45), its `fake-stripe.test.ts` (+40), `packages/retention-engine/src/subscription-cancellation.ts` (+21/−6), its test (+109) and the prior review record (+118, excluded from the attack).

## What was verified and how

| Check                                                                 | Method                                                                                                                                   | Result                                                                    |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Checkout                                                              | Checked origin, AGENTS.md, merge base, HEAD and porcelain status                                                                         | Stillstats, clean                                                         |
| Project suite                                                         | `pnpm test` on Node 24.16.0, below the declared minimum                                                                                  | 335 files passed, 8,750 tests passed and 2 expected failures              |
| Affected suites                                                       | `pnpm test packages/retention-engine/src/subscription-cancellation.test.ts packages/fake-stripe/src/fake-stripe.test.ts` on Node 24.22.1 | 28 passed                                                                 |
| A. More than one page                                                 | 101 successful three-cent refund requests through the fake, with Stripe's page boundary applied to reads                                 | Broke, finding 1                                                          |
| B. Manual refund smaller than the available margin after a cached 500 | Replayed the eleven hourly attempts with a $1 manual refund                                                                              | Broke the documented guarantee, finding 2                                 |
| C. Ticket regression                                                  | Loaded the base canceller via a temporary Vitest config for the new Postgres account deletion test, then ran HEAD                        | Held, base asked for 467 with 200 left, HEAD paid 200 and cleared the row |
| D. One cent remaining                                                 | Combined pending, requires_action, succeeded, failed and canceled amounts alongside a second payment                                     | Held, one cent on the intended payment                                    |
| E. Two workers                                                        | Concurrent calls for the same cancellation with 500 of 700 already refunded                                                              | Held, one accepted 200-cent refund                                        |
| F. Lost replay cache                                                  | Seeded matching cancellation metadata without a cached response                                                                          | Held, no further refund                                                   |
| G. Form comparison                                                    | Reordered equal fields, then changed an accented metadata value on the same key                                                          | Held, same refund ID on replay, 400 on change                             |
| H. Repeated outage                                                    | Failed two capped attempts with 503, then restored service                                                                               | Held, both errors surfaced, one 50-cent refund                            |
| I. Exactly one full page                                              | 100 prior refunds of three cents each on a 700-cent payment                                                                              | Held, 400 cents refunded                                                  |
| J. No balance                                                         | Ran the fully refunded invoice case in the canceller suite                                                                               | Held, canceled once without a refund POST                                 |
| K. Manual refund changes the requested amount                         | Ran the cached 500 test with a 500-cent manual refund and a further retry                                                                | Held, one 200-cent payment                                                |
| L. Other consumers of the shared body reader                          | Ran the SDK suite covering Checkout, Portal, schedules, previews, updates and invoice voids, including refusal and replay                | Held, all eight tests passed                                              |

**Overall:** The ordinary partial refund now finishes on its first attempt. A second page of refunds still defeats the cap. The retry instructions also promise recovery in a case where the request key stays the same. The runs used local Stripe responses and no live payments.

## Confirmed Issues

### 1. A second page of refunds leaves the cancellation asking for too much — MEDIUM

- **Location:** `packages/retention-engine/src/subscription-cancellation.ts:100-113`, `packages/fake-stripe/src/index.ts:1064-1072`
- **Attribution:** Pre-existing, exposed. `git show origin/main:packages/retention-engine/src/subscription-cancellation.ts` at lines 100-105 reads one page for duplicate detection and requests the full unused amount. The same run on the base asked for 467 cents. `git log -S'invoice.amount_paid - refunded'` on this file identifies `3904486a` (stillstats#646 Cap account deletion refunds at what is left unrefunded) as the change that now also uses that single page for the balance.
- **Real-world trigger:** A creator deletes their account after an operator or integration issued more than 100 partial refunds on one payment. [Stripe allows repeated partial refunds](https://docs.stripe.com/api/refunds/create) and [lists up to 100 per page](https://docs.stripe.com/api/refunds/list). This is a rare boundary. The run establishes the failure under that contract, with no evidence of its frequency in production.

**Evidence**

```ts
const refunds = await stripe.refunds.list({ payment_intent: paymentIntent, limit: 100 })
const refunded = refunds.data
  .filter((refund) => refund.status !== 'failed' && refund.status !== 'canceled')
  .reduce((sum, refund) => sum + refund.amount, 0)
const amount = Math.min(unused, invoice.amount_paid - refunded)
```

**Failure mode**

Of 700 cents, 303 were already refunded and 467 were unused. The worker counted 300, asked for 400 and got `Refund amount 400 is greater than unrefunded 397`. The cancellation throws before the pending row can be deleted. The fake normally returns every record with `has_more: false`. The repro paginates that response and leaves validation and writes to the existing fake.

**Recommended fix**

Use [Stripe's async iterator](https://docs.stripe.com/api/pagination/auto?lang=node) directly on the filtered list call. Check each refund for the cancellation ID before counting its amount. Return on a match. Otherwise finish the iteration before calculating the cap. Teach the fake's refund list to return newest first with the requested limit, cursor and continuation flag.

**Remediation brief**

- **Design intent:** An account deletion ends the Subscription once. Return the smaller of the unused share and the remaining money on the period payment. A retry must also recognize a refund recorded on an older page after the replay cache expires.
- **Full surface:** Change the list scan at `packages/retention-engine/src/subscription-cancellation.ts:98-113` and fake list at `packages/fake-stripe/src/index.ts:1064-1072`. Update the seed-order expectation at `packages/fake-stripe/src/fake-stripe.test.ts:124-130` for newest first. Add coverage beside `packages/retention-engine/src/subscription-cancellation.test.ts:184,423,525` for a second page, including a matching ID there. Both pending-row consumers at `packages/retention-engine/src/retention-engine.ts:289-294,311-312` rely on the same return or throw contract.
- **Must preserve:** Keep the payment filter, status exclusions, rounding, zero-balance exit, cancellation and channel metadata, and amount-based key. If reading another page fails, propagate the error without sending a refund. Verify the pending row survives for the retry and alarm as in `subscription-cancellation.test.ts:254-324`. Retain the fake's independent check over all refunds at `index.ts:1002-1017`.
- **Do not touch:** Keep the single-page arithmetic from I and the replay behavior from F and K. Leave invoice selection and the job schedule alone.
- **Proof:** `node docs/reviews/stillstats-646/repro/pages.mjs` fails on HEAD. It must complete with exactly one additional refund of 397 cents.

### 2. The retry instructions promise recovery even when the refund amount stays the same — MEDIUM

- **Location:** `README.md:93`, `packages/retention-engine/src/subscription-cancellation.ts:114-118`
- **Attribution:** Introduced documentation claim. The base README at line 93 described duplicate detection only. `git log -S'if a manual refund lowered' -- README.md` identifies `3904486a` (stillstats#646 Cap account deletion refunds at what is left unrefunded). The base and HEAD both replayed the failure in this case.
- **Real-world trigger:** Stripe caches a refund error after execution begins. Support issues a smaller partial refund while the job is pending and expects the next run to recover. The balance falls but still covers the unused share. The payment remains pending through the retry window.

**Evidence**

```ts
const amount = Math.min(unused, invoice.amount_paid - refunded)
```

The key at line 128 includes this amount. The README says “a retry still goes through if a manual refund lowered what is left in between.”

**Failure mode**

A $1 refund lowered the balance from $7 to $6. The unused share stayed $4.67. The first attempt and all eleven retries used one key. Every retry returned the cached 500 after the fake's failure switch was cleared. The worker issued no refund. [Stripe describes the replay and the uncertain outcome of a 500](https://docs.stripe.com/error-low-level#server-errors).

**Recommended fix**

Narrow both explanations to the change in the amount requested. Explain that an unchanged amount can replay a cached failure until the alarm, and that an operator should reconcile the original request before attempting another payment.

**Remediation brief**

- **Design intent:** A changed amount needs a different key to avoid conflicting parameters. An unchanged amount needs stable replay protection. The worker keeps the pending row when a refund throws so the alarm can surface an unresolved payment.
- **Full surface:** Correct `README.md:93` and the matching comment at `packages/retention-engine/src/subscription-cancellation.ts:114-118`. The behavior they describe is at lines 112-128, `packages/database/src/jobs.ts:66-67`, `packages/entitlements/src/entitlements.ts:504-508` and `packages/retention-engine/src/retention-engine.ts:308-324`.
- **Must preserve:** Keep the changed-amount recovery at `subscription-cancellation.test.ts:587-609`, the cached response and mismatch checks at `fake-stripe.test.ts:70-95`, and the pending-row alarm. If the outcome is still unknown, keep it visible for reconciliation. A 500 alone cannot establish that no money moved.
- **Do not touch:** Keep the stable key and metadata protections in E, F and K. Do not generate a fresh key per attempt.
- **Proof:** `node docs/reviews/stillstats-646/repro/retry.mjs` is a characterization run. It passes with eleven 500 responses, one unique key and zero accepted worker refunds. Check the corrected explanations against that output and K. No prose assertion is needed.

## Reviewed and Dismissed

- held: C. The database-backed test failed on the old amount and cleared the pending row on HEAD.
- held: D. The mixed-status case returned the last cent on the right payment.
- held: E. Two simultaneous calls produced one accepted refund in the fake.
- held: F. Matching metadata stopped another payment without a cached key.
- held: G. Reordered parameters replayed and a changed value was rejected.
- held: H. Both outages surfaced and recovery paid once.
- held: I. All 100 refunds on a full first page counted.
- held: J. A fully refunded payment caused no refund request.
- held: K. A lower requested amount recovered from a cached 500 exactly once.
- held: L. The other SDK consumers kept their request bodies and refusal behavior.

## Verdict

Two MEDIUM merge blockers, zero CRITICAL, HIGH or LOW. Read all refund pages and correct the retry guidance before merge.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                               | Proof                                                                                                                                                                                          | Comments added                                          | Verify verdict |
| ---------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------- |
| 1 (MEDIUM) | `91bf19e4` stillstats#646 pre-PR review 2 finding 1: iterate all refund pages before capping         | red→green: `node docs/reviews/stillstats-646/repro/pages.mjs` + `pnpm vitest run packages/fake-stripe/src/fake-stripe.test.ts packages/retention-engine/src/subscription-cancellation.test.ts` | 0                                                       | fixed          |
| 2 (MEDIUM) | `7f2609d2` stillstats#646 pre-PR review 2 finding 2: narrow retry guidance to changed refund amounts | characterization: `node docs/reviews/stillstats-646/repro/retry.mjs` (eleven 500s, one key, zero accepted worker refunds) + check K                                                            | 0 new (updated existing load-bearing comment per brief) | fixed          |

## Approach decisions

- **Refund pagination:** Scan every page of `stripe.refunds.list({ payment_intent, limit: 100 })` with Stripe's auto-paginating async iterator (`for await`), returning immediately on a `stillstats_cancellation_id` metadata match and summing non-`failed`/non-`canceled` amounts across all pages; mirror Stripe's newest-first ordering (matching `GET /v1/invoices` `.reverse()` in `packages/fake-stripe/src/index.ts`), `limit` (default 10, 1..100), `starting_after`, and `has_more` in `packages/fake-stripe/src/index.ts`.
- **Retry idempotency guidance:** Keep the amount-based key (`refund-${cancellationId}-${amount}`) and narrow both `README.md` and the load-bearing comment in `packages/retention-engine/src/subscription-cancellation.ts` to changes in the requested refund amount, explaining that an unchanged amount reuses the key and can replay a cached Stripe failure until the 12-hour alarm so an operator reconciles the original request before attempting another payment.
