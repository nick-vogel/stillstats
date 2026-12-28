# Pre-PR review: purge-slow-flaky-tests (adversarial)

**Branch:** `t3/purge-slow-flaky-tests` vs `origin/main` (merge-base `128748e1`, Merge pull request #833 from nick-vogel/stillstats-801-web-code-lines)
**Reviewed at:** HEAD `b58b256762967015cb89329a48d16bfdbfea6e9b` (Merge main into the test purge), clean start, 96 files, +1,291 / −1,033
**Delta under review:** Fixes for [pre-pr-review-2.md](pre-pr-review-2.md), added in `4b4f4a9f` (purge-slow-flaky-tests pre-PR review 2). Seven matching commits are listed below. The three from the closure table changed three test files, +43 / −11.
**Reviewed against:** [Branch brief](brief.md), criterion 4, and the prior findings and their proofs
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## Scope

The subject search returned four more commits than the closure table. All four are ancestors of the merge base. I included their tests in the regression run. They belong to other reviews and do not close findings here.

| Commit     | Subject                                                                                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `90e62316` | stillstats#57 pre-PR review 2 finding 2: clear a block removal released at Stripe before it was recorded                                                               |
| `dc97a68b` | stillstats#57 pre-PR review 2 finding 3: ask Stripe when two events of one second disagree on the cancellation                                                         |
| `e9706c58` | stillstats#57 pre-PR review 2 finding 2, its other order: record no block removal whose cut landed first                                                               |
| `6209664e` | stillstats#68 pre-PR review 2 finding 4: a change another tab had ended sent the creator to Send feedback at once, and one comment was too narrow (review 1 finding 4) |
| `a7c3f7a0` | purge-slow-flaky-tests pre-PR review 2 finding 1: the preferences test accepts two switches wired backwards                                                            |
| `85a7a421` | purge-slow-flaky-tests pre-PR review 2 finding 3: a repeat read halfway through a Studio visit goes unnoticed                                                          |
| `2af7e461` | purge-slow-flaky-tests pre-PR review 2 finding 2: the picker tests accept dates from before the channel existed                                                        |

## What was verified and how

| Check                  | Method                                                                                                                      | Result                                                                                                                                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Checkout               | Checked the Stillstats origin, AGENTS.md, commit objects, ancestry and starting status.                                     | Clean checkout. The brief is beside the review.                                                                                                                                                                          |
| Original coverage      | Ran both commands in [the preserved repro instructions](pre-pr-review-2.md#how-to-reproduce-issues-1-to-3) on Node 24.22.1. | With the faults active, the original tests failed 5 of 206 and HEAD failed 5 of 208. All five failures on each side were the expected assertions.                                                                        |
| Before each fix        | Loaded each test file from its fix's parent in a temporary copy of the repro. Ran with and without the three faults.        | All 206 passed both ways. The parent picker test needed its matching model, component and controls because the newer code removed `showAfterPublish` and `dismissedOf`. Mixing revisions failed even without the faults. |
| 1. Independent choices | Swapped Views and Watch time on input.                                                                                      | The first save returned false and true instead of true and false. The repaired test failed before the page size update.                                                                                                  |
| 2. Recent dates        | Dropped the creation day in the picker model. Separately dropped it in the component's call to the model.                   | Both model cases caught the missing bound. The young channel showed 13 Dec 2025 instead of 3 May 2026. Five pending rows gained dates. The component fault passed the parent test and failed the repaired one.           |
| 3. Long visits         | Expired displayed answers after 30 minutes.                                                                                 | Both the 600 ms and 1,400 ms visits passed the five-minute check and caught three reads instead of two after the clock jump.                                                                                             |
| Regression run         | Ran all nine test files touched by the seven commits without faults.                                                        | All 495 tests passed, including the removal races, cancellation conflicts, migration and Settings refusals.                                                                                                              |
| Full suite             | Ran `pnpm test` without faults.                                                                                             | All 363 files passed, with 8,293 passes and two expected failures.                                                                                                                                                       |

**Overall:** The repairs restore all five failures that the old tests caught. The unmodified code passes the restored checks.

## Prior-review closure

Three MEDIUM findings fully fixed, none partially fixed. Finding 4 (LOW) remains open as recorded in review 2. Its quoted comment opener can hide a later colour literal. No fix was claimed or re-checked for it.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: 1. The first save, the page size update and the read back keep the two different choices.
- held: 2. The rendered picker clips the young channel's date. The pending model returns all six expected rows without dates.
- held: 3. Both visits keep the second answer on every row before and after the clock jump.
- held: The existing regression tests for the four commits from main passed on HEAD.

## Verdict

No proven break in the fixes. Zero CRITICAL, HIGH, MEDIUM or LOW findings in this re-check. No merge blocker remains from review 2.
