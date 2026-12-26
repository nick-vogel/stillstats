# Pre-PR review: stillstats#712 Show no percentage on Year report revenue after a year below zero (re-check of review 1)

**Branch:** `stillstats-712-revenue-below-zero` vs `origin/main` (merge-base `9d363025`, "Merge pull request #711 from nick-vogel/stillstats-661-table-and-labels")
**Reviewed at:** HEAD `0756825d` ("Merge remote-tracking branch 'origin/main' into stillstats-712-revenue-below-zero") + 0 files with uncommitted changes, 0 untracked files, 10 files total, +492 / −12
**Delta under review:** a re-check of `pre-pr-review-1.md`. Its fix is one commit, `f1786deb` ("stillstats#712 pre-PR review 1 finding 1 and review 2 finding 1: A number line's column asked for less width than its numbers need"), in `apps/web/src/year-image-rows.ts` and `apps/web/src/year-image-layout.test.ts`. The subject search also returns `d1929ab2` ("stillstats#712 Record the fix of pre-PR review 1 finding 1 and review 2 finding 1"), which only records the fix in the two review docs. The closure table names `f1786deb` alone, and that is right.
**Reviewed against:** `pre-pr-review-1.md`, stillstats#712, `CONTEXT.md` (**Year image**), `.claude/rules/`
**Date:** 2026-12-26
**Reviewer:** Claude Opus 5.6, one reader, no subagents

## What was verified and how

"Parent" is `f1786deb^`, "base" is `6dee798d`, the merge-base of review 1. Both were unpacked in a temporary folder and run beside HEAD.

The comparison laid out 123,552 invented pictures: 11 pairs of currency and locale, 6 runs of years, 3 revenue scales, net subscribers above and below zero, all 156 ordered picks of one to three of 6 metrics, both sizes. It used the layout test's own ruler, which adds up measured letter widths and leaves out kerning. The counts are sizes on that set, not rates among real creators.

| Check                                       | Method                                                                                      | Result                                                                                                                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finding 1's repro                           | `pnpm exec vitest run --config docs/reviews/stillstats-712/repro/vitest.config.ts --root .` | 4 of 4 pass                                                                                                                                                                                              |
| The restored rule and the two new cases     | HEAD's `year-image-layout.test.ts` on the parent's code and on HEAD's                       | Parent: 3 red, the restored rule for a Story and both new cases, each on an assertion. HEAD: all 124 green                                                                                               |
| The layout test is restored                 | `git diff 6dee798d HEAD -- apps/web/src/year-image-layout.test.ts`                          | Only the two new cases are added. The loosened rule is gone                                                                                                                                              |
| Tests that touch the changed files          | The four `year-image*` test files                                                           | 203 pass                                                                                                                                                                                                 |
| The page and the change line                | The `year-report*` and `card-change*` tests                                                 | 447 pass                                                                                                                                                                                                 |
| Numbers and changes lost by the fix         | The comparison, parent vs HEAD                                                              | None: no number on a line, bar or circle, no change and no total that the parent draws is missing at HEAD                                                                                                |
| Numbers gained by the fix                   | The same run                                                                                | Pictures with a number missing from a number line fell from 5,012 to 2,748                                                                                                                               |
| Pictures the fix should not touch           | The same run                                                                                | Every picture with no number line, and every one in US dollars or euros, is identical. 115,470 of the 123,552 are identical                                                                              |
| The price of the fix                        | The same run                                                                                | A change breaks before its percent 424 times where it did not, and stands whole 368 times where it had broken. The largest total shrank by at most 17%, more than the 9% review 1 saw on its smaller set |
| The 2,748 pictures that still miss a number | Each was laid out again with the widths asked for and granted written down                  | 1,232 ask for more than the picture has. In 448 the first column keeps its least share. In 1,068 a rounding error drops them: issue 1                                                                    |
| Types                                       | `pnpm typecheck`                                                                            | Pass                                                                                                                                                                                                     |
| Lint                                        | `biome lint` on the two changed files                                                       | Pass                                                                                                                                                                                                     |
| Private terms                               | `pnpm check:private --range origin/main..HEAD`                                              | Pass                                                                                                                                                                                                     |
| Not run                                     | The full suite, `pnpm test:tooling`, `pnpm test:evals`, `pnpm test:browser`                 | A re-check runs the tests that touch the changed files. The merge of `origin/main` came after the full run that review 1 records                                                                         |
| Not run                                     | A look at a real picture in a browser                                                       | Letter widths here come from the layout test's ruler                                                                                                                                                     |

**Overall:** The fix closes finding 1 and breaks nothing that worked. A number line's column now asks for the width its own check requires, and the layout test is back to its original rule. One older gap with the same visible effect turned up. It is outside this re-check and does not block the PR.

## Prior-review closure

| Finding of `pre-pr-review-1.md`                               | Verdict                                                                                                                                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 (MEDIUM): Some share images lose the earlier years' numbers | **Closed.** The ask and the check now agree on both of a line's least sizes. None of the 2,748 pictures left misses its numbers through the disagreement the finding describes |
| 2 (LOW): Comment hygiene                                      | **Open**, as its table says: not worked. `apps/web/src/year-report.ts:289` still reads "given how `figure` writes it", where the parameter is `textOf`                         |

## Approach decisions

