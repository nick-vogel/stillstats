# Pre-PR review: stillstats#688 scoped attack on the image's three new formats

**This is a scoped attack.** It tries to break only the number line, the circles and the earlier years' numbers that Nick added to the share image on 2026-12-25. Nick approved it outside the pass counter, so it is not a counted pass. The rest of the branch had its adversarial round before (`pre-pr-review-1.md` to `pre-pr-review-4.md`) and was not attacked again.

**Branch:** `stillstats-688-year-report-image` vs `origin/main` (merge-base `fadb586e`)
**Reviewed at:** code head `e8762a72` (stillstats#688 Merge main, with the six phone fixes). The commit after it, `0de63309`, adds only a report. PR #690.
**Delta under review:** `5d62f8a3` (number line), `ed3fbd33` (circles), `b5e1c9d1` (earlier years' numbers)
**Reviewed against:** stillstats#688 ("Below zero", "Average view percentage", "The earlier years' numbers" and their acceptance criteria) and `pre-pr-review-5.md`
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6, one attacker, no subagents

Every sample here is invented. A rate says how often a case comes up in that sample, never how often a real channel meets it. "In Chrome" means headless Chrome on a Mac with the app's own fonts, measured by each letter's real ink.

- **The wide sample:** 40,000 pictures (20,000 reports, each as a Chat and a Story) in 13 locales, with up to about 10 million views in a typical year, and years that vary up to 100 times in some reports.
- **The world sample:** 40,000 pictures in 30 locales, with up to about 1 billion views, other digits and right-to-left included.
- **The three-metric sample:** for each currency and size, 400 pictures of engaged views, watch hours and revenue over three to five years, 10,000 to about 50 million views in the base year.

## What was verified and how

| Check                               | Method                                                                                                                          | Result                                                                                                                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overlaps, margins, outlines         | Ink of every text against every other mark, both samples in Chrome                                                              | None in the wide sample. In the world sample only Arabic text overlaps (issue 3), and some Indic and Bengali totals reach up to 8.4 units into the 22 or 26 unit margin                                        |
| Dots                                | Each dot's place against its figure, on one scale for the metric                                                                | No dot off its scale or on the wrong side of zero                                                                                                                                                              |
| Rings                               | Each share against its figure, capped at 100%                                                                                   | All match, at 0%, 0.04%, 99.96%, 100% and 250% too                                                                                                                                                             |
| Numbers in the right row and column | Each number's middle against its year, its place against its column                                                             | None misplaced. Some are left out (issue 1 and the prior finding below)                                                                                                                                        |
| Awkward years                       | Every year below zero, refused beside zero, one year only, one day only, a leftover of -0.001, one year a million times another | All read right                                                                                                                                                                                                 |
| Fonts that did not load             | The app's font files refused, 20,000 pictures                                                                                   | Readable. See Minor                                                                                                                                                                                            |
| A change while a picture is drawn   | The real panel in Chrome, CPU normal and 6 times slower, 8 picks 0 to 100 ms apart, a change of theme between them              | Picture, size and spoken text were those of the newest pick in all 8 rounds. The one pair of drawings of one pick that was compared differs by at most 1 of 255 in 20 color values                             |
| Time for one drawing                | `drawYearImage` in Chrome, CPU slowed                                                                                           | Story, median and longest: 42 and 52 ms at full speed, 249 and 374 ms at 6 times slower (40 each), 810 and 1,026 ms at 20 times slower (12). The search for sizes is a small part: a median of 7 ms of the 249 |
| Light and dark                      | About 50 rendered pictures read by eye                                                                                          | No fault from the theme                                                                                                                                                                                        |
| Recommended fixes                   | All four together in a scratch copy                                                                                             | 118 of 118 tests pass: 113 of the image's own, but for its panel file, which the copy could not load, and the 5 new ones                                                                                       |
| Not run                             | Safari, Firefox, a real phone, Discord                                                                                          | Not available here. A slowed CPU on a Mac stands in for a phone                                                                                                                                                |
| Not run                             | The whole suite, lint, types, build, the browser walk                                                                           | Reported green locally on this head                                                                                                                                                                            |

**Overall:** No picture shows a wrong number, dot, ring, year or column, and the formats hold under refused, missing and zero years. What breaks is the room for the earlier years' numbers. In currencies with long amounts, a three-metric picture often drops every bar's number although its columns have the space (issue 1). Known issue 2 of review 5 reaches channels about 80 times smaller than it was rated for. Issues 2 and 3 are small. None can put a wrong figure in front of a creator.

## Approach decisions

- A column asks for the width its texts need in `rowsWidthOf`, and `columnsOf` shares the room out. Issue 1 gives bars the same ask that lines and circles have.
- All bars hold their numbers or none does, and the second pass of `blocksOf` lays the picture out without them. Both stay.
- The step down to the least size is review 5's fix for its issue 2, taken as written there.

## A prior finding rated too low

**Issue 2 of `pre-pr-review-5.md`, a number line that loses every earlier number, is MEDIUM and not LOW.** That review met it from about 51 million views a year up. In Chrome it starts at about 600,000. The set: a Story of engaged views, net subscribers and revenue over five years, with one or two years below zero, 1,200 pictures a row.

| Locale and currency          | Number lines without their numbers | Smallest channel          |
| ---------------------------- | ---------------------------------- | ------------------------- |
| French, euro                 | 226 of 1,200                       | 606,615 views in the year |
| English (India), rupee       | 218 of 1,200                       | 606,615                   |
| Portuguese (Brazil), real    | 191 of 1,200                       | 908,137                   |
| German, euro                 | 107 of 1,200                       | 4,196,752                 |
| English, US dollar and pound | 0 of 1,200 each                    | none                      |

It needs three metrics, a Story, five years and a year of net loss together, so it is uncommon. But a channel of that size is ordinary, and the ticket lets only bars go without a number. Review 5's own diff brings all of these to 0. `formats-room -t "half a million"` holds a case at 453,100 views, which fails under the test ruler. In Chrome that one exact case keeps its numbers.

## Confirmed Issues

### 1. Three metrics in a currency with long amounts lose every bar's number, though the columns have the room — MEDIUM

- **Location:** `apps/web/src/year-image-rows.ts:88` (`rowsWidthOf`)
- **Attribution:** introduced in `b5e1c9d1`.
- **Real-world trigger:** engaged views, watch hours and revenue together, in yen, won, dong, rupiah, Colombian pesos or forints. Likely for a creator paid in one of them who picks three metrics. It does not happen with the panel's opening two metrics in these currencies, in a check of 102 pictures for each currency and size. In the sample below it never happens in US dollars or euros.
- **Why MEDIUM:** nothing shown is wrong and the ticket allows bars without numbers. But it allows that only "where no readable size fits", and here one fits.

**Evidence**

```ts
  if (chart.kind === 'bars') {
    const empty = earlier.filter(({ bar }) => !bar)
    return empty.length > 0 ? pastBar + widest(empty) : 0
  }
```

In the three-metric sample, in Chrome:

| Currency        | Chat without numbers | Story without numbers | Smallest channel | Chat, with the fix | Story, with the fix |
| --------------- | -------------------- | --------------------- | ---------------- | ------------------ | ------------------- |
| Yen             | 75 of 400            | 79 of 400             | 1,968,572 views  | 0                  | 31                  |
| Won             | 77                   | 115                   | 312,409          | 0                  | 42                  |
| Dong            | 180                  | 238                   | 16,593           | 35                 | 157                 |
| Rupiah          | 222                  | 261                   | 25,536           | 52                 | 190                 |
| Colombian peso  | 142                  | 190                   | 100,559          | 17                 | 112                 |
| Forint          | 119                  | 126                   | 767,208          | 16                 | 97                  |
| US dollar, euro | 0                    | 0                     | none             | 0                  | 0                   |

**Failure mode:** a bar near half its column's width can hold its number neither inside nor past its end. A line and a circle ask their column for the width of their numbers, but a bar asks for nothing, so the wide first column keeps its spare room. One such bar then takes the numbers from every bar in the picture. A Korean channel with 1,840,200, 1,210,500, 960,300 and 702,400 views gets a Story of nine blank bars. With the fix the same picture holds all nine numbers, and its totals keep their size to the eye.

The PR body says no readable size fits "in 11 of 40,000 generated pictures". That rate comes from its own mix of reports and hides this: in the sample above it is 19% to 65% for these six currencies. If Nick approved the exception by that figure, he should see this one.

**Recommended fix**

```diff
--- a/apps/web/src/year-image-rows.ts
+++ b/apps/web/src/year-image-rows.ts
-  { least }: BlockSpec,
+  { least, numberInset }: BlockSpec,
   size: number,
+  numbers: boolean,
 ): number {
@@
-    return empty.length > 0 ? pastBar + widest(empty) : 0
+    const asked = earlier.map(({ bar, number }) => {
+      if (!bar || !numbers) return 0
+      const wide = ruler.widthOf(number, monoStyle(numberLeast))
+      const share = bar.width / 100
+      const past = share < 1 ? (wide + pastBar) / (1 - share) : Number.POSITIVE_INFINITY
+      return Math.min((wide + numberInset * 2) / share, past)
+    })
+    return Math.max(empty.length > 0 ? pastBar + widest(empty) : 0, ...asked)
--- a/apps/web/src/year-image-block.ts
+++ b/apps/web/src/year-image-block.ts
-    metrics.map((metric) => rowsWidthOf(ruler, metric, spec, number))
+    metrics.map((metric) => rowsWidthOf(ruler, metric, spec, number, content.numbers))
```

It has a price: a narrower column can break its change before the percent, as watch hours do in the Korean Chat of the repro. Of 12,000 pictures from the wide sample's reports, all four fixes together changed 10 that were complete before and gave none of them another line of text. Where the numbers still do not fit, the second pass has `numbers` false, so the picture is laid out as today.

**Remediation brief**

- **Design intent:** a column is at least as wide as its earlier years' texts need at `numberLeast`, whatever the chart. A bar's number needs its width and two insets inside the bar, or its width past the bar's end, whichever asks less of the column. All bars hold their numbers or none does.
- **Full surface:** `apps/web/src/year-image-rows.ts:81-89` and its one caller, `apps/web/src/year-image-block.ts:228`. The comments over `rowsWidthOf` and `columnWidthsOf` then speak of bars too. The PR body's "11 of 40,000" needs its scope or a new count.
- **Must preserve:** the all or none rule and the order of the asks in `columnsOf`, pinned by `apps/web/src/year-image-layout.test.ts`. The first column keeps `firstLeast` of the room.
- **Do not touch:** `numberLeast` (9.5). A smaller number would also fit, but a Discord preview loses it.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . formats-room -t "bars keep"` fails twice now and passes with the diff.

### 2. An earlier year's number is larger than this year's total beside a very long amount — LOW

- **Location:** `apps/web/src/year-image-block.ts:148`
- **Attribution:** introduced in `b5e1c9d1`. The small totals are older, and a very long currency is an accepted limit on the ticket. The larger number under them is new.
- **Real-world trigger:** a Chat of three metrics with a number line and revenue of 15 letters or more. In 400 pictures each of engaged views, net subscribers and revenue: 24 in Uzbek som and 22 in Egyptian pounds, both from about 5.5 million views a year, and none in dong or rupiah.

**Evidence**

```ts
    const { texts, lines, numbered, under } = earlierRowsOf(ruler, columns, content, row)
```

**Failure mode:** the totals of the smaller metrics share the size the longest one allows, and the earlier numbers start at 12 whatever that is. With UZS 280,080,364.40 in the year, net subscribers read 11,027 at size 11.05 over 8,432 at size 12. Review 5 dismissed totals under 13 as "still above the earlier years' numbers". These are not. The ticket wants the earlier numbers small.

**Recommended fix**, with the call moved under `sizes`:

```diff
-    const { texts, lines, numbered, under } = earlierRowsOf(ruler, columns, content, row)
@@
     const sizes = totalSizesOf(ruler, columns, spec, bar, minor, circles)
+    const number = Math.max(numberLeast, Math.min(spec.number, Math.min(...sizes) - 1))
+    const smaller = { ...content, spec: { ...spec, number } }
+    const { texts, lines, numbered, under } = earlierRowsOf(ruler, columns, smaller, row)
```

**Remediation brief**

- **Design intent:** this year's total is the largest figure of its metric. The numbers of the earlier years start one unit under the block's smallest total, and never go under `numberLeast`.
- **Full surface:** `apps/web/src/year-image-block.ts:148` and `:154`. `overLines` reads both `lines` and `sizes`, so it stays after the two.
- **Must preserve:** the numbers of a block whose totals are 13 or more, which this leaves as they are. The size tests in `apps/web/src/year-image-layout.test.ts` pin them.
- **Do not touch:** `totalSizesOf`. The shared size of the smaller totals is approved.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . formats-room -t "never larger"` fails now and passes with the diff.

### 3. The letters of an Arabic currency cross the outline of their bar — LOW

- **Location:** `apps/web/src/year-image-block.ts:204`, with `inkOf` at `apps/web/src/year-image-rows.ts:65`
- **Attribution:** introduced in `b5e1c9d1`.
- **Real-world trigger:** a browser in Arabic, revenue in Egyptian pounds or UAE dirhams, and a Story. The panel's opening two metrics are enough: 64 of 200 such Stories in Egyptian pounds and 98 of 200 in dirhams, against 0 and 5 of 200 Chats, and none in Saudi riyals. The font for these letters is the system's, so another system may differ.

**Evidence**

```ts
        const y = centred(tops[index] ?? 0, style)
```

**Failure mode:** a number's height is taken from its figures, with room for a comma. The letters of "ج.م." and "د.إ." hang 0.30 of the size under the line, where a comma hangs 0.16. In a Story's low bars they run over the bottom outline by up to 1.15 units, 3 pixels of the file. The number still reads. The ticket asks that it "crosses no bar's outline".

The same letters in a total hang onto its number line's dot when an Arabic channel has a year of negative revenue. That needs a rare adjustment, and the diff below does not cover it.

**Recommended fix**

```diff
--- a/apps/web/src/year-image-text.ts
+++ b/apps/web/src/year-image-text.ts
   riseOf(style: TextStyle): number
+  dropOf(text: string, style: TextStyle): number
--- a/apps/web/src/year-image-draw.ts
+++ b/apps/web/src/year-image-draw.ts
+    dropOf: (text, style) => {
+      write(style)
+      return context.measureText(text).actualBoundingBoxDescent
+    },
     riseOf: (style) => {
--- a/apps/web/src/year-image-block.ts
+++ b/apps/web/src/year-image-block.ts
-        const y = centred(tops[index] ?? 0, style)
+        const lowest = (tops[index] ?? 0) + row - 1.5 - ruler.dropOf(text, style)
+        const y = Math.min(centred(tops[index] ?? 0, style), lowest)
```

**Remediation brief**

- **Design intent:** a number's middle sits in the middle of its row, and a text whose letters hang lower moves up until they clear the outline by the half unit that `insideBar` leaves.
- **Full surface:** the three files above, the `Ruler` of `apps/web/src/year-image-layout.test.ts:154`, and the stand-in `measureText` of `apps/web/src/year-image-draw.test.ts`, which needs an `actualBoundingBoxDescent`.
- **Must preserve:** the sizes. Making the text smaller instead would take it under 9.5 in the low bars, and every bar would then lose its number.
- **Do not touch:** `inkOf`, which sets the size and is right for figures.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . formats-room -t "Arabic"` fails now and passes with the diff. In Chrome, over 12,000 pictures in six right-to-left locales, the overlaps go from 83 to 0.

## Reviewed and Dismissed

- Numbers without their bars' numbers beside number lines and circles that keep theirs. The ticket lets only bars go without.
- A dot over the mark at zero for a year of -1 beside one of a million. It is right on that scale, and the number says the rest.
- "0" missing under the mark in low rows. The ticket gives it only where there is room.
- A ring full at 101% and at 250% alike. Approved, and the number says the rest.
- "Unavailable" at the right of a number line's column and at the left of a circle's. Each stands where that column's numbers do.
- The order of an Arabic change, its percent before its amount, and the minus at the right of an Arabic number. The page writes the same text in the same direction.
- A leftover of -0.001 in revenue draws a number line that reads "$0.00". The page marks zero for it too, and no real answer with one is known.
- The four findings of review 5, not reported again but for the one rated too low.

## Minor / nits

- With the fonts missing on a Mac, a total beside its circle can end up to 6.4 units past the picture's text margin, still 15 or more from the edge. `selectedCircleOf` measures at size 100, and the system font runs wider when small. A year's days can also go to 6.9, under their least of 8.
- Very long revenue such as "UZS 280,080,364.40" sets the small totals of short metrics too, so net subscribers can stand at 11 in a column with room for 30. This is older than these commits and an accepted limit.

## Test quality

The layout tests hold the scale, the overlaps and the all or none rule well. They miss issue 1 because no case asks whether another column had room to give. The five tests of `formats-room.test.ts` all fail at this head and pass with the fixes, so they can move into `year-image-layout.test.ts` with them.

## Before opening the PR

- **CI readiness:** this attack ran no CI. Issue 1 of review 5 was red there.
- **Commit hygiene:** this doc and `repro/formats-room.test.ts` are uncommitted.
- **PR body:** correct "In 11 of 40,000 generated pictures" (issue 1).

## Verdict

**Ready with follow-ups on what this attack covers:** no CRITICAL and no HIGH finding. Fix issue 1 and review 5's issue 2 before the merge, since both take away numbers Nick asked for and both have a short, tested fix. If issue 1 waits, Nick should first agree to blank bars in these currencies. Issues 2 and 3 can go in the same change. The gate that review 5 set, its issue 1, is not touched by this report.
