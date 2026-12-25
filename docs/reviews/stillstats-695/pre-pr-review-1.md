# Pre-PR review: stillstats#695 Let the creator order the metrics in the share image

**Branch:** `stillstats-695-share-image-order` vs `origin/main` (merge-base `d9c64df8`, "Merge pull request #693 from nick-vogel/stillstats-200-flaky-tests")
**Reviewed at:** HEAD `16df44d1` ("stillstats#695 Let the creator order the metrics in the Year report's share image") + 0 files with uncommitted changes, 11 files total, +687 / −58. No PR was open.
**Reviewed against:** stillstats#695, its approved mockup (computer and phone), the repository's rules, `CONTEXT.md`, and the approach decisions in `docs/reviews/stillstats-688/`. Run with `--fresh`; no earlier review of this branch exists.
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6, 2 code-review agents + verify pass

Lengths in the picture are in its design units: one unit is 3 pixels in the file. Every sample of reports is invented and leans towards awkward ones, so a rate describes that sample and never how often a real channel meets the case.

## What was verified and how

| Check                                       | Method                                                                                                      | Result                                                                                                      |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Types, lint, private terms                  | `pnpm typecheck`, `pnpm lint`, `node scripts/check-private-terms.mjs --range origin/main..HEAD`             | Pass (lint: 100 warnings, 2 infos, no error)                                                                |
| Full suite                                  | `pnpm exec vitest run` in two parallel shards                                                               | 8,505 passed, 2 expected fails                                                                              |
| Tooling and eval suites                     | `pnpm test:tooling`, `pnpm test:evals`                                                                      | 271 and 133 passed                                                                                          |
| Full browser walk                           | `node apps/site/test/screenshot/browser-walk.ts` in a scratch checkout of HEAD                              | All 328 steps pass                                                                                          |
| The new walk step, slowed                   | That step alone with Chrome's processor 6 and 20 times slower                                               | Passes both times                                                                                           |
| A picture that needs no reordering          | 6,248 random reports in 9 currencies, both sizes, laid out by the merge-base and by HEAD                    | All 12,496 layouts are identical                                                                            |
| Every order of two or three metrics         | 59,752 layouts of those reports, with approximate letter widths                                             | No text overlaps, is cut or crosses a bar's edge, and the first total is always the largest                 |
| The layout test's own rules in every order  | One agent ran the file over all 156 orders of one to three from six metrics                                 | No overlap or cut. The circle rule fails: issue 2                                                           |
| Earlier years' numbers beside a number line | 11,062 reports, 132,744 layouts, measured by headless Chrome with the app's fonts, in USD, EUR, BRL and INR | None loses its numbers                                                                                      |
| Circle sizes                                | 7,727 reports measured the same way, in USD, EUR, BRL and UZS                                               | Issue 2                                                                                                     |
| The panel by eye and by size                | Screenshots and measures at 1280, 728 and 390px in light and dark, three metrics with the longest name      | Matches the mockup. No name is cut, nothing scrolls sideways, and buttons are 44 by 44 in the phone's sheet |
| New tests against the base                  | The changed unit test files on the merge-base, with stubs for the missing functions                         | 25 red, 147 green. See Test quality                                                                         |
| Can the tests go red                        | Rules broken one at a time in a scratch copy                                                                | The main rules hold. Issue 1 has the gaps                                                                   |
| The spoken description's approval           | stillstats#681, "I approved these on 2026-12-25", item 6                                                    | The changed comment in `year-image.ts` is right                                                             |
| Not run                                     | Safari, VoiceOver, a real phone                                                                             | Not available here                                                                                          |

**Overall:** The feature does what the issue asks, and no defect of behaviour came from this branch. One walk check cannot fail at the phone's width, and two approved rules of the spoken text have no test. Fix issue 1 before the PR; it changes tests only. Issue 2 is older than this branch and belongs in a ticket.

## Approach decisions

- **Sideways scroll of the page in the walk:** compare `scrollWidth` with the root's `clientWidth`, as the tool page and Conversion steps do. `innerWidth` grows with too-wide content on an emulated phone.
- **What a live region says in tests:** the `heard()` helper listens only to regions a screen reader reads whole, so the attribute is part of what the tests hold.
- **Circles:** not changed on this branch, because a cap changes pictures that need no reordering, and the issue asks for those to stay as they are.

## Confirmed Issues

### 1. One walk check cannot fail on the phone, and two rules of the spoken text have no test that can fail — MEDIUM

