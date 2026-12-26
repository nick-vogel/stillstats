# Pre-PR review: stillstats#712 Show no percentage on Year report revenue after a year below zero (adversarial, re-check of review 2)

**Branch:** `stillstats-712-revenue-below-zero` vs `origin/main` (merge-base `9d363025`, "Merge pull request #711 from nick-vogel/stillstats-661-table-and-labels")
**Reviewed at:** HEAD `ea6d5397` ("stillstats#712 pre-PR review 3") + 0 files with uncommitted changes, 0 untracked files, 11 files total, +625 / −12
**Delta under review:** a re-check of `pre-pr-review-2.md`. Its fix is one commit, `f1786deb` ("stillstats#712 pre-PR review 1 finding 1 and review 2 finding 1: A number line's column asked for less width than its numbers need"), in `apps/web/src/year-image-rows.ts` and `apps/web/src/year-image-layout.test.ts`. The usual search, `pre-PR review 2 finding`, returns nothing, because that subject names two reviews at once. The search `review 2 finding` returns it, and `d1929ab2` ("stillstats#712 Record the fix of pre-PR review 1 finding 1 and review 2 finding 1"), which only records the fix in the docs. The closure table names `f1786deb` alone, and that is right.
**Reviewed against:** `pre-pr-review-2.md`, stillstats#712, `CONTEXT.md` (**Year image**), `.claude/rules/`
**Date:** 2026-12-26
**Reviewer:** Claude Opus 5.6 (effort level not shown to the session), adversarial pass, one reader, no subagents

## What was verified and how

"Base" is `6dee798d`, the merge-base of review 2. "Parent" is `f1786deb^`. Both were unpacked in a temporary folder and run beside HEAD.

The random set is 96,000 pictures: 48,000 invented reports in both sizes, 11 pairs of currency and locale (IDR, VND, UZS, COP, USD, EUR, INR, JPY, KRW), two to five years, 40% of years with revenue below zero, one to three metrics in any order. 73,506 of them have a number line. It is weighted toward the finding's trigger, so its counts are sizes on that set, not rates among creators. It was laid out twice: with the layout test's measured ruler, and in headless Google Chrome with the app's own three fonts and the canvas text widths that `year-image-draw.ts` uses.

| Check                                       | Method                                                                                                              | Result                                                                                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Finding 1's repro                           | `pnpm exec vitest run --config docs/reviews/stillstats-712/repro/vitest.config.ts --root .`                         | 4 of 4 pass                                                                                                                                                  |
| The fix's regression tests                  | HEAD's `year-image-layout.test.ts` on the parent's code and on HEAD's                                               | Parent: 3 of 124 red, the restored rule for a Story and both new cases, each on an assertion. HEAD: green                                                    |
| The loosened test is restored               | `git diff 6dee798d HEAD -- apps/web/src/year-image-layout.test.ts`                                                  | Only the two new cases are added                                                                                                                             |
| Tests that touch the changed files          | The `year-image*`, `year-report*` and `card-change*` tests at HEAD                                                  | 650 pass                                                                                                                                                     |
| The finding's failure, in Chrome            | The random set, base vs HEAD: pictures that lose a line's number they had at base                                   | Parent: 281. HEAD: 0                                                                                                                                         |
| Numbers missing from a number line, Chrome  | The random set                                                                                                      | Base 3,090, parent 3,371, HEAD 1,060. In all 1,060 a column is narrower than it asks for at the smallest size                                                |
| The finding's failure, with the test ruler  | The random set                                                                                                      | Parent: 251. HEAD: 8, all from a rounding error that Chrome's widths did not produce. See Reviewed and Dismissed                                             |
| A regression in numbers, totals and changes | The random set, parent vs HEAD, both rulers                                                                         | No number on a line or circle, no total and no change is lost. In 5 pictures bars lose their numbers so that a line gets its own: see Reviewed and Dismissed |
| Pictures with no number line                | The random set, parent vs HEAD, both rulers                                                                         | All 22,494 identical                                                                                                                                         |
| Direct callers                              | `git grep rowsWidthOf`                                                                                              | One, `apps/web/src/year-image-block.ts:228`, covered by the runs above                                                                                       |
| Types, lint, private terms                  | `pnpm --filter ./apps/web typecheck`, `biome lint` on the two files, `pnpm check:private --range origin/main..HEAD` | Pass                                                                                                                                                         |
| Not run                                     | The full suite, `pnpm test:tooling`, `pnpm test:evals`, `pnpm test:browser`                                         | A re-check runs the tests that touch the changed files                                                                                                       |
| Not run                                     | Safari and Firefox, and a look at a finished picture                                                                | The Chrome run measured and placed the texts. It drew no file                                                                                                |

**Overall:** The fix closes finding 1 and breaks nothing that worked. In Chrome, no picture of the 96,000 loses a number line's number that it had before the branch.

## Prior-review closure

| Finding of `pre-pr-review-2.md`                                                                      | Verdict                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 (MEDIUM): Some share images in long currencies lose the earlier years' numbers on the revenue line | **Closed.** The column asks for the larger of the 52 units and the 40% share, which is what `lineRowsOf` checks. What is left are pictures whose columns ask for more than there is, as the finding expected |

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: the fix's own new formula rounds a hair short, so a column gets what it asked for and still drops its numbers. With the layout test's ruler this happens in 8 of the 96,000 pictures that were complete at base, 7 of them under the 40% share, such as a Story of engaged views, revenue and average view duration with -IDR 120,000,000 (`room` is -1.4e-14). In Chrome the same case draws its number, and none of the 96,000 fails this way. It is the same check as issue 1 (LOW) of `pre-pr-review-3.md`, whose diff also cures these 8. That issue saw it only under the 52 units, and on the test ruler only, so weigh it as a guard and not as a fault seen in Chrome.
- held: in 5 of the 96,000 pictures, in rupiah and dong and all in the chat size, the bars beside the line lose their numbers where the parent drew them. With the test ruler, where each of the 5 was read, the parent left out the line's numbers, and HEAD draws them all. `CONTEXT.md`, **Year image**, asks for a number on every earlier year and excepts bars alone, so this is the stated order. The remediation note of review 2 says no picture lost a number, which holds for their smaller set and not for this one.
- held: a change breaks before its percent in 459 more pictures, and stands whole in 96 more, in Chrome. No change is lost. stillstats#688 accepts the break.
- cleared: a circle's ask: `apps/web/src/year-image-rows.ts:102-107`, the same sum as before, written another way.
- cleared: a metric with no known earlier figure: `apps/web/src/year-image-rows.ts:108`, it still asks for its word alone.

## Verdict

No proven break. Finding 1 is closed with no regression, and this pass adds no blocker and no follow-up.
