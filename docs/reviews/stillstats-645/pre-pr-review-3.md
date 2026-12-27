# Pre-PR review: stillstats#645 Leave a user one open Checkout, so two tabs never pay twice (re-check of review 1)

**Branch:** `stillstats-645-one-open-checkout` vs `origin/main` (merge-base `c44ee823c38297f092e09b2345884c178c1f5b6c`, `Merge pull request #769 from nick-vogel/stillstats-646-refund-what-is-left`)
**Reviewed at:** HEAD `553c73356a0058ec52f43adc5ef3b939caa3b004` (`stillstats#645 record the fixes of pre-PR reviews 1 and 2`) + 0 files with uncommitted changes, 0 untracked files, 22 files total, +1689 / -51
**Delta under review:** Re-check of [pre-pr-review-1.md](pre-pr-review-1.md) (added at `aae97716399818db6ef556aff2e6c3af77428a5f`, `stillstats#645 pre-PR review 1`). The two matching commit subjects from `aae97716..HEAD` (`8552c0af` and `7ace268c`) agree with the closure table in `pre-pr-review-1.md`.
**Reviewed against:** `docs/reviews/stillstats-645/pre-pr-review-1.md` (Findings 1, 2, and 3, Approach decisions, and Remediation table) and `docs/reviews/stillstats-645/repro/close-checkout-fallback.mjs`
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

The re-check scope is:

- `8552c0afcb10a661ab27836b71f67334ecbea96f` (`stillstats#645 pre-PR review 1 finding 1: report the refused expiry when the read after it fails too`): `apps/api/src/billing.ts` (+7 / -4), `apps/api/src/checkout.test.ts` (+23), `packages/fake-stripe/src/index.ts` (+9)
- `7ace268caaffe8b544c7179406bbb283d4f05285` (`stillstats#645 pre-PR review 1 finding 2: make the late event, expiring page and other user tests go red`): `apps/api/src/checkout.test.ts` (+38 / -18)

## What was verified and how

