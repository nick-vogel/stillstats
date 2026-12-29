# Pre-PR review: stillstats#688 scoped review of the image's three new formats

**This is a scoped review.** It covers only the number line, the circles and the earlier years' numbers that Nick added to the share image on 2026-12-25. Nick approved it outside the pass counter, so it is not a counted pass. The rest of the branch had its full review and its adversarial round (`pre-pr-review-1.md` to `pre-pr-review-4.md`) and was not read again.

**Branch:** `stillstats-688-year-report-image` vs `origin/main` (merge-base `fadb586e`)
**Reviewed at:** HEAD `e8762a72` (stillstats#688 Merge main, with the six phone fixes), no uncommitted changes. PR #690 is open at this HEAD.
**Delta under review:** 14 files, +1533 / −349, in three commits, and what the merge `e8762a72` decided itself:

- `5d62f8a3` Draw a number line in the image for a metric with a year below zero
- `ed3fbd33` Draw circles in the image for average view percentage
- `b5e1c9d1` Write each earlier year's number in the image

**Reviewed against:** stillstats#688 ("Below zero", "Average view percentage", "The earlier years' numbers" and their acceptance criteria), the approved pictures, `AGENTS.md` and `.claude/rules/`
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6, one reader, no subagents

"The Chrome sample" is 16,000 invented pictures of three metrics (8,000 invented reports, 2,000 for each of USD, EUR, GBP and INR, each as a Chat and a Story), laid out in headless Chrome with the app's real fonts. Half hold net subscribers and half average view percentage. Large channels are over-represented, up to about 2 billion views a year. Its counts say a case is reachable, never how often a real channel meets it.

## What was verified and how

| Check                                             | Method                                                                                                                     | Result                                                                                                 |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| What the merge decided                            | `git show --remerge-diff e8762a72`                                                                                         | Empty: git merged it with no hand edit                                                                 |
| Unit tests of the image                           | `apps/web/src/year-image*.test.ts` at HEAD                                                                                 | 137 of 137 pass locally                                                                                |
| CI on PR #690 at this HEAD                        | `gh pr checks 690` and the failed job's log                                                                                | **Red.** "Shard 4 of 4" fails on one test's timeout, and "Lint, type check and test" with it (issue 1) |
| Rounding                                          | 999.4 to 1,000.5 watch hours, and ±999.5 to ±1,000.5 in USD, EUR, JPY and KWD, against the page's own text                 | Right, but for a number just under 1,000 that reads as 1,000 (issue 4)                                 |
| Every earlier number is there                     | 12,000 invented pictures of one to three metrics in 8 locales and 7 currencies with the test ruler, then the Chrome sample | Circles never lose one in the first set. Number lines do in both (issue 2)                             |
| Overlaps, margins, a second total above the first | The same 12,000 pictures                                                                                                   | No text past a margin and no second total above the first. One overlap flagged, a false alarm (below)  |
| Tests that can fail                               | 34 rules broken one at a time, against the image's unit tests                                                              | 17 turn a test red, 17 do not. The 7 in the drawing file all pass unseen (issue 3)                     |
| The browser walk's cover of the formats           | Read of the three stillstats#688 steps                                                                                     | None picks net subscribers or average view percentage                                                  |
| First load                                        | The budget test's own build                                                                                                | 747,392 bytes, as reported, 145 under the budget of 747,537                                            |
| Pictures                                          | The approved pictures against five of this head's rendered ones, light and dark                                            | They match in form                                                                                     |
| README.md and CONTEXT.md                          | Read against the code                                                                                                      | README.md holds. CONTEXT.md holds but for issue 2                                                      |
| Not run                                           | The whole suite, tooling, evals, lint, types and the full walk                                                             | The PR body reports them green locally. Only what a finding needed was run                             |
| Not run                                           | A real phone, Safari, Discord                                                                                              | Not available here                                                                                     |

Local runs used Node 26.3.0, while the repository pins 24.

**Overall:** The three formats do what the ticket asks, and no number, dot or ring was found that shows a wrong value. The merge is held by CI, where one of the image's own tests now runs past its five seconds. Fix issue 1 first. Issue 3 is a gap in the tests and not a fault in a picture. Issues 2 and 4 are small and each has a short fix.

## Approach decisions

- A text's size is searched in steps of 0.25 down to a least size (`largestOf`). The fix for issue 2 keeps the search and makes it end at the least.
- The rounding rule stays in `rowNumberOf`, and it reads the figure as the page rounds it, as `axisWatchHoursTextOf` in `watch-hours.ts` does.
- A slow loop over many pictures is split into cases with `test.for`, as the other tests of that file are.

## Confirmed Issues

### 1. CI is red at this head: a layout test runs past Vitest's five seconds — MEDIUM

- **Location:** `apps/web/src/year-image-layout.test.ts:504`
- **Attribution:** introduced by the three commits. They took `picks` from 8 sets of metrics to 14 and gave each layout more to do. The test itself is from `bc886929`.
- **Real-world trigger:** every CI run on a runner as busy as this one. It blocks the merge, since "Lint, type check and test" is a required check (`docs/merge-rules.md`). A creator sees nothing of it, which is why it is not HIGH.

**Evidence**

```
× a year with part of its days says how many beside a bar of any length 5221ms
TestTimeoutError: Test timed out in 5000ms.
Tests  1 failed | 2171 passed | 1 expected fail (2173)
```

**Failure mode:** the test lays out 101 lengths by 14 sets by 2 sizes, 2,828 pictures, in one case. On CI it took 2,823 ms at `172fd2dc`, the last green head, and 5,221 ms here (one run each). The whole file went from 4.6 s to 17.5 s there. On this Mac the test takes 1.5 s, so the local suite is green. A rerun may pass, and would leave the test at its limit.

**Recommended fix:** one case for each set of metrics. No picture is dropped.

```diff
-  test('a year with part of its days says how many beside a bar of any length', () => {
+  test.for(picks.map((metrics) => ({ metrics })))(
+    'a year with part of its days says how many beside a bar of any length: $metrics',
+    ({ metrics }) => {
```

The body loses its `for (const metrics of picks)` loop and keeps the rest.

**Remediation brief**

- **Design intent:** a year with part of its days says how many, whatever the length of its bar, in every set of metrics and both sizes. The loop over `share` finds the lengths where neither side of the bar's end has room, so its step of 1 matters.
- **Full surface:** `apps/web/src/year-image-layout.test.ts:504`, that test alone.
- **Must preserve:** all 101 lengths, all 14 sets and both sizes, and the five second limit. A longer timeout would hide the next rise.
- **Do not touch:** `maxWorkers` in `vitest.config.ts` (stillstats#222).
- **Proof:** `pnpm exec vitest run apps/web/src/year-image-layout.test.ts --reporter=verbose`. In a scratch copy the split gives 14 cases of 52 to 141 ms each on this Mac, and the file's 99 tests pass. Then "Shard 4 of 4" is green on CI.

### 2. A number line can lose every earlier year's number, though its column has the room — LOW

- **Location:** `apps/web/src/year-image-rows.ts:144` (`largestOf`)
- **Attribution:** introduced in `b5e1c9d1`.
- **Real-world trigger:** a Story of three metrics over five years, on a large channel with a year of net subscribers below zero. Of the 7 cases read one by one, the smallest channel had about 51 million views in the year.
- **Why LOW:** no wrong number is shown, and it takes a large channel. In the Chrome sample 31 of the 12,706 number lines lost their numbers: 2 of 3,132 in USD, 11 of 3,208 in EUR, 1 of 3,182 in GBP and 17 of 3,184 in INR. Those 7 were all Stories of five years.

**Evidence**

```ts
  while (!texts.whole && size - 0.25 >= least) {
    size -= 0.25
    texts = textsAt(monoStyle(size))
  }
```

**Failure mode:** the column keeps room for numbers at the least size, 9.5. The search starts from what the bars allow, about 9.7 in a Story's lower block at five years, and steps down by 0.25. The next step would be under 9.5, so it stops and never tries 9.5 itself. The numbers at 9.7 are a hair too wide, and the whole column goes without. With 100,415,574 views, −5,594 net subscribers and €108,323.63, the picture leaves out 10.206, 8.397, 9.378 and −827, while both bars beside them keep theirs. The ticket lets only bars go without, and only where no readable size fits.

**Recommended fix**

```diff
-  while (!texts.whole && size - 0.25 >= least) {
-    size -= 0.25
+  while (!texts.whole && size > least) {
+    size = Math.max(least, size - 0.25)
```

**Remediation brief**

- **Design intent:** `rowsWidthOf` asks for a column wide enough for its numbers at `numberLeast`, and `columnsOf` grants it. `earlierRowsOf` must therefore try that size before it gives up. All the numbers of a line are written or none is.
- **Full surface:** `apps/web/src/year-image-rows.ts:144-145`. All four calls in `earlierRowsOf` go through it, so bars gain the same last step.
- **Must preserve:** a bar too short for the least size starts under it, and `size > least` then never loops, as today. "are small and muted, and every bar has one or none does" and "no letter of a text touches its bar's outline" pin the sizes.
- **Do not touch:** the loops of `besideStyleOf` and `daysPlaceOf`, which place a year's days and start from the size of its row.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . formats-numbers -t "a story of three metrics"` fails now and passes with the diff. With the diff the Chrome sample has 0 of 12,706 without numbers, bars without a number go from 426 metrics to 422, and the image's 137 unit tests pass.

### 3. No test sees how a circle or a number line is drawn, so every circle could be full unnoticed — MEDIUM

- **Location:** `apps/web/src/year-image-draw.test.ts:75`, for `apps/web/src/year-image-draw.ts:142-170`
- **Attribution:** introduced in `5d62f8a3` and `ed3fbd33`.
- **Real-world trigger:** a later change to the drawing. The pictures are right today. It is MEDIUM as review 1's finding 6 was, for rules with no test that can fail.

**Evidence:** each of these breaks leaves all 137 unit tests green.

```ts
arcOf(1, colors.accent) // for colors.line: every circle reads as 100%
if (share > 0) arcOf(share, colors.line) // for colors.accent: every circle reads as 0%
const top = 0 // for -Math.PI / 2: the share starts at the right
```

**Failure mode:** the test reads how far each arc turns and never its color or its start. No step of the browser walk helps, since none draws a circle or a number line. So a ring that shows another value than its number, the fault this format was made to end, would reach `main` with every check green. The same holds for an earlier year's softer color, the line's own color, and a selected dot told from an open one by its fill color. The PR body says a test or a walk step fails for each rule broken on purpose, which does not hold for these.

**Recommended fix:** give the stand-in canvas a record of each arc's color, start and share, as `docs/reviews/stillstats-688/repro/formats-drawing.test.ts` does, in place of the turns alone. Do the same for the fill color of the two dots.

**Remediation brief**

- **Design intent:** a circle is a full ring in `--line`, then its share in `--accent` clockwise from the top, softer for an earlier year. A selected dot is filled with `--accent`, and an open one with `--bg` under an edge in `--accent`.
- **Full surface:** `apps/web/src/year-image-draw.test.ts`: the stand-in `context` (`:13-23`), the dot test and the circle test (`:75`).
- **Must preserve:** the case at zero, which draws its ring alone, and the one over 100%, which draws one full turn.
- **Do not touch:** `year-image-draw.ts`, which is right.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . formats-drawing` passes now. With any of the three breaks above, or without the softer color, it fails. All four were tried.

### 4. An earlier year just under 1,000 watch hours reads "1,000.0" beside another's "1,000" — LOW

- **Location:** `apps/web/src/year-image.ts:217`, and `:220` for revenue
- **Attribution:** introduced in `b5e1c9d1`.
- **Real-world trigger:** a year of 999.95 to 1,000 watch hours, a span of three minutes. Revenue has the same edge from 999.995 up, as "$1,000.00". Both are rare.

**Evidence**

```ts
    return hours < wholeFrom ? value : hours.toLocaleString(locale, whole)
```

**Failure mode:** the rule reads the exact figure, and the text shows the rounded one. 59,998 minutes gives "1,000.0" and 60,000 gives "1,000". The number is right, but the ticket rounds one of 1,000 or more to a whole one, and two years that read alike are written two ways.

**Recommended fix**

```diff
-    return hours < wholeFrom ? value : hours.toLocaleString(locale, whole)
+    return Math.round(hours * 10) / 10 < wholeFrom ? value : hours.toLocaleString(locale, whole)
```

Revenue can stay as it is: its edge is half a cent wide, and the currencies differ in their decimals.

**Remediation brief**

- **Design intent:** under 1,000 a number is the page's own text. From 1,000 up, as the page would show it, it is a whole number. The selected year's total is never rounded.
- **Full surface:** `apps/web/src/year-image.ts:217`.
- **Must preserve:** 999.9 and 999.5 hours stay as the page writes them, never "1,000". "of watch hours is whole from 1,000 hours on, and the large total never is" pins this.
- **Do not touch:** `watchHoursTextOf`, whose one decimal is approved.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . formats-numbers -t "watch hours"` fails now and passes with the diff.

## Reviewed and Dismissed

- A percentage of 1,000 or more keeps its decimal, such as "1,034.5%". The ticket's sentence read strictly would round it. A test pins it as the page's own text, and no real channel averages ten full watches.
- `room >= 0` at `year-image-rows.ts:244` can fail by a rounding error where a column gets exactly the width it asked for. It dropped a line's numbers in 2 of the 12,000 pictures with the test ruler, and in none of the Chrome sample's 12,706 number lines. A tolerance of 0.01 would close it, if the line is edited anyway.
- "1%" flagged over its circle in a Story. The check counts room for a descender, and "1%" has none.
- A total under 13 units beside a small circle, in 8 of the 12,000 pictures. The three read had 285% to 628% beside very long totals. The smallest in the Chrome sample, with 85% to 145%, was 13.7, still above the earlier years' numbers.
- Bars without numbers. With long currencies no size from 9.5 up fits, and the bars go without together, as the ticket says.
- A minus on revenue is a hyphen, "-$1,235", and on net subscribers a true minus. Both are the page's own.
- "0" missing under the mark at zero in a short row. The ticket gives it only where there is room.
- The metric is told by its key: `chartOf` reads `averageViewPercentage` and never the label.
- Dots and scale. Every line of one metric has one width, one zero and one scale, a refused year has no line, and a year at zero has its dot on the mark.
- Code left from the bars across zero. None found: `totalSideOf`, `besideLeast` and the column's `zero` are gone, and `YearBar.start` is still the page's.

## Minor / nits

- `year-image.test.ts`: the name "average view percentage takes circles, whatever its label, and its bars are the page only" does not read. "and only the page keeps its bars" would.
- `year-image-block.ts`, `BlockSpec.least`: its comment says "The smallest a change goes", but `rowsWidthOf` also sizes "Unavailable" with it.
- PR body: "In 11 of 40,000 generated pictures, all of three metrics, no readable size fits". The rate depends on the reports generated. In the 12,000 pictures of this review one of two metrics went without too, in a long currency. Say what the 40,000 were made of, or drop "all of three metrics".

## Test quality

The layout tests are strong on the number line's scale, on overlaps and on numbers in their own column: breaking the scale, the clamp at 100%, the comma's room or the rule that all bars go without together turns a test red. Beyond issue 3, these breaks also pass unseen, each a matter of looks: the sizes of the two dots swapped, the weights of the two stems swapped, the large metric's total set as small as 15 inside its circle, a small metric's total inside its circle held to its neighbours' size, and a number line shorter than 40% of its column.

## Before opening the PR

- **CI readiness:** not ready, issue 1. The PR is open, and its body says `pnpm test` is green, which holds locally and not on CI.
- **Commit hygiene:** this doc and the two files `repro/formats-numbers.test.ts` and `repro/formats-drawing.test.ts` are uncommitted.
- **PR body:** correct the claim about rules broken on purpose (issue 3), and either fix issue 2 or say that a number line can go without its numbers too.

## Verdict

**Not ready to merge.** The gate is issue 1, a required check that is red at this head. Issue 3 should close with it. Issues 2 and 4 are small and can go in the same change.
