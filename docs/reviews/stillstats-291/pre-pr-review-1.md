# Pre-PR review: stillstats#291 The charts card's heading toggles, and its empty state (adversarial)

**Branch:** `stillstats-291-chart-heading-toggles-empty` vs `origin/main` (merge-base `c3459ffd` Merge pull request #340 from nick-vogel/stillstats-292-video-detail-toggles-charts)
**Reviewed at:** HEAD `b8e1c412deef455f746ecf9115ef971cecf63f97` (stillstats#291 The charts card's heading toggles, and its empty state), clean worktree, 17 files total, +831 / −62. Source: `apps/web/src/ChartToggles.tsx` (new), `MetricCharts.tsx`, `Placeholder.tsx`, `ChannelSummaryFigures.tsx`, `VideoDetail.tsx`, `chart-choice.ts`, `metric-charts.ts`, `app.css`. Tests: `apps/web/src/chart-toggles.test.ts`, `video-chart-toggles.test.ts`, `metric-charts.test.ts`, `placeholder.test.ts`, `route.test.ts`, `apps/web/test/web.test.ts`, `apps/site/test/screenshot/browser-walk.ts`. Docs: `CONTEXT.md`, `README.md`.
**Reviewed against:** stillstats#291 (its What to build and its four acceptance criteria), the parent spec stillstats#246 (the toggle row, the empty state, the choice, the placeholder, user stories 16 to 20, 33, 34, 36, 37 and 39), `AGENTS.md`, `.claude/rules/` (`public-repository`, `row-level-security-tests`, `youtube-test-limits`)
**Date:** 2026-12-09
**Reviewer:** Claude Fable 5.2 (effort level not shown to the session), adversarial pass

## What was verified and how

The changed units are the heading toggles (`ChartToggles`), the empty state in `MetricCharts`, the shown-set and toggled-set rules (`chartsShownOf`, `chartChoiceToggledOf`), the placeholder's toggle row and empty place (`chartsExpectedOf`, `chartsHeldOf`, `MetricChartsPlaceholder`), the two screens that pass the choice down, and the stylesheet rules for the row and the line.

Two harnesses ran the attacks, both against the branch head:

- **Chrome.** Standalone node scripts that start the browser walk's stub API (`apps/site/test/screenshot/stub-api.ts`), serve the web app's build from it, and drive headless Chrome over the DevTools protocol, as the walk does. The build was the walk's own, made with `RELEASE_CONTENT_ROOT` and `VITE_YOUTUBE_IFRAME_API_URL` set as the walk sets them.
- **happy-dom.** A test file that rendered `App` against `apps/web/src/fake-api.ts`, through a vitest config beside it that reused the repo's config, narrowed `include` to the repro folder and cleared `globalSetup`. All ten of its attacks held, so the file and its config were deleted.

| Check                                                                                   | Method                                                                                                               | Result                                                                                                                                  |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: the browser walk on the branch head                                              | `pnpm test:browser`, the whole walk                                                                                  | Passed: 197 steps, no violation, "The browser walk passed.", exit 0                                                                     |
| 1. The placeholder's toggle row against what lands, on a channel with no stored history | `repro/toggle-row-landing.ts free`, with the summary's read held, at 375px and 1440px. Control: the same with `paid` | **Broke** at 375px: finding 1. Held at 1440px. The paid control held at both widths                                                     |
| 2. A save of the empty set that fails                                                   | happy-dom: `failNext` on the save, then a press on the only chart's heading toggle                                   | Held: the chart, its pressed toggle and the saved value come back                                                                       |
| 3. A save out of the empty state that fails                                             | happy-dom: saved empty set, `failNext`, a press on "Watch hours"                                                     | Held: the empty state and the saved empty set come back                                                                                 |
| 4. Two presses while the first save is still on its way                                 | happy-dom: the save held, a heading press, then a card press, then the release                                       | Held: three charts show and the server holds all three                                                                                  |
| 5. The empty set's save fails after a later press                                       | happy-dom: the save held, the only chart turned off, "Watch hours" turned on, then the held save failed              | Held: watch hours alone shows, the server holds it, and the address names it                                                            |
| 6. A heading toggle's node and focus through the empty state and back                   | happy-dom: focus on the toggle, two presses                                                                          | Held: the same button stays in the page with focus after each press                                                                     |
| 7. The flag turned off again over a saved empty set                                     | happy-dom: flag off, saved empty set, at 375x667 and 1024x768                                                        | Held: one chart on the small screen, six on the large, no toggle row and no empty line                                                  |
| 8. A choice the channel cannot draw, then a press on the default shown in its place     | happy-dom: a free channel with impressions and CTR saved, a press on the engaged views heading toggle                | Held: the empty set is saved and the empty state shows, both toggles unpressed                                                          |
| 9. Addresses beside a saved empty set                                                   | happy-dom: `?card=bogus`, `?card=`, `?card=watchTime`, then that chart turned off                                    | Held: the first two read the saved empty set, the third shows watch hours, and turning it off leaves no chart in the address            |
| 10. A layout of one drawing card and the charts card                                    | happy-dom: watch hours and charts alone, saved empty set, one press                                                  | Held: one heading toggle, the empty line, then the chart                                                                                |
| 11. The toggle names against the chart headings in Running total mode                   | happy-dom: six charts saved, `?chart=aggregate`                                                                      | Held: each toggle's name is its chart's heading                                                                                         |
| 12. The toggle row and the empty line in a narrow or a short charts card                | Chrome: 320px wide, and a 6-column charts card beside the numbers table at 1024px, saved empty set                   | No name or line is clipped and nothing scrolls sideways at either. **Broke** in the 6-column card: finding 2, `repro/toggle-stretch.ts` |

**Overall:** The choice logic, the save and failure paths, the address, the flag-off path and the accessible names all held under attack, and the walk passes on the head. Two breaks are proven, both cosmetic and both LOW: the placeholder's toggle row is taller than what lands on a phone for a channel with no stored history, and the empty state's controls stretch when the charts card shares a row with a taller card. Neither blocks the merge. Both should be fixed before `release_chart_toggles` goes on in production.

## Confirmed Issues

### 1. On a channel with no stored history, the charts placeholder holds a taller toggle row than lands at phone width, so the summary moves as the numbers land — LOW

- **Location:** `apps/web/src/metric-charts.ts:381` (`chartsExpectedOf`), `apps/web/src/Placeholder.tsx:174` and `:181` to `:191` (the placeholder's toggle row)
- **Attribution:** introduced. `git log --oneline --reverse -S'placeholder-chart-toggles' c3459ffd..HEAD` names `b8e1c412` (stillstats#291 The charts card's heading toggles, and its empty state) alone. On the base the placeholder held no toggle row, so a channel with no stored history moved only when its creator had chosen the impressions or CTR chart.
- **Real-world trigger:** a creator on the free plan, with `release_chart_toggles` on, opens the channel summary on a phone, or changes the date range or the format there, in the Everything layout. Every such load shows it. The flag is off by default today, so no creator meets it until the flag goes on.

**Evidence** — the placeholder expects the impressions and CTR toggles whenever their cards are in the layout, whatever the channel:

```ts
export function chartsExpectedOf(
  metrics: MetricSet,
  revenueConsented: boolean,
  charts: readonly ChartCard[] = chartCards,
): ChartCard[] {
  const inSet = chartsInSetOf(metrics)
  const earning = (card: ChartCard) => card === 'revenue' || card === 'rpm'
  return chartCards.filter(
    (card) => charts.includes(card) && inSet[card] && (revenueConsented || !earning(card)),
  )
}
```

**Failure mode** — on the stub's free sample channel at 375px, with the summary's read held: the placeholder holds six toggle places (engaged views, watch hours, revenue, RPM, impressions, CTR) on four rows, 156px. Four toggles land, on three rows, 115px. The charts card goes from 599.89px to 558.89px, and the numbers table's top from 2297.58px to 2256.58px: everything under the toggle row moves up 41px. At 1440px all six fit one row, 33px held and landed, and nothing moves. The paid sample channel holds still at both widths. The spec promises the opposite: "the summary's placeholder [holds] places for the charts I chose, so that nothing moves when the numbers land" (stillstats#246, user story 39). The walk does not see it, because its sample channel is the paid one.

The code's own comment says only the answer tells whether the history charts draw. For the history that is not so: the entitlements answer names each channel's tier before the summary lands, and the video list already holds its history controls' place from it (`channelPaidOf`, `apps/web/src/can-upgrade.ts:27`, passed at `apps/web/src/App.tsx:1746`).

**Recommended fix** — the placeholder expects the impressions and CTR charts only on a channel the entitlements answer says is paid, as the video list does. In `apps/web/src/metric-charts.ts`:

```diff
 export function chartsExpectedOf(
   metrics: MetricSet,
   revenueConsented: boolean,
   charts: readonly ChartCard[] = chartCards,
+  historyStored = true,
 ): ChartCard[] {
   const inSet = chartsInSetOf(metrics)
   const earning = (card: ChartCard) => card === 'revenue' || card === 'rpm'
+  const stored = (card: ChartCard) => card === 'impressions' || card === 'ctr'
   return chartCards.filter(
-    (card) => charts.includes(card) && inSet[card] && (revenueConsented || !earning(card)),
+    (card) =>
+      charts.includes(card) &&
+      inSet[card] &&
+      (revenueConsented || !earning(card)) &&
+      (historyStored || !stored(card)),
   )
 }
```

`chartsHeldOf` takes the same fifth parameter and passes it on, `MetricChartsPlaceholder` takes a `historyStored` prop that defaults to true and passes it to both, and `ChannelSummaryFigures` takes a `paid` prop from `App` (`channelPaidOf(entitlements, shownChannelId)`) and passes it to its three placeholders.

**Remediation brief**

- **Design intent:** the charts placeholder draws the toggle row and the chart places the page can know before the summary's answer lands, from the saved layout, the saved choice and what the page already holds about the channel. One rule, `chartsExpectedOf`, feeds both the toggle row and the chart places (`chartsHeldOf`), so the two never disagree. Correct behaviour: on a free channel at 375px the charts card's height and the numbers table's top are the same held and landed.
- **Full surface:**
  - `apps/web/src/metric-charts.ts:381` (`chartsExpectedOf`) and `:399` (`chartsHeldOf`, which calls it at `:405`).
  - `apps/web/src/Placeholder.tsx:154` (`MetricChartsPlaceholder`): the new prop, read at `:174` and `:176`.
  - `apps/web/src/ChannelSummaryFigures.tsx`: the exported component's props (it works out `revenueConsented` at `:472`), `ChannelSummaryPlaceholder` (defined at `:281`, called at `:546`) and its two `MetricChartsPlaceholder` sites at `:306` and `:313`, and `SummaryFiguresView` (props at `:143`, called at `:556`) with its Suspense fallback at `:194`.
  - `apps/web/src/App.tsx:1716`: the `ChannelSummaryFigures` render, which gains `paid`, beside the list's at `:1746`.
  - `apps/site/test/screenshot/stub-api.ts:1193`: the stub's entitlements answer says `tier: 'free'` for every channel, also while it answers a paid channel's history. With the fix, the walk's paid sample channel would hold four toggle places and land six. The stub must answer `tier: 'paid'` for the sample channel while its history is on.
  - `apps/web/src/VideoDetail.tsx:511`: the detail screen's placeholder passes `detailCharts`, which hold no history chart, so it needs no change.
  - The same mechanism for revenue stays as it is: a channel with revenue consent whose days carry no revenue holds the revenue and RPM toggle places and lands without them, on the summary and on a video's detail screen. Only the answer tells that, so it is out of this fix. This pass did not measure it.
- **Must preserve:** with `historyStored` left out, `chartsExpectedOf` and `chartsHeldOf` answer exactly as now, which `apps/web/src/metric-charts.test.ts:705` to `:730` and `apps/web/src/placeholder.test.ts:144` pin. The walk's steps "the charts land in their placeholder's places with the chart toggles on" must still pass for the paid sample channel, at both widths, for the default, the saved choice of three and the saved empty set. Any happy-dom test that renders `App` on a paid fake channel and counts six placeholder toggles needs the fake API's entitlements to say that channel is paid (`apps/web/src/fake-api.ts:765`).
- **The fix's own failure:** `channelPaidOf` is false until the entitlements answer lands, and when that read fails. A paid channel whose summary placeholder shows before the entitlements land holds four toggle places, then six, and with a failed read lands six over four, which moves the summary down by a row on a phone. A channel whose paid plan ended keeps its history until its purge date while its tier is free, so it moves the same way. A paid channel whose window holds no stored history still holds six and lands four, as now. The video list accepts the same three cases (`apps/web/src/can-upgrade.ts:22` to `:26`), and none shows a wrong number.
- **Do not touch:** the landed toggle row (`apps/web/src/ChartToggles.tsx`) and `chartsShownOf`: both held under every attack here.
- **Proof:** from the repo root, `RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-291/repro/toggle-row-landing.ts free`. Now it prints `"verdict": "MOVED"` at 375px and exits 1. After the fix it prints `held still` at both widths and exits 0, and the same command with `paid` in place of `free` still exits 0.

### 2. With every chart off in a charts card that shares its row with the numbers table, the "Show numbers as" buttons and the heading toggles stretch — LOW

- **Location:** `apps/web/src/app.css:1906` (`.video-detail-section`, a grid whose rows share spare height), `:1090` (`.summary-grid > *`, which stretches the section to its row), `:3377` (`.chart-toggles`), and the empty state at `apps/web/src/MetricCharts.tsx:401`
- **Attribution:** pre-existing, exposed. Both grid rules are on the base (`git show c3459ffd:apps/web/src/app.css | grep -n -A3 '^\.video-detail-section {'` prints the grid at `:1906`). On the base the charts card always held a chart (`git show c3459ffd:apps/web/src/metric-charts.ts | grep -n 'the empty set until'` prints `:327`: the empty set showed the default), so in this layout it was the taller card of its row and nothing stretched. This branch's empty state makes it about 200px shorter than the numbers table beside it, and adds the toggle row, a wrapping row whose lines stretch with it.
- **Real-world trigger:** a creator edits their layout so the charts card and the numbers table sit side by side, each 6 columns wide, the least either allows, and turns every chart off. A custom layout and the empty state together, so few creators will meet it.

**Evidence** —

```css
.video-detail-section {
  display: grid;
  gap: 0.75rem;
}
```

**Failure mode** — at 1024x768 on the paid sample channel with the saved empty set, in a layout of five metric cards, then the charts card and the numbers table at 6 columns each: the two share a row, so the charts card is 534.39px, the table's height, where its parts need about 337px. The spare height is shared out between its rows. The "Show numbers as" buttons are 82.34px tall where they are 33px on a row of their own, each heading toggle 45.34px where it is 33px, the toggle row 205.34px where it is 156px, and the empty line's box 73.34px where it is 24px. The stylesheet's own comment says the toggles are "sized and pressed as the 'Show numbers as' buttons", and here they are neither that size nor each other's. With one chart shown in the same layout the charts card is the taller of the two, 599.89px, and every button is 33px.

**Recommended fix** — the charts card's parts keep their own heights at the top of the card, and any spare height sits under them. In `apps/web/src/app.css`, after the `.chart-toggles` rules:

```diff
+.summary-grid > [data-card-type="charts"] .metric-charts {
+  align-content: start;
+}
```

**Remediation brief**

- **Design intent:** a card on the summary grid is as tall as its row, and its parts are as tall as what they hold. The charts card's section is a grid of rows (the toggle row, the toolbar, the plots or the empty line, the axis, the notes), and none of those rows should grow because a neighbour card is taller. Correct behaviour: a heading toggle, a "Show numbers as" button and the empty line are the same height beside the numbers table as on a row of their own.
- **Full surface:** `apps/web/src/app.css` alone. The rule covers the landed section (`apps/web/src/MetricCharts.tsx:478`) and the placeholder's (`apps/web/src/Placeholder.tsx:179`), which carry the same classes, so the placeholder and the landed card pack the same way. The numbers table's card uses the same section classes under `[data-card-type="numbersTable"]` and is left out on purpose.
- **Must preserve:** in Everything every section card takes a full row and has no spare height, so the walk's place steps must pass unchanged. `apps/web/test/web.test.ts:2311` and `:2340` pin the toggle row's and the empty line's rules in the stylesheet. The rule removes no line. It changes one behaviour, which is intended: when the charts card with charts shown is shorter than a card sharing its row, its plots, axis and notes no longer spread over the row's height, and the spare height sits under the last note.
- **Do not touch:** `.video-detail-section` itself, which every section of a video's detail screen uses.
- **Proof:** from the repo root, `RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-291/repro/toggle-stretch.ts`. Now it prints `"verdict": "STRETCHED"` for the saved empty set and exits 1. After the fix it prints `same height` for both choices and exits 0. This pass did not apply the fix, so the rule itself is unrun.

## Reviewed and Dismissed

- held: a save of the empty set that fails puts the chart, its pressed toggle and the saved value back (happy-dom, attack 2).
- held: a save out of the empty state that fails shows the empty state again (happy-dom, attack 3).
- held: a heading press and a card press made while the first save is still on its way both land, in order (happy-dom, attack 4).
- held: the empty set's save failing after a later press keeps the later press, on screen, on the server and in the address (happy-dom, attack 5).
- held: a heading toggle keeps its node and its focus through the empty state and back, so a keyboard press can be repeated (happy-dom, attack 6).
- held: with the flag off, a saved empty set shows one chart on a small screen and every chart on a large one, with no toggle row and no empty line (happy-dom, attack 7).
- held: on a free channel with a saved choice it cannot draw, a press on the default shown in its place saves the empty set and shows the empty state (happy-dom, attack 8).
- held: an address naming no known chart reads the saved empty set, an address naming a chart wins over it, and turning that chart off leaves no chart in the address (happy-dom, attack 9).
- held: a layout of the watch hours card and the charts card holds one heading toggle, in the empty state and out of it (happy-dom, attack 10).
- held: in Running total mode each heading toggle's name is still its chart's heading (happy-dom, attack 11).
- held: at 320px and in a 6-column charts card no toggle name and no empty line is clipped, and the page does not scroll sideways (Chrome, the clipping half of attack 12).
- cleared: `packages/api-types/src/video-detail.ts:24`, a video's day carries no impressions field, so on a video's detail screen the charts component never draws a chart outside `detailCharts`, and the empty line cannot show there with no toggle to press.
- cleared: `apps/api/src/preferences.ts:28`, the API's check accepts an empty chart choice, `:85` drops only null columns from its answer, and `packages/database/src/preferences.ts:82` asks only for a JSON array, so the server stores the empty set and answers it back.
- cleared: `apps/web/src/chart-choice.ts:121`, a press reads the choice of the render on screen, and React commits a click's updates before the next click, so two real presses never read the same stale choice. Attack 4 ran the nearest real case.
- cleared: `apps/web/src/route.ts:535`, a reset of the preferences drops the address's chart choice, the in-memory empty one included, so the default shows after it.
- cleared: `apps/web/src/preferences.ts:87` and `apps/web/src/route.ts:248`, the address's choice wins over the saved one and an address never carries the empty set, so Back after turning every chart off lands on a named chart or on the saved empty set, as for any other choice.
- cleared: `apps/web/src/Placeholder.tsx:176` and `apps/web/src/chart-choice.ts:119` and `:122` are the only callers of `chartsHeldOf`, `chartsShownOf` and `chartChoiceToggledOf`, and none of the three changed its parameters or its return type.
- cleared: `apps/web/src/ChartToggles.tsx:16`, a toggle's name is its text alone, with no `aria-label` and no state in it, and the walk finds each toggle by that name on Chrome's accessibility tree, which passed in the setup run.
- cleared: `apps/web/src/metric-charts.ts:26`, the toggle names are six fixed strings, so empty, huge and unicode inputs do not reach them.
- not run: the revenue half of finding 1, a channel with revenue consent whose days carry no revenue, on the summary and on a video's detail screen. The stub has no such channel, and the 12 executed attacks were spent.
- not run: the empty state's placeholder against what lands on a video's detail screen, measured in Chrome. The walk measures it on the summary alone, and the 12 executed attacks were spent.
- not run: the toggle row in Safari. The harness drives Chrome alone.

## Verdict

Two proven breaks, both LOW, both follow-ups and neither a merge blocker: finding 1 (the placeholder's toggle row on a channel with no stored history, at phone width) and finding 2 (the empty state's controls stretched in a charts card beside the numbers table). No MEDIUM or higher break. Both should be remediated before `release_chart_toggles` goes on in production.