- **A column asks for the width its texts need** in `rowsWidthOf`, and a number line's ask satisfies both of its least sizes, 52 units and 40% of the column. Carried from `pre-pr-review-1.md` and applied in `f1786deb`.

## Confirmed Issues

### 1. A rounding error drops the earlier years' numbers from a number line whose column is exactly as wide as it asked for — LOW [outside re-check]

- **Location:** `apps/web/src/year-image-rows.ts:259` (`lineRowsOf`)
- **Attribution:** pre-existing, untouched. The check came in with `5d62f8a3` ("stillstats#688 Draw a number line in the image for a metric with a year below zero"). All 1,068 pictures miss their numbers on the parent too, and all 1,068 meet the older rule of 52 units, never the 40% rule that `f1786deb` added.
- **Real-world trigger:** a large channel shares three metrics that include both revenue and net subscribers, each with a year below zero. The case below is in euros. LOW because a re-check rates what lies outside it so. The picture omits numbers and shows no wrong one.

**Evidence**

```ts
  const room = width - Math.max(lineLeast.width, width * lineLeast.share) - column
```

```ts
  const whole = room >= 0 && (!beside || days !== null)
```

**Failure mode:** the column asks for 52 + 46.575 = 98.575 units and gets it. The subtraction then leaves -7.1e-15 and not 0, so the numbers count as too long. Every number line in that block loses its numbers, not only the one that missed. `columnsOf` (`apps/web/src/year-image-block.ts:245-252`) adds a hair for this very case, but only on the pass it runs when a column is short, and here none is.

**Recommended fix**

```diff
--- a/apps/web/src/year-image-rows.ts
+++ b/apps/web/src/year-image-rows.ts
-  const whole = room >= 0 && (!beside || days !== null)
+  const whole = room >= -0.001 && (!beside || days !== null)
```

On the same 123,552 pictures this brings the numbers back in all 1,068 and leaves no picture with more missing. 956 pictures that were already complete also change in some mark. Those were not looked at one by one; a likely reason, not measured, is that numbers which fit exactly at a larger size now keep it.

**Remediation brief**

- **Design intent:** `rowsWidthOf` asks for a column's width, `columnsOf` grants it, and `lineRowsOf` places the numbers. A column that got what it asked for always holds its numbers. All the numbers of a block's lines are drawn, or none are.
- **Full surface:** `apps/web/src/year-image-rows.ts:259` alone. Bars and circles already allow one unit, in `numberPlaceOf` in the same file.
- **Must preserve:** the line's least sizes, the all or none rule, and the placing of a year's days, whose `days !== null` test stays. `year-image-layout.test.ts` pins them. With the diff, all its 124 tests and the case below pass.
- **Do not touch:** the hair in `columnsOf`. Adding it on the first pass as well would send more pictures through the pass that shrinks their changes.
- **Proof:** add this test before "go down to their least size before a number line loses them" in `apps/web/src/year-image-layout.test.ts`, then run `pnpm exec vitest run apps/web/src/year-image-layout.test.ts`. It is red at HEAD and at `6dee798d`, and green with the diff.

```ts
  test('stand past a number line whose column is exactly as wide as it asked for', () => {
    const yearOf = (views: number, net: number, estimatedRevenue: number) =>
      totals(1, {
        ...lost(-net),
        engagedViews: views,
        revenue: { currency: 'EUR', estimatedRevenue },
      })
    const years: [YearTotals, ...Year[]] = [
      yearOf(18_461_538, -46_154, 24_000),
      yearOf(16_984_615, 42_462, 19_200),
      yearOf(15_507_692, -38_769, -2400),
    ]
    const metrics: YearReportMetric[] = ['engagedViews', 'estimatedRevenue', 'netSubscribers']
    const image = yearImageOf(answer(running, 2026, years), 'Sample channel', metrics, 'de-DE')
    expect(leftOut(image, 'story')).toEqual([])
  })
```

## Needs Further Investigation

None.

## Reviewed and Dismissed

- 1,232 pictures ask for more width than the picture has: the finding expected a remainder, and no readable size fits there.
- 448 pictures miss their numbers because the first column keeps its least share (`firstLeast`): that share is what makes the first metric the large one, and they missed their numbers before the fix too.
- The largest total shrinks by up to 17% in some pictures: a column beside it asks for more width to hold its numbers, and review 1 names this as the fix's price. The largest case is a Story in rupiah of net subscribers, engaged views and revenue, from 65.9 to 54.5 units.
- A change breaks before its percent in 424 more places: stillstats#688 accepts that for a very long currency, and no change is lost.
- A circle's ask: the fix writes it another way, and it works out the same width.

## Minor / nits

None.

## Test quality

The fix adds one table of two cases and restores one rule. All three are red on the parent, on an assertion, and green at HEAD. Tautology shapes found: 0. Removal tests: 0.

## Before opening the PR

- **CI readiness:** types, the lint of the two changed files and the related tests pass at HEAD. Run the full suite once on the merged HEAD, since the run on record came before the merge of `origin/main`.
- **Commit hygiene:** commit this doc.
- **Likely reviewer asks:** a look at one share image in rupiah, since no test here draws in a real browser.

## Verdict

**Ready to open a PR, with follow-ups.** Finding 1 is closed, with no regression. Nothing blocks. Two LOW items are left for a follow-up: issue 1 above, and the comment in finding 2 of review 1.
