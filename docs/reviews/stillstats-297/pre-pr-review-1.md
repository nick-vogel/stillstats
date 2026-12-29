# stillstats#297 pre-PR review 1 (Gemini)

Review of `stillstats-297-remove-chart-toggles-flag` at 419df25a against merge-base 7ee811cd (one commit, `419df25a stillstats#297 Remove the release_chart_toggles flag`).

Checks run:

- `pnpm check:private --range 7ee811cd..HEAD`: passed.
- `~/.claude/bin/red-check 7ee811cd`: 36 of 120 "new" tests green on the merge-base. All 36 are pre-existing tests whose titles were renamed when dropping `release_chart_toggles`, not new tests. No `tests-can-go-red.md` violation.
- `git grep` excluding `docs/reviews`, `evals/tasks` and `docs/research`: no match for `release_chart_toggles`, `chart_metric_changed`, `stackedChartsQuery`, `stacked-charts`, `useStackedCharts`, `useChartChoice`, `chartCardOf`, `stackModesHeldOf`, `chartShownOf`, `chartMetricChangedEvent`, `placeholder-stacked-only`, `metric-charts-toggled`, or the stacked-chart `@media (min-width: 60rem) and (min-height: 45rem)` rules.

## Standards

1. **MEDIUM** (`whole-surface-of-a-change.md`, `nearest-in-repo-precedent.md`). `apps/web/src/placeholder.test.ts:695-706` dropped the `flagOff` assertions, which passed `toggles = true`, `grouped = false`, `ownRates = false`: they held `release_chart_grouping` off (the toolbar and the running total note held over rate-only charts), not `release_chart_toggles` off. The sibling `chart-modes-shown.test.ts:104-119` and `:207-225` kept their `release_chart_grouping: false` checks.
2. **MEDIUM** (`nearest-in-repo-precedent.md`, `leave-the-code-better.md`). `apps/site/test/screenshot/browser-walk.ts:7689` and `:7807-7833`: every other multi-chart step repointed in this diff (`:3794`, `:4745`, `:5851`, `:5896`) chooses its charts with `?card=...`. `state: upload markers` opens bare `/app/` and relies on the `chartChoice: ['engagedViews', 'rpm']` that `state: RPM line chooses the RPM chart at 375px` (`:6299-6347`) leaves saved, so `plots.length > 1` and the mirror row (`MetricCharts.tsx:709`) exist. Removing the `if (mode.phone)` branch also left a bare `{ ... }` block at `:7807`.
3. **LOW** (`comments-must-be-load-bearing.md`, `leave-the-code-better.md`). Stale stacked-breakpoint and flag-off text in touched modules: `apps/web/src/app.css:887-890`, `apps/web/src/cards.test.ts:194-195`, the test titles at `apps/web/src/metric-charts.test.ts:1046` and `:1194` ("draw with the toggles alone, ... and never without them"; contrast `:519`), and `browser-walk.ts:92`, `:5849`, `:6352`, `:10485`, `:11120`, `:11230`, `:11381` ("desktop window too short to stack the charts (so the cards choose them)", "where the charts stack", "with the chart toggles on").
4. **LOW** (`tests-state-a-rule.md`). `apps/web/src/preferences.test.ts:509-528`: with `expected` set to `''`, the title `'shows the saved $expected again after a failed $change'` reads "shows the saved again", omitting the value the rule restores.
5. **LOW**, judgement call (Mysterious Name). `apps/web/src/placeholder.test.ts:691-693`: `toggledOn` keeps its old name though its comment now says "with the grouping on" (contrast `togglesAndGrouping` renamed to `groupingOn` in `chart-modes-shown.test.ts:97`).

## Spec

Spec sources: issue #297 and parent epic #246 (Release Strategy, and the #481 amendment keeping the views line on the engaged views chart).

Verified: the flag-off path is fully removed with commit-message grep evidence; no flag-on behaviour changed (including the #481 views line); `chart_metric_changed` is removed from `landing.ts`, `metric-charts.ts`, the tests and `README.md:133`, as the epic approved; no flags added; `release_card_comparison`, `release_chart_grouping` and `release_date_range_picker` untouched; `chartCard` still written by `chartChoiceSaveOf` (`preferences.ts:107-111`) for #298; the repointed walk steps at `:3794`, `:4745`, `:5851`, `:5896`, `:6299-6347` and `:2663-2669` still assert their rules.

1. **MEDIUM**, scope over-deletion: the same `placeholder.test.ts:695-706` case as Standards 1. #297 says "The tests that hold the flag-off screens go with it", scoped to `release_chart_toggles`; the dropped case held the `release_chart_grouping` off fallback (#391).
2. **MEDIUM**, fragile repointing: the same upload markers step as Standards 2, against AC 2 ("every walk step and jsdom test from this epic's tickets passes without it"). It should choose two charts in its own address, and deleting the phone-width `rows === 1 && mirror === null` check dropped the walk's only geometry check of a single-chart upload marker row.

**Summary:** Standards 5 findings (2 MEDIUM, 3 LOW). Spec 2 findings (2 MEDIUM, the same two).
