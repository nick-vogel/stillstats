# Pre-PR review: stillstats#645 One open Checkout per user (adversarial)

**Branch:** `stillstats-645-one-open-checkout` vs `origin/main` (merge-base `c44ee823`, Merge pull request #769 from nick-vogel/stillstats-646-refund-what-is-left)
**Reviewed at:** HEAD `5bceb3267bec442b8dfa9ba1b5c73109b646df04` (stillstats#645 record the fix of pre-PR review 4), clean start. Branch total 25 files, +1,963 / −51.
**Delta under review:** Re-check of [pre-pr-review-4.md](pre-pr-review-4.md). The only matching fix is `7f984e18` (stillstats#645 pre-PR review 4 finding 1: let a start that lost its turn close nothing and answer no URL). Its parent is `5197b11d` (stillstats#645 pre-PR review 4).
**Reviewed against:** stillstats#645, review 4 finding 1 and its closure table, ADRs 0022 and 0024, and the repository rules.
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The fix changes four files, +65 / −34, across `README.md`, `apps/api/src/billing.ts`, `apps/api/src/checkout.test.ts` and `packages/fake-stripe/src/index.ts`.

## What was verified and how

| Check                                      | Method                                                                                                                                                                                                     | Result                                                                                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                                      | Checked origin, AGENTS.md, branch, merged project refs, issue, commit objects, fix diff and the two routes that call the same Checkout handler.                                                            | Clean Stillstats checkout. The commit search and closure table agree.                                                                                                         |
| Project suite                              | `pnpm test` with Node 24.22.1                                                                                                                                                                              | 335 files passed, 8,778 tests passed, 2 expected failures.                                                                                                                    |
| Delayed list at the default wait           | Ran `node docs/reviews/stillstats-645/repro/slow-list.mjs` on HEAD and the same script with the parent's billing module in a temporary directory. The proxy held the annual request's list for 12 seconds. | Held. The parent expired all three pages. HEAD rejected the annual request and left only the latest monthly URL open.                                                         |
| Delayed list and delayed expiry at the API | Ran `pnpm exec vitest run apps/api/src/checkout.test.ts -t 'a Checkout Stripe leaves hanging'` on HEAD. A temporary config loaded the parent's billing source for the same tests with the current fake.    | Held. Both failed on the parent at line 341 with 200 instead of 500. Both passed on HEAD. Each late response omitted the payment URL and only the last page accepted payment. |
| Payment during takeover                    | On both revisions, held the annual list, completed the first monthly Checkout, started another monthly Checkout with a 50 ms wait and released the list after the replacement answered.                    | Held. Both starts reported the same paid Subscription on both revisions. No page stayed open.                                                                                 |
| Queue before timeout                       | On both revisions, held the annual list, queued monthly and released the list before the ten-second wait ended.                                                                                            | Held. Both requests returned a URL in turn and only the last monthly page stayed open.                                                                                        |

**Overall:** The delayed request can no longer expire the replacement page in the reported sequence. A request still waiting in the queue leaves the current one in control. These runs used the local Stripe fake in one API process. They establish no cross-process guarantee.

## Prior-review closure

One fully fixed (finding 1, MEDIUM), zero partially fixed, zero untouched. The fix checks ownership after reading the list and again before returning a URL. If ownership changes while an expiry is pending, the earlier list predates the replacement page, so it cannot contain that page.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: The saved 12-second delay left only the latest monthly page open on HEAD.
- held: A late list or expiry returned no payment URL, and only the latest page accepted payment in both API tests.
- held: A payment during the delay remained visible to both requests, with no payable page left.
- held: A queued request that had yet to take over allowed the earlier request to finish normally.

## Verdict

No proven break. Zero CRITICAL, zero HIGH, zero MEDIUM and zero LOW. No merge blocker remains from review 4.