- **Location:** `apps/site/test/screenshot/browser-walk.ts:8541`, `apps/web/src/year-image-panel.test.ts` ("each move is heard once, with the new place, one back and forth and one after a tick too", and the helper `heard()`)
- **Attribution:** introduced in `16df44d1`.
- **Real-world trigger:** none today, since the code is right. The rating follows the tautology audit (an assertion that cannot fail claims coverage the branch lacks) and the like findings of stillstats#688 (review 1 issue 6, review 5 issue 3). It is not a rating of harm to a user.

**Evidence**

```ts
          sideways: Math.max(
            document.documentElement.scrollWidth - innerWidth,
```

```ts
  const regions = openPanel().querySelectorAll('[aria-live], [role="status"]')
```

**Failure mode**

| Rule                                                      | What was broken                                                         | Result                                                                                                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| The page does not scroll sideways at 390px                | A box 900px wide added to the page during the step                      | At 728px the step reports 172px. At 390px it reports no sideways scroll, because Chrome widens `innerWidth` with the content when `mobile` is true |
| "Estimated revenue, 1 of 3" ends with how many are ticked | `order.length` replaced with `mostImageMetrics` in `YearImageOrder.tsx` | Every test passes. A move of two metrics, which is how the panel opens, would say "of 3"                                                           |
| The place is read whole                                   | `aria-atomic="true"` removed                                            | Every test passes                                                                                                                                  |

The checks inside the panel (`scrollWidth - clientWidth`) do work, and the stillstats#688 step checks the page at 390px with two metrics.

**Recommended fix**

In `apps/site/test/screenshot/browser-walk.ts`, in the stillstats#695 step only:

```diff
-            document.documentElement.scrollWidth - innerWidth,
+            document.documentElement.scrollWidth - document.documentElement.clientWidth,
```

In `apps/web/src/year-image-panel.test.ts`:

```diff
-  const regions = openPanel().querySelectorAll('[aria-live], [role="status"]')
+  const regions = openPanel().querySelectorAll('[aria-live][aria-atomic="true"], [role="status"]')
```

```diff
     await open()
-    await toggle('Likes')
     const lines = heard()
     const hears = async (name: string, line: string) => {
       await move(name)
       expect(lines.splice(0)).toEqual([line])
     }
+    await hears('Move Estimated revenue up', 'Estimated revenue, 1 of 2')
+    await hears('Move Estimated revenue down', 'Estimated revenue, 2 of 2')
+    await toggle('Likes')
     await hears('Move Estimated revenue up', 'Estimated revenue, 1 of 3')
```

All three edits were tried in scratch copies. The panel's 30 tests pass on the real code, and each of the two broken rules turns the "heard once" test red. The walk step passes on the real page, and with the 900px box it reports 510px at 390px.

**Remediation brief**

- **Design intent:** a move sets one sentence in a visually hidden live region, tied to the order that move made, so a tick clears it. It says the metric's name, its new place and how many are ticked, and `aria-atomic` makes a screen reader read all of it, not only the figure that changed. The walk's step proves the list in real Chrome at three widths, with touch emulation at 390px.
- **Full surface:** `apps/site/test/screenshot/browser-walk.ts:8541`; `heard()` and the "each move is heard once" test in `apps/web/src/year-image-panel.test.ts`. No product code changes.
- **Must preserve:** `heard()` must still hear the footer's `role="status"`, which the faded-button test relies on (`lines` stays empty there). After the two new moves the order is back to engaged views, estimated revenue, so the rest of the test runs from the state it has today.
- **Do not touch:** `mobile: true` and the touch events at 390px, which make the finger press real. The walk's other `innerWidth` comparisons belong to other steps (see Minor).
- **Proof:** `pnpm exec vitest run apps/web/src/year-image-panel.test.ts` passes. It fails with `order.length` replaced by `mostImageMetrics` in `apps/web/src/YearImageOrder.tsx`, and again with `aria-atomic="true"` removed there. Then `pnpm test:browser` passes. To see the walk's check fail, append a `div` 900px wide to `document.body` just before `const opened =` in the stillstats#695 step.

### 2. An earlier year's circle can be larger than the selected year's — LOW

- **Location:** `apps/web/src/year-image-block.ts:171`, `apps/web/src/year-image-circle.ts:69` (`earlierRadiusOf`)
- **Attribution:** pre-existing, exposed. `ed3fbd33` ("stillstats#688 Draw circles in the image for average view percentage") brought it, and this branch touches neither file. The orders that the merge-base draws show it too, and the new orders add more pictures that do.
- **Real-world trigger:** a picture of three metrics with average view percentage in a narrow column. It needs no unusual channel: the BRL case drawn for this review has 1.29 million engaged views in the year.
- **Why LOW:** every number is right and stands beside its circle. The rings only look alike in size where the selected year's should be the large one.

