# Pre-PR review: stillstats#837 Split refunds on account deletion (adversarial)

**Branch:** `stillstats-837-split-payment-refund` vs `origin/main` (merge-base `7a10175f480ee8a8da74284948f2d49d0294f7a9`, Merge pull request #829 from nick-vogel/t3/purge-slow-flaky-tests)
**Reviewed at:** HEAD `2cc66f4e9eaa302c0e8fc08f09d5d6bb07aaf062` (stillstats#837 pre-PR review 4 remediation: format the table), clean tree at start, 19 files total, +1557 / -98
**Delta under review:** Recheck of [pre-pr-review-4.md](pre-pr-review-4.md), added in `45e1981f` (stillstats#837 pre-PR review 4, adversarial re-check). The one fix matches its closure table.
**Reviewed against:** [stillstats#837](https://github.com/nick-vogel/stillstats/issues/837), review 4 finding 1 and its release requirements
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The scope is `6814bc55` (stillstats#837 pre-PR review 4 finding 1: an older worker can pay the whole unused amount again after a manual refund is canceled). It changes `README.md` (+1 / -1), `docs/deploy.md` (+1 / -1), `docs/release-notes.md` (+3 / -2), `packages/retention-engine/src/subscription-cancellation.ts` (+3 / -2, comment only) and its test (+1 / -1, name only).

## What was verified and how

| Check                                 | Method                                                                                                                                                                                            | Result                                                                                                                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                    | Checked origin, repository instructions, HEAD and fix history against review 4                                                                                                                    | Stillstats #837, one fix                                                                                                                                                                                    |
| Project tests                         | `pnpm test` on Node 24.22.1                                                                                                                                                                       | 363 files passed, 8,339 tests passed, 2 expected failures                                                                                                                                                   |
| Refund tags and alarm                 | `pnpm exec vitest run --config docs/reviews/stillstats-837/repro/vitest.rollback.config.ts --root .`                                                                                              | 48 passed, including the renamed test and the pending row and alarm for a payment outside Stripe                                                                                                            |
| Retry after canceling a manual refund | `pnpm exec node docs/reviews/stillstats-837/repro/rollback-reopened.mjs` on HEAD and a scratch copy loading the fix parent's writer                                                               | Held for same-version retries. Both returned 350 cents. Forcing the old worker past the check reproduced 700 cents after both refunds and 500 after a 503 on both revisions                                 |
| Aborted transaction                   | `pnpm exec vitest run --config docs/reviews/stillstats-837/repro/vitest.transaction.config.ts --root .`                                                                                           | The probe directly ran the old worker. It again sent 350 extra cents, removed the pending row and raised no alarm                                                                                           |
| Release and rollback checks           | Ran the release tag check with a missing and a sample note. Compared the rollback command on the fix parent and HEAD with a marked sample, and tested the checkout and an unmarked sample on HEAD | Held. A missing release note stopped the tag check. A marked note blocked the older target on both revisions and allowed its own version. The checkout and an unmarked sample both allowed the older target |

**Overall:** The release checklist now explicitly requires `removes: true` for the first app release carrying #837 (`docs/release-notes.md:68`, `docs/deploy.md:92`). The rollback workflow checks this before moving images. Both preserved probes still fail when they bypass that check and run the incompatible worker directly.

## Prior-review closure

Finding 1 is fixed for this branch by the release instructions, with verification due on the actual release. One fixed, none partially fixed or untouched. The fix added no regression test and changed no executable behavior.

For the release check, I copied the app notes and highlights to a temporary content root and added a sample app note for `2026.12.28`. With `removes: true`, the rollback command refused `2026.12.26.1` with exit 1 naming the sample release, and accepted `2026.12.28` with exit 0. With `removes: false`, both targets passed.

Before deploying the first release carrying #837, run `pnpm --filter @creator-analytics/releases rollback-check --version 2026.12.26.1` against its actual release content. Require exit 1 naming that release, then check that targeting the release itself succeeds. The shipping note does not exist yet.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: The refund comparison gave identical results before and after the fix. The two failing probes demonstrate why the older worker must stay excluded.
- held: The marked sample blocked the incompatible rollback without blocking the compatible target. The missing note stopped release preparation.

## Verdict

No proven break in the fix. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. The release check remains a deployment requirement.
