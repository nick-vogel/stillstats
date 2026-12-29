# Pre-PR review: stillstats#688 re-check of review 1's fixes

**Branch:** `stillstats-688-year-report-image` vs `origin/main` (merge-base `e7aa953f`)
**Reviewed at:** HEAD `08a20be0` (stillstats#688 pre-PR review 2 remediation), no uncommitted changes, 30 files total, +5215 / −26. PR #690 is open at this HEAD.
**Re-checked doc:** `docs/reviews/stillstats-688/pre-pr-review-1.md`
**Scope:** the six commits whose subject has "pre-PR review 1 finding":

- `76474930` finding 1: A Chat picture of three metrics cut a metric's name
- `a24a10fe` finding 2: Net subscribers on both sides of zero shrank the totals until none could be read
- `5819f11a` finding 6: Two rules of a picture's totals had no test that could fail
- `25958f29` finding 6: Three rules of the Share image panel had no test that could fail
- `78931a6a` finding 6: The drawing's failure paths had no test
- `d22d449c` finding 6: The browser walk could not see the page scroll sideways or a theme change miss the picture

**The table and the list differ on one commit.** Review 1's closure table closes finding 3 with `2a7d7e02`, whose subject names review 2 finding 2 alone. Its closure of finding 3 is checked here, since the table marks it fixed. The rest of that commit belongs to a re-check of review 2.
**Reviewed against:** review 1 and its closure table, and the repository's rules
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6, one reader, no subagents

Lengths are in the picture's design units, as in review 1. "Invented pictures" are random reports laid out with the measured letter widths of `repro/picture-fit.test.ts`, in 7 locales and 9 currencies, with refused years and part years over-represented. Their counts say a case is reachable, never how often a real channel meets it.

## What was verified and how

| Check                                        | Method                                                                                                                            | Result                                                                                                                                                                                |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repros of findings 1, 2 and 3                | `repro/picture-fit.test.ts` at HEAD                                                                                               | 5 of 5 pass                                                                                                                                                                           |
| Repros of findings 4 and 5                   | `repro/panel-failures.test.ts` at HEAD                                                                                            | 2 of 2 fail, as the table says: both are deferred                                                                                                                                     |
| Year report suites, the new tests included   | `pnpm exec vitest run apps/web/src/year-`                                                                                         | 197 of 197 pass                                                                                                                                                                       |
| Findings 1 to 3, by eye                      | The real `drawYearImage` in headless Chrome with the app's fonts, before the fixes and at HEAD                                    | The faults show before and are gone at HEAD                                                                                                                                           |
| The faults counted                           | 219,424 invented pictures, before the fixes and at HEAD                                                                           | A cut name: 1,066 to 0. A total under 9 units: 140 to 0. No "Unavailable" at all, of the 46,656 with a refused year: 861 to 52 (issue 2). Overlaps and texts past a margin: 0 at both |
| Regressions, fix by fix                      | 199,582 invented pictures through each layout and its parent's                                                                    | No new cut name and no new overlap. One regression, in `a24a10fe` (issue 1). `76474930` alone lost "Unavailable" in 2 pictures                                                        |
| Regressions, all three layout fixes together | 266,124 other invented pictures, before the fixes and at HEAD                                                                     | No new cut name, no new overlap, no text lost                                                                                                                                         |
| Finding 6, the unit-tested rules             | Each rule broken alone in a scratch copy, and the older layouts put back                                                          | Each turns its own new test red                                                                                                                                                       |
| Finding 6, the walk's two rules              | The three stillstats#688 walk steps in scratch copies: untouched, with a theme change ignored, and with a 3,000px box on the page | Untouched passes. Each break fails the panel's step with its own message                                                                                                              |
| Full browser walk                            | An untouched copy of HEAD, while the other checks loaded the machine                                                              | 321 of 322 steps pass. "The Average viewed card lands in its placeholder's place at 375px in dark mode (stillstats#634)" failed                                                       |
| That failed step again                       | The stillstats#634 steps alone, 3 times at HEAD and 3 times with the layout from before the fixes                                 | 6 of 6 pass. No fix touches that page. A likely reason, not measured: the load of the parallel checks                                                                                 |
| Types, lint, private terms                   | `pnpm typecheck`, `pnpm lint`, `node scripts/check-private-terms.mjs --range origin/main..HEAD`                                   | Pass (95 warnings and 2 infos, as before)                                                                                                                                             |
| CI on PR #690 at this HEAD                   | `gh pr checks 690`                                                                                                                | Every check that ran passed                                                                                                                                                           |
| Not run                                      | The full `pnpm test` locally                                                                                                      | CI's four shards ran it at this HEAD                                                                                                                                                  |
| Not run                                      | A real phone, Safari, Discord                                                                                                     | Not available here                                                                                                                                                                    |

Local runs used Node 26.3.0, while the repository pins 24.

**Overall:** The three findings that gated the merge (1, 2 and 6) are closed. The fix of finding 2 moved some totals across the line at zero with nothing gained, and finding 3 is closed for its named case but not for one with net subscribers. Both are LOW.

## Closure of review 1

| Finding                                       | Verdict                                                                            |
| --------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1 (MEDIUM), a cut metric name                 | Closed                                                                             |
| 2 (MEDIUM), totals too small to read          | Closed, with one LOW regression (issue 1)                                          |
| 3 (LOW), a refused year shows a bare year     | Closed for its named case, open for net subscribers with zero mid-column (issue 2) |
| 4 (LOW), a pending share says nothing         | Deferred, still fails                                                              |
| 5 (LOW), a dead button after a failed drawing | Deferred, still fails                                                              |
| 6 (MEDIUM), rules with no test that can fail  | Closed, every row of its table                                                     |

## Approach decisions

- **A total beside zero:** it runs across the column only when that lets it be drawn larger. This sharpens review 1's "below 24 units" rule and does not replace it.
- **An earlier year's words:** `tight` stays the pass before last. Only when it too finds no room are the words drawn that do fit, and the others left out.

## Confirmed Issues

### 1. A total that has room beside zero is drawn across the line at zero, at the same size — LOW

- **Location:** `apps/web/src/year-image-block.ts:283-293`, `:326`, `:350`
- **Attribution:** introduced, a regression of `a24a10fe`. The first test of the repro passes on `76474930` and fails on `a24a10fe` and at HEAD.
- **Real-world trigger:** a three-metric picture with net subscribers that rose this year and fell in an earlier one, beside a long revenue. Seen in 49 of 219,424 invented pictures. LOW because the figure still reads.

**Evidence**

```ts
  if (!bothSides || room / unitWidthOf(ruler, column) >= besideLeast) {
    return { from: zero, toRight, across: false, room }
  }
  return { from: x, toRight: true, across: true, room: width - inset * 1.9 }
```

**Failure mode:** the choice looks at the column alone, but the metrics after the first share one size. With 915 net subscribers after −610, and revenue of $15,392,088.00, revenue holds both totals at about 17 units. "915" had room for that inside its bar. It now starts at the column's left edge, half off its bar, with the bar's edge and the line at zero through its last figure. Drawn in Chrome before and after: the size is the same.

**Recommended fix**

```diff
-function totalSideOf(ruler: Ruler, column: Column, { inset }: BlockSpec) {
+function totalSideOf(ruler: Ruler, column: Column, { inset }: BlockSpec, size = besideLeast) {
```

```diff
-  if (!bothSides || room / unitWidthOf(ruler, column) >= besideLeast) {
+  if (!bothSides || room / unitWidthOf(ruler, column) >= Math.min(size, besideLeast)) {
```

```diff
-    const { toRight, across } = totalSideOf(ruler, column, spec)
+    const { toRight, across } = totalSideOf(ruler, column, spec, size)
```

```diff
-  const { from, toRight } = totalSideOf(ruler, column, spec)
+  const { from, toRight } = totalSideOf(ruler, column, spec, style.size)
```

**Remediation brief**

- **Design intent:** a total stands beside zero, on the wider side. It runs across zero only to be drawn larger than it could be there. `largestTotalsOf` asks how large a total could get, so it keeps the 24 alone. The two later callers know the size, so they ask whether that size fits beside zero.
- **Full surface:** `apps/web/src/year-image-block.ts`: `totalSideOf` and its JSDoc, `clearOf` inside `totalSizesOf` (`:326`), and `totalMarksOf` (`:350`). `largestTotalsOf` (`:298`) stays as it is.
- **Must preserve:** review 1's −12,000 case still runs across, at about 20 units. A total of 24 units or more stays beside zero. One whose years are all below zero ends at the line. `apps/web/src/year-image-layout.test.ts` holds these ("no total is smaller than the small print when net subscribers fall on both sides of zero", "a total of figures all below zero ends at the line at zero, however long it is").
- **Do not touch:** the zero line's own marks.
- **When the fix itself falls short:** a total that goes back beside zero can meet the step-back rule in `clearOf` and shrink the shared size by up to 12%, as it did before `a24a10fe`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts recheck-net-subscribers -t "a total held small"` fails now and passes with the diff.

### 2. Finding 3 is not fully closed: a refused year still shows nothing where net subscribers put zero mid-column — LOW

- **Location:** `apps/web/src/year-image-block.ts:415`
- **Attribution:** introduced in `bc886929`, narrowed by `2a7d7e02`. Review 2's closure section names this case as still open.
- **Real-world trigger:** a Chat picture of three metrics, one of them net subscribers with years on both sides of zero, and an earlier year YouTube refused to read. The original severity stands, since it needs all of these at once. Upgrade to MEDIUM if refused earlier years turn out to be common on staging.

**Evidence**

```ts
        if (texts) return texts
      }
    }
  }
  return []
