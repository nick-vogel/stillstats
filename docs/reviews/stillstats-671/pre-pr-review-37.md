# Pre-PR review: stillstats#671 Late sign-in failures (adversarial)

**Branch:** `stillstats-671-log-values` vs `origin/main` (merge-base `21bd815b126e6c5276568cdcf562598ade215129`, Merge pull request #792 from nick-vogel/stillstats-671-pick-insert-owner)
**Reviewed at:** HEAD `42796ff41126f71d67daf4e4944b9624d482077c` (stillstats#671 record what each finding's fix changed), clean start, 10 files total, +607 / −6
**Delta under review:** Re-check of [pre-pr-review-36.md](pre-pr-review-36.md), finding 1. Only `85047ba0fc05090893efeaaa57a28107480d8f1c` (stillstats#671 pre-PR review 36 finding 1: a late failure in sign-in left the creator on an error body), 3 files, +70 / −8.
**Reviewed against:** stillstats#669 under #671, review 36 and its closure table
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                       | Method                                                                                                                                                           | Result                                                                                                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Checkout and scope          | Checked origin, AGENTS.md, the clean starting tree and the commit subjects since review 36 was added. Read the matching diff.                                    | The closure table and history agree. The fix changed `README.md` (+1/−1), `apps/api/src/app.ts` (+15/−4) and `apps/api/src/refused-values.test.ts` (+54/−3). |
| Parent comparison           | Loaded the parent's `apps/api/src/app.ts` from `git show 85047ba0^:apps/api/src/app.ts` in a temporary test configuration. Ran the same five files against HEAD. | On both Node 24.22.1 and 26.3.0, only the reproduction and the two new tests failed on the parent. All 64 passed on HEAD.                                    |
| Original failure            | `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . callback-session-write`                                               | Held. The parent stopped at the callback with 500 and no message. HEAD reached HTTP 200 on `/app` with a message from the landing reader.                    |
| Both session write failures | Ran the two new cases in `apps/api/src/refused-values.test.ts` with a thrown error and a returned 500.                                                           | Held. Both landed on `/app?error=internal_server_error`. Each produced one callback report, no direct console output and a 401 from `/api/me`.               |
| Existing behavior           | `pnpm exec vitest run apps/api/src/refused-values.test.ts apps/api/src/sign-in.test.ts apps/api/src/auth-logger.test.ts apps/web/src/landing.test.ts`            | Held. All 61 existing cases passed on both revisions, including successful sign-in, upgrade cancellation, failed state lookup, POST failures and sign-out.   |
| Project suite               | `pnpm test` on HEAD                                                                                                                                              | 354 files passed, 8,938 tests passed and 2 expected failures on each runtime.                                                                                |

**Overall:** A creator whose session cannot be saved now returns to the app with a retry message. The failure reaches the reporter once. Fake Google covers the return trip here. Live consent and granted scopes still require signing in on the deployed product.

## Prior-review closure

1 fully fixed, 0 partially fixed, 0 untouched. Review 36 finding 1 (MEDIUM) is closed.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: The preserved session write failure now reaches the app and its landing reader recognizes the error.
- held: Both late failure paths keep the creator signed out and report once without putting exception text in the address.
- held: The existing redirects, session cookies, sign-out and POST error responses passed the same checks before and after the fix.

## Verdict

No proven break. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. No merge blocker from this re-check.
