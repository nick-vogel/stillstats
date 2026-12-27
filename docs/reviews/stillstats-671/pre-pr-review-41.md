# Pre-PR review: stillstats#671 sign-in test fixes from review 40 (adversarial)

**Branch:** `stillstats-671-taken-email-tests` vs `origin/main` (merge-base `220741bfee4530381874c1c7ca98c8950a693b93`, Merge pull request #807 from nick-vogel/stillstats-671-log-values)
**Reviewed at:** HEAD `6bef9d7321657d9c5a59630231010e6457b7f0eb` (stillstats#671 format review 40), clean checkout, 5 branch files, +591 / −0
**Delta under review:** Re-check of `docs/reviews/stillstats-671/pre-pr-review-40.md`. The two fixes changed only `apps/api/src/auth-database.test.ts` (+15 / −13).
**Reviewed against:** stillstats#670 under #671, review 40 findings 1 and 2, `tests-can-go-red`, `testing`
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check               | Method                                                                                                                                                                                      | Result                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Checkout and scope  | Checked origin, AGENTS.md and the two matching commit subjects after review 40. Read each diff and compared the closure table.                                                              | Both commits match. The adapter, account-linking tests and saved probes are unchanged.                                   |
| Regression baseline | `pnpm exec vitest run --no-cache apps/api/src/auth-database.test.ts apps/api/src/account-linking.test.ts` in temporary copies of each fix parent and at HEAD, with Postgres on Node 24.22.1 | 7/7 passed on all three runs.                                                                                            |
| Finding 1           | `bash docs/reviews/stillstats-671/repro/taken-email-error-contract.sh repeat` on the first fix’s parent and at HEAD                                                                         | Held. Parent exited 1 with all seven green despite two refusals. HEAD exited 0 with only the malformed address test red. |
| Finding 2           | `bash docs/reviews/stillstats-671/repro/taken-email-error-contract.sh resolve` on the second fix’s parent and at HEAD                                                                       | Held. Parent exited 1 with all seven green despite fulfillment. HEAD exited 0 with only the primary key test red.        |
| Full suite          | `pnpm test` at HEAD on Node 24.22.1                                                                                                                                                         | 357 files passed, 8,961 tests passed and 2 failed as expected.                                                           |

**Overall:** Both tests now catch the failures that slipped through review 40. The unchanged adapter passed both tests, the failed retry and rollback case, and all four account-linking cases on each revision.

## Prior-review closure

Both MEDIUM findings are fully fixed. None are partial or untouched.

1. `c7ad9a7bbc715392a0815a0a0bdad641a26957cb` (stillstats#670 pre-PR review 40 finding 1: malformed address test misses repeated updates) counts attempts through the existing observer. The test still checks rejection, SQLSTATE 22021 and the stored row through the original handle.
2. `30329ff4f383f1fe576d1572c20e6adc8f2070f2` (stillstats#670 pre-PR review 40 finding 2: primary key test accepts resolved errors) checks rejection on the same promise whose error it inspects. The test still checks SQLSTATE 23505, one attempt and the stored row.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Finding 1. Both attempts produced 22021. Only the new count assertion at `apps/api/src/auth-database.test.ts:129` failed, with two attempts instead of one.
- held: Finding 2. The adapter returned the `users_pkey` error. Only the new rejection assertion at `apps/api/src/auth-database.test.ts:187` failed because the promise resolved.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings. Neither fix introduced a regression in the tested paths.
