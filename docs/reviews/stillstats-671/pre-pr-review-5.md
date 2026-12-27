# Pre-PR review: stillstats#671 re-check of pre-PR review 3 fixes

**Branch:** `stillstats-671-deleted-account-open-checkout` vs `origin/main` (merge-base `da0b97c96d6fc0d36c9562df6e1cdcb3e115a276`, `Merge pull request #772 from nick-vogel/stillstats-644-report-a-late-paid-subscription`)
**Reviewed at:** HEAD `ca75433b2b8d4546ac8ed0ede24f94173568b521` (`stillstats#671 pre-PR reviews 3 and 4: record what each finding's fix changed`) + 0 files with uncommitted changes, 0 untracked files at start
**Re-checked doc:** `docs/reviews/stillstats-671/pre-pr-review-3.md` (added in `774234d69888527158dca97b1aebcc746475e215`, `stillstats#671 pre-PR review 3`)
**Scope (fix commits):** `e21153486981633a9c9f5579a4b9e2cedc97bf18` (`stillstats#671 pre-PR review 3 finding 1: close or pend each Checkout of a deleted account on its own`), 2 files changed, +73 / -8, matching the remediation closure table of `pre-pr-review-3.md`
**Reviewed against:** `docs/reviews/stillstats-671/pre-pr-review-3.md` (Finding 1 remediation brief and Remediation closure table), commit `e21153486981633a9c9f5579a4b9e2cedc97bf18`, its parent `e2115348^`, and `apps/api/src/billing.ts` / `apps/api/src/app.ts` at HEAD
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                                   | Method                                                                                                                                                                                                                                                                                                                                                                       | Result                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Re-check commit surface                                 | `DOC_AT=$(git log --diff-filter=A --format=%H -1 -- docs/reviews/stillstats-671/pre-pr-review-3.md)` and `git log --reverse --format='%H %s' "$DOC_AT"..HEAD --grep "pre-PR review 3 finding"`                                                                                                                                                                               | Returned 1 commit: `e2115348` (`stillstats#671 pre-PR review 3 finding 1: close or pend each Checkout of a deleted account on its own`), matching the closure table of `pre-pr-review-3.md`. Confirmed `git diff e2115348..HEAD -- apps/api/src/billing.ts` did not alter `endAccount`.                                                |
| Preserved repro for Finding 1                           | `node --test docs/reviews/stillstats-671/repro/end-account-partial-failure.mjs`                                                                                                                                                                                                                                                                                              | Passed (2/2): open-session expiry failure still pends an older paid session, and paid-session `pend` failure still closes an older open session.                                                                                                                                                                                       |
| Regression and adjacent API suites                      | `pnpm exec vitest run apps/api/src/delete-user-checkout.test.ts apps/api/src/checkout.test.ts apps/api/src/delete-user.test.ts`                                                                                                                                                                                                                                              | Passed (3 files, 71 tests: 18 in `delete-user-checkout.test.ts` including the 2 new Finding 1 tests, 44 in `checkout.test.ts`, 9 in `delete-user.test.ts`).                                                                                                                                                                            |
| Parent vs HEAD differential check (`e2115348^` vs HEAD) | Extracted `e2115348^:apps/api/src/billing.ts` into `mktemp -d` and ran 8 scenarios against `startFakeStripe` on both `e2115348^` and HEAD (single open, single paid, `checkoutsOf` list failure, in-flight `startCheckout` race, `checkoutWaitMs` timeout + late failure with `unhandledRejection` tracking, Finding 1 both directions, and a 3-session multi-failure chain) | Zero regressions: normal open, normal paid, list failure (reported once), and in-flight `startCheckout` race matched identically; `timeoutLateFail` stayed bounded with 0 unhandled rejections and now also closes the older open session; both Finding 1 directions and the 3-session chain failed on `e2115348^` and passed on HEAD. |
| Typecheck, Biome, and public-repo guard                 | `pnpm --filter @creator-analytics/api typecheck`, `pnpm exec biome check apps/api/src/billing.ts apps/api/src/delete-user-checkout.test.ts`, `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                  | All passed (0 errors, 0 warnings, 0 private-term findings).                                                                                                                                                                                                                                                                            |
| Fixes for `pre-pr-review-4.md` and full monorepo suites | Not run                                                                                                                                                                                                                                                                                                                                                                      | Outside the `--recheck docs/reviews/stillstats-671/pre-pr-review-3.md` surface.                                                                                                                                                                                                                                                        |

**Overall:** Commit `e2115348` cleanly closes Finding 1 (MEDIUM) from `pre-pr-review-3.md` with zero regressions against `e2115348^`. Both directions of per-session failure in `endAccount` are now isolated, reported through `reportFailure`, and covered by the preserved repro and two new regression tests in `apps/api/src/delete-user-checkout.test.ts`. Every preserved invariant (`inTurn` serialization, `checkoutWaitMs` timeout bound, single report on `checkoutsOf` list failure, untouched `startCheckout` and `app.ts` report string) held on HEAD.

## Prior-review closure

- **Fully fixed (1 of 2):**
  - **Finding 1 (MEDIUM):** `endAccount` aborting remaining Checkout sessions on the first session error. Closed by `e2115348` (`stillstats#671 pre-PR review 3 finding 1: close or pend each Checkout of a deleted account on its own`): `apps/api/src/billing.ts:692-700` wraps each session's close/pend step in `try { ... } catch (error) { reportFailure(error) }`, `apps/api/src/billing.ts:84-86` updates the doc comment to match, and `apps/api/src/delete-user-checkout.test.ts:188-228` adds regression tests for both directions. Proved by `docs/reviews/stillstats-671/repro/end-account-partial-failure.mjs` (2/2 pass) and the `e2115348^` vs HEAD differential run.
