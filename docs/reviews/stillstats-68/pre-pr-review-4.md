# Pre-PR review: stillstats#68 Block refusals after Keep in another tab (adversarial)

**Branch:** `stillstats-68-block-refusals` vs `origin/main` (merge-base `ed45de33`, Merge pull request #823 from nick-vogel/stillstats-800-app-test-lines)  
**Reviewed at:** HEAD `1509db3e77e5dcd0c2646447e477cfc17fa92adf` (stillstats#68 pre-PR review 3), clean at entry, 20 files total, +1,411 / −143  
**Delta under review:** Re-check of `docs/reviews/stillstats-68/pre-pr-review-2.md`. One matching fix, four files, +16 / −29.  
**Reviewed against:** stillstats#68, review 2 and its closure table, AGENTS.md, repository rules, CONTEXT.md and ADRs 0022 and 0024  
**Date:** 2026-12-28  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## Scope

Only `6209664e` (stillstats#68 pre-PR review 2 finding 4: a change another tab had ended sent the creator to Send feedback at once, and one comment was too narrow (review 1 finding 4)) matched the subject search after review 2 was added. It changed `apps/web/src/App.tsx` (comment only), `block-refusals.ts`, `app-screens.test.ts` and `settings.test.ts`.

The closure table also credits two commits whose subjects start their finding references with review 1. I checked all five closures on HEAD and limited the parent comparison to the matching fix.

- Finding 1 uses `a9a52620` (stillstats#68 pre-PR review 1 finding 1, review 2 finding 1: a late read after a refusal undid a newer change on screen).
- Findings 2, 3 and 5 use the matching fix's parent, `4dd71c81` (stillstats#68 pre-PR review 1 finding 3, review 2 findings 2, 3 and 5: the alert of a refusal guessed what the user holds when the fresh read failed).

## What was verified and how

| Check                         | Method                                                                                                                                                                                                                                                                                                         | Result                                                                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope            | Checked origin, loaded instructions, branch, merge-base, status, commit objects and the matching diff                                                                                                                                                                                                          | Stillstats checkout, clean at entry. Later commits changed review files only.                                                                              |
| Preserved cases               | `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/late.config.mts --root .`                                                                                                                                                                                                                      | All six passed on HEAD. Only finding 4 failed on the parent.                                                                                               |
| Affected suites               | Used the project runner without database setup on temporary copies of the web source. Loaded the four files from each revision with `git show`. Ran both changed suites on Node 24.22.1 and repeated the preserved cases on that version, using the temporary source for the parent and the checkout for HEAD. | 189 suite tests passed on each revision. The fix updated the expected message selection. The preserved case supplies the failing assertion on the parent.  |
| Project suite                 | `pnpm test` on HEAD                                                                                                                                                                                                                                                                                            | 361 files passed, 8,458 tests passed and two expected failures. Node 26.3.0 triggered an engine warning. The focused runs used the supported Node version. |
| 1. Delayed read               | Unpick a channel before releasing the earlier snapshot                                                                                                                                                                                                                                                         | Held. The channel stayed Free and could be picked again.                                                                                                   |
| 2. Last paid Block            | Fail the read with a Pro grant at preview and confirmation                                                                                                                                                                                                                                                     | Held. Both alerts avoided saying cancellation ends Pro.                                                                                                    |
| 3. Missing schedule           | Refuse an add and fail the read. Check both operations in the app suite.                                                                                                                                                                                                                                       | Held. No advice to use a missing Keep control.                                                                                                             |
| 4. Another tab completes Keep | Hold the refused preview, complete Keep, release the reply and request another preview                                                                                                                                                                                                                         | Held. The parent asserted an open change at Stripe. HEAD advises reloading and retrying first. The retry returned 200 for three Blocks.                    |
| 5. Unpaid Subscription        | Refuse the add and fail the read. Check both operations with a successful read too.                                                                                                                                                                                                                            | Held. No prompt to subscribe again.                                                                                                                        |
| 6. Existing pending changes   | Compare add and removal with a recorded removal, a schedule only Stripe knows about and an unavailable read                                                                                                                                                                                                    | Held. Keep advice still tracks the visible control. The other cases retain a retry and a route to feedback if the problem persists.                        |

**Overall:** All five original failures are closed. The matching fix changes the advice after a refusal without replaying a write. The checks used the rendered Settings screen with the fake API. They cover neither browser layout nor live payments.

## Prior-review closure

Five fully fixed, zero partial, zero untouched. Rows 1 through 5 above correspond to review 2's findings.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: 1. The delayed response left the newer channel choice intact.
- held: 2. Neither last-Block path assumed there were no grants.
- held: 3. A failed refresh left the screen usable without pointing to Keep.
- held: 4. The alert made support conditional on the problem persisting after a retry.
- held: 5. The unpaid account received no instruction to buy again.
- held: 6. Both operations still distinguish a recorded removal from an unknown or absent one.

## Verdict

No proven break in this re-check. Zero CRITICAL, zero HIGH, zero MEDIUM and zero LOW. Review 3's separate finding about a hidden card decline remains open.