**Evidence**

```ts
function earlierRadiusOf(row: number): number {
  return Math.min(row / 2, earlierMost)
}
```

**Failure mode:** with its total beside it, the selected year's circle is at most 37% of its column, so its radius can fall under 17. An earlier year's radius goes to 17 whatever the column's width. In headless Chrome with the app's fonts:

| Currency     | Chat, orders of today | Chat, new orders | Story, orders of today | Story, new orders | Largest gap |
| ------------ | --------------------- | ---------------- | ---------------------- | ----------------- | ----------- |
| USD          | 177 of 2,037          | 583 of 10,185    | 0 of 2,037             | 0 of 10,185       | 0.73        |
| EUR (French) | 284 of 1,963          | 1,110 of 9,815   | 140 of 1,963           | 238 of 9,815      | 1.65        |
| BRL          | 287 of 1,962          | 1,239 of 9,810   | 119 of 1,962           | 209 of 9,810      | 1.65        |
| UZS          | 442 of 1,765          | 2,010 of 8,825   | 280 of 1,765           | 465 of 8,825      | 1.65        |

A row counts pictures in which an earlier circle is as large as the selected one or larger. The gap is the difference in radius, in units.

**Recommended fix:** a follow-up ticket, not this branch. The cap below redraws some pictures that need no reordering, and this issue asks that those stay exactly as they are. How much smaller an earlier circle should be is Nick's to choose; 0.9 is only the value tried.

```diff
-        return [earlierCircleOf(each.figure, column.x, middle, row)]
+        const most = (circles[index]?.width ?? row) * 0.9
+        return [earlierCircleOf(each.figure, column.x, middle, Math.min(row, most))]
```

With it, the repro passes, and so do the 148 tests of the picture's words, layout and drawing.

**Remediation brief**

