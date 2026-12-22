# Pre-PR review: stillstats#636 average columns in the numbers table (adversarial)

**Branch:** `stillstats-636-average-viewed-columns` vs `main` (merge-base `cd69c4a65fa498492ac1f9806beb7607593112f5`, Merge pull request #641 from nick-vogel/stillstats-635-average-viewed-chart)
**Reviewed at:** HEAD `113b7cd6c940184e487056daa2802b4f6eda0710` (stillstats#636 pre-PR review 2), 0 uncommitted files, 0 untracked files at the start, 17 files total, +1209 / −30
**Reviewed against:** nick-vogel/stillstats#636 and nick-vogel/stillstats#591 (their acceptance criteria), `AGENTS.md`, `.claude/rules/public-repository.md` and `.claude/rules/testing.md`. Prior review docs skipped, as the adversarial pass requires.
**Date:** 2026-12-22
**Reviewer:** Claude Opus 5.5 (high), adversarial pass

## What was verified and how

| Check                                                                                                                      | Method                                                                                                                                                                                                                                   | Result                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Setup: the branch's touched suites and the first load budget                                                               | vitest, a `mktemp -d` config narrowing `include` to `apps/web/test/initial-javascript.test.ts` and `apps/web/src/{average-columns,numbers-table,metric-charts,channel-summary,components}.test.ts`, `globalSetup` cleared                | 6 files, 527 tests passed. The initial JavaScript test builds the app and holds the unchanged budget (747,537 bytes)         |
| Setup: the web build the width probe serves                                                                                | `pnpm --filter @creator-analytics/web build` with the browser walk's build environment                                                                                                                                                   | built                                                                                                                        |
| A1 The table at 1280px and 1440px with every column the summary shows, revenue sources on and off, the averages on and off | `repro/adversarial-table-width.ts`: the walk's stub API with history, `release_average_viewed` and both phone flags on, Everything applied with the Average viewed card, headless Chrome over CDP, the box's `scrollWidth - clientWidth` | **Broke**: 97px past its box at 1280px with revenue sources and both averages; 0 with sources and no averages, so introduced |
| A1b The same at 1280px and 1366px with revenue sources and one average alone                                               | a scratch copy of the probe                                                                                                                                                                                                              | broke further: 14px past at 1280px with either average alone, 11px at 1366px with both, 0 at 1366px with one                 |
| A1c What the box's cells take, and whether a narrower cell padding fits                                                    | the scratch probe, each first-row cell's width, then `padding-inline` at 0.5rem and 0.375rem through `CSSStyleSheet.insertRule` (the CSP blocks an inline `<style>`)                                                                     | 13 cells sum to 1071px in a 974px box; at 0.5rem, 0px past                                                                   |
| A2 Sort by raw percent past 100% and past 1,000%                                                                           | scratch vitest on `viewsTableOf`                                                                                                                                                                                                         | held                                                                                                                         |
| A3 A week with no engaged views; total row against the cards at 59.5 s and 99.95%                                          | scratch vitest: each row against `averageViewDurationHoverOf` / `averageViewedHoverOf` at its point, the total against `averageViewDurationCardOf` / `averageViewedCardOf`                                                               | held                                                                                                                         |
| A4 The Average viewed hover card at 0% and with no figure                                                                  | scratch vitest on `averageViewedHoverOf`                                                                                                                                                                                                 | held                                                                                                                         |
| A5 A sort on an average column while the column goes and comes back                                                        | scratch vitest on `viewsTableOf`                                                                                                                                                                                                         | held                                                                                                                         |
| A6 Column order against the order the charts were turned on in; flag off; no flags read                                    | scratch vitest on `averageColumnsOf` and `viewsTableOf` with `order`                                                                                                                                                                     | held                                                                                                                         |
| A7 An answer from before the Average viewed field in the total only                                                        | scratch vitest on `viewsTableOf`                                                                                                                                                                                                         | held                                                                                                                         |

**Overall:** The average columns' figures, sort, order, flag gate and the hover fix held every attack run against them, and the first load stays within its budget. One break: with the creator's saved revenue sources choice on, the average columns push the numbers table past its box at 1280px (97px with both, 14px with one), and at 1366px with both, so its last columns sit behind a sideways scroll there. The browser walk's new step checks 1280px only with the revenue sources off, which is why it passes.

## Confirmed Issues

### 1. With the revenue sources shown, the average columns push the numbers table past its box at 1280px — MEDIUM

- **Severity raised:** raised from LOW to MEDIUM by the stillstats#632 orchestrator on 2026-12-22, because #636's criterion "The table fits at 1280px" covers the revenue sources choice. The attacker's own rating and its reason stay below.

- **Location:** `apps/web/src/app.css:3471` (the numbers table's `padding-inline: 0.75rem`), and the walk's step at `apps/site/test/screenshot/browser-walk.ts:11241`
- **Attribution:** introduced. With the same layout, flags, window, history and revenue sources, the table shows 0px of sideways overflow without the average columns (`card=engagedViews`) and 97px with both (`card=averageViewDuration,averageViewPercentage`), at the branch head. The only difference between the two is the columns this branch adds (`averageColumnsOf`, `apps/web/src/numbers-table.ts:76`, wired at `apps/web/src/ChannelSummaryFigures.tsx:264`).
- **Real-world trigger:** a channel with the stored history and revenue, the "Revenue sources" choice on (a saved preference, `revenueSources`, off by default, `apps/web/src/preferences.ts:64`), `release_average_viewed` on, and the average view duration or Average viewed chart shown, on a 1280px window with the sidebar open: the table's last column, CTR, then Impressions, sit behind a sideways scroll inside the table's box. Nothing is lost and the page itself does not scroll. LOW: a legibility defect in a display, with a real user path. It breaks the letter of #636's "The table fits at 1280px", which names no revenue sources case. Upgrade to MEDIUM if Nick reads that criterion as covering the revenue sources choice.

**Evidence**

```text
1280px sources=true averages=false: overflow=0 page=0 columns=9
1280px sources=true averages=true: overflow=97 page=0 columns=11
first-row cells: Date 69, Engaged views 86, Watch hours 84, Estimated revenue 93, RPM 67,
  Ads 84, YouTube Premium 87, Other 93, Views 75, Average view duration 83, Average viewed 83,
  Impressions 108, CTR 59 = 1071px, in a box 974px wide
```

**Failure mode:** 13 cells at their narrowest, each with `0.75rem` of padding either side, need 1071px; the box at 1280px beside the open sidebar is 974px wide. The table's `width: 100%` cannot shrink below its cells' min-content, so the box (`overflow: auto`) scrolls sideways. With one average column the excess is 14px; at 1366px with both it is 11px.

**Recommended fix:** narrow the numbers table's cell padding to the shared tables' own 0.5rem, and add the revenue sources case to the walk's step.

```diff
 .numbers-table table th,
 .numbers-table table td {
-  padding-inline: 0.75rem;
+  padding-inline: 0.5rem;
 }
```

In `apps/site/test/screenshot/browser-walk.ts`, in the stillstats#636 step, after the `choices` loop, run the both-columns choice once more at each width with the revenue sources saved, by putting `revenueSources: true` beside the layout in `preferencesCall('PUT', { layout: appliedCopyOf('everything', new Set()), revenueSources: true })`, holding the same 1280px fit check and the 375px scroll check, and putting `revenueSources: false` back in its `finally`.

**Remediation brief**

- **Design intent:** the numbers table holds a column per value the summary shows; at 1280px every column fits its box, and below that, at 375px, the box scrolls sideways while the page does not. The average columns are the first to push the widest table (history, revenue and its three sources) past 1280px, so the table's column budget, not its overflow rule, is what moves. Shorter headings are the other lever, and the headings are drafts awaiting Nick's word-for-word approval, so if Nick prefers wording over padding, that choice replaces this diff and the walk case stays.
- **Full surface:** `apps/web/src/app.css:3471-3474` (the one rule); the stillstats#636 walk step, `apps/site/test/screenshot/browser-walk.ts:11241-11335`, and its header line at `apps/site/test/screenshot/browser-walk.ts:195-201`, which names the cases it checks.
- **Must preserve:** the table's box height and its placeholder's (`.numbers-table` `max-height`, `apps/web/src/app.css:3455-3462`, which counts rows only, so a padding change across does not move it; the walk's placeholder steps at stillstats#636 and stillstats#397 hold it); the 375px sideways scroll inside the box with the page still; the video detail's numbers table, which shares the rule and gets the same tighter padding, declared intended here; the shared `padding: 0.4rem 0.5rem` of `.since-publish` and `.traffic-reach`, which this rule does not touch.
- **Do not touch:** the table's `overflow: auto` and `width: 100%`: the sideways scroll is the right fallback where the columns cannot fit, and the 375px check depends on it.
- **Limit of the fix's proof:** the probe measured 0px past at 0.5rem with the walk's sample figures. A real channel's wider figures (six-digit views, four-digit revenue) take more of the margin; the probe does not measure how much is left.
- **Proof:** from the repo root, `RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-636/repro/adversarial-table-width.ts`. It prints `BROKE: the table runs past its box` and exits 1 at this head (the `1280px sources=true averages=true` line shows `overflow=97`), and must print `HELD` and exit 0 after the fix. Then `pnpm test:browser`, whose stillstats#636 step must pass with the revenue sources case added.

## Reviewed and Dismissed

- held: A2, sorting Average viewed by its raw figure, 1,234.56, 100.4, 99.8 and 9.5, reads `1,234.6%`, `100.4%`, `99.8%`, `9.5%` descending and the reverse ascending, and keeps the asked sort (scratch vitest on `viewsTableOf`).
- held: A3, a week with no engaged views reads `0:00` and `0%` as its point's hover card does, the next week its point's hover text, and the total row reads the cards' text for 59.5 s and 99.95%, not one worked out from the rows (scratch vitest).
- held: A4, the Average viewed hover card reads `0%` at a 0% point and is blank on a point with no figure (scratch vitest on `averageViewedHoverOf`).
- held: A5, a sort on average view duration falls back to the default while that column is gone and takes the asked sort again when it returns, with no throw (scratch vitest on `viewsTableOf`).
- held: A6, with the charts turned on as duration then Average viewed and the layout's order Average viewed first, the columns follow the layout; with the flag off, or no flags read, `averageColumnsOf` gives none (scratch vitest).
- held: A7, an answer whose total carries no Average viewed keeps the rows' figures and leaves the total cell blank, not `0%`, as the card is absent then (scratch vitest; `apps/web/src/channel-summary.ts:315` and `:415`).
- held: the first load stays within its unchanged budget (`apps/web/test/initial-javascript.test.ts`, run in the setup row).
- cleared: running total mode, `apps/web/src/MetricCharts.tsx:595` and `:829`, the table reads the range's periods from `periodsOf`, never the running totals, so a running total point's figure never reaches a cell.
- cleared: a format filter, `apps/web/src/channel-summary.ts:303-321` and `:414-417`, the cards and the total row read the same answer's `averageViewDuration` and `averageViewPercentage`, and the rows its days, so the three change together.
- cleared: the column and its chart disagreeing over a period or day with no figure, `apps/web/src/chart-grouping.ts:206-233` gives a period a figure only when every day carries one, so the table's check over the period points (`apps/web/src/numbers-table.ts:404`) and the chart's over the days (`apps/web/src/metric-charts.ts:649-650`) agree.
- cleared: one video's numbers table, `apps/web/src/MetricCharts.tsx:501` defaults `averages` to none, and `viewsTableOf` adds only the averages it is given.
- cleared: double submits, two writers and out-of-order answers, the columns are a pure function of the render's charts shown, flags and answer, with no write and no request of their own.
- cleared: the placeholder's height with the table scrolling sideways at 1280px, `apps/web/src/app.css:3455-3462` caps the box at its rows' height, which the placeholder holds, so a horizontal scrollbar sits inside the same box.
- not run: the full `pnpm test:browser` walk, which has no step filter; the width probe ran the walk's own stub, build and flags at the widths that matter instead.

## Verdict

One proven break, rated LOW by the attacker and raised to MEDIUM by the stillstats#632 orchestrator on 2026-12-22 (see finding 1): with the revenue sources shown, the average columns push the numbers table past its box at 1280px. It is a follow-up, not a merge blocker, unless Nick reads #636's "The table fits at 1280px" as covering the revenue sources choice, which makes it MEDIUM and a blocker. No other attack broke the branch.

## Remediation, 2026-12-22

Remediation scope, set by the stillstats#632 orchestrator on 2026-12-22 (not a decision of Nick's): the tighter 0.5rem padding applies only while an average column shows, so one video's table and the flag-off channel table keep 0.75rem exactly. No heading changes. This replaces the Recommended fix's padding change on every numbers table.

| Finding                     | Commit                                                                                                                 | Proof                                                                                                                                                                                                               | Comments added                                                                                                | Verify verdict      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM, raised from LOW) | `6c6720c2` stillstats#636 pre-PR review 3 finding 1: the average columns push the numbers table past its box at 1280px | `pnpm test:browser`: red on the unfixed code (97.0px and 14.0px past the box at 1280px with the revenue sources); red with the padding change on every table (both unchanged tables padded 8px); green with the fix | 2 (the walk header's line and the new step's comment, both in the walk's own convention of naming each check) | proved by execution |

Measured after the fix with `repro/wide-figures-width.ts`, on made-up figures (six-digit views and engaged views a day, five-digit watch hours a day, four-digit revenue and sources a day, 1:02:05 and 112.5%, the total row summed over 28 days, the sample's own impressions), the revenue sources and the stored history shown: at 1280px the box is 974px wide and the table runs 146px past it with both average columns, 71px with one, and 83px with neither (the table as it is on main). At 1366px it fits with one or neither and runs 60px past with both. The scroll inside the box is the accepted fallback there, set by the orchestrator. The page never scrolls sideways.

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- The numbers table's cell padding for the average columns: a box class, `numbers-table-averages`, set by `NumbersTable` when its columns hold an average column, beside the existing `numbers-table-periods` box class, with its own rule after the base cell rule in `app.css`. A table without an average column keeps the base rule.
- The tables that must not change are held in the browser walk by their cells' computed padding, not by a stylesheet value in a unit test (`.claude/rules/testing.md`).
