# Pre-PR review: stillstats#646 Refund pagination and retry guidance (adversarial)

**Branch:** `stillstats-646-refund-what-is-left` vs `origin/main` (merge-base `d96407a03bc1aa9da911d0b427c2214a9b8ca48e`, Merge pull request #768 from nick-vogel/stillstats-671-payment-alerts)
**Reviewed at:** HEAD `edb31e66b3f96c6b61d32145e20f8c1fb3d17d56` (stillstats#646 pre-PR review 2 remediation record), clean start, 9 files total, +813 / −59
**Delta under review:** Re-check of [pre-pr-review-2.md](pre-pr-review-2.md). The two matching commit subjects agree with the closure table.
**Reviewed against:** stillstats#646, ADRs 0022 and 0024, the two remediation briefs and their preserved repros
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The scope is `91bf19e4` (stillstats#646 pre-PR review 2 finding 1: iterate all refund pages before capping) and `7f2609d2` (stillstats#646 pre-PR review 2 finding 2: narrow retry guidance to changed refund amounts). The five files (+197 / −25) are `README.md` (+1 / −1), `packages/fake-stripe/src/index.ts` (+19 / −2), its `fake-stripe.test.ts` (+19 / −5), `packages/retention-engine/src/subscription-cancellation.ts` (+21 / −17) and its test (+137).

## What was verified and how

| Check                    | Method                                                                                                                                                                                                                           | Result                                                                                                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Checkout                 | Checked origin, AGENTS.md, HEAD, status and the fix history since review 2                                                                                                                                                       | Stillstats, clean start, two fixes                                                                                                                                                   |
| Project suite            | `pnpm test` on Node 24.22.1                                                                                                                                                                                                      | 335 files passed, 8,753 tests passed and 2 expected failures                                                                                                                         |
| Affected suites          | `pnpm test packages/fake-stripe/src/fake-stripe.test.ts packages/retention-engine/src/subscription-cancellation.test.ts`                                                                                                         | 31 passed at HEAD, also with the module cache disabled                                                                                                                               |
| A. Finding 1             | Ran `node docs/reviews/stillstats-646/repro/pages.mjs` against each fix's parent and HEAD                                                                                                                                        | Held. Before the first fix the worker asked for 400 cents with 397 left. Both later runs refunded 397 once.                                                                          |
| B. Pagination regression | Ran the same tests with each parent's sources from `git show` in a temporary folder and `--no-fsModuleCache --no-cache` to prevent reuse across runs. Also paired the old worker with the new fake to enforce the page boundary. | Held. The original fake failed the ordering and outage tests. With the new fake, the old worker failed all three second-page tests. All 31 passed after the first fix and at HEAD.   |
| C. Finding 2             | Ran `node docs/reviews/stillstats-646/repro/retry.mjs` on both parents and HEAD. Compared the output with `README.md:93` and `subscription-cancellation.ts:116-122`.                                                             | Held. After a 100-cent manual refund the request stayed at 467 cents. All eleven retries returned 500 on one key, with no worker refund. Both explanations now cover reconciliation. |
| D. Retry regression      | Ran the changed-amount case in `subscription-cancellation.test.ts:724` on both parents and HEAD                                                                                                                                  | Held. After a 500-cent manual refund, the retry paid 200 cents once. A further run made no second payment.                                                                           |

**Overall:** Both findings are closed. The worker counts [all refund pages](https://docs.stripe.com/api/refunds/list) with [automatic pagination](https://docs.stripe.com/api/pagination/auto?lang=node), and the guidance now distinguishes a lower balance from a lower request amount. The retry runs used local Stripe responses and cover [cached server errors](https://docs.stripe.com/error-low-level#server-errors). They do not establish the outcome of a live payment.

## Prior-review closure

Two of two MEDIUM findings fully fixed, zero partially fixed and zero untouched.

1. The second page contributes to the cap and can stop a duplicate by cancellation ID. A 503 on that page sent no refund request, left the pending row visible to the alarm and allowed one 397-cent refund on retry. The retry cleared the row.
2. The README and code comment now explain when the key changes and when a cached failure can repeat until the 12-hour alarm. The second fix changed no executable code.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: A. All 101 earlier refunds counted toward the cap.
- held: B. Pagination preserved the one-page results, duplicate protection and recovery after a failed read.
- held: C. The unchanged request replayed the cached failure as documented.
- held: D. A lower request amount still allowed one refund on retry.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings. No merge blocker from this re-check.