- **Design intent:** average view percentage draws one ring per year. The selected year's is the large one, with its total inside, or beside it where the ring is too small. Each earlier ring is small and soft with its number beside it. All start at the column's left edge.
- **Full surface:** `apps/web/src/year-image-block.ts:171` alone. `pastCircleOf` in `year-image-circle.ts` also uses `earlierRadiusOf`, and places the numbers in `year-image-rows.ts:103` and `:180`. It stays as it is, so the numbers keep their column and a capped ring only leaves a little more space before its number.
- **Must preserve:** rings that start at one left edge, and "each circle is filled to its share of 100 and no further" and "a circle leaves the names" in `apps/web/src/year-image-layout.test.ts`.
- **Do not touch:** `selectedCircleOf`. Making the selected ring larger would take room from its total.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-695/repro/vitest.config.ts --root .` fails twice now (17 against 16.71 and 16.97) and passes with the cap. The first case is an order the merge-base draws, the second a new one.

### 3. Comment hygiene — LOW (aggregated)

- `apps/web/src/app.css:5078`: "a story's near as tall as the panel's choices" → "a story's at 27.5rem, shorter than the panel's choices". With the order list the choices measure 643.5px at 1280px and 655.5px at 728px, against the story's 440px.
- `apps/web/src/year-report.ts:65`: "Each metric's name, on its card and in the checklist" → "Each metric's name, on its card, in the checklists and in the share image's order list".

## Needs Further Investigation

### A. VoiceOver in Safari may not call the order list a list, and its numbers are hidden

`.year-image-order ol` has `list-style: none`. [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/list-style) says Safari then drops the list from the accessibility tree, and WebKit's `AccessibilityNodeObject.cpp` gives such a list the role of a group. The comment on `PlaceNumber` hides the numbers because "a screen reader counts the list itself", which would not hold there. A VoiceOver user would then hear a metric's place only after a move. The button names and the sentence after a move are not affected, so the issue's criteria still hold. Chrome's tree has the list "Order" with one item per filled place.

**What would settle it:** open the panel on staging in Safari with VoiceOver on, move through the list, and hear whether it says "list" and a position. If it does not, this is LOW, introduced here. The fix is `role="list"` on the `ol`, with a `biome-ignore lint/a11y/noRedundantRoles` that gives the WebKit reason, since Biome refuses the role without one (run and seen).

## Reviewed and Dismissed

- **A number line loses its earlier years' numbers in some orders:** seen only with approximate letter widths, where a sum lands a rounding error short. Measured by Chrome, none of 132,744 layouts loses them.
- **The walk reads the picture's description before a slow drawing lands:** the step passes with the processor 20 times slower.
- **The remade row of the neighbor (`made` in `YearImageOrder.tsx`):** it looks redundant and is not. Without it React moves the pressed row on "down", and the focus leaves the button for a moment. A test and the walk both hold it.
- **`said.of === picked` compares arrays by identity:** intended. A move stores the same array it hands to `onOrder`, and any tick makes a new one, which clears the words.
- **`movedImageMetricsOf` returns a copy where there is no neighbor:** the panel never calls it from a faded button, so nothing is drawn again.
- **Safari on a Mac does not focus a button on a click:** that is how Safari treats every button in the app, and the move does not take focus from anything.
- **The 62rem rule for rows of 2.5rem:** two lines measure 33px, so 36px would hold them, but the taller row matches the taller names and no comment there is wrong.
- **Text up to one unit past the picture's margin:** the layout's existing allowance (`+ 1` in `year-image-rows.ts`), older than this branch.
- **`nextMetricsOf` in `year-report.ts`:** still used by `YearMetrics.tsx`.

## Minor / nits

- In a window 720px tall at 1280px, the panel now shows 541 of its 668px, so the last checkboxes need a scroll, which moves the picture up with them. Without the order list the content would be about 510px and would fit. This follows from the approved layout. On a phone the picture stays in view.
- Two quick presses of "down" in the same place move one metric and then its neighbor, which restores the order. This follows from the approved swap.
- The stillstats#695 step sets no color scheme and takes the one the step before left. The list has no layout rule that depends on the scheme, and both were read by eye here.
- Nine other checks in the walk compare the page's `scrollWidth` with `innerWidth`. Whether they run with `mobile: true` was not checked. A follow-up could look at them together.

## Test quality

Tests added: 14 (8 in `year-image.test.ts`, 6 in `year-image-panel.test.ts`), and one that replaces the old "revenue comes last" test. On the merge-base with stubs, 25 tests of the three files fail and 147 pass. Every new test is red there by an assertion or a missing control.

Two of the red ones, "each circle is filled" (Chat) and "a circle leaves the names", are red because the new picks meet issue 2's circles on the merge-base, so they prove nothing about this branch. The four "what the panel opens with" cases stay green, which is right for "opens as it does today". No removal test, no call-shaped test and no snapshot.

The rules that can go red: a tick joins at the end, `yearImageOf` keeps the given order, the neighbor's remake, `aria-disabled` rather than `disabled`, a faded press does nothing, a tick clears the words, no buttons with one metric, three places. To strengthen: issue 1. No test shares a reordered picture from a phone, though the walk copies and saves one in the Story size and all three ways take the same drawing.

## Before opening the PR

- **CI readiness:** types, lint, the full suite, tooling, evals and the walk are green locally on Node 26.3.0. The repository pins 24, which CI uses.
- **Commit hygiene:** issue 1 as one commit, issue 3 as another. This doc and `repro/` go with the branch.
- **Likely reviewer asks:** the follow-up ticket for issue 2, and a VoiceOver check on staging (A).

## Verdict

**Not ready as it stands, by one small fix to the tests.** Fix issue 1 (MEDIUM) before the PR opens; it changes no product code. Issue 3 can go in the same round. Issue 2 is older than the branch and ships as a follow-up ticket. Item A is a check on staging and does not hold the PR.

## Remediation (2026-12-25)

| Finding    | Commit                                                                                                                  | Proof                                                                                                                                                                                                                                                                                                                                  | Comments added                                                                            | Verify verdict               |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------- |
| 1 (MEDIUM) | `1e886e96` stillstats#695 pre-PR review 1 finding 1: A walk check and two spoken-text rules had no test that could fail | `pnpm exec vitest run apps/web/src/year-image-panel.test.ts` passes (30 tests). "each move is heard once" fails with `mostImageMetrics` in place of `order.length`, and again without `aria-atomic`. With the 900px box, the walk's step read 0 at 390px with the old check and reads 510 with the new one. `pnpm test:browser` passes | 0. The one-line JSDoc of `heard()` now says that it hears the regions that are read whole | proved by execution          |
| 2 (LOW)    | not worked                                                                                                              | outside this pass by its brief                                                                                                                                                                                                                                                                                                         | none                                                                                      | open, for a follow-up ticket |
| 3 (LOW)    | not worked                                                                                                              | outside this pass by its brief                                                                                                                                                                                                                                                                                                         | none                                                                                      | open                         |

**The 900px box fails the step at 390px without the new check too.** The finger presses miss their buttons on the wider page, and the step reports that. The old check still never said that the page scrolls sideways.

**Checks on the fix:** the full suite in three shards (8,505 passed, 2 expected fails), `pnpm test:tooling` (271), `pnpm test:evals` (133), `pnpm typecheck`, `pnpm lint` and all 328 steps of the walk pass.
