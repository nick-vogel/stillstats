# Pre-PR review: stillstats#712 Show no percentage on Year report revenue after a year below zero

**Branch:** `stillstats-712-revenue-below-zero` vs `origin/main` (merge-base `6dee798d`, "Merge pull request #710 from nick-vogel/stillstats-605-tick-years")
**Reviewed at:** HEAD `d5c727a0` ("stillstats#712 Show no percentage on Year report revenue after a year below zero") + 0 files with uncommitted changes, 0 untracked files, 4 files total, +80 / −12
**Reviewed against:** stillstats#712 (it has no comments), stillstats#688 for the share image, the repository's rules, `CONTEXT.md`, ADR 0013, and the approach decisions in `docs/reviews/stillstats-688/` and `-698/`. Run with `--fresh`; no earlier review of this branch exists.
**Date:** 2026-12-26
**Reviewer:** Claude Opus 5.6, 1 code-review agent + verify pass

## What was verified and how

| Check                                 | Method                                                                                                                                                                                 | Result                                                                                                                                                                                                                                                  |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types and lint                        | `pnpm typecheck`, `pnpm lint`                                                                                                                                                          | Pass. Lint: 101 warnings, 2 infos, no error                                                                                                                                                                                                             |
| Private terms                         | `pnpm check:private --range origin/main..HEAD`                                                                                                                                         | Pass                                                                                                                                                                                                                                                    |
| Full suite                            | `vitest run` in two parallel shards, Postgres included                                                                                                                                 | 8,591 passed, 2 expected fails                                                                                                                                                                                                                          |
| First-load budget                     | `apps/web/test/initial-javascript.test.ts`, in the suite                                                                                                                               | Pass, and the diff does not change the budget                                                                                                                                                                                                           |
| The new rule, and every other metric  | A script compared all twelve cards at the merge-base and at HEAD: 11 amounts for each of two years, 5 currencies, 3 locales, the RPM switch off and on (87,120 cards)                  | The other 11 metrics are identical in all 79,860. Revenue is identical in all 3,180 cards where the rule does not apply, and differs in 3,840 of the 4,080 where it does. The other 240 are a year of zero revenue, which shows a message and no change |
| Channel screen                        | `card-change.ts` and `channel-summary.ts` are not in the diff, and their tests pass                                                                                                    | Unchanged                                                                                                                                                                                                                                               |
| New tests against the merge-base      | The three changed test files run on the old code                                                                                                                                       | 5 red, as they should be. See Test quality                                                                                                                                                                                                              |
| The old layout test on the new code   | The merge-base's `year-image-layout.test.ts` with HEAD's code                                                                                                                          | 1 red: issue 1                                                                                                                                                                                                                                          |
| Share image, before and after         | A script laid out 9,600 pictures at the merge-base, at HEAD and with the fix below: 10 currencies, 2 locales each, 5 amounts, 6 runs of years with one below zero, 8 picks, both sizes | Issue 1                                                                                                                                                                                                                                                 |
| Side effects of the fix               | 9,216 more pictures of three metrics at HEAD and with the fix                                                                                                                          | See issue 1                                                                                                                                                                                                                                             |
| Merge with `origin/main` (`9d363025`) | `git merge-tree`                                                                                                                                                                       | No conflict                                                                                                                                                                                                                                             |
| Not run                               | `pnpm test:tooling`, `pnpm test:evals`, `pnpm test:browser`                                                                                                                            | The diff touches nothing the first two read. The walk does not check how text fits in a picture                                                                                                                                                         |
| Not run                               | A look at a real picture in a browser                                                                                                                                                  | Letter widths here come from the layout test's ruler, so the counts in issue 1 are estimates of what Chrome draws                                                                                                                                       |

**Overall:** The change line is right on every case the ticket names, and nothing else on the page moved. One thing blocks the PR. The shorter change exposes an older width bug in the share image, so some pictures lose their earlier years' numbers. The branch loosened a layout test to accept that. A small fix in one function closes it, and the original test then passes as it was.