| Check                                             | Method                                                                                                                                                                                                                                                              | Result                                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Scope and tree state                              | `git log --diff-filter=A` on `pre-pr-review-1.md`, `git log --reverse --grep "pre-PR review 1 finding" aae97716..HEAD`, `git cat-file -t` on all cited SHAs, `git status --porcelain`                                                                               | Clean start; 2 matching fix commits match the closure table in `pre-pr-review-1.md`                                 |
| Typecheck                                         | `pnpm -r typecheck`                                                                                                                                                                                                                                                 | Passed across all 19 workspace projects                                                                             |
| Biome + test-limits lint                          | `pnpm exec biome check apps/api/src/billing.ts apps/api/src/checkout.test.ts packages/fake-stripe/src/index.ts && node lint/test-limits.mjs`                                                                                                                        | Passed, 0 errors and 0 warnings                                                                                     |
| Private terms                                     | `pnpm check:private && pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                | Passed, no findings                                                                                                 |
| Affected suites at HEAD                           | `pnpm exec vitest run apps/api/src/checkout.test.ts packages/fake-stripe/src/fake-stripe.test.ts`                                                                                                                                                                   | Passed: 2 files, 50 tests (41 + 9)                                                                                  |
| Broader billing and Stripe suites at HEAD         | `pnpm exec vitest run` on `stripe-events`, `billing-settings`, `portal`, `add-block`, `remove-block`, `subscription-changes`, `subscription-events`, `subscription-retired-price`, `subscription-revenue`, `upgrade-preview`                                        | Passed: 10 files, 223 tests                                                                                         |
| Finding 1 preserved repro (parent vs fix vs HEAD) | Ran `node docs/reviews/stillstats-645/repro/close-checkout-fallback.mjs` against `8552c0af^:apps/api/src/billing.ts` (loaded from `mktemp -d`), `8552c0af:apps/api/src/billing.ts`, and `HEAD`, plus a 400-then-503 variant on `HEAD`                               | Failed on `8552c0af^` (`AssertionError: 503 !== 500`); exited 0 on `8552c0af`, `HEAD`, and the 400-then-503 variant |
| Finding 1 regression test sensitivity             | Ran `"a Checkout Stripe neither closes nor reads..."` (`apps/api/src/checkout.test.ts:553-574`) on `HEAD` and with `closeCheckout`'s `.catch(() => { throw error })` removed in `mktemp -d`                                                                         | Passed on `HEAD`; failed without `.catch` (`StripeAPIError { statusCode: 503 }` reported instead of `500`)          |
| Finding 2 late-event test sensitivity             | Ran `'the late events of a Checkout recorded that way still land...'` (`apps/api/src/checkout.test.ts:406-432`) on `HEAD` and with `apps/api/src/routes/billing.ts:252` mutated in `mktemp -d` to stamp `tx.now` instead of `new Date(subscription.created * 1000)` | Passed on `HEAD`; failed under mutation (stored status stayed `'active'` instead of `'canceled'`)                   |
| Finding 2 closing tests sensitivity               | Ran `'a Checkout about to expire is closed, not answered again'` (`:594-605`) and `"another user's open Checkout, and a tip's, stay open"` (`:342-359`) on `HEAD` and with `closeCheckout(session.id)` removed in `mktemp -d`                                       | Both passed on `HEAD`; both failed under mutation (`pay(...)` returned `true` instead of `false`)                   |

**Overall:** Both MEDIUM findings from [pre-pr-review-1.md](pre-pr-review-1.md) are closed and verified by execution against both the fixed code and the broken states they guard. Neither fix commit introduces a regression on any existing Checkout, FakeStripe, or billing behaviour. Finding 3 (LOW, Comment hygiene) was explicitly deferred in the closure table and remains non-blocking.

## Prior-review closure

Two of two MEDIUM findings fully fixed, zero partially fixed, zero untouched; one LOW finding explicitly deferred in the closure table.

1. **Finding 1 (MEDIUM, `closeCheckout` fallback error masking and missing fallback-failure test) - Closed (`8552c0af`):** `closeCheckout` (`apps/api/src/billing.ts:552-565`) now catches rejections from `stripe.checkout.sessions.retrieve(sessionId, { expand: ['subscription'] })` and rethrows the original `expire` error. Both call sites in `startCheckout` (`apps/api/src/billing.ts:632` and `:637`) inherit the fix. `FakeStripe.failCheckoutReads` (`packages/fake-stripe/src/index.ts:113-114,572-574,1451-1453`) drives the new test at `apps/api/src/checkout.test.ts:553-574`, which asserts a `500` answer with no `/c/pay/` URL, `statusCode: 500` in `api.reporter.reports`, and webhook recording backstop. The preserved repro `docs/reviews/stillstats-645/repro/close-checkout-fallback.mjs` fails on `8552c0af^` and passes on `8552c0af` and `HEAD`.
2. **Finding 2 (MEDIUM, two weak Checkout tests and non-interference test) - Closed (`7ace268c`):** All three tests in `apps/api/src/checkout.test.ts` were strengthened and verified to fail when the rules they state are broken:
   - `:406-432` now asserts `409` and pre-webhook `active` persistence, stamps `paidAt = ago(60)` and `canceledAt = ago(30)` on injected `clock`, and goes red when `routes/billing.ts:252` stamps `tx.now` instead of `subscription.created`.
   - `:594-605` now asserts both `not.toBe(first)` and `pay(stripe, userId, first, 'sub_first') === false`, going red when closing is removed.
   - `:342-359` now asserts `pay(stripe, userId, earlier, 'sub_earlier') === false` while sparing the other user and tip, going red when closing is removed.
   - `:434-461` (`endedStatuses` guard) was preserved untouched as instructed.
3. **Finding 3 (LOW, Comment hygiene) - Deferred (untouched):** Marked `deferred` in `pre-pr-review-1.md`'s remediation table (`listed in the pull request`). The `now?: () => Date` JSDoc (`apps/api/src/billing.ts:285-288`) and the two redundant test comments (`apps/web/src/app.test.ts:12576-12577`, `packages/fake-stripe/src/fake-stripe.test.ts:59-60`) remain at HEAD as deferred LOW items.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`closeCheckout` normal paths and `FakeStripe.failCheckoutReads` default (`8552c0af`)** - Adding `.catch(() => { throw error })` runs only when `retrieve` itself rejects, leaving successful expiry, paid-session recovery, already-expired recovery, and still-open rethrow unchanged. `checkoutReadFailure` defaults to `null`, leaving normal `retrieve` behaviour intact across all 273 executed billing, Checkout, and fake-Stripe tests.
- **`checkout.test.ts` helper changes (`7ace268c`)** - Adding optional `paidAt = new Date()` to `pay` and optional `clock` to `opened` preserves all existing callers in `apps/api/src/checkout.test.ts` (41/41 tests pass) and touches test code only.

## Minor / nits

None.

## Test quality

Re-check scope (`8552c0af` and `7ace268c`) added 1 fallback-failure test and strengthened 3 tests in `apps/api/src/checkout.test.ts`. All 4 were proved red against the broken behaviours they guard (removing `.catch` in `closeCheckout`, stamping `tx.now` in `routes/billing.ts`, and removing `closeCheckout(session.id)` in `billing.ts`) and pass at HEAD.

## Before opening the PR

- **CI readiness:** `pnpm -r typecheck`, `pnpm exec biome check` on the 3 files touched by review 1's fixes, `node lint/test-limits.mjs`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, and 12 billing/Checkout/Stripe test files (273 tests) all pass.
- **Commit hygiene:** Working tree had 0 uncommitted changes and 0 untracked files before writing this re-check doc.
- **Note:** This re-check covers only the fixes for [pre-pr-review-1.md](pre-pr-review-1.md) (`8552c0af`, `7ace268c`). The fixes for [pre-pr-review-2.md](pre-pr-review-2.md) (`ccd15b83`..`4db4e5b2`) are outside this `--recheck` scope.

## Verdict

**Ready (no blockers from this re-check of review 1).** Zero CRITICAL, HIGH, MEDIUM, or LOW findings confirmed in the re-check scope. Both MEDIUM findings from `pre-pr-review-1.md` are closed with executed red-to-green proof, and neither fix introduced a regression.