- **Partially fixed (0 of 2):** None.
- **Intentionally deferred / untouched (1 of 2):**
  - **Finding 2 (LOW, Comment hygiene):** `packages/database/src/retention.ts:136` unwrapped JSDoc line was left as-is per the closure table ("left as it is, and listed in the pull request"). Not a merge blocker.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Per-session failure isolation in `endAccount` (`apps/api/src/billing.ts:692-700`)** - Verified closed by execution: open-session expire 500 still pends an older paid session, paid-session `pend` rejection still expires an older open session, and a 3-session chain with two failing sessions (expire 500 + `pend` error) reports both errors and still pends the third paid session.
- **List failure (`checkoutsOf`) reporting (`apps/api/src/billing.ts:691,702`)** - Verified identical to `e2115348^`: `checkoutsOf(userId)` remains outside the per-session `try`, so a connection/list error reports once through `.catch(reportFailure)` and does not reject `endAccount`.
- **Serialization with in-flight `startCheckout` and `checkoutWaitMs` timeout bound (`apps/api/src/billing.ts:690,702-703`)** - Verified against `e2115348^`: concurrent `startCheckout` + `endAccount` leaves the created session expired with 0 reports, and a `pend` rejection arriving after `checkoutWaitMs` still reports through `reportFailure` with 0 unhandled rejections while continuing to close the remaining open session.
- **Do-not-touch boundaries (`startCheckout` at `apps/api/src/billing.ts:641-687` and report message at `apps/api/src/app.ts:394`)** - Verified untouched by `e2115348`; all 44 tests in `apps/api/src/checkout.test.ts` and all 9 tests in `apps/api/src/delete-user.test.ts` pass.

## Minor / nits

None.

## Test quality

Tests added by `e2115348`: 2 (in `apps/api/src/delete-user-checkout.test.ts:188-228`) · tautology shapes found: 0 · removal tests: 0.

- `a Checkout that Stripe does not close leaves the paid one pended, and is reported` (`apps/api/src/delete-user-checkout.test.ts:188`): drives full HTTP `DELETE /api/me` against real Postgres and fake Stripe with a newer open Checkout failing expiry (500) and an older paid Checkout, asserting 200, `subscriptionsPended(worker)` equals `['sub_paid']`, and `api.reporter.reports` records the 500.
- `a subscription that cannot be pended leaves the open Checkout closed, and is reported` (`apps/api/src/delete-user-checkout.test.ts:205`): drives `billing.endAccount` with a newer paid Checkout whose `pend` rejects and an older open Checkout, asserting the rejection is reported and `pay(stripe, userId, open, 'sub_late')` returns `false`.
- Both failure modes were confirmed red on `e2115348^` and green on HEAD in the differential harness and `docs/reviews/stillstats-671/repro/end-account-partial-failure.mjs`.

## Before opening the PR

- **CI readiness (re-check scope):** `docs/reviews/stillstats-671/repro/end-account-partial-failure.mjs` (2/2), `apps/api/src/{delete-user-checkout,checkout,delete-user}.test.ts` (3 files, 71 tests), `@creator-analytics/api` typecheck, Biome on both changed files, and `pnpm check:private --range origin/main..HEAD` all pass on HEAD `ca75433b`.
- **Commit hygiene:** Working tree had 0 uncommitted changes and 0 untracked files at start. Commit this review doc as `stillstats#671 pre-PR review 5`.
- **Scope note:** This re-check covers only the fix for `docs/reviews/stillstats-671/pre-pr-review-3.md` (`e2115348`). Any separate re-check of `docs/reviews/stillstats-671/pre-pr-review-4.md` stands on its own.

## Verdict

**Ready to open a PR** with respect to `docs/reviews/stillstats-671/pre-pr-review-3.md`. Finding 1 (MEDIUM) is verified closed with zero regressions, and Finding 2 (LOW, comment wrapping) remains intentionally deferred for the PR description.
