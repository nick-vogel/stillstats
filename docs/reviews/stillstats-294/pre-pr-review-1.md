# Pre-PR review: stillstats#294 Subscribers gained and net subscribers charts (adversarial)

**Branch:** `stillstats-294-subscribers-charts` vs `origin/main` (merge-base `8f8e7e87` Merge pull request #347 from nick-vogel/stillstats-334-markers-under-first-chart)
**Reviewed at:** HEAD `25f4a1c39cfc2dab03f2a7d3f3980a01e4e0bd31` (stillstats#294 Subscribers gained and net subscribers charts), clean worktree, 30 files total, +1254 / −99. The branch is that one commit. Source: `packages/api-types/src/preferences.ts`, `packages/api-types/src/channel-summary.ts`, `apps/api/src/channel-summary.ts`, and in `apps/web/src`: `cards.ts`, `channel-summary.ts`, `chart-choice.ts`, `chart-grouping.ts`, `metric-charts.ts`, `metric-plot.ts`, `views-chart.ts`, `preferences.ts`, `MetricCharts.tsx`, `ChannelSummaryFigures.tsx`, `Placeholder.tsx`, `app.css`, `fake-api.ts`. Tests, the walk and `CONTEXT.md` make up the rest.
**Reviewed against:** stillstats#294 and its four acceptance criteria, with its parent stillstats#246 as the ticket quotes it; `AGENTS.md`; `.claude/rules/public-repository`, `row-level-security-tests` and `youtube-test-limits`. No prior review doc was read.
**Date:** 2026-12-10
**Reviewer:** Claude Fable 5.2 (effort level not shown to the session), adversarial pass

## What was verified and how

Every executed attack ran against the branch head, on Node 26.3.0, vitest 5.1.2 and headless Chrome 158.0.8127.108. Attacks 1 to 4 ran in Chrome against the browser walk's own stub (`apps/site/test/screenshot/stub-api.ts`) serving a build of the web app made from the head, with `release_chart_toggles` and `release_summary_rhythm` on as the walk's `withChartToggles` sets them, the summary's read held through the DevTools Fetch domain. Attacks 5 to 9 rendered `App` in happy-dom against the web app's fake API (`apps/web/src/fake-api.ts`), through a vitest config beside the scratch tests that reused the repo's config with `globalSetup` cleared and `include` narrowed to the scratch folder. Attacks 10 to 12 called the real modules in the same runner. The scratch tests that held are deleted; the one repro that broke is kept.

| Check                                                                                                                | Method                                                                                                                                                                                                   | Result                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: the suites the branch touches, on the head                                                                    | `pnpm exec vitest run` on the ten touched test files of `apps/web/src`, `apps/web/test/web.test.ts`, `apps/api/src/channel-summary.test.ts` and `apps/api/src/preferences.test.ts`                       | 986 of 986 passed in 13 files                                                                                                                  |
| Setup: types and lint                                                                                                | `pnpm typecheck`, `pnpm lint`                                                                                                                                                                            | typecheck passed; lint reported no error                                                                                                       |
| Setup: no private term in the commit (`.claude/rules/public-repository`)                                             | `pnpm check:private --range origin/main..HEAD`, and `pnpm check:private` on the tree with this doc and its repro in it                                                                                   | both exited 0                                                                                                                                  |
| Setup: the browser walk, `pnpm test:browser`                                                                         | not run                                                                                                                                                                                                  | not run: the 12 attack budget; attack 4 measures the walk's stillstats#294 state directly                                                      |
| 1. With a format chosen, the net chart's note place is the note that lands                                           | executed in Chrome at 1440x900 and 375x900: `/app/?window=last7&format=short&card=subscribers`, held then landed                                                                                         | **broke**: the place is 64px at 1440px and 88px at 375px, the note 40px. Confirmed issue 1                                                     |
| 2. With every format, the net chart alone lands in its placeholder's places                                          | executed in Chrome at both widths: `/app/?window=last7&card=subscribers`, held then landed                                                                                                               | held: the plot's top, the charts card's height and the numbers table's top are equal to 0.5px                                                  |
| 3. The every-format note is read whole (the truncation rule)                                                         | executed in Chrome: the landed note's text, `scrollWidth` against `clientWidth`, and its height at 17 widths from 280px to 344px, at 375px and at 1440px                                                 | held: "These numbers count every format.", unclipped, one line (40px) at every width                                                           |
| 4. Acceptance criterion 4: the zero line sits at zero                                                                | executed in Chrome at both widths, both formats, on the sample's losing day: the zero line's box against the line the library drew, whose box runs from the top scale label's number to the bottom one's | held: at 1440px the line is at 1017.2 and the drawn line crosses zero at 1017.7, strictly inside the plot (930.4 to 1090.4), bottom label "-5" |
| 5. A channel that loses subscribers every day, and a window of one losing day                                        | executed, 2 runs: net of -3 and -6, daily and as a running total; then one day of -5                                                                                                                     | held: labels "0" over "-6", "0" over "-9" and "0" over "-5", the zero line on the top edge each time                                           |
| 6. A layout of the Subscribers card and the charts card alone, so no metric in the set                               | executed                                                                                                                                                                                                 | held: the net chart draws as the default and the Subscribers label is pressed                                                                  |
| 7. Days that carry no subscribers, as an answer from before them, with both charts chosen                            | executed                                                                                                                                                                                                 | held: engaged views alone, neither label a toggle, no zero line                                                                                |
| 8. The flag off on a phone, with the subscriber charts in the address and the saved choice                           | executed at 375x812                                                                                                                                                                                      | held: the engaged views chart shows, with no empty state and no zero line                                                                      |
| 9. A video's detail screen with a saved choice of the subscriber charts alone                                        | executed, with a press on its watch hours toggle                                                                                                                                                         | held: its default chart, two heading toggles, and the press saves `watchTime, subscribersGained, subscribers`                                  |
| 10. Week grouping with a losing week, daily and as a running total                                                   | executed on `periodsOf`, `metricChartsOf` and the hover cards                                                                                                                                            | held: points of -7 and 28, then -7 and 21; gained 14 and 35, then 14 and 49                                                                    |
| 11. The whole channel's days missing a day, holding a stray day, absent, and days that only partly carry subscribers | executed on `withNetSubscribersOf` and `metricChartsOf`                                                                                                                                                  | held: zero on the missing day, the stray day ignored, the days returned unchanged with none, no net line on mixed days                         |
| 12. The hover card's figure and the scale at the edges                                                               | executed: -1,234 in en-US and sv-SE, a gaining day in both, no change at all, only losses, a loss of 12,500                                                                                              | held: "-1,234", the U+2212 minus in sv-SE, "7" with no plus sign, labels "2.5K" over "-13K", zero places 1, 0 and 1/6                          |
| 13 to 24                                                                                                             | read at the lines named under Reviewed and Dismissed                                                                                                                                                     | cleared                                                                                                                                        |

**Overall:** The charts, their figures, the zero line, the format rule and the flag-off path all hold under every attack that ran. One place does not: with a format chosen, the loading placeholder holds a note place taller than the note that lands, so the plot and everything under it jump up when the numbers land. It is a display jump behind the release flag, with no wrong number, so it is a follow-up and not a merge blocker.

## Confirmed Issues

### 1. With a format chosen, the net subscribers chart's placeholder holds a taller note place than the note that lands, so the charts and the numbers table jump up when the numbers land — LOW

- **Location:** `apps/web/src/Placeholder.tsx:234`, sized by `apps/web/src/app.css:3007-3015` and its steps at `:3021` and `:3033`
- **Attribution:** introduced. `git log --oneline --reverse -S"card === 'subscribers' && route.format" 8f8e7e87..HEAD` names `25f4a1c3` (stillstats#294 Subscribers gained and net subscribers charts) alone, and `git show 8f8e7e87:apps/web/src/Placeholder.tsx` holds no note place inside a `.metric-chart`. The `.placeholder-note` rule itself is on the base and is right for the note it was measured for.
- **Real-world trigger:** `release_chart_toggles` on, a format chosen (Videos, Shorts or Live), the net subscribers chart among the chosen charts, the Subscribers card in the layout. Every load of the summary in that state jumps: 24px at 1440px and 48px at 375px. Rated LOW: a real user path, but a display jump with no wrong number, behind the release flag. It matches how this repo's earlier adversarial docs rate a placeholder place that is off.

**Evidence**

```tsx
// apps/web/src/Placeholder.tsx:232-235
<Placeholder shape="heading" />
{card === 'engagedViews' && !summaryCharts && <Placeholder shape="legend" />}
{/* The net subscribers chart's note that it counts every format (stillstats#294). */}
{card === 'subscribers' && route.format !== 'all' && <Placeholder shape="note" />}
```

`.placeholder-note` is the place of the note on how current the numbers are, as many lines as its longest month's 106 characters wrap to: 4 lines, 3 from 18.3125rem and 2 from 24.9375rem of the signed-in screen, never 1 (`app.css:2997-3004`). The note that lands here is the 33 character "These numbers count every format." (`apps/web/src/MetricCharts.tsx:316`), which is one line.

**Failure mode** — Measured in Chrome with the summary's read held, then let go, on `/app/?window=last7&format=short&card=subscribers`:

| Width  | Note place held | Note landed | Plot's top held | landed | Numbers table's top held | landed |
| ------ | --------------- | ----------- | --------------- | ------ | ------------------------ | ------ |
| 1440px | 64.0            | 40.0        | 1006.4          | 982.4  | 1326.4                   | 1302.4 |
| 375px  | 88.0            | 40.0        | 2058.6          | 2010.6 | 2402.6                   | 2354.6 |

The charts card is 24px, and 48px, taller held than landed. With every format the same run holds still, so the note place is the whole difference. The branch's own tests count the note place (`chart-toggles.test.ts:962`, `{ held: 1, landed: 1 }`) and cannot see its height, as happy-dom lays nothing out.

**Recommended fix** — Give the note its own place, one line tall at every width. The landed note is 263.9px wide and the chart's box was never narrower than 299.4px at any width measured, from 280px to 1440px, so it never wraps.

```diff
--- a/apps/web/src/Placeholder.tsx
+++ b/apps/web/src/Placeholder.tsx
@@
   | 'line'
   | 'note'
+  | 'net-every-format-note'
   | 'first-rows-note'
@@
-                {card === 'subscribers' && route.format !== 'all' && <Placeholder shape="note" />}
+                {card === 'subscribers' && route.format !== 'all' && (
+                  <Placeholder shape="net-every-format-note" />
+                )}
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@
 .placeholder-note,
-.placeholder-total-note {
+.placeholder-total-note,
+.placeholder-net-every-format-note {
   width: min(24rem, 100%);
   height: calc(var(--lines) * 0.9375rem * 1.6 + 1rem);
 }
@@
 .placeholder-total-note {
   --lines: 3;
 }
+
+.placeholder-net-every-format-note {
+  --lines: 1;
+}
```

One line is `1 * 0.9375rem * 1.6 + 1rem`, 40px, the landed note's height.

**Remediation brief**

- **Design intent:** Before the summary's answer lands, `MetricChartsPlaceholder` holds the exact boxes the landed charts take, so nothing moves when the numbers land (stillstats#291, #333, #334). It renders one `.metric-chart` per held chart: a heading place, then the line a landed chart shows under its heading when it has one, then the plot place. Each note has a place of its own, a `Placeholder` shape whose `--lines` come from a measurement in Chrome and are pinned in `apps/web/test/web.test.ts`. `.placeholder-note` belongs to the note on how current the numbers are, under the axis, and stays that note's. Correct behaviour here: on a summary with a format chosen and the net subscribers chart held, the note place under that chart's heading is 40px at every width, and the plot's top, the charts card's height and the numbers table's top are the same held and landed, to 0.5px. The net chart's note place still shows only for the `subscribers` chart and only with a format chosen.
- **Full surface:**
  - `apps/web/src/Placeholder.tsx:33` (the `PlaceholderShape` union) and `:234` (the place).
  - `apps/web/src/app.css:3007-3019`: the shared size rule and the new `--lines: 1`. The comment at `:2997-3006` names each place under the charts and how many lines it holds; the new place belongs in it under the repo's comment rule.
  - `apps/web/test/web.test.ts:1969`: the list of note places under the charts. Add `["net subscribers chart's every-format note", '.placeholder-net-every-format-note', [[null, '1']]]`. This is the failing test to write first: it is red on the head, as no such rule exists.
  - `apps/web/src/placeholder.test.ts:268`: `['heading', 'note', 'chart']` becomes `['heading', 'net-every-format-note', 'chart']`.
  - `apps/web/src/chart-toggles.test.ts:841`: the selector `.metric-chart .placeholder-note` becomes `.metric-chart .placeholder-net-every-format-note`.
  - `apps/site/test/screenshot/browser-walk.ts:9473`, the walk state "the net subscribers chart draws from its zero line at 1440px", and its header comment at `:219-222`: the walk is where this repo measures a held place against a landed one (`chartsLanding`, `:9133`). Add beside it a held-then-landed check of `/app/?window=last7&format=short&card=subscribers` at 1440px and 375px, comparing the charts card's top and height and the numbers table's top to 0.5px, as `chartsLanding` does for `/app/`.
- **Must preserve:**
  - The processed note's own place and steps: `<Placeholder shape="note" />` at `Placeholder.tsx:215`, `:236`, `:260`, `:324` and `:340`, and `.placeholder-note`'s 4, 3 and 2 lines, pinned at `apps/web/test/web.test.ts:1972`.
  - The counts in `placeholder.test.ts:568`, `:589` and `:1029` and `app.test.ts:4130`, which match `placeholder-note` by text. The new class name does not contain that text, and must not.
  - The note place only for the net chart with a format chosen: `chart-toggles.test.ts:949` (`{ held: 0, landed: 0 }` with every format) and `:962` (`{ held: 1, landed: 1 }` with Shorts).
  - With every format, the net chart alone already lands in its placeholder's places (attack 2). The fix must leave that run equal.
- **Do not touch:** `.placeholder-every-format-note` (`app.css:3112`, `:3128`, `:3157`), the Audience screen's place for the same sentence. It steps on the `audience-card` container, which no summary chart sits in, so here it would always hold 2 lines, 64px, and reproduce the jump at 1440px. It is right where it is used. The placeholder holding the net chart's place when the answer then draws none is by design (Reviewed and Dismissed 23).
- **Proof:** from the repository root, `pnpm --filter @creator-analytics/web build` and then `node docs/reviews/stillstats-294/repro/note-place.ts`. On the head it prints `BROKE:` with eight lines and exits 1. After the fix it prints `HELD:` and exits 0. It needs Chrome at the walk's default path, or `CHROME_PATH`. The failure of the fix itself: if the sentence or the chart's narrowest box changes so the note wraps, the place is a line short; the repro's 375px run and the walk state above catch that.

## Reviewed and Dismissed

- 2. held: Chrome at 1440px and 375px, every format, the net chart alone chosen, the summary's read held then let go; the plot's top, the charts card's height and the numbers table's top were equal.
- 3. held: Chrome, the landed every-format note read whole, unclipped, one line at 280px to 344px in steps of 4, at 375px and at 1440px.
- 4. held: Chrome, the zero line within 0.5px of where the drawn line crosses zero, strictly inside the plot, the bottom label below zero, at both widths and both formats.
- 5. held: happy-dom, every day losing, daily and as a running total, and a window of one losing day; the zero line sat on the top edge with "0" as the top label.
- 6. held: happy-dom, a saved layout of the Subscribers and charts cards alone drew the net chart as its default.
- 7. held: happy-dom, days with no subscribers drew neither chart and made neither label a toggle.
- 8. held: happy-dom at 375x812 with the flag off, `?card=subscribersGained,subscribers` and the same saved choice showed the engaged views chart.
- 9. held: happy-dom, a video's detail screen with only the subscriber charts saved showed its default, and a press there kept both chosen.
- 10. held: vitest on the real modules, two weeks grouped by week with a losing week, daily and as a running total.
- 11. held: vitest on `withNetSubscribersOf` with a missing day, a stray day, no whole channel's days, no day, and days that only partly carry subscribers.
- 12. held: vitest on the hover cards, `scaleLabelsOf`, `yDomainOf` and `zeroPlaceOf` at a large loss, in sv-SE, with no change and with only losses.
- 13. cleared: `apps/web/src/cards.ts:229`, a Subscribers card with no total returns before it names a chart, so the card is no toggle while the chart still draws and its heading toggle turns it. The doc comment above it states that as the design.
- 14. cleared: `apps/web/src/chart-choice.ts:131`, a double press. The branch does not change `choose`; a click is a discrete event that React renders before the next, so the second press reads the first's state.
- 15. cleared: `packages/api-types/src/preferences.ts:24-35`, the new place of `subscribersGained` in the fixed order. Every reader filters through `chartCards` (`apps/web/src/metric-charts.ts:511`, `apps/web/src/preferences.ts:120`, `apps/web/src/route.ts:332`), and the one-chart screen reads `singleChartCards`, which the branch leaves alone.
- 16. cleared: `apps/api/src/preferences.ts:29` and `packages/database/src/preferences.ts:82`, saving a choice of the new charts. The API checks against `chartCards` and the column is jsonb with an array check alone; the old `chartCard` column only ever takes a `singleChartCards` value (`apps/web/src/preferences.ts:121-122`).
- 17. cleared: `apps/api/src/channel-summary.ts:303`, the whole channel's read refused. Any refusal leaves the summary standing without the days, the tuple's places are unchanged, and the web returns the days untouched (`apps/web/src/metric-charts.ts:159`). The branch's tests for both ran green in the setup run.
- 18. cleared: `apps/api/src/channel-summary.ts:60-69`, the whole channel's days out of step with the format's on Lifetime. The answer maps over `daily`, so it holds exactly those days in that order. The branch's two Lifetime tests ran green in the setup run.
- 19. cleared: `apps/web/src/channel-summary.ts:306`, an answer for an earlier format landing late. The note reads the answer's own format, never the address's, and the branch does not touch the read layer.
- 20. cleared: `apps/web/src/views-chart.ts:68-72`, the running total and a period now add subscribers on a video's days too. Nothing on the detail screen reads them, and `detailCharts` (`apps/web/src/video-detail.ts:44`) leaves both charts out.
- 21. cleared: `apps/web/src/landing.ts:63`, `chart_toggled` with the new metrics. The event's metric is typed as `ChartCard`, and nothing else lists the metrics it may carry.
- 22. cleared: `apps/web/src/Cards.tsx:45` and `apps/web/src/metric-charts.ts:467`, the two cards carrying a chart with the flag off. A card toggles only a chart the screen draws, and without `summaryCharts` the screen draws neither. The branch's flag-off test ran green in the setup run.
- 23. cleared: `apps/web/src/metric-charts.ts:551-553`, the placeholder holding the net chart's place when the answer then draws none, as with the whole channel's read refused. `chartsExpectedOf` counts it "whatever the answer", as it does the revenue and history charts.
- 24. cleared: `.claude/rules/youtube-test-limits` and `row-level-security-tests`. `apps/api/src/channel-summary.test.ts:1-11` states what the fake Google cannot show and names the human step; the branch adds no test of which rows a query admits.
- 25. not run: the whole browser walk, `pnpm test:browser`. The 12 attack budget was spent; attack 4 measured its stillstats#294 state in Chrome directly.

## Verdict

One proven break, LOW: with a format chosen, the net subscribers chart's note place is taller than the note that lands, so the charts and the numbers table jump up 24px at 1440px and 48px at 375px. It is a follow-up, not a merge blocker. No MEDIUM or higher break was proven.