## Approach decisions

- **A figure below zero:** revenue's change is now the difference alone, by the rule of net subscribers and RPM (`lineAroundZeroOf`). This overturns the line in `docs/reviews/stillstats-698/pre-pr-review-1.md` that estimated revenue keeps its percent. stillstats#712 decides it. The channel screen keeps its percent.
- **A column asks for the width its texts need** in `rowsWidthOf`, and `columnsOf` shares the room out. Carried from `docs/reviews/stillstats-688/pre-pr-review-6.md`. Issue 1 makes a number line's ask match what `lineRowsOf` then requires.
- **The two recommended diffs for issue 1** (this doc and `pre-pr-review-2.md`) work out the same width. The one in this doc was applied, beside the one that places the numbers, `lineRowsOf`, which did not change.

## Confirmed Issues

### 1. Some share images lose the earlier years' numbers on the revenue line, and the layout test was loosened to accept it — MEDIUM

- **Location:** `apps/web/src/year-image-rows.ts:101-104` (`rowsWidthOf`), and the loosened rule at `apps/web/src/year-image-layout.test.ts:962-975`
- **Attribution:** pre-existing, exposed. The width bug came in with `5d62f8a3` ("stillstats#688 Draw a number line in the image for a metric with a year below zero"), and this branch does not touch that file. The shorter change makes more pictures meet it. The loosened test is introduced here.
- **Real-world trigger:** a creator paid in a currency with long amounts, such as rupiah, dong or Uzbek som, shares a picture of three metrics with revenue, and one of the years was below zero. The repro is a Story with IDR 20,467,840 after a year of -IDR 2,046,784.
- **Why MEDIUM:** no wrong number is shown, and it takes a long currency and a year below zero together. But stillstats#688 says each earlier year carries its own number, and lets only bars go without, where no readable size fits. Here one fits. `docs/reviews/stillstats-688/pre-pr-review-6.md` rated the same kind of loss MEDIUM.

**Evidence**

```ts
  const past =
    chart.kind === 'circles' ? pastCircleOf(Number.POSITIVE_INFINITY) : lineLeast.width + between
  const beside = known.length > 0 ? past + widest(known, size) : 0
```

and in `lineRowsOf`, which then decides whether the numbers fit:

```ts
  const room = width - Math.max(lineLeast.width, width * lineLeast.share) - column
```

**Failure mode:** the two functions disagree on how wide the column must be. `rowsWidthOf` asks for 52 for the line, 10 between, and the number. `lineRowsOf` keeps the larger of 52 and 40% of the column for the line. Once the widest number passes 68 units, about 12 characters at the smallest size, a column given exactly what it asked for is too narrow, and its numbers are all left out. The old change, with its long percent, often made the column wider than it asked for its rows, which hid this.

Pictures with a number missing from a number line, out of 480 for each row, by the layout test's ruler:

| Currency and locale                      | Merge-base | HEAD   | With the fix |
| ---------------------------------------- | ---------- | ------ | ------------ |
| Rupiah, en-US                            | 139        | 148    | 36           |
| Rupiah, id-ID                            | 109        | 109    | 31           |
| Dong, en-US                              | 41         | 41     | 12           |
| Dong, vi-VN                              | 66         | 74     | 20           |
| Colombian peso, en-US                    | 114        | 114    | 35           |
| Colombian peso, es-CO                    | 35         | 41     | 16           |
| Uzbek som, en-US                         | 102        | 152    | 36           |
| Uzbek som, uz-UZ                         | 136        | 179    | 65           |
| Forint, en-US                            | 79         | 79     | 18           |
| Forint, hu-HU                            | 41         | 41     | 15           |
| Won, en-US and ko-KR                     | 5 each     | 5 each | 5 each       |
| Indian rupee, en-IN                      | 2          | 2      | 2            |
| Indian rupee en-US, US dollar, euro, yen | 0          | 0      | 0            |

