# Pre-PR review: stillstats#636 Average viewed and average view duration columns in the numbers table

**Branch:** `stillstats-636-average-viewed-columns` vs `origin/main` (merge-base `cd69c4a65fa498492ac1f9806beb7607593112f5`, Merge pull request #641 from nick-vogel/stillstats-635-average-viewed-chart)
**Reviewed at:** HEAD `d8e82d613e5e8b2401d9b3294d7a23be96647fc5` (stillstats#636 stillstats#591 Average viewed and average view duration columns in the numbers table), 0 uncommitted files, 0 untracked files at the start. 13 files, +822 / -30, over two commits (`caa69566` stillstats#636 Leave a missing figure blank in the Average viewed hover card, and `d8e82d61`).
**Reviewed against:** nick-vogel/stillstats#636 and nick-vogel/stillstats#591 (their acceptance criteria), finding 1 of `docs/reviews/stillstats-635/pre-pr-review-3.md` (which #636 carries), `AGENTS.md`, `.claude/rules/`, the global rules and the reviewer rubric, and `CONTEXT.md` (Card). No plan or spec doc names this issue.
**Date:** 2026-12-22
**Reviewer:** 2 code-review agents + verify pass (Claude Opus 5.5, `--fresh`)

## What was verified and how

| Check                                               | Method                                                                                                                                                                                                 | Result                                                                                                                                                                                                                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type check                                          | `pnpm typecheck` in `apps/web` and in `apps/site`                                                                                                                                                      | Clean.                                                                                                                                                                                                                                                                |
| Lint                                                | `pnpm exec biome check .` and `node lint/test-limits.mjs`                                                                                                                                              | Both exit 0. The four `useOptionalChain` warnings in `browser-walk.ts` (about lines 9965 to 10141) are outside the diff and already at base.                                                                                                                          |
| Public repository                                   | `node scripts/check-private-terms.mjs` and `--range cd69c4a6..HEAD`, with the list                                                                                                                     | Both exit 0. No em-dash in any added line (`git diff cd69c4a6 \| grep '^+' \| grep $'\u2014'` finds nothing).                                                                                                                                                         |
| Branch suites on HEAD                               | `pnpm exec vitest run apps/web/src/average-columns.test.ts apps/web/src/numbers-table.test.ts apps/web/src/channel-summary.test.ts apps/web/src/components.test.ts apps/web/src/metric-charts.test.ts` | 5 files, 518 passed.                                                                                                                                                                                                                                                  |
| First-load JavaScript budget                        | `pnpm exec vitest run apps/web/test/initial-javascript.test.ts` (builds the web app afresh)                                                                                                            | 9 passed: within the unchanged 747,537-byte budget.                                                                                                                                                                                                                   |
| Browser walk                                        | `pnpm test:browser`                                                                                                                                                                                    | Passed, 312 steps, no CSP violation. This covers the branch's new block: placeholder against landed table and charts card at 1280px and 375px, light and dark, both columns, either alone and neither, fit at 1280px, sideways scroll at 375px.                       |
| Tautology oracle                                    | Agent: scratch worktree at `cd69c4a6` with the branch's five test files copied in, then removed                                                                                                        | 27 red, 491 green. Every new test is red at base; `components.test.ts` only adds two labels to a text map. Five integration tests and the `averageColumnsOf` unit test were red only through a helper throw or a TypeError, so the agent mutated HEAD's code (below). |
| Mutation runs                                       | Agent, scratch worktree at HEAD: M1 drop the `chartsCard ?` guard; M2 ignore the flag in `averageColumnsOf`; M3 the video screen's `MetricCharts` gets both averages; M4 drop the `carried` filter     | M1, M2 and M4 each turn a test red. **M3 turns nothing red**: finding 2.                                                                                                                                                                                              |
| A layout whose other cards feed the table no column | `repro/average-only-layout.test.ts`, App in happy-dom with charts, numbers table, subscribers gained and both average cards, `?card=averageViewDuration`                                               | **Broke**: the average view duration chart shows, and no numbers table renders. Finding 1.                                                                                                                                                                            |
| Which columns show                                  | Read `useChartToggles` (`apps/web/src/chart-choice.ts:51-54`), `chartsDrawnOf`, `averageColumnsOf`                                                                                                     | Held: `shown` is drawn charts only, and drawn already respects the metric set and whether the days carry the figure.                                                                                                                                                  |
| Period rows read the chart's point                  | Read `pointOf` parts in `apps/web/src/chart-grouping.ts:206-264` and `columnValueOf`                                                                                                                   | Held: the table reads `period.point[column]`, the same point the chart and hover draw.                                                                                                                                                                                |
| Total row and format filter                         | Read `summaryViewOf` (`apps/web/src/channel-summary.ts:303-321`, `:409-418`)                                                                                                                           | Held: the total reads the same `body` fields the cards read, from the answer for the chosen format.                                                                                                                                                                   |
| Repo state after the runs                           | `git status --porcelain`, `git rev-parse HEAD`                                                                                                                                                         | Only `docs/reviews/stillstats-636/` added; HEAD unchanged.                                                                                                                                                                                                            |

**Overall:** The columns read the chart's own points, the total row reads the card's own figure, each sorts by its raw number with the spoken notice, the flag and the charts card gate both, and the budget and the browser walk hold. One spec gap: in a layout whose other cards give the table no column, an average chart shows and its column does not, because the table's show rule leaves the averages out on purpose. One test half cannot go red. Neither is a wrong figure. Fix finding 2 and the LOWs, and take finding 1 to Nick as a decision, before the PR opens.

## Approach decisions

- Which value columns exist and how their cells read: `averageCells` in `apps/web/src/numbers-table.ts` beside `historyCells` and `cellTextOf`, with a column kind's type guard on the `isHistoryColumn` pattern (finding 3).
- Whether the numbers table shows at all: stays decided by the columns the metric set gives (`tableShown` in `apps/web/src/MetricCharts.tsx:694`, `tableExpectedIn` for the placeholder), unless Nick decides otherwise on finding 1.
- A spec guarantee the types already hold (the video screen's days carry no average fields) is proved once in a commit message, not by an absence test (`tests-can-go-red`, "An absence only").

## Confirmed Issues

### 1. With only average cards beside the charts, an average chart shows and its column does not — LOW

- **Location:** `apps/web/src/MetricCharts.tsx:694-696`
- **Attribution:** Introduced, as a deliberate choice. The `tableShown` line is at base (`git show cd69c4a6:apps/web/src/MetricCharts.tsx`, line 678), but the averages are new here, and the branch chose to leave them out of it: `git log --oneline -S"They never decide whether the" cd69c4a6..HEAD` gives only `d8e82d61`, whose docstring at `MetricCharts.tsx:480-483` says "They never decide whether the table shows, so the summary's placeholder, which holds the table's place by its other columns alone, holds it with either of them, both or neither."
- **Real-world trigger:** A creator builds a custom layout in Edit mode with the charts card, the numbers table and only cards whose metrics give the table no column (subscribers gained, Subscribers, average view duration, Average viewed), then turns on the average view duration chart. LOW, capped: no figure is wrong, the table is simply absent as it was before this branch, and the layout is rare. Upgrade to MEDIUM if Nick reads the #636 criterion "With only one of the two charts shown, only that chart's column shows" as holding in every layout.

**Evidence**

```ts
  const chartsShown = drawn.length > 0 || metrics.has('engagedViews') || metrics.has('watchTime')
  const tableShown =
    viewsTableOf(periods, total, defaultViewsSort, undefined, { metrics }).columns.length > 1
  if (!(part !== 'table' && chartsShown) && !(part !== 'charts' && tableShown)) return null
```

**Failure mode**

The metric set of that layout is subscribers gained, average view duration and Average viewed (`metricSetOfLayout`, `apps/web/src/metric-set.ts:47`). `viewsTableOf` without `averages` gives `['day']`, so `tableShown` is false and the table part renders nothing, though `averages` holds `averageViewDuration` and the chart draws. Executed: `repro/average-only-layout.test.ts` finds the "Average view duration" chart heading and then `expected null to deeply equal [ 'Date', 'Average view duration' ]`.

**Recommended fix**

A decision for Nick, not a code-only fix. The two options:

- **A (recommended):** keep the code, and record the exception where the next reader looks. Add to the sentence the branch adds to `CONTEXT.md` (Card): "A layout whose other cards give the table no column shows no table, average charts or not, so its placeholder holds the same place as the landed screen." Name the exception in the PR body beside the string list, for Nick to accept.
- **B:** let the averages decide too, in both halves of the symmetric pair, or the placeholder and the landed table disagree in exactly this layout:

```diff
   const tableShown =
-    viewsTableOf(periods, total, defaultViewsSort, undefined, { metrics }).columns.length > 1
+    viewsTableOf(periods, total, defaultViewsSort, undefined, { metrics, averages }).columns
+      .length > 1
```

plus `tableExpectedIn` (`apps/web/src/numbers-table.ts:203`) and its caller `apps/web/src/Placeholder.tsx:279` learning which average charts the route and the saved choice will show, before the answer lands. B also needs the `MetricCharts.tsx:480-483` docstring rewritten.

**Remediation brief**

- **Design intent:** The numbers table shows when at least one value column beside the date is in the layout's metric set, and its placeholder holds that place before the answer lands (`tableExpectedIn`, stillstats#333). The average columns follow the charts shown, which only the landed screen knows, so the branch kept them out of the show rule to keep placeholder and landed screen equal.
- **Full surface:** Option A: `CONTEXT.md` (the Card entry, the sentence beginning "With `release_average_viewed` on"). Option B: `apps/web/src/MetricCharts.tsx:694-696`, `apps/web/src/MetricCharts.tsx:480-483`, `apps/web/src/numbers-table.ts:203-210` (`tableExpectedIn`), `apps/web/src/Placeholder.tsx:279`, and a placeholder case in `apps/site/test/screenshot/browser-walk.ts` for the layout.
- **Must preserve:** The placeholder's place equals the landed table's in every layout the browser walk checks (`pnpm test:browser`, the stillstats#636 block at about line 11241); the column tests in `apps/web/src/average-columns.test.ts` and `apps/web/src/numbers-table.test.ts`.
- **Do not touch:** `averageColumnsOf` and its `chartsCard ?` gate (`apps/web/src/ChannelSummaryFigures.tsx:264`); both held under mutation (M1, M2).
- **Proof:** Option B: `pnpm exec vitest run --config docs/reviews/stillstats-636/repro/vitest.config.ts --root .` fails now and passes after; move the case into `apps/web/src/average-columns.test.ts`. Option A: no code changes, so the repro stays red and is deleted with the decision recorded in the commit message.

### 2. The video half of the column-order test cannot go red — MEDIUM

- **Location:** `apps/web/src/average-columns.test.ts:168-172`
- **Attribution:** Introduced in `d8e82d61`.
- **Real-world trigger:** A later change passes `averages` to the video detail screen's `MetricCharts`. The test stays green, so it claims coverage of #636's "One video's table is unchanged either way" that it does not give. MEDIUM per the tautology audit: a claim of coverage the branch does not have.

**Evidence**

```ts
    rendered?.unmount()

    const video = await render('videos/video-1?card=engagedViews,averageViewDuration')
    expect(headingsIn(video)).not.toContain(duration)
    expect(headingsIn(video)).not.toContain(viewed)
```

**Failure mode**

Both assertions are absence only. At base they pass (the video half is green at `cd69c4a6`; only the layout half went red). Under mutation M3 (the video screen's `MetricCharts` defaults to both averages) they still pass, because `VideoDay` (`packages/api-types/src/video-detail.ts:24-32`) carries no average fields, so `averageCells[column].carried(days)` drops both columns. Only M3 and M4 together turn it red. What holds the criterion is the type and the `carried` filter, not this test.

**Recommended fix**

```diff
-  test("the columns follow their cards' order, and a video's own numbers table shows neither", async () => {
+  test("the columns follow their cards' order", async () => {
@@
       duration,
     ])
-    rendered?.unmount()
-
-    const video = await render('videos/video-1?card=engagedViews,averageViewDuration')
-    expect(headingsIn(video)).not.toContain(duration)
-    expect(headingsIn(video)).not.toContain(viewed)
   })
```

**Remediation brief**

- **Design intent:** A video's numbers table never shows an average column: `MetricCharts` defaults `averages` to `[]`, only `ChannelSummaryFigures` passes it, and a `VideoDay` carries neither figure, so `viewsTableOf`'s `carried` filter would drop them anyway. Per `tests-can-go-red` ("An absence only"), that is proved once by a command, not by a test.
- **Full surface:** `apps/web/src/average-columns.test.ts:149` (the test name) and `:168-172`. Nothing in production changes.
- **Must preserve:** The layout half of the same test (the `toEqual` of `['Date', viewed, 'Engaged views', 'Watch hours', 'Views', duration]`), which goes red at base. The `afterEach` at the top of the file unmounts the render, so the removed `rendered?.unmount()` is not needed.
- **Do not touch:** The `carried` filter at `apps/web/src/numbers-table.ts:404` and its unit test in `apps/web/src/numbers-table.test.ts` ("a column whose figure the days do not all carry"), the only test M4 turns red.
- **Proof:** Put in the commit message the output of `git grep -n "averages" -- apps/web/src | grep -v test | grep -v numbers-table.ts`, showing `ChannelSummaryFigures.tsx` as the only caller that passes `averages`, and `sed -n 24,32p packages/api-types/src/video-detail.ts`, showing `VideoDay` with no average fields. Then `pnpm exec vitest run apps/web/src/average-columns.test.ts` stays green.

### 3. The average columns are told apart with `in` and a cast, where the history columns have a type guard — LOW

- **Location:** `apps/web/src/numbers-table.ts:81`, `:185`, `:304-305`
- **Attribution:** Introduced in `d8e82d61` (`averageCells` is new; `git show cd69c4a6:apps/web/src/numbers-table.ts` has none).
- **Real-world trigger:** None today. No column or chart name matches an `Object.prototype` key, so `in` answers correctly. LOW under `nearest-in-repo-precedent`: the file already answers "is this column of kind X" with `isHistoryColumn` (`numbers-table.ts:46-48`), and `in` neither narrows the type (hence the cast) nor ignores inherited keys.

**Evidence**

```ts
  if (column in averageCells) return true
...
  if (isHistoryColumn(column) || column in averageCells)
    return numbers[column as HistoryColumn | AverageColumn] ?? null
```

**Failure mode**

Two shapes in one file for one question, and a cast that would hide a type error if `ViewsTotal` stopped carrying an average field.

**Recommended fix**

```diff
 export const averageColumns = ['averageViewDuration', 'averageViewPercentage'] as const
 export type AverageColumn = (typeof averageColumns)[number]
+
+export function isAverageColumn(column: string): column is AverageColumn {
+  return (averageColumns as readonly string[]).includes(column)
+}
@@
-  return shown.filter((chart): chart is AverageColumn => chart in averageCells)
+  return shown.filter(isAverageColumn)
@@
-  if (column in averageCells) return true
+  if (isAverageColumn(column)) return true
@@
-  if (isHistoryColumn(column) || column in averageCells)
-    return numbers[column as HistoryColumn | AverageColumn] ?? null
+  if (isHistoryColumn(column) || isAverageColumn(column)) return numbers[column] ?? null
```

**Remediation brief**

- **Design intent:** `averageColumns` is the list of average columns; `averageCells` maps each to its text and its carried rule. A column's kind is asked of its list, as `isHistoryColumn` asks `historyColumns`.
- **Full surface:** `apps/web/src/numbers-table.ts:81`, `:185`, `:304-305`, plus the new guard after `:60`. `git grep -n "in averageCells"` lists all three.
- **Must preserve:** `averageColumnsOf` keeps the charts' order and returns `[]` while `hidden` is undefined or holds `averageViewPercentage`; a missing figure stays `null` (an empty cell, sorting last). Pinned by `apps/web/src/numbers-table.test.ts` (the `averageColumnsOf` test and "a column whose figure the days do not all carry") and `apps/web/src/average-columns.test.ts`.
- **Do not touch:** `columnShownIn`'s `true` for an average column. Asking the metric set there instead was weighed and rejected: `everyMetric`, the default, lacks `averageViewPercentage`, and `shown` already respects the set (Reviewed and Dismissed).
- **Proof:** `pnpm --dir apps/web typecheck` and `pnpm exec vitest run apps/web/src/numbers-table.test.ts apps/web/src/average-columns.test.ts` pass after; a refactor, so no red step.

### 4. Two grouped-row unit tests claim more than they observe — LOW

- **Location:** `apps/web/src/numbers-table.test.ts:1185-1203`, `:1205`
- **Attribution:** Introduced in `d8e82d61`.
- **Real-world trigger:** None for users. LOW under `tests-state-a-rule`: one rule, one test, and a name that says which rule.

**Evidence**

```ts
  test.each(['week', 'month', 'quarter'] as const)(
    "under %s, the row is the chart's point, watch time over engaged views and the days' percentages weighted by engaged views, and the total row stays YouTube's own",
...
  test('a day YouTube reports no numbers for, and a period with no engaged views, show 0:00 and 0%, as the charts draw them', () => {
```

**Failure mode**

`uneven` is 7 and 8 September 2026, a Monday and Tuesday, so it falls in one period under all three groupings, and `viewsTableOf` never branches on the grouping: the three cases run one rule three times. The weighting itself is `periodsOf`'s rule, already tested in `apps/web/src/chart-grouping.test.ts` (about lines 637-649). The second test reads no chart, though its name says "as the charts draw them". Its expected values are literals, so neither test is self-fulfilling.

**Recommended fix**

Make the first one test, under `'week'` alone, named "under a grouping, a row reads its period's point and the total row stays YouTube's own". Rename the second to "a day YouTube reports no numbers for, and a period with no engaged views, read 0:00 and 0%". Keep both bodies' assertions.

**Remediation brief**

- **Design intent:** The table reads `period.point`, which `periodsOf` builds; the table's own rule is "a row is its point", not the weighting.
- **Full surface:** `apps/web/src/numbers-table.test.ts:1185-1203` and `:1205`.
- **Must preserve:** The literal expectations `[['2:30', '110%']]`, `['3:20', '97.3%']`, and `'0:00'` / `'0%'`; the Week integration test in `apps/web/src/average-columns.test.ts`, which does compare the zero-engaged period with the chart's reading.
- **Do not touch:** `chart-grouping.test.ts`'s weighting tests.
- **Proof:** `pnpm exec vitest run apps/web/src/numbers-table.test.ts` passes.

### 5. Comment hygiene — LOW (aggregated)

- `apps/web/src/numbers-table.ts:184`: `// An average column shows by \`averages\`, the charts shown, which the set already holds.`→ delete; the docstring at`:180-181` already says it.
- `apps/web/src/numbers-table.ts:212-216`: "…then the revenue columns, which show only when the days carry revenue." → "…then the revenue columns, which show only when the days carry revenue, then the average columns, which show only where `averages` names them and the days carry their figure."
- `apps/web/src/numbers-table.ts:239-243`: "…and the stored history's impressions and channel CTR over the range, when the days carry it." → "…the stored history's impressions and channel CTR over the range, when the days carry it, and YouTube's own average view duration and Average viewed for the range, for the average columns' total row."
- `apps/site/test/screenshot/browser-walk.ts:199`: "when the table shows another column than the charts shown give" → "when the table's average columns are not those of the charts shown" (the check at `:11305-11309` compares the two average headings only).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- held: an average column cannot show while the metric set hides its chart; `shown` comes from `chartsShownOf(chosen, drawn)` and `drawn` from `chartsDrawnOf(days, metrics, …)` (`apps/web/src/chart-choice.ts:51-54`).
- held: flag off, or flags not yet read: `averageColumnsOf` returns `[]` when `hidden` is undefined or holds `averageViewPercentage`; the flag hides the duration column too, as #591 asks. M2 turns a test red.
- held: no charts card gives `[]` (`ChannelSummaryFigures.tsx:264`); M1 turns a test red.
- held: grouped rows read the chart's own point (`chart-grouping.ts:206-264`): watch time x 60 over engaged views, and Average viewed weighted by engaged views, 0 with no engaged views; Running total does not change the rows.
- held: a day with no row: the API lays zeros for both figures (`noChannelDay`, `apps/api/src/channel-summary.ts:53`), so the row and the chart both read 0.
- held: the total row reads `body.averageViewDuration` and `body.averageViewPercentage`, the fields the cards read (`channel-summary.ts:303-321`), from the answer for the chosen format, so a format filter moves card, chart and table together.
- held: sort by raw number through `columnValueOf` and `compareValues`, the announcement through `tableSortLabelOf(sort, text.headings)`, which now holds both headings; a sorted average column that disappears falls back to the default sort, as the history columns do.
- held: the hover fix reaches every Average viewed hover card; `pairedHoverOf` (`apps/web/src/chart-pairing.ts:265`) calls the same `cardOf` for the range's and the earlier point.
- held: first-load budget; `retention.ts`, `cards.ts` and `views-chart.ts` were already in the first-load chunk, and the build test passes.
- held: the placeholder: `numbersTableBoxRowsOf` and `tableExpectedIn` are unchanged, and the browser walk passes.
- cleared: `columnShownIn` returning `true` for an average column without asking the metric set; the caller's `shown` already respects the set, and `everyMetric` lacks `averageViewPercentage`, so asking the set would hide the column on the default path.
- cleared: `averageViewDuration` assigned as is and `averageViewPercentage` spread only when a number (`channel-summary.ts:414-417`); the summary types the first as `number` (`packages/api-types/src/channel-summary.ts:239`) and the second optional, and the comment says why.
- cleared: the headings reuse the card labels through `metricChartsText.hoverLabels`; the comment at `MetricCharts.tsx:112-113` marks them for Nick's approval, as the ticket asks.

## Minor / nits

- `apps/web/src/numbers-table.ts:65` types `carried` as `typeof daysCarryRevenue`; `(days: ChartDay[]) => boolean` says what it is.
- `apps/web/src/NumbersTable.tsx:98` spreads `...(averages ? { averages } : {})` because `viewsTableOf` types `averages` without `| undefined`; the `order` option beside it is typed `readonly ChartCard[] | undefined` and passed straight.
- Sort order both ways is asserted at two seams with the same values (`numbers-table.test.ts` and `average-columns.test.ts:255-291`); the integration tests add the announcement, so the overlap is partial.
- "an answer without Average viewed" (`average-columns.test.ts:293-309`) is held by the chart not drawing, not by the table's `carried` filter; its name says what it observes.
- `channel-summary.test.ts` covers the total's `averageViewDuration`; its `averageViewPercentage` branch is covered only by the integration test's `'97.3%'` total.

## Test quality

Tests added or changed: 1 new file (`average-columns.test.ts`, 9 tests) and 4 changed files. Green against `$BASE`: the video half of one test (finding 2) and `components.test.ts`'s two added labels (a text map, no rule). Tautology shapes: 1, an absence-only half (finding 2). Five integration tests and the `averageColumnsOf` unit test were red at base only through a helper throw or a TypeError; mutation runs M1, M2 and M4 show the flag, charts-card and carried rules can each turn a test red, and the integration tests' literal totals and sort orders differ from every row figure and from text order. No mocks of a unit under test, no snapshots, no expectation built with `averageViewedTextOf` or `timeLabelOf`, no copy test. Both happy-dom files carry `// Limits:` headers. Spec coverage gap: no test compares a no-row day's cell with the chart's reading (the unit test reads table text only).

## Before opening the PR

- **CI readiness:** type check, lint, the five suites, the budget test and the browser walk all pass on HEAD.
- **Commit hygiene:** commit this doc and `repro/` with the subject `stillstats#636 pre-PR review 1`. Delete `repro/average-only-layout.test.ts` if Nick takes option A of finding 1.
- **Likely reviewer asks:** the numbered string list for both columns in the PR body (both headings reuse the card labels); the finding 1 decision; that the PR body names #636 and #591 so both close.

## Verdict

Ready with follow-ups. No HIGH or CRITICAL finding, and no wrong figure. Before the PR opens: fix finding 2 (MEDIUM, the absence-only video half), and take finding 1 to Nick as a decision, recording it either way. Findings 3, 4 and 5 are LOW and can go in the same round or as follow-ups. Prior finding 1 of `stillstats-635/pre-pr-review-3.md` is fixed in code (`caa69566`), with a test in `apps/web/src/metric-charts.test.ts` that is red at base by assertion.

## Remediation, 2026-12-22

| Finding          | Commit                                                                                            | Proof                                                                                                                                                                                                                                                                                   | Comments added | Verify verdict                       |
| ---------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------ |
| 2 (MEDIUM)       | `53bbd35b` stillstats#636 pre-PR review 1 finding 2: drop the video half of the column-order test | removal of an absence-only assertion: the commit message carries the `git grep` showing `ChannelSummaryFigures.tsx` as the only caller that passes `averages`, and `VideoDay` with no average field; `pnpm exec vitest run apps/web/src/average-columns.test.ts` stays green (9 passed) | 0              | proved by execution                  |
| 1, 3, 4, 5 (LOW) | not worked                                                                                        |                                                                                                                                                                                                                                                                                         |                | deferred by design to the end report |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- A test that would assert only an absence (a video's table shows neither average column) is proved once by a command in the commit message and not kept, per the repository's tests-can-go-red rule.
