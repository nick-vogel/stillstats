# Pre-PR review: stillstats#333 Revenue only without revenue consent holds still when the numbers land (adversarial)

**Branch:** `stillstats-333-revenue-only-holds-still` vs `origin/main` (merge-base `be9c0b1a` Merge pull request #345 from nick-vogel/stillstats-342-toggle-changes-own-chart)
**Reviewed at:** HEAD `096301a4b6251a64b3f93da2aba472c2a78eae61` (stillstats#333 PR thread: the stub's consent-off video detail drops since-publish revenue too), clean worktree, 8 files total, +320 / −16. The branch's two commits are `3c82188b` (stillstats#333 Revenue only without revenue consent holds still when the numbers land, with the chart toggles on) and `096301a4`. Source: `apps/web/src/Placeholder.tsx` (+17 / −6), `apps/web/src/numbers-table.ts` (+16), `apps/web/src/metric-charts.ts` (+2 / −1, a comment). Tests and the walk: `apps/web/src/chart-toggles.test.ts` (+32), `apps/web/src/numbers-table.test.ts` (+15), `apps/web/src/placeholder.test.ts` (+38 / −5), `apps/site/test/screenshot/browser-walk.ts` (+98 / −2), `apps/site/test/screenshot/stub-api.ts` (+100 / −4).
**Reviewed against:** stillstats#333 and its three acceptance criteria, with the line it quotes from its parent spec stillstats#246 ("The placeholder holds the places of the charts the saved choice shows ... so nothing moves when the numbers land"); `AGENTS.md`; `.claude/rules/public-repository`, `row-level-security-tests` and `youtube-test-limits`. No prior review doc was read.
**Date:** 2026-12-10
**Reviewer:** Claude Fable 5.2 (effort level not shown to the session), adversarial pass

## What was verified and how

Every executed attack ran against the branch head, on Node 26.3.0 and vitest 5.1.2, through the vitest config beside the repro (`docs/reviews/stillstats-333/repro/vitest.config.ts`), which reuses the repo's config with `globalSetup` cleared and `include` narrowed to the repro folder. Attacks 1, 2 and 4 to 7 rendered `App` under `StrictMode` in happy-dom against the web app's own fake API (`apps/web/src/fake-api.ts`), with `release_chart_toggles` on unless the row says off, and held a read with the fake API's `hold`. happy-dom lays nothing out, so these runs read which places the placeholder holds and which parts land, never a pixel. Attribution ran the same repro tests through `docs/reviews/stillstats-333/repro/vitest.base.config.ts`, which serves `apps/web/src/Placeholder.tsx` as it stood at the merge-base through `git show` and leaves every other file at the head.

| Check                                                                                             | Method                                                                                                                                                                                                                                                                                                           | Result                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: the branch's suites on the head                                                            | `chart-toggles.test.ts`, `numbers-table.test.ts`, `placeholder.test.ts` and `video-chart-toggles.test.ts` of `apps/web/src`, through a scratch config with `globalSetup` cleared                                                                                                                                 | 173 of 173 pass                                                                                                                                                            |
| Setup: the browser walk (`pnpm test:browser`) and the API's suites against the database           | not run: see attacks 18 and 19                                                                                                                                                                                                                                                                                   | not run                                                                                                                                                                    |
| 1. Revenue only, a channel with revenue consent, the channel list still in flight                 | executed, two runs: the summary and a video's detail screen, `GET /api/channels` held, then released with the screen's own read still held                                                                                                                                                                       | **Broke**, finding 1: the placeholder holds no charts card and no numbers table until the channel list lands, then holds both                                              |
| Attribution of 1 and 2                                                                            | executed: the same repro tests with the merge-base's `Placeholder.tsx`                                                                                                                                                                                                                                           | attack 1's two tests pass there, so the branch introduced it; attack 2's test fails there too, so it was there before                                                      |
| 2. A layout of impressions and CTR cards alone, on a video's detail screen                        | executed: the detail's read held, then released                                                                                                                                                                                                                                                                  | **Broke**, finding 2: the placeholder holds a numbers table place and nothing lands                                                                                        |
| 3. Every metric set a layout can hold, on both screens, with consent and without                  | executed: 2,304 cases over all 256 sets of the 8 metric cards, the summary's charts and the detail's, consent on and off, the days with and without revenue and the stored history; the placeholder's rules (`chartsExpectedOf`, `tableExpectedIn`) against the landed charts' (`chartsDrawnOf`, `viewsTableOf`) | held: in no case does a part land where the placeholder held none. A held part that no answer can fill shows in 36 pairs of set and consent, every one of them finding 2's |
| 4. The flag off, Revenue only, consent given, the channel list in flight (acceptance criterion 3) | executed: `release_chart_toggles` off, `GET /api/channels` held then released                                                                                                                                                                                                                                    | held: toolbar, heading, chart, axis, note and table before and after                                                                                                       |
| 5. Revenue only without consent, through all three phases (acceptance criterion 1, in the DOM)    | executed: before the channel list, after it with the summary held, and landed                                                                                                                                                                                                                                    | held: both cells empty in all three. The same run fails on the merge-base's `Placeholder.tsx`, so the fix is real                                                          |
| 6. Revenue only with consent and the saved empty set (acceptance criterion 2)                     | executed: `chartChoice: []`, the summary held then released                                                                                                                                                                                                                                                      | held: one toggle, the toolbar, the empty line, the note and the table, as they land                                                                                        |
| 7. A video's detail screen, Revenue only, without consent                                         | executed: the detail's read held then released                                                                                                                                                                                                                                                                   | held: no charts section held, none landed. Fails on the merge-base's `Placeholder.tsx`                                                                                     |
| 8. A private term in the commits (`.claude/rules/public-repository`)                              | executed: `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                         | held: exit 0, nothing reported                                                                                                                                             |
| 9 to 17, 20 to 22                                                                                 | read at the lines named under Reviewed and Dismissed                                                                                                                                                                                                                                                             | cleared                                                                                                                                                                    |
| 18, 19                                                                                            | not run, for the reasons under Reviewed and Dismissed                                                                                                                                                                                                                                                            | not run                                                                                                                                                                    |

**Overall:** The ticket's own rule holds everywhere it was attacked: in Revenue only without revenue consent the placeholder holds nothing and nothing lands, on the summary and on a video's detail screen, the flag off is unchanged, and with consent the held places are the landed ones. Two breaks are proved, both LOW. The first is new: the collapse reads "no channel yet" as "no consent", so while the channel list is still in flight a creator with consent sees an empty place that then fills. It needs a load without the embedded bootstrap, which the deployed product serves on every normal load. The second was there before and the branch narrowed it: a layout of impressions and CTR alone still holds a numbers table place on a video's detail screen, where none can land. Neither blocks the merge.

## Confirmed Issues

### 1. While the channel list is in flight, Revenue only holds no charts card and no numbers table for a channel with consent, then both appear — LOW

- **Location:** `apps/web/src/Placeholder.tsx:192` to `194` (`chartsHeld`, `tableHeld`, the early `return null`), fed by `apps/web/src/ChannelSummaryFigures.tsx:508` and `apps/web/src/VideoDetail.tsx:683`
- **Attribution:** introduced. On the base the table's place was unconditional and, with no chart expected, the charts part still held its toolbar, axis and note: `git show be9c0b1a:apps/web/src/Placeholder.tsx` line 249 is `{part !== 'charts' && (` and line 204 is `{part !== 'table' && toggles && (expected.length === 0 || held.length > 0) && (`. `git log --oneline --reverse -S'if (!chartsHeld && !tableHeld) return null' be9c0b1a..HEAD` names `3c82188b` alone. Executed: both tests of `consent-unknown-collapse.test.ts` fail on the head and pass through `vitest.base.config.ts`.
- **Real-world trigger:** a signed-in load of the app that carries no embedded bootstrap, in which the preferences answer lands before the channel list. The deployed entry embeds the channels and the preferences (`apps/web/src/App.tsx:530`, `535`, `553`), so a normal load never shows the phase. It shows when the server's bootstrap fails and the entry is served without it (`apps/api/src/web-entry.ts:274`, "The web entry bootstrap failed"), under `vite dev`, and against the browser walk's stub: there `readChannels()` and `readPreferences()` go out together (`apps/web/src/App.tsx:779` and `789`). **LOW, capped for attainability: upgrade to MEDIUM if signed-in creators often load without the bootstrap.** Check the count of "The web entry bootstrap failed" reports, and whether signing back in after an expired session reads over the network (`apps/web/src/App.tsx:756`, `sessionNumber.current === 0`).

**Evidence** — the collapse, `apps/web/src/Placeholder.tsx:192`, and where its flag comes from, `apps/web/src/ChannelSummaryFigures.tsx:508` (the same line is `apps/web/src/VideoDetail.tsx:683`):

```ts
  const chartsHeld = part !== 'table' && (!toggles || expected.length > 0)
  const tableHeld = part !== 'charts' && (!toggles || tableExpectedIn(metrics, revenueConsented))
  if (!chartsHeld && !tableHeld) return null
```

```ts
  const revenueConsented = channel !== null && channel.revenueConsentedAt !== null
```

`apps/web/src/App.tsx:676` to `680` renders the channel screen with `channel` null while the channel list is read: `channelOnView = preferencesRead ? selected : null` and `screenShown = channelOnView || channelWaiting`.

**Failure mode** — `revenueConsented` is false both for a channel without consent and for a channel not known yet. With the preferences landed (Revenue only) and the channel list in flight, `expected` is empty and `tableExpectedIn` is false, so both parts return null. The run, for a channel that has consent: before the channel list lands the summary grid's `charts` and `numbersTable` cells are both empty, which take no box (`apps/web/src/app.css:1096`); after it lands, with the summary still held, the charts cell holds the toggle, the toolbar, the heading, the chart, the axis and the note, and the table cell holds the table. On a video's detail screen the charts section goes from absent to one section with its table. So the video list, or the detail's sections below, move down by the chart and the table before any number lands. On the base the table's place, and the charts part's toolbar, axis and note, were held through this phase.

**Recommended fix** — the placeholder learns whether the channel is known. While it is not, a part that would hold nothing without consent holds the places of a channel with consent. `apps/web/src/Placeholder.tsx`:

```diff
   toggles = false,
   revenueConsented = true,
+  channelKnown = true,
   charts,
   uploadMarkers = true,
 }: {
   route: Route
   part?: 'charts' | 'table'
   toggles?: boolean
   revenueConsented?: boolean
+  channelKnown?: boolean
   charts?: readonly ChartCard[]
   uploadMarkers?: boolean
 }) {
```

```diff
-  const expected = toggles ? chartsExpectedOf(metrics, revenueConsented, charts) : []
+  const chartsConsented =
+    revenueConsented || (!channelKnown && chartsExpectedOf(metrics, false, charts).length === 0)
+  const expected = toggles ? chartsExpectedOf(metrics, chartsConsented, charts) : []
```

```diff
   const held = toggles
-    ? chartsHeldOf(chartChoiceOf(route, saved), metrics, revenueConsented, charts)
+    ? chartsHeldOf(chartChoiceOf(route, saved), metrics, chartsConsented, charts)
     : []
```

```diff
-  const tableHeld = part !== 'charts' && (!toggles || tableExpectedIn(metrics, revenueConsented))
+  const tableHeld =
+    part !== 'charts' && (!toggles || tableExpectedIn(metrics, revenueConsented || !channelKnown))
```

The two screens pass `channelKnown={channel !== null}` down to it, through `ChannelSummaryPlaceholder` and through `VideoDetailScreen` and `VideoDetailPlaceholder`, each as a prop that defaults to true where it is optional.

**Remediation brief**

- **Design intent:** The placeholder holds what lands, so nothing moves when the numbers land (stillstats#246). What lands depends on the channel's revenue consent, which the screen knows only once the channel list has landed. Before that, no rule can be right for both kinds of channel: one of them moves when the channel list lands. Revenue only is the layout of a creator who reads revenue, so while the channel is not known the placeholder holds a channel with consent's places there, and a channel without consent drops them when the channel list lands, before any number. Once the channel is known, the branch's rule stands unchanged: nothing held where nothing can draw. A layout that draws a chart or a table column without consent, such as Everything, holds exactly what it holds today in every phase.
- **Full surface:** `apps/web/src/Placeholder.tsx:162` to `177` (the prop), `182`, `187` to `189` and `193` (the three reads of the consent). `apps/web/src/ChannelSummaryFigures.tsx:317` to `334` (`ChannelSummaryPlaceholder` takes `channelKnown`), `342` and `349` (it passes it to both parts), `676` (the screen passes `channel !== null`). `apps/web/src/VideoDetail.tsx:322` to `348` (`VideoDetailScreen` takes it, default true), `407` (it passes it on), `469` to `485` and `511` (`VideoDetailPlaceholder` takes it and passes it), `777` (the screen passes `channel !== null`). The Suspense fallback at `apps/web/src/ChannelSummaryFigures.tsx:230` renders only once a summary has landed, which needs a channel, so it keeps the default. The doc comments that state the rule change with it: `apps/web/src/Placeholder.tsx:155` to `160`, `apps/web/src/ChannelSummaryFigures.tsx:306` to `315` and `apps/web/src/VideoDetail.tsx:466` to `467`. Finding 2's fix edits the same `tableHeld` line: with both, its call is `tableExpectedIn(metrics, revenueConsented || !channelKnown, <finding 2's third argument>)`.
- **Must preserve:** With `channelKnown` true, the default, `chartsConsented` equals `revenueConsented` and the table's argument is unchanged, so every render is the head's. That keeps the branch's own tests: `apps/web/src/chart-toggles.test.ts:717`, `apps/web/src/placeholder.test.ts:163` and `:718`, and the calls at `apps/web/src/components.test.ts:1723` and `apps/web/src/placeholder.test.ts:57`, none of which pass the prop. With the flag off, `expected` and `held` stay empty and both parts hold their places, whatever `channelKnown` is. In a layout that expects a chart without consent, `chartsConsented` stays false while the channel is not known, so Everything's toggles row and held charts in that phase are unchanged. The walk's stillstats#333 step (`apps/site/test/screenshot/browser-walk.ts:9240`) reads the placeholder after the summary's read is held, when the channel is known, so it measures the same places as today and must still pass.
- **The fix's own failure:** when the channel turns out to have no consent, the chart's and the table's places it held drop as the channel list lands. That is the accepted side of the trade in Design intent. It must happen at that moment and never when the numbers land: `apps/web/src/chart-toggles.test.ts:717` and the walk's step are the backstops.
- **Do not touch:** the placeholder holding a chart and a table for a channel with consent that earned nothing in the window, or the impressions and CTR places on a channel without the stored history. Both are the documented cost at `apps/web/src/Placeholder.tsx:146` to `149` (Reviewed and Dismissed, attack 9).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-333/repro/vitest.config.ts --root . consent-unknown-collapse`, from the repo root. It runs `docs/reviews/stillstats-333/repro/consent-unknown-collapse.test.ts`, whose two tests fail now and must pass after. `pnpm exec vitest run --config docs/reviews/stillstats-333/repro/vitest.base.config.ts --root . consent-unknown-collapse` runs them on the merge-base's placeholder, where they pass.

### 2. On a video's detail screen, a layout of impressions and CTR cards alone holds a numbers table place that nothing fills — LOW

- **Location:** `apps/web/src/numbers-table.ts:95` to `102` (`tableExpectedIn`), read at `apps/web/src/Placeholder.tsx:193`
- **Attribution:** pre-existing, untouched, and narrowed by this branch. On the base the table's place was held for every layout (`git show be9c0b1a:apps/web/src/Placeholder.tsx`, line 249, `{part !== 'charts' && (`), beside a toolbar, an axis and a note (line 204). The branch drops those three there and leaves the table, through `tableExpectedIn`, which `3c82188b` adds (`git log --oneline --reverse -S'tableExpectedIn' be9c0b1a..HEAD`). Executed: `detail-history-only-table.test.ts` fails on the head and through `vitest.base.config.ts` alike.
- **Real-world trigger:** a creator edits a layout down to the Impressions and CTR cards, with or without the Subscribers and Average viewed cards, and with no revenue card or no revenue consent, then opens a video with `release_chart_toggles` on. Edit mode is offered on a wide window (`apps/web/src/LayoutDialog.tsx:31`). No built-in layout is such a set, so this is a rare layout. LOW, with a real user path.

**Evidence** — `apps/web/src/numbers-table.ts:95`:

```ts
export function tableExpectedIn(metrics: MetricSet, revenueConsented: boolean): boolean {
  const columns: ValueColumn[] = [
    ...numberColumns,
    ...historyColumns,
    ...(revenueConsented ? revenueColumns : []),
  ]
  return columns.some((column) => columnShownIn(column, metrics))
}
```

`apps/web/src/video-detail.ts:38` to `44` says why the history never lands there: "A video's days carry no stored history, so the impressions and CTR charts never draw there".

**Failure mode** — `tableExpectedIn` counts the impressions and CTR columns on every screen, where `chartsExpectedOf` takes the screen's own charts. The landed table shows those columns only when the days carry the stored history (`apps/web/src/numbers-table.ts:268` to `273`), and a video's days never do. The run: with the detail's read held, the placeholder's charts section holds one table place; landed, the screen shows no charts section and no table (`apps/web/src/MetricCharts.tsx:429` to `432` returns null). What sits under it moves up by the table's height when the numbers land. Attack 3 lists every case: 36 pairs of metric set and consent, each a set with impressions or CTR and without engaged views, views or watch time, and without revenue or without consent.

**Recommended fix** — the table's rule learns whether the screen's days can carry the stored history, as the charts' rule knows the screen's charts. `apps/web/src/numbers-table.ts`:

```diff
-export function tableExpectedIn(metrics: MetricSet, revenueConsented: boolean): boolean {
+export function tableExpectedIn(
+  metrics: MetricSet,
+  revenueConsented: boolean,
+  history = true,
+): boolean {
   const columns: ValueColumn[] = [
     ...numberColumns,
-    ...historyColumns,
+    ...(history ? historyColumns : []),
     ...(revenueConsented ? revenueColumns : []),
   ]
```

`apps/web/src/Placeholder.tsx`, with `isHistoryColumn` added to its import from `./numbers-table.ts`:

```diff
-  const tableHeld = part !== 'charts' && (!toggles || tableExpectedIn(metrics, revenueConsented))
+  const tableHeld =
+    part !== 'charts' &&
+    (!toggles ||
+      tableExpectedIn(metrics, revenueConsented, (charts ?? chartCards).some(isHistoryColumn)))
```

**Remediation brief**

- **Design intent:** The placeholder holds a numbers table place only where a column beside the day can land. A column lands when its metric is in the set and the answer's days carry it: the revenue columns only with consent, the impressions and CTR columns only where the days carry the stored history. The channel summary's days can carry it, so its placeholder keeps counting those columns, since only the answer tells. A video's days never carry it, which is why `detailCharts` holds neither history chart. A screen whose charts hold a history chart is a screen whose days can carry the history, so the placeholder reads the answer off the `charts` it already takes. Should the detail's days ever carry the history, `detailCharts` gains those charts and the table follows.
- **Full surface:** `apps/web/src/numbers-table.ts:95` to `102` and its doc comment at `88` to `94`. `apps/web/src/Placeholder.tsx:5` (the import) and `193`, the function's one caller (`git grep -n tableExpectedIn -- apps packages`). The placeholder's doc comment at `apps/web/src/Placeholder.tsx:155` to `160` names the rule. Finding 1's fix edits the same line: see its Full surface for the combined call.
- **Must preserve:** `history` defaults to true, so `apps/web/src/numbers-table.test.ts:828` to `834` hold as written. The channel summary passes no `charts`, so `(charts ?? chartCards)` holds the impressions chart and its placeholder is unchanged, with the stored history or without it. On the detail, every layout with engaged views, views or watch time in its set still holds the table. `apps/web/src/placeholder.test.ts:718` (Revenue only on the detail, with consent and without) stays green.
- **Do not touch:** the summary's placeholder holding the impressions and CTR places on a channel without the stored history (attack 9).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-333/repro/vitest.config.ts --root . detail-history-only-table`, from the repo root. It runs `docs/reviews/stillstats-333/repro/detail-history-only-table.test.ts`, which fails now and must pass after.

## Reviewed and Dismissed

- held: attack 3, every metric set a layout can hold. 2,304 cases, both screens, consent on and off, the days with and without revenue and the stored history: no part lands where the placeholder holds none.
- held: attack 4, the flag off in Revenue only with consent and the channel list in flight. The parts hold toolbar, heading, chart, axis, note and table before and after (acceptance criterion 3).
- held: attack 5, Revenue only without consent. Both cells are empty before the channel list, after it and landed, and the same run fails on the merge-base's placeholder.
- held: attack 6, Revenue only with consent and the saved empty set. One toggle, the toolbar, the empty line, the note and the table are held and land.
- held: attack 7, a video's detail screen in Revenue only without consent. No charts section is held and none lands.
- held: attack 8, `pnpm check:private --range origin/main..HEAD` exits 0.
- cleared: attack 9, a channel with consent that earned nothing in the window, or a layout with impressions on a channel without the stored history, holds places that nothing fills. `apps/web/src/Placeholder.tsx:146` to `149` and `apps/web/src/numbers-table.ts:91` to `93` record it as the accepted cost, since only the answer tells, and it was so on the base.
- cleared: attack 10, the Suspense fallback while the chart chunk loads after the numbers. `apps/web/src/ChannelSummaryFigures.tsx:230` gives the placeholder the same route, part, flag and consent, and the landed part renders nothing by the same sets (`apps/web/src/MetricCharts.tsx:429` to `432`), which attack 3 compared.
- cleared: attack 11, a switch between a channel with consent and one without, mid read. `apps/web/src/ChannelSummaryFigures.tsx:508` and `apps/web/src/VideoDetail.tsx:683` derive the consent from the `channel` prop on every render, so nothing can go stale.
- cleared: attack 12, a double submit, two writers or a retry landing twice. The changed units write nothing: `MetricChartsPlaceholder` renders from its props and the saved preferences, and `tableExpectedIn` is a pure function (`apps/web/src/numbers-table.ts:95`).
- cleared: attack 13, the summary's read refused or failed in Revenue only without consent. `apps/web/src/ChannelSummaryFigures.tsx:683` shows the alert in the placeholder's place, unchanged by the branch.
- cleared: attack 14, the channel list's read failing. `apps/web/src/App.tsx:679` ends the wait on `channelsFailed`, so no channel screen and no placeholder render.
- cleared: attack 15, the callers of a placeholder that can now render nothing. Its four call sites take any node: three grid cells (`apps/web/src/ChannelSummaryFigures.tsx:230`, `342`, `349`), where an empty cell takes no box (`apps/web/src/app.css:1096`), and a fragment child (`apps/web/src/VideoDetail.tsx:511`). Attacks 5 and 7 ran both.
- cleared: attack 16, the callers of `tableExpectedIn`. `git grep` finds one, `apps/web/src/Placeholder.tsx:193`.
- cleared: attack 17, `chartsExpectedOf`. The branch's change to `apps/web/src/metric-charts.ts` is two comment lines.
- not run: attack 18, the walk stub's consent-off answers (`apps/site/test/screenshot/stub-api.ts`, `withoutRevenueConsent` and the list's and the detail's) against what the API answers. It needs the API's suites on the Postgres harness, whose global setup this pass cleared, and it was not attempted.
- not run: attack 19, the walk's stillstats#333 step in Chrome at 1440x900 and 375px (acceptance criteria 1 and 2 to their letter). It was not attempted: `apps/site/test/screenshot/browser-walk.ts` reads no filter, so one step means the whole walk in Chrome. Attacks 5, 6 and 7 are its counterpart in the DOM.
- cleared: attack 20, a saved choice of revenue sources where no table is held. The button's and the note's places sit inside the table's block (`apps/web/src/Placeholder.tsx:260` to `268`), so they drop with it.
- cleared: attack 21, a custom range or Lifetime. The window enters neither new condition (`apps/web/src/Placeholder.tsx:192` to `193`), and `numbersTableRowsOf` is untouched.
- cleared: attack 22, a window after publish. `apps/web/src/ChannelSummaryFigures.tsx:664` draws `AfterPublishPlace` there, never this placeholder.

## Verdict

Two proven breaks, both LOW, and no merge blocker. Finding 1 (introduced, capped for attainability) and finding 2 (pre-existing, narrowed by this branch) are follow-ups. The ticket's three acceptance criteria held in every run that reached them in the DOM. The walk in Chrome was not run in this pass.