Over the 9,600 pictures that is 874 at the merge-base, 990 at HEAD and 296 with the fix. The branch adds 116 and removes none. The pictures are invented and evenly spread, so these are not rates among real creators.

The branch's own suite saw this. With HEAD's code, the merge-base's layout test fails on a Story of RPM, revenue and engaged views. The commit message calls its rule "corrected", and the new `ways.push(numbersWithout(['line'], 1))` accepts the missing numbers.

**Recommended fix**

```diff
--- a/apps/web/src/year-image-rows.ts
+++ b/apps/web/src/year-image-rows.ts
   const known = earlier.filter(({ figure }) => figure !== null)
-  const past =
-    chart.kind === 'circles' ? pastCircleOf(Number.POSITIVE_INFINITY) : lineLeast.width + between
-  const beside = known.length > 0 ? past + widest(known, size) : 0
+  const numbers = widest(known, size)
+  const past = between + numbers
+  const asked =
+    chart.kind === 'circles'
+      ? pastCircleOf(Number.POSITIVE_INFINITY) + numbers
+      : Math.max(lineLeast.width + past, past / (1 - lineLeast.share))
+  const beside = known.length > 0 ? asked : 0
   return Math.max(beside, widest(earlier.filter(({ figure }) => figure === null)))
```

Then restore the test to the merge-base's version: `git checkout 6dee798d -- apps/web/src/year-image-layout.test.ts`. This branch changes nothing else in that file.

The fix has a price. In the second set of 9,216 pictures, the 2,304 in US dollars and euros did not move. In the other 6,912, 548 went from missing a number to complete, and none went the other way. 1,134 that were already complete changed their column widths. 30 broke a change onto one more line, which stillstats#688 accepts for a very long currency. The largest total shrank by at most 9%. No text passed the margin.

**Remediation brief**

- **Design intent:** a column asks for the width its earlier years' texts need at a size, and `columnsOf` grants it where the room allows. A number line keeps at least 52 units and at least 40% of its column, so what it asks for has to satisfy both. All the numbers of a line are written or none is.
- **Full surface:** `apps/web/src/year-image-rows.ts:101-104`, the only place that works out a line's ask. Its one caller is `rowsAt` in `columnsOf` (`apps/web/src/year-image-block.ts`), which needs no change. `apps/web/src/year-image-layout.test.ts:962-975` goes back as above. The second paragraph of the commit message of `d5c727a0` describes the loosened test, so the fix's own commit message says the rule is restored and why.
- **Must preserve:** a circle's ask, which the diff leaves as it is. No ask from a line with no known year. The ask for the words of a year with no figure. The all or none rule for lines. `apps/web/src/year-image-layout.test.ts`, `year-image-draw.test.ts`, `year-image-panel.test.ts` and `year-image.test.ts` pin them, and all 201 tests pass with the diff and the restored test.
- **Do not touch:** `lineLeast` and `numberLeast`. A shorter line or a smaller number would also fit, but both sizes are what stays readable. The `['line']` and `['bars', 'line']` ways of the test for `belowZeroInLongCurrency` stay too: some pictures in that currency have no room at any readable size.
- **Proof:** two commands, each red now and green with the fix.
  - `pnpm exec vitest run --config docs/reviews/stillstats-712/repro/vitest.config.ts --root .` fails 2 of 2 at HEAD, and passes at the merge-base and with the fix.
  - After the test is restored, `pnpm exec vitest run apps/web/src/year-image-layout.test.ts` fails 1 of 122 without the source change and passes with it.

### 2. Comment hygiene — LOW (aggregated)

