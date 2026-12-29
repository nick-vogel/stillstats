# Pre-PR review: stillstats#688 re-check of the fixes to reviews 5 and 6

**This is a re-check.** It asks two things of the fix commits only: is each finding closed, and did a fix break something that worked. Nick approved it outside the pass counter, so it is not a counted pass.

**Branch:** `stillstats-688-year-report-image` vs `origin/main` (merge-base `ebce50d1`)
**Reviewed at:** HEAD `88a9a7aa` (stillstats#688 Give a bar's number the width it needs from the columns beside it), no uncommitted changes. PR #690 is open at this HEAD.
**Delta under review:** four fix commits, and what the merge before them decided itself:

- `9c58c056` Give each set of metrics its own case in the slow test of a part year's days
- `b72a09c7` Test how the image draws its circles and number lines
- `20830b53` Keep the numbers past a number line down to their least size
- `88a9a7aa` Give a bar's number the width it needs from the columns beside it
- `a3c6c3f3` Merge main, with the keyboard and screen reader fixes

**Reviewed against:** `pre-pr-review-5.md` issues 1, 2 and 3, `pre-pr-review-6.md` issue 1, and stillstats#688
**Date:** 2026-12-25
**Reviewer:** one reader who wrote none of it, no subagents

Every sample here is invented. A count says how often a case comes up in that sample, never how often a real channel meets it. All were laid out in headless Chrome on a Mac with the app's own fonts, each picture by the code before `88a9a7aa` and after it, half as a Chat and half as a Story.

- **The mixed sample:** one to three of the eleven metrics, two to five years, with refused years, part years and net losses among them, from about 110 engaged views in a year to about 283,000,000. 10,000 pictures in US dollars and 10,000 in euros (German), 8,000 in euros (French), and 5,000 each in pounds, rupees, reais, zloty, yen, won, dong, rupiah, Colombian pesos and forints.
- **The three-metric sample:** engaged views, watch hours and revenue over three to five years. 1,500 pictures in each of eight currencies.
- **The number line sample:** engaged views, net subscribers (in one of five, average view percentage) and revenue over four or five years. 3,000 pictures each in US dollars, euros (German and French), pounds, rupees and reais, and 2,500 each in the six currencies with long amounts.

## Closure of the four findings

| Finding                                                                              | Commit     | Proof                                                                                                                                                                | Verdict    |
| ------------------------------------------------------------------------------------ | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Review 5, issue 1: a layout test too slow for CI (MEDIUM)                            | `9c58c056` | 14 cases of 54 to 152 ms here. All 14 sets, all 101 lengths and both sizes are still laid out. "Shard 4 of 4" and "Lint, type check and test" are green on this head | **Closed** |
| Review 5, issue 2: a number line loses its numbers (LOW, MEDIUM in review 6)         | `20830b53` | The number line sample: 26 to 125 of each 3,000 and 54 to 87 of each 2,500 lost them before, and none does now. Its new test fails on the code before it             | **Closed** |
| Review 5, issue 3: no test sees how a circle or a number line is drawn (MEDIUM)      | `b72a09c7` | 15 rules of the drawing file broken one at a time: each turns a test red. The unbroken copy is green                                                                 | **Closed** |
| Review 6, issue 1: bars lose their numbers though the columns have the room (MEDIUM) | `88a9a7aa` | The table below. No picture of two or three metrics side by side still goes without where its columns could hold them all. Its cost is issue 1 below                 | **Closed** |

Pictures of the three-metric sample whose bars go without numbers, of 1,500 each:

| Currency       | Before `88a9a7aa` | After |
| -------------- | ----------------- | ----- |
| US dollar      | 0                 | 0     |
| Euro           | 1                 | 0     |
| Yen            | 138               | 5     |
| Won            | 172               | 5     |
| Dong           | 532               | 69    |
| Rupiah         | 652               | 110   |
| Colombian peso | 386               | 25    |
| Forint         | 333               | 23    |

## What was verified and how

| Check                                       | Method                                                                                       | Result                                                                                                                                                         |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What the merge decided                      | `git show --remerge-diff a3c6c3f3`                                                           | Empty: git merged it with no hand edit                                                                                                                         |
| Pictures that held all their numbers before | Every mark compared, before and after, over the 123,000 pictures of the three samples        | None changed                                                                                                                                                   |
| Pictures that still go without              | The same comparison                                                                          | None changed, so no change breaks for nothing gained                                                                                                           |
| Dollars and euros                           | The mixed sample                                                                             | 8 of 10,000 changed in dollars and 10 of 10,000 in euros. All 18 had lost their numbers and now hold them. The builder's 3 and 5 are of another mix of reports |
| Overlaps, margins, bar outlines             | Each text's width and figure height against every other text, the margins and its bar's edge | None, before or after                                                                                                                                          |
| The first metric's share                    | The width of the first of three columns in a Chat                                            | Never under its 36%                                                                                                                                            |
| Changes that break                          | The fewest that must break for every number to fit, against how many do                      | Some break with no need (issue 1)                                                                                                                              |
| Totals that shrink                          | Each total's size before and after                                                           | See "Reviewed and Dismissed"                                                                                                                                   |
| New tests                                   | This head's image tests on the code before each fix                                          | 6 fail before `88a9a7aa`, and 7 before `20830b53`                                                                                                              |
| Unit tests of the image                     | The image's fixture, layout and drawing tests at HEAD                                        | 135 of 135 pass                                                                                                                                                |
| Earlier repros                              | `formats-numbers`, `formats-room`, `formats-drawing`                                         | 5 pass. The 3 that fail are the findings left open on purpose                                                                                                  |
| Pictures                                    | 10 pairs read by eye, before and after, light theme                                          | The numbers read well. Two pairs show issue 1 plainly                                                                                                          |
| Not run                                     | The whole suite, tooling, evals, lint, build and the browser walk                            | Reported green locally on this head, and CI is green                                                                                                           |
| Not run                                     | Safari, a real phone, Discord, the dark theme                                                | Not available here, or untouched by these commits                                                                                                              |

**Overall:** All four findings are closed, and no picture that was complete before is any different. The last fix has one flaw: in a Chat of three metrics it can break a change onto two lines although the picture has room for it on one. Nothing shown is wrong or cut, and it takes a short fix. It does not hold up the merge.

## Confirmed Issues

### 1. A Chat of three metrics breaks a change that has room on one line — LOW

- **Location:** `apps/web/src/year-image-block.ts:246`
- **Attribution:** introduced for bars in `88a9a7aa`. The factor is older, but only number lines and circles reached it. In the pictures below every change was whole before that commit, and the bars went without numbers.
- **Real-world trigger:** three metrics in a Chat, where a bar's number needs room from the columns beside it. It is rare in dollars (2 of 8,000 pictures of the mixed sample) and in euros (1 of 8,000), and likelier in currencies with long amounts.
- **Why LOW:** both lines are whole and readable, and the ticket accepts a change that breaks before its percent in a very long currency. But here it breaks in dollars too, and it can be the change of watch hours.

**Evidence**

```ts
  for (const changes of [spec.least / Math.max(...spec.change), 0]) {
```

**Failure mode:** one factor scales the width of every change, and it is taken from the largest. In a Chat of three metrics the first change is 16 and the others 13.5, with a least of 11.5. The factor is 0.72, so the two smaller changes ask for the width they need at 9.7. No change goes under 11.5, so a column that gets just that width breaks its change. A second, smaller part comes from the last step, which lets go of every change at once where one would do.

A Korean channel with 2,788,580 engaged views, 89,618.7 watch hours and ₩20,151,354 gets "-101,089.0" over "(-53.0%)", while the first column has room to spare. A dollar channel with $145,436.87 gets "+$87,264.94" over "(+150%)".

Pictures of the three-metric sample, of 1,500 each, that break more changes than before and more than they must. "All whole before" are those that had no broken change and needed none:

| Currency       | Now | All whole before | With the fix | All whole before, with the fix |
| -------------- | --- | ---------------- | ------------ | ------------------------------ |
| US dollar      | 0   | 0                | 0            | 0                              |
| Yen            | 14  | 6                | 3            | 0                              |
| Won            | 20  | 9                | 2            | 0                              |
| Dong           | 71  | 12               | 21           | 0                              |
| Rupiah         | 104 | 10               | 39           | 0                              |
| Colombian peso | 47  | 10               | 7            | 0                              |
| Forint         | 40  | 11               | 4            | 0                              |

**Recommended fix:** each change asks for the width it needs at its own least size.

```diff
-  const keptWith = (rows: number[], changes = 1) =>
+  const keptWith = (rows: number[], changes = needs) =>
@@
-      return Math.max((needs[index] ?? 0) * changes, words, rows[index] ?? 0)
+      return Math.max(changes[index] ?? 0, words, rows[index] ?? 0)
@@
-  for (const changes of [spec.least / Math.max(...spec.change), 0]) {
+  const smallest = notes.map((note, index) =>
+    note ? (needs[index] ?? 0) * Math.min(1, spec.least / note.size) : 0,
+  )
+  for (const changes of [smallest, []]) {
```

What the fix leaves is the last step's part. In every picture of it that was left, a change was broken before the fix too or had to be. Letting the changes go one by one, the widest first, was tried and saved almost nothing more, so it is not worth its code.

**Remediation brief**

- **Design intent:** at their least, the numbers come before the changes' size, and a change breaks before its percent only where its column cannot hold it at `spec.least`. So the first step must ask for exactly that width, change by change.
- **Full surface:** `apps/web/src/year-image-block.ts:230-251`, with the comment over `keptWith`, which speaks of one share for them all.
- **Must preserve:** the order of the steps, the 0.01 over each ask, and the check that ends the loop once every column has its width. "break no change that has the room beside them at a smaller size" and "cost the rest of the picture nothing where their bars have the room, or where they go" pin them.
- **Do not touch:** `noteOf`, whose shared size for changes of one size is approved, and `columnWidthsOf`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . recheck-changes` fails twice now, in dollars and in won, and passes with the diff. In a scratch copy with the diff the image's 135 tests pass, as many bars hold their numbers in every sample tried, and no picture that held them before `88a9a7aa` changes. The whole suite was not run on it.

## Reviewed and Dismissed

- **A smaller total beside the numbers it made room for.** The smaller metrics share one total size, so a column that gives up width can shrink both. In the three-metric sample 4 of 1,500 pictures in rupiah and 1 of 1,500 in dong went from 12 or more to under 12, the smallest of those read at 9.8, and none in the other six currencies. Small totals beside very long amounts are an accepted limit on the ticket, and each of these pictures gained all its numbers. Nick may still want to see one.
- **A first metric's large total that falls from about 76 to 23 in a Story.** It is a circle's. The block under it needs one line less, the circle grows, and its total then fits inside it, as the ticket asks.
- **A label that takes a second line.** It happens where a column narrows. No label is cut.
- **The days of a first year in another column than before.** They go where there is room, once and in the right row.
- **0.01 over each ask.** Two columns that ask for all the room can together be short by it. No picture lost a number to that.
- **Refused years.** The word "Unavailable" asks for its width as before, and no picture broke a change for it alone.

## Test quality

The new tests hold. The split test lost no case. The drawing tests read the color, place, start and turn of each ring, dot and line, and all 15 broken rules fail one. The layout tests for bars fail on the code before the fix, but none has a change that could stay whole at 11.5 and not at 9.7, which is why issue 1 passes unseen. The two cases of `recheck-changes.test.ts` can move into `year-image-layout.test.ts` with the fix.

## Before opening the PR

- **CI readiness:** green on this head.
- **Commit hygiene:** this doc and `repro/recheck-changes.test.ts` are uncommitted.

## Verdict

**Ready to merge as far as these fixes go.** All four findings are closed. Issue 1 is LOW and can go in now, with its test, or as a follow-up.
