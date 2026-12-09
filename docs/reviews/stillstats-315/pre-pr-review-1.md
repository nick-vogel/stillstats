# Pre-PR review: stillstats#315 The edit-mode card head keeps its info button clear of the remove control (adversarial)

**Branch:** `stillstats-315-edit-info-remove-overlap` vs `origin/main` (merge-base `71ef3aad` Merge pull request #318 from nick-vogel/stillstats-316-toggletip-note-description)
**Reviewed at:** HEAD `ea5f6910389fe962b6ed0ae8abe620874aec8824` (Merge remote-tracking branch 'origin/main' into stillstats-315-edit-info-remove-overlap), clean worktree, 4 files total, +214 / −49. Source: `apps/web/src/app.css` (+22 / −5), `apps/web/src/Cards.tsx` (+6 / −1). Tests: `apps/site/test/screenshot/browser-walk.ts` (+121 / −43), `docs/reviews/stillstats-244/repro/edit-info-overlap.sh` (+65, new). Its own commits are `72cc72f0` (stillstats#315 In edit mode, a 3-column card's info button overlaps its remove control at narrow 12-column widths) and `5f3580be` (stillstats#315 review pass 1 finding 1: In edit mode the info button leaves the label's line wherever the whole label does not fit beside it).
**Reviewed against:** stillstats#315 and its remediation brief (Design intent, Full surface, Must preserve, Do not touch, Proof), `AGENTS.md`, `.claude/rules/` (`public-repository`, `row-level-security-tests`, `youtube-test-limits`), and the global rule `tests-can-go-red`
**Date:** 2026-12-09
**Reviewer:** Claude Fable 5.2 (high), adversarial pass

## What was verified and how

Every attack ran against the branch head. Attacks 1 to 7 and 9 to 12 ran on a page built by the web app's own Vite from the branch's `apps/web/src/app.css`, `Cards.tsx` (`MetricCard`), `SummaryGrid.tsx` and `Toggletip.tsx` (React 19.3.1, Base UI 1.9.0): the real components, in edit mode and out of it, inside a `.signed-in-screen` of a set width with a `.controls-bar` before the grid, as `App.tsx:1541`, `:1682` and `:1715` nest them. Google Chrome 158 headless drove it through playwright-core 1.58.2, with the Switzer and JetBrains Mono files loaded unless the attack says otherwise. Attacks 11 and 12 also ran in Playwright's WebKit build 2336, which stands in for Safari: Safari itself was not driven. Attack 8 is the branch's own script. That harness lived in a `mktemp -d` folder and is gone; the two attacks that broke are preserved as self-contained scripts in `repro/`, on the markup those components render.

The base's behaviour, where an attack needed it, came from an override sheet that restores the base's declarations on the same page (`flex-wrap: nowrap`, no head padding, the label at `flex: 0 1 auto`, the info button's `margin-inline-end: 1.75rem`, and `z-index: auto` on the edit box and the remove control), since `git` only reads here.

| Check                                                                        | Method                                                                                                                                                                                                                                                                                                                                                                                                                         | Result                                          |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| 1. A 3-column noted card at every 12-column screen width from 640px to 720px | 486 cases: each pixel of width, plain and chooser, the revenue, impressions and CTR cards. Per case: the info button and the remove control share no part of their boxes, `elementFromPoint` at each one's centre finds it, no line of the label lies under the remove control, the button is inside the card, and the button is on the label's line exactly when the label's widest word, the gap and the button fit the head | Held                                            |
| 2. The same sweep with the font files refused                                | The same 486 cases with every `.woff2` request aborted, as a public clone without the Fontshare fonts serves the page (`system-ui`)                                                                                                                                                                                                                                                                                            | Held                                            |
| 3. Every card width on every wider screen                                    | 6,156 cases: screen widths 640px to 2000px in 8px steps, card widths 3, 4, 5, 6, 8 and 12 columns, plain and chooser, same checks                                                                                                                                                                                                                                                                                              | Held                                            |
| 4. One-column screens                                                        | 624 cases: screen widths 280px to 639px in 7px steps, same checks                                                                                                                                                                                                                                                                                                                                                              | Held                                            |
| 5. Real presses in edit mode                                                 | 15 cases at 650px chooser, 660px, 720px (3 and 4 columns) and 1100px: a real mouse press on the info button's centre, then Escape, then a real press on the remove control's centre. Read after each: the open dialogs, the cards removed, the charts chosen, the focused element, the head's boxes, and the position of Base UI's focus guards beside the trigger                                                             | Held                                            |
| 6. An edit-mode card scrolled under the stuck controls bar                   | 21 controls (the info button, the remove control and the RPM line, plain and chooser, 3 and 4 columns): the page scrolled so the control's centre is at the bar's middle, then `elementFromPoint` there                                                                                                                                                                                                                        | Held                                            |
| 7. A card outside edit mode scrolled under the stuck controls bar            | The same scroll and read on 12 controls outside edit mode, plain and chooser                                                                                                                                                                                                                                                                                                                                                   | **Broke** (finding 1)                           |
| 8. The ticket's Proof, by its letter                                         | `sh docs/reviews/stillstats-244/repro/edit-info-overlap.sh`                                                                                                                                                                                                                                                                                                                                                                    | Held                                            |
| 9. The walk's new check against the base's rules (`tests-can-go-red`)        | The script `infoAndRemoveApart` evaluates (`browser-walk.ts:8820`), lifted verbatim from the file, run on the walk's six steps as screen widths (1100px, 604px chooser, 720px at 4 columns; 650px chooser, 659.2px and 720px at 3 columns) with the base's declarations restored                                                                                                                                               | Held                                            |
| 10. The walk's new check against the head without the label's zero basis     | The same lifted script with only `flex: 1 1 0` taken off the label                                                                                                                                                                                                                                                                                                                                                             | Held                                            |
| 11. WebKit                                                                   | The 486 cases of attack 1 in Playwright's WebKit build 2336                                                                                                                                                                                                                                                                                                                                                                    | Held                                            |
| 12. A card made narrower, then wider again                                   | The grid rendered at 4 columns, then 3, then 4 again, as React does it (the same nodes, `--card-width` alone changed), reading each card's height and its head's. In Chrome and in WebKit                                                                                                                                                                                                                                      | **Broke** in WebKit (finding 2); held in Chrome |
| Setup: the notes suite on the branch head                                    | `apps/web/src/summary-notes.test.ts` through a narrowed vitest config that reused the root config with `globalSetup` cleared (config deleted after the run)                                                                                                                                                                                                                                                                    | 13 of 13 passed                                 |
| Setup: type check                                                            | `pnpm --filter @creator-analytics/web typecheck` and `pnpm --filter @creator-analytics/site typecheck`                                                                                                                                                                                                                                                                                                                         | Passed                                          |
| Setup: lint of the preserved repro                                           | `pnpm exec biome check docs/reviews/stillstats-315`                                                                                                                                                                                                                                                                                                                                                                            | Passed                                          |
| Not run: the whole browser walk                                              | `pnpm test:browser` builds both apps and walks every route; the pass's 12 executions went to the attacks, and the walk's check for this ticket ran lifted (attacks 9 and 10)                                                                                                                                                                                                                                                   | Not run                                         |

**Overall:** The branch does what stillstats#315 asked. Across more than 7,000 measured cases in Chrome and 486 in WebKit, the info button and the remove control never touch, each takes its own press, the label never runs under the remove control, and the button leaves the label's line only on a card too narrow for the label's widest word beside it. The new walk check goes red on the base's rules and on the head without the label's zero basis. Two things broke nearby, both already on `main`, both behind `release_summary_rhythm`, which is off in production and staging: outside edit mode a plain card's info button shows through the stuck controls bar, and in WebKit an edit-mode card stays as tall as its tallest moment after it is widened again. Neither blocks this merge.

## Confirmed Issues

### 1. Outside edit mode, a plain card's info button paints over the stuck controls bar and takes the press there — LOW

- **Location:** `apps/web/src/app.css:967-969` (`.card-info`), against `apps/web/src/app.css:1464-1467` (`.controls-bar`)
- **Attribution:** pre-existing, untouched. `git show 71ef3aad:apps/web/src/app.css | grep -n -A3 '^\.card-info {'` prints `position: relative; z-index: 1` at line 967, and `git log --oneline --reverse -S'.card-info {' -- apps/web/src/app.css` names `b78fe4ce` (stillstats#255 The summary's notes move onto their cards as toggletips, and the purge note to the end) first. This branch fixes the same shape inside edit mode only, with the stacking context it gives `.summary-grid-editing` (`app.css:1156-1159`), and its comment there states the rule ("the whole card under the sticky controls bar's z-index 1") that a plain card outside edit mode still breaks.
- **Real-world trigger:** with `release_summary_rhythm` on, a creator on a screen wide enough to stack the charts (so the cards are plain, not choosers) scrolls the channel summary until the revenue, impressions or CTR card's head passes under the stuck controls bar. The card's info icon shows on top of the bar, and a press there opens the card's note and not the bar's control under it. **LOW, capped: no user path today**, since `apps/api/flags/production.json:5` and `apps/api/flags/staging.json:5` hold `"release_summary_rhythm": false`. It is reachable on the day the flag turns on (stillstats#259 removes it), and stays LOW then: a 1.5rem icon over the bar for about 50px of scroll, and a wrong press that opens a note.

**Evidence** — `apps/web/src/app.css:967-969` and `:1464-1467`:

```css
.card-info {
  position: relative;
  z-index: 1;
```

```css
.controls-bar {
  position: sticky;
  top: 0;
  z-index: 1;
```

**Failure mode** — a plain `.card` is no stacking context (`Cards.tsx:45-47` gives it the class `card` alone), so its info button's `z-index: 1` sits in the signed-in screen's stacking context, where the controls bar holds the same `z-index: 1`. The card comes later in the page (`App.tsx:1682`, then `:1715`), so the button paints over the bar and takes its press. With the real components at a 1100px screen, plain 4-column cards, the button's centre scrolled to the bar's middle (bar 0 to 53.2px, centre at 26.4px): `elementFromPoint` finds the info button's icon for the revenue, impressions and CTR cards, and the same at 660px with 3-column cards. The same read in edit mode finds the bar (attack 6), and on a chooser card finds the bar, since `.card-chooser` holds its own stacking context (`app.css:882-885`). This is the defect creator-analytics issue 268 fixed for the RPM line, back on the plain card. The preserved script prints:

```
FAIL plain card revenue underBar=true barCoversInfo=false
FAIL plain card impressions underBar=true barCoversInfo=false
FAIL plain card ctr underBar=true barCoversInfo=false
```

**Recommended fix** — give a card that holds an info button its own stacking context, as the chooser card and the edit box have, so the button's `z-index: 1` stays inside the card and the whole card stays under the bar:

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -964,6 +964,11 @@
   gap: 0.5rem;
 }
 
+.card:has(> dt > .card-info) {
+  position: relative;
+  z-index: 0;
+}
+
 .card-info {
   position: relative;
   z-index: 1;
```

Checked on the real-component page with this rule added: all 33 controls of attacks 6 and 7 are then covered by the bar, the 15 press cases of attack 5 still pass, the 486 cases of attack 1 and 2,088 cases across 280px to 2000px still pass, and the walk's lifted check stays green on its six steps.

**Remediation brief**

- **Design intent:** the controls bar sticks at the top of the signed-in screen at `z-index: 1`, and everything that scrolls under it stays under it. Each thing in the summary that needs a `z-index` of its own holds it inside a stacking context of its own at `z-index: 0`: the chooser card (`app.css:882-885`, creator-analytics issue 268), the numbers table (`app.css:2625-2627`), and the edit-mode box (`app.css:1156-1159`, stillstats issue 315). The info button needs `z-index: 1` only to sit above a chooser label's stretched `::after` (`app.css:907-912`), and a plain card with a note has no context to hold it. Correct behaviour: with any card scrolled under the stuck bar, in edit mode or out of it, a point inside the bar finds the bar.
- **Full surface:** `apps/web/src/app.css:960-969` (the new rule sits between the head's rule and `.card-info`; the comment above `.card dt:has(> .card-info)` at `app.css:955-959` is where the reason goes). `apps/site/test/screenshot/browser-walk.ts:8892-8921`: the walk has no step that scrolls a card under the bar, so add one beside the edit-mode steps, with the summary rhythm on, on the paid sample channel at 1440px, outside edit mode and in it, that scrolls each of the revenue, impressions and CTR cards' info buttons under the stuck bar and reads `elementFromPoint` at the button's centre. The edit-mode half pins the stacking context this branch added, which no step pins today: with `z-index: 0` taken off `.summary-grid-editing` the walk's lifted check stays green, since the wrap alone keeps the two controls apart.
- **Must preserve:** the info button above the chooser label's `::after` inside and outside edit mode, so a press on it opens the note and chooses no chart (`apps/web/src/summary-notes.test.ts`, and the walk's `infoHit` in `infoAndRemoveApart`, `browser-walk.ts:8820`). The remove control above the info button in edit mode: it is the edit box's child, not the card's, so the card's new context does not hold it. The toggletip's popup above everything: Base UI portals it to the body (`apps/web/src/components/ui/popover.tsx:36-38`). The card's box, size and place: `position: relative` with no inset moves nothing.
- **Do not touch:** `.card-info`'s `z-index: 1` (`app.css:969`) and `.card-chooser`'s `z-index: 0` (`app.css:882-885`), which the ticket's own brief also fences. `.summary-grid-editing`'s `z-index: 0` and `.summary-grid-remove`'s `z-index: 2` (`app.css:1156-1159`, `:1170-1172`): attack 6 held on them.
- **Proof:** `sh docs/reviews/stillstats-315/repro/info-over-sticky-bar.sh` exits 1 today with the three `FAIL plain card` lines above, and must print `PASS all 9 cases` and exit 0 after the fix. It builds the web app into a temp folder and reads the built stylesheet in headless Chrome (`CHROME_PATH` overrides the Chrome it runs).

### 2. In WebKit, an edit-mode card that grew when its head wrapped stays that tall after it is widened again — LOW

- **Location:** `apps/web/src/app.css:1165-1168` (`.summary-grid-editing > dl`), reached through `apps/web/src/app.css:995-998` (the head's `flex-wrap: wrap`)
- **Attribution:** pre-existing, exposed (wider). The stale height is on the base: `git show 71ef3aad:apps/web/src/app.css | grep -n -A3 '^\.summary-grid-editing > dl'` prints `display: grid` at line 1148, from `a2830860` (stillstats#129 Edit mode with the keyboard), and with the base's declarations restored the revenue, CTR and "Average view duration" cards keep their 3-column height at 4 columns (141.4px, 163.8px and 116.4px, against 119px, 141.4px and 94px fresh), because their labels wrap at 3 columns. This branch widens it: on the base the impressions card does not grow at 3 columns (119px throughout), and on the head its info button wraps under the label there (`72cc72f0`), so it grows to 149.4px and keeps that at 4 columns. The CTR card's leftover grows from 163.8px to 194.2px for the same reason.
- **Real-world trigger:** with `release_summary_rhythm` on, a creator in Safari, in edit mode on a 12-column screen, drags a metric card's resize edge down to 3 columns and back out, or widens the window. The card's head goes back to one line and the card, and every card in its row, stays up to 53px taller than it should be until the grid is laid out afresh, as on leaving edit mode. **LOW, capped: no user path today**, since the flag is off in production and staging (`apps/api/flags/production.json:5`, `apps/api/flags/staging.json:5`), and it was shown in Playwright's WebKit build 2336, not in Safari itself. Check before the flag turns on: in Safari, in edit mode at a window about 1024px wide, drag the impressions card to 3 columns and back to 4, and compare its height with the card beside it.

**Evidence** — `apps/web/src/app.css:1165-1168`, the `dl` that `SummaryGrid.tsx:125` puts around an edit-mode metric card:

```css
.summary-grid-editing > dl {
  display: grid;
  margin: 0;
}
```

**Failure mode** — in edit mode a metric card is three grids deep: the edit box (a grid, as every child of `.summary-grid` is, `app.css:1078-1082`), its `dl`, and the `.card`, a size query container. When the card's content gets shorter, WebKit keeps the row's earlier height. Outside edit mode, where the `dl` is the grid's own child, the same change shrinks the row in WebKit, and Chrome shrinks it in both. With the real components at a 720px screen, one card per row, rendered at 4 columns, then 3, then 4 (card height / head height):

```
WebKit, head    fresh 4: revenue 119/22.4    impressions 119/22.4    ctr 141.4/44.8
                at 3:    revenue 141.4/44.8  impressions 149.4/52.8  ctr 194.2/97.6
                back 4:  revenue 141.4/22.4  impressions 149.4/22.4  ctr 194.2/44.8
Chrome, head    back 4:  revenue 119/22.4    impressions 119/22.4    ctr 141.4/44.8
```

A relayout of the grid (its `display` set to `none` and back) returns WebKit to the fresh heights. The preserved script, on the markup alone, prints:

```
FAIL impressions: 119px at 4 columns (head 22.4px), 124.4px at 3 (head 52.8px), 124.4px back at 4 (head 22.4px)
FAIL ctr: 119px at 4 columns (head 44.8px), 169.2px at 3 (head 97.6px), 169.2px back at 4 (head 44.8px)
FAIL averageViewDuration: 94px at 4 columns (head 22.4px), 116.4px at 3 (head 44.8px), 116.4px back at 4 (head 22.4px)
```

**Recommended fix** — lay the edit-mode `dl` out as a column flex box whose card fills it, which takes one grid out of the nesting and gives the same boxes:

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -1163,8 +1163,13 @@
 }
 
 .summary-grid-editing > dl {
-  display: grid;
+  display: flex;
+  flex-direction: column;
   margin: 0;
 }
 
+.summary-grid-editing > dl > .card {
+  flex: 1;
+}
+
 .summary-grid-remove {
   position: absolute;
```

The line this removes, `display: grid` on the `dl`, did one thing: its one child, the card, filled the `dl`'s width and its row's height. The column flex box keeps the width by its default stretch and the height by `flex: 1`. Checked on the real-component page with these rules added: in WebKit the heights after 4, 3, 4 columns equal the fresh ones, with two cards sharing a row so the shorter one must stretch (both 149.4px at 3 columns, both 119px back at 4); in Chrome every height at each step equals the head's; and the Chrome sweeps, the press cases and the walk's lifted check pass as under finding 1. This is a workaround for a WebKit layout behaviour whose cause this pass did not trace, shown in one WebKit build. If it does not hold in Safari itself, the finding goes back to triage: do not stack a second workaround on it.

**Remediation brief**

- **Design intent:** with `release_summary_rhythm` on, a metric card's row is one auto track that is as tall as its tallest card, and every card stretches to its row (`app.css:1093-1139`, stillstats issue 257). In edit mode the grid's child is the focusable edit box around the card's `dl` (`SummaryGrid.tsx:105-149`), and the card must fill that box exactly as it fills its place outside edit mode, so the remove control, the drag handle and the resize edge sit on the card's own corners and edges. A card's height follows its content at every moment: after its head goes back to one line, its row is as tall as a freshly laid out one.
- **Full surface:** `apps/web/src/app.css:1165-1168` and the new rule after it. No markup changes: `SummaryGrid.tsx:125` keeps the `dl`. The comment above `.summary-grid-editing` (`app.css:1148-1155`) describes the box and is where a reason goes. No test in the repository runs WebKit, so the proof is the preserved script, and the Chrome walk pins only that the change moves nothing there.
- **Must preserve:** the card filling its row's height and its box's width in edit mode, so a short card beside a tall one in the same row is as tall as it (the walk's summary rhythm steps, and `min-height: var(--card-type-place)` on `.summary-grid[data-rhythm] .card`, `app.css:1132-1134`). The `dl`'s `margin: 0`. The info button and remove control apart and each pressable at every width (`infoAndRemoveApart`, `browser-walk.ts:8820`, and `sh docs/reviews/stillstats-244/repro/edit-info-overlap.sh`). The flag-off grid, whose rows are fixed tracks a metric card spans three of.
- **Do not touch:** the head's `flex-wrap: wrap` and the label's `flex: 1 1 0` (`app.css:995-1002`): they are the stillstats#315 fix, attacks 1 to 5 and 9 to 11 held on them, and the stale height is on the base without them. The `.card`'s `container-type: inline-size` (`app.css:838`), which the number's size reads.
- **Proof:** from the repo root, with a playwright-core package and its WebKit build on the machine: `PW_CORE=~/Library/pnpm/store/v11/links/@/playwright-core/1.58.2/c449642dd654d40762eab238a3aedf80a5c9875a952a43a0e079886562ea3542/node_modules/playwright-core PW_WEBKIT=~/Library/Caches/ms-playwright/webkit-2336/pw_run.sh node docs/reviews/stillstats-315/repro/stale-height-webkit.mjs` exits 1 today with the three `FAIL` lines above, and must print `PASS all 4 cards` and exit 0 after the fix. Those two paths are this Mac's on 2026-12-09; on another machine, point `PW_CORE` at any playwright-core folder and `PW_WEBKIT` at a WebKit `pw_run.sh` it can drive. The script exits 2 when either is unset.

## Reviewed and Dismissed

- held: at every pixel of screen width from 640px to 720px, plain and chooser, the 3-column revenue, impressions and CTR cards keep the info button and the remove control apart, each found at its own centre, the label clear of the remove control and the button inside the card; the button is under the label on the impressions and CTR cards at every one of those widths, and beside it on the revenue card once the head has room for "Estimated", the gap and the button (486 cases).
- held: the same 486 cases with the font files refused, on `system-ui`, where the widest words measure 64.3px and 77.7px against Switzer's 63.2px and 77.6px.
- held: screen widths 640px to 2000px, card widths 3 to 12 columns: the same checks pass in all 6,156 cases, and no card wraps its button though the widest word fits, or keeps it beside a label it does not fit.
- held: one-column screens from 280px to 639px: the button stays on the label's line and clear of the remove control in all 624 cases.
- held: a real press on the info button in edit mode opens that card's note alone, removes no card and chooses no chart; the head's boxes and the card's height are the same with the note open, since the two focus guards Base UI puts beside the trigger are `position: fixed` and take no place in the head; Escape closes it with focus back on the button; a real press on the remove control removes that card alone and opens no note (15 cases, wrapped and unwrapped heads).
- held: an edit-mode card's info button, remove control and RPM line, scrolled under the stuck controls bar, are all covered by the bar, plain and chooser, at 3 and 4 columns (21 controls). The ticket's Must preserve.
- held: `sh docs/reviews/stillstats-244/repro/edit-info-overlap.sh` prints `PASS all 18 cases` and exits 0, as the ticket's Proof asks. Its plain cards hold the label as bare text, not in the `span` `Cards.tsx:52-55` now renders, so it does not see the label's zero basis; attacks 1 to 4 ran on the real markup.
- held: the walk's check, lifted from `browser-walk.ts`, is green on the head at its six steps and red with the base's declarations: 8 failures, all at the three 3-column steps, among them the ticket's two wrong presses (`infoHit=false` on impressions at 950px, `removeHit=false` on impressions at 960px).
- held: the walk's check is red on the head without the label's zero basis: 2 failures, the 4-column CTR card at 1024px that review pass 1 finding 1 named, and the 3-column revenue card at 1024px.
- held: the 486 cases of the first sweep pass in Playwright's WebKit build 2336, with the same wrap decisions as Chrome.
- cleared: the toggletip's popup trapped inside the edit box's new stacking context. `apps/web/src/components/ui/popover.tsx:36-38`: the popup is in Base UI's portal at the body's end, in a positioner at `z-index: 2`.
- cleared: another control inside an edit-mode card that needed to escape the new stacking context. In `app.css` the only positive `z-index` inside a summary card are `.card-info` (`:969`), `.card-choose-detail` (`:928`, already inside `.card-chooser`'s context, `:882-885`) and the numbers table's sticky rows (`:2648-2651`, inside the table's own context, `:2625-2627`); the menus, selects and tooltips of the charts are Base UI portals (`apps/web/src/components/ui/`).
- cleared: a head that wraps in the flag-off grid, whose rows are fixed tracks. `apps/web/src/ChannelSummaryFigures.tsx:210`: a card gets a note only with `summaryRhythm`, so with the flag off no head matches `:has(> .card-info)`.
- cleared: a noted card narrower than 3 columns. `packages/api-types/src/layouts.ts:59-66`: every metric card's `minWidth` is 3, and `:207` refuses a saved width under it.
- cleared: a caller that relied on the label as the head's bare text. `MetricCard` has two callers: `apps/web/src/Cards.tsx:132` passes no note, so its head is unchanged, and `apps/web/src/ChannelSummaryFigures.tsx:207` is the one that passes a note. The tests read `dt.textContent`, which the `span` leaves as it was, and no rule in `app.css` selects a `span` in a card's head.
- cleared: a double submit, two writers or an out-of-order event. `app.css` and `Cards.tsx` hold no state and start no request; the only writes in the diff are the walk's own layout `PUT` and its restore in a `finally` (`browser-walk.ts:8905-8917`), one step at a time.
- cleared: a network, database or child process failing midway. The product change is two stylesheet rules and one element; the one resource it depends on, the font, is attack 2.
- not run: a browser minimum font size or text-only zoom, which grows the label without growing the rem-sized card: the 12 executions were spent.
- not run: a card without a note in edit mode, whose head has no reserve beside the remove control (the reserve is on `dt:has(> .card-info)` alone), so a label such as "Engaged views" on a 3-column card may run under the control. On the base since stillstats#129 and not changed here: the 12 executions were spent.
- not run: Firefox. No Firefox build on the machine can be driven: Playwright's cache holds Chromium and WebKit only.
- not run: the whole browser walk (`pnpm test:browser`): the 12 executions were spent on the attacks, and its check for this ticket ran lifted in attacks 9 and 10.

## Verdict

Two proven breaks, both LOW, both follow-ups and neither a merge blocker. Twelve attacks ran against the head: ten held, and the stillstats#315 fix itself held in every one of more than 7,000 measured cases in Chrome and 486 in WebKit. Finding 1 (a plain card's info button over the stuck controls bar) and finding 2 (a stale card height in WebKit after a resize in edit mode) are both on `main` already, finding 2 a little wider on this branch, and both sit behind `release_summary_rhythm`, off in production and staging. The branch is ready to merge on this pass. Both findings want fixing before stillstats#259 turns that flag on for good.
