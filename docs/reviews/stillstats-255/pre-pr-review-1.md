# Pre-PR review: stillstats#255 The summary's notes as toggletips (adversarial)

**Branch:** `stillstats-255-notes-as-toggletips` vs `origin/main` (merge-base `caedda323d3d79054f9beaf2a0652eee522140f4`, Merge pull request #272 from nick-vogel/stillstats-254-cards-share-grid-row)
**Reviewed at:** HEAD `1621d2e220f58dbe08f0e4fbc9a1cb4a1880b724` (stillstats#255 The info button names are approved), clean worktree, 11 files, +844 / −30
**Reviewed against:** nick-vogel/stillstats#255 acceptance criteria, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-06
**Reviewer:** Claude Sonnet 5.5 (medium), adversarial pass

## What was verified and how

| Check                                                                                                                                 | Method                                                                                                                           | Result                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Setup: branch suites on head                                                                                                          | `summary-notes.test.ts`, `summary-grid.test.ts`, `card-notes.test.ts` through a scratch vitest config with `globalSetup` cleared | 25 of 25 pass                                                         |
| A1 layout without the revenue card loses the currency and no-format notes                                                             | executed, then control                                                                                                           | cleared (below)                                                       |
| A2 layout without impressions and CTR loses the history note                                                                          | executed, then control                                                                                                           | cleared (below)                                                       |
| A3 control: same layouts with the flag off                                                                                            | executed                                                                                                                         | the notes do not show today either, so A1 and A2 are not regressions  |
| B1 a second info button pressed while the first toggletip is open                                                                     | executed in happy-dom with an outside press first                                                                                | held: one toggletip open, the second one's                            |
| B2 a non-owner of an ended channel                                                                                                    | executed                                                                                                                         | held: the purge note shows with no subscribe-again link               |
| B3 pressing the revenue info button                                                                                                   | executed                                                                                                                         | held: the route and the revenue label's `aria-pressed` are unchanged  |
| B4 each note's text counted in the whole document after opening the revenue toggletip                                                 | executed                                                                                                                         | held: the currency note and the no-format note show once each         |
| C1 edit mode: key presses inside the portalled toggletip reach the card's key handler                                                 | read                                                                                                                             | cleared                                                               |
| C2 edit mode: Escape closing the toggletip also leaves edit mode                                                                      | read                                                                                                                             | cleared                                                               |
| C3 the toggletip on a card that shows a message, such as the consent button                                                           | read                                                                                                                             | cleared                                                               |
| C4 the purge note's 1.5rem gap, the toggletip inside the window at 375px, the info button above a chooser label's stretched `::after` | not run                                                                                                                          | CSS layout and real pointer hits need Chrome, as the test header says |

**Overall:** Nothing broke. The attacks that looked likeliest, a layout that drops a note's card and edit mode's key handling around the portalled popup, both fail to reach the change. The layout and real-pointer checks belong to the browser walk, which this pass could not run.

## Confirmed Issues

None.

## Reviewed and Dismissed

- A1 layout without the revenue card loses the currency and no-format notes. cleared: `apps/web/src/channel-summary.ts:253-257`, both notes are null unless the layout's `metrics` hold revenue, so with the card gone the note shows nowhere today either; A3's flag-off run shows `currencyNote` 0 times, so the branch loses nothing.
- A2 layout without impressions and CTR loses the history note. cleared: `apps/web/src/channel-summary.ts:258`, the history note needs the history shown, which the layout's metrics gate, and the flag-off control A3 shows no note for the same layout.
- A3 flag off, layout without the revenue card shows the currency note. held: the run shows it does not (0 of 1 expected). This is the control, not a defect: it proves A1 and A2 preexist the branch. A3's assertion was wrong about today's behaviour, not the branch's.
- B1 second toggletip while one is open. held: `vitest run` of a scratch test, one dialog named "About the stored history".
- B2 non-owner of an ended channel. held: the purge note renders with no link.
- B3 info button chooses a chart or changes the route. held: `location.search` and `aria-pressed` the same before and after the press.
- B4 note texts duplicated in the page when the toggletip opens. held: each of the currency and no-format notes shows once. A further assertion of mine, that `p.note` is 1 in the container, was wrong, since the purge note and other screens' notes also match; it is not a break.
- C1 edit mode key presses inside the portalled toggletip. cleared: `apps/web/src/SummaryGrid.tsx:104-106`, the card's `onKeyDown` acts only when `event.target === event.currentTarget`, so a key from the popup, which React bubbles through the portal, is ignored.
- C2 Escape closing the toggletip leaves edit mode. cleared: `git grep "'Escape'"` in `apps/web/src` finds handlers only in `HeaderMenu.tsx:96`, `chart-slider.ts:41` and `launch-chart.ts:213`, none on the edit bar or summary.
- C3 toggletip on a message card. cleared: `apps/web/src/channel-summary.ts:257`, the currency note shows only when revenue shows, so a card in message mode has no note and `cardNoteOf` returns null, which `apps/web/src/summary-notes.test.ts` pins ("the revenue card carries no info button when no revenue note shows").
- C4 the purge note's 1.5rem gap, the toggletip inside the window at 375px and 1440px, and the info button's stacking above a chooser label. not run: the plain script cannot lay out CSS, and the narrowed vitest config runs in happy-dom, which lays nothing out; the ticket's walk criteria cover these in Chrome.

## Verdict

No proven break. Twelve attacks were listed and every one has an outcome: 5 executed and held or controlled, 5 cleared by reading, 1 not run, and 1 control. The layout, stacking and window checks stay with the browser walk, so that walk is what remains before the PR.