- `apps/web/src/year-report.ts:289` — "given how `figure` writes it" → "given how `textOf` writes it". The helper has no parameter named `figure`. The comment is older than this branch, which gives the helper its third metric.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- The revenue table has no row for two years below zero that read alike, or for a fall below zero from a year of zero: both are the shared helper's rule, and RPM's table in the same file holds them.
- The image test repeats the page's rule: it is the ticket's second acceptance criterion, it is red at the merge-base, and it is the only test of the written change and its `percent` in a picture of revenue.
- A year before of under a cent below zero is spoken as "below zero" while its row reads as zero: RPM has the same rule, and no such year is known.
- `CONTEXT.md` does not name the en dash around zero under **Change**: it does not name the one for an earlier figure of zero either, and RPM and net subscribers were the same before this branch.
- Two years equally far below zero now read "$0.00 (–)" and not "$0.00 (0.0%)": the ticket asks for no percent whenever the year before is below zero.
- RPM's change now spreads the whole of `moneyChangeOf` and then replaces `earlierOf`: `revenueChangeOf` returns only `current`, `earlierOf` and `lineOf`, so the result is the same, and all RPM cards in the comparison are identical.
- `sumLineOf`'s comment in `card-change.ts` on a rise from a negative revenue: still true, for the channel screen.

## Minor / nits

- `apps/web/src/year-report.ts:329-332` and `:479-482` wrap a change the same way, `{ ...change, lineOf: lineAroundZeroOf(change, ...) }`. The helper could return the whole change. The merge-base had two such places as well.

## Test quality

Tests added: 6, five in one table and one for the image. Green against the merge-base: 1, "a year before of zero". It guards the ticket's third acceptance criterion, that this case does not change, and no other test holds it for revenue, so it stays. Tautology shapes found: 0. Removal tests: 0. One existing test was loosened: issue 1.

## Before opening the PR

- **CI readiness:** types, lint and the full suite pass at HEAD. Run them again after the fix.
- **Commit hygiene:** commit the fix with the restored test, then this doc and its `repro/`. `main` has moved by one PR, and the ruleset wants the branch up to date before the merge.
- **Likely reviewer asks:** a look at one share image in rupiah before and after, since no test here draws in a real browser.

## Verdict

**Not ready.** Issue 1 is fixed before the PR opens: the source fix and the restored test, together. Issue 2 can go in the same pass. Nothing else blocks.

## Remediation (2026-12-26)

| Finding    | Commit                                                                                                                                        | Proof                                                                                                                                                                                                                                                                | Comments added                                                       | Verify verdict      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `f1786deb` stillstats#712 pre-PR review 1 finding 1 and review 2 finding 1: A number line's column asked for less width than its numbers need | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-712/repro/vitest.config.ts --root .` (4 of 4 red, then green), and `pnpm exec vitest run apps/web/src/year-image-layout.test.ts` (the restored rule and the two new cases red, then all 124 green) | 0 new. The restored test brings back its one comment from `6dee798d` | proved by execution |
| 2 (LOW)    | not worked                                                                                                                                    | outside this pass by its brief                                                                                                                                                                                                                                       | none                                                                 | open                |

Issue 1 of `pre-pr-review-2.md` is the same defect, closed by the same commit.

**Checks on the fix:** the full suite in two shards (8,593 passed, 2 expected fails), `pnpm test:tooling` (283), `pnpm test:evals` (133), `pnpm typecheck`, `pnpm lint` and `pnpm check:private` pass. `pnpm test:browser` was not run, and nobody looked at a real picture.

**Before and after:** 44,928 invented pictures (6 currencies, 6 runs of years, 2 scales, net subscribers above and below zero, 156 picks of up to three metrics, both sizes), laid out at `b1e3386e` and with the fix, by an approximate ruler near the one in `repro/`. Pictures with a number missing from a number line fell from 1,344 to 416. No picture lost a number or a change it had. The 9,384 with no number line, and all in US dollars and euros, are identical. In all, 3,916 differ in some mark. The 416 left were not looked at one by one; a likely reason, not measured, is that their columns together ask for more than the picture has, as the second review describes.

### Known regressions, deferred

None.

### Rework briefs

None.