```

**Failure mode:** with zero near the middle of a narrow column, "Unavailable" fits on neither side of it even at 8 units. `[]` then drops every word of every earlier year, the ones in the columns with room included. The row reads "2024" alone, as in finding 3. Of the 46,656 invented pictures with a refused year, 52 did this at HEAD, and 861 before the fixes.

**Recommended fix:** a last pass that leaves out only the words with no room. It needs no place over the line at zero, which review 2 left to Nick.

```diff
-  return []
+  return rowTextsAt(ruler, columns, content, false, monoStyle(wordsLeast), true, true) ?? []
```

```diff
   style: TextStyle,
   tight: boolean,
+  loose = false,
 ): RowText[] | null {
```

```diff
       const place = totalPlaceOf(column, bar, wide, spec.inset)
+      if (!place && loose) continue
       if (!place) return null
```

```diff
     const place = daysPlaceOf(ruler, rooms, days, spec, tight)
+    if (!place && loose) continue
     if (!place) return null
```

**Remediation brief**

- **Design intent:** earlier totals are all shown or none is, and a year with no bar says why. The last pass draws no totals (`written` is false), so that rule holds. The other two columns say "Unavailable" for the year, and only the net subscribers column stays bare.
- **Full surface:** `apps/web/src/year-image-block.ts`: `rowTextsOf` (`:415`) and its JSDoc, and `rowTextsAt`, its signature and its two `if (!place) return null` lines.
- **Must preserve:** every picture that finds room in the two present passes stays as it is. `apps/web/src/year-image-layout.test.ts` holds the days and the all-or-none rule.
- **Do not touch:** `totalPlaceOf` and `daysPlaceOf`.
- **When the fix itself falls short:** a picture of net subscribers alone has no other column to say it. No invented picture met that.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts recheck-net-subscribers -t "a refused year"` fails now and passes with the diff.

Both diffs were applied together in a scratch copy. The new repros, the 197 Year report tests, and the `picture-fit` and `adversarial-fit` repros pass. In 186,942 invented pictures neither issue showed, and none had a cut name, an overlap or a total under 9 units.

## Needs Further Investigation

None from this pass. Review 1's staging checks stand, and so does its request that Nick look at a picture of finding 2, where a total runs across zero.

## Reviewed and Dismissed

- `76474930` leaves out the patch's label that shrinks: no name was cut at HEAD in 219,424 invented pictures, so nothing reached it.
- `76474930` makes some changes and first totals smaller: its brief gives the label the width and lets the change shrink.
- `76474930` alone dropped "Unavailable" in 2 of 199,582 pictures: `2a7d7e02` gives the word its width, and the comparison of all three fixes lost no text.
- `a24a10fe` keeps a total beside zero when every year is below zero: running across would gain it no width.
- `25958f29` tests `InvalidStateError` another way than finding 6 asked: the test goes red when the rule is broken, and the asked one needs finding 4's fix.

## Test quality

The fix commits' new tests were checked by breaking the rule each states, and each went red. No tautology was found.

## Before opening the PR

- **CI readiness:** green at this HEAD.
- **Commit hygiene:** commit this doc and `repro/recheck-net-subscribers.test.ts`, which `pnpm test` does not run.
- **Likely reviewer asks:** the picture of finding 2 for Nick.

## Verdict

**Ready with follow-ups.** Review 1's gate, findings 1, 2 and 6, is closed. The two issues here are LOW and do not hold the merge. Findings 4 and 5 stay deferred.
