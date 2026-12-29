# Code review: stillstats#589 Work a grouped average view duration out over engaged views

**Branch:** `stillstats-589-grouped-duration-engaged-views` vs `origin/main` (merge-base `5751993d7315ce1dcedd1488dfde42c403774ad9` — `Merge pull request #588 from nick-vogel/stillstats-574-phone-video-sheets`)
**PR:** https://github.com/nick-vogel/stillstats/pull/590
**Reviewed at:** HEAD `9b6a6d5f64d0f5b6bded47f342ca6efc1adb13c4` (`stillstats#589 Work a grouped average view duration out over engaged views`), 0 uncommitted changes, 7 files changed, +67 / −48
**Reviewed against:** GitHub issue `stillstats#589` (including Nick's 2026-12-20 Decision and all four acceptance criteria), PR `#590` body, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), `~/.claude/rules/` (`tests-can-go-red.md`, `measured-claims.md`), `~/.claude/docs/review/rules/` (`card-is-one-link.md`, `comments-must-be-load-bearing.md`, `leave-the-code-better.md`, `nearest-in-repo-precedent.md`, `test-every-fallback-path.md`, `tests-state-a-rule.md`, `whole-surface-of-a-change.md`), and the Fowler smell baseline (`~/.claude/skills/code-review/SKILL.md`)
**Date:** 2026-12-20
**Reviewer:** Gemini 4 Neon (high) — both Standards and Spec axes run inline

## What was verified and how

| Check                             | Method                                                                                                                                                                                                  | Result                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixed point & diff                | `git rev-parse HEAD origin/main`, `git merge-base origin/main HEAD`, `git diff origin/main...HEAD`                                                                                                      | Pass — 1 commit (`9b6a6d5f`), 7 files, +67 / −48                                                                                                        |
| Public repository & private terms | `pnpm check:private --range origin/main..HEAD` and `gh pr view 590 ... \| pnpm check:private --stdin`                                                                                                   | Pass — exit 0, no findings; GitHub noreply author/committer; no real channel figures                                                                    |
| Red check on new/modified tests   | `~/.claude/bin/red-check origin/main`                                                                                                                                                                   | Pass — `red-check: 6 new tests, all red on origin/main`                                                                                                 |
| Targeted unit & integration tests | `pnpm --filter @creator-analytics/web exec vitest run src/chart-grouping.test.ts src/average-view-duration-chart.test.ts src/metric-charts.test.ts src/chart-pairing.test.ts src/numbers-table.test.ts` | Pass — 5 files, 285/285 passed                                                                                                                          |
| Lint & typecheck                  | `pnpm lint && pnpm typecheck`                                                                                                                                                                           | Pass — exit 0 across all 19 workspace projects (pre-existing Biome warnings only, none in touched files)                                                |
| Whole-surface search              | `git grep` for `averageViewDuration`, `average view duration`, `stillstats#391`, `over its views`, `minutes watched over`, `earlierPeriodsOf`, and `chartColumns`                                       | 1 missed stale comment in `apps/web/src/MetricCharts.tsx:428-429`; all runtime paths go through `periodsOf` -> `pointOf` -> `averageViewDurationPartOf` |
| Flag contract                     | Diff inspection + `packages/api-types/src/flags.ts`                                                                                                                                                     | Pass — no flags added; standalone one-ticket bug fix needs no release flag                                                                              |

**Overall:** The implementation matches Nick's 2026-12-20 decision and all four acceptance criteria in `stillstats#589`, with all 6 updated tests verified red on `origin/main` and green at `9b6a6d5f`. All runtime surfaces (Week, Month, Quarter, Running total, hover cards, scale labels, and earlier-range lines in both equal-day and calendar-matched pairing) flow through `averageViewDurationPartOf`, Day / no-grouping is untouched, and the numbers table has no average view duration column. One LOW standards issue was confirmed: a stale JSDoc sentence in `apps/web/src/MetricCharts.tsx:428-429` still says a period's average view duration is its minutes watched over its views.

## Standards

Sources checked: `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), `~/.claude/rules/` (`tests-can-go-red.md`, `measured-claims.md`), `~/.claude/docs/review/rules/` (`card-is-one-link.md`, `comments-must-be-load-bearing.md`, `leave-the-code-better.md`, `nearest-in-repo-precedent.md`, `test-every-fallback-path.md`, `tests-state-a-rule.md`, `whole-surface-of-a-change.md`), and the Fowler smell baseline.

### Hard violations

1. **`comments-must-be-load-bearing.md` and `whole-surface-of-a-change.md` (LOW):** `apps/web/src/MetricCharts.tsx:427-430` still documents a grouped period's average view duration as "its minutes watched over its views (stillstats#391)" after `9b6a6d5f` changed the formula to `engagedViews` and updated the parallel JSDocs in `chart-grouping.ts`, `metric-charts.ts`, and `views-chart.ts`. Recorded as Confirmed Issue #1 below.

### Judgement calls (smell baseline)

None.

### Red check

`~/.claude/bin/red-check origin/main` exited 0: `red-check: 6 new tests, all red on origin/main`.

## Spec

Sources checked: GitHub issue `stillstats#589` (title, body, Nick's 2026-12-20 Decision, all four acceptance criteria) and PR `#590` body.

### (a) Missing or partial requirements

None.

- Formula & zero handling: `averageViewDurationPartOf` (`apps/web/src/chart-grouping.ts:205-216`) computes `engagedViews === 0 ? 0 : (estimatedMinutesWatched * 60) / engagedViews` with no new reads.
- Doc comments & ADR: `averageViewDurationPartOf` (`apps/web/src/chart-grouping.ts:197-203`), `pointOf` (`apps/web/src/chart-grouping.ts:223-224`), `averageViewDurationOf` (`apps/web/src/views-chart.ts:86-88`), `MetricLines.averageViewDuration` and `averageViewDurationHoverOf` (`apps/web/src/metric-charts.ts:213,479`), `CONTEXT.md:207`, and `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md:3,5` all name it as a figure Stillstats works out based on the 2026-12-20 live-read observation, not Google's own.
- AC 1 (all groupings + wide margin between views and engaged views): covered in `apps/web/src/chart-grouping.test.ts:568-590` (80 views vs 20 engaged views; 0 engaged views with 80 views) and `apps/web/src/average-view-duration-chart.test.ts:253-344` (views = 4x engaged views across Week, Month, Quarter, Running total, and Earlier line under Week).
- AC 2 (hover card & numbers table): `averageViewDurationHoverOf` (`apps/web/src/metric-charts.ts:483-494`) reads `averageViewDurationOf(day)` from the same period point as `stackedSeries.averageViewDuration` (`apps/web/src/metric-plot.ts:95`); `chartColumns.averageViewDuration` (`apps/web/src/numbers-table.ts:58`) is `[]`, so the numbers table renders no average view duration column.
- AC 3 (Day / no grouping unchanged): `periodsOf(days, 'day')` (`apps/web/src/chart-grouping.ts:288-298`) returns each day untouched; `apps/web/src/average-view-duration-chart.test.ts:129-245` pins YouTube's daily values (`2:11`, `1:35`) distinct from watch time over engaged views (`18:00`, `6:00`).
- AC 4 (Running total): `runningTotalOf` (`apps/web/src/views-chart.ts:117-130`) sums `summedColumnsOf(days)` only and preserves `day.averageViewDuration`; pinned under both Day (`apps/web/src/average-view-duration-chart.test.ts:188-215`) and Week (`apps/web/src/average-view-duration-chart.test.ts:312-325`).

### (b) Scope creep

None.

### (c) Wrong implementations

None.

### (d) and (e) Flag checks

- **(d) Release Strategy gating:** Not applicable — `stillstats#589` is a standalone one-ticket bug fix with no parent epic or release flag.
- **(e) Flag registry:** Pass — the diff adds no feature flag; `packages/api-types/src/flags.ts` is untouched.

**Axis summary (inline execution):** Standards: 1 finding (worst: #1 LOW — stale JSDoc on `MetricCharts` still says "over its views"); Spec: 0 findings.

## Confirmed Issues

### 1. Stale JSDoc on MetricCharts still states grouped average view duration is over views — LOW

- **Location:** `apps/web/src/MetricCharts.tsx:427-430`
- **Attribution:** Pre-existing, exposed by `9b6a6d5f64d0f5b6bded47f342ca6efc1adb13c4` (`stillstats#589 Work a grouped average view duration out over engaged views`). The sentence was written under `stillstats#391` and last touched in `5f12f469c0a2a92f044913cd7962c120b11c1e46` (`stillstats#285 Remove the release_chart_grouping flag`); `9b6a6d5f` changed the grouped formula to `engagedViews` and updated the sibling JSDocs in `chart-grouping.ts`, `metric-charts.ts`, and `views-chart.ts`, leaving this one behind (`comments-must-be-load-bearing.md`, `whole-surface-of-a-change.md`).
- **Real-world trigger:** No runtime impact; triggered whenever a maintainer or agent reads `MetricCharts`'s JSDoc to understand how grouped average view duration points are computed.

**Evidence** — `apps/web/src/MetricCharts.tsx:427-430`:

```ts
 * format (stillstats#294) in its heading's toggletip, "About these numbers" (stillstats#482). With `summaryCharts` too, the average view duration chart after the
 * subscribers gained chart, each point's own figure in both modes, a period's its minutes watched
 * over its views (stillstats#391), headed for the grouping in force in Running total mode, such as
 * "Average view duration by day" (stillstats#295).
```

**Failure mode** — The JSDoc contradicts `averageViewDurationPartOf` (`apps/web/src/chart-grouping.ts:197-215`), `averageViewDurationOf` (`apps/web/src/views-chart.ts:86-88`), `MetricLines.averageViewDuration` (`apps/web/src/metric-charts.ts:213`), `CONTEXT.md:207`, and `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md:3,5`, all of which now state minutes watched over engaged views.

**Recommended fix** — Update `apps/web/src/MetricCharts.tsx:428-429`:

```diff
- * subscribers gained chart, each point's own figure in both modes, a period's its minutes watched
- * over its views (stillstats#391), headed for the grouping in force in Running total mode, such as
+ * subscribers gained chart, each point's own figure in both modes, a period's its minutes watched
+ * over its engaged views (stillstats#391, stillstats#589), headed for the grouping in force in Running total mode, such as
```

**Remediation brief**

- **Design intent:** Every doc comment describing a grouped period's average view duration must agree with `averageViewDurationPartOf` (`apps/web/src/chart-grouping.ts:205-216`): a period's minutes watched over its engaged views (`stillstats#589`), never over its views.
- **Full surface:** `apps/web/src/MetricCharts.tsx:428-429`. All other non-test code and documentation references (`apps/web/src/chart-grouping.ts`, `apps/web/src/metric-charts.ts`, `apps/web/src/views-chart.ts`, `CONTEXT.md`, `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md`) were already updated in `9b6a6d5f`.
- **Must preserve:** No behaviour or test changes; preserve the rest of `MetricCharts`'s JSDoc and its existing `stillstats#391` and `stillstats#295` citations.
- **Do not touch:** `apps/site/test/screenshot/stub-api.ts:274-275,293-295`, `apps/extension/test/screenshot/sample-studio.ts:234`, and `docs/research/channel-summary-cards-and-charts.md:160` (see Reviewed and Dismissed).
- **Proof:** `git grep -n "over its views" -- apps/web/src/MetricCharts.tsx` exits 1 (no matches), and `pnpm lint && pnpm typecheck` exits 0.

## Reviewed and Dismissed

- **`apps/site/test/screenshot/stub-api.ts:274-275,293-295` and `apps/extension/test/screenshot/sample-studio.ts:234` (sample stub `averageViewDuration` over `views`)** — Not a defect in `#589`: these are synthetic sample-data stubs explicitly commented as synthetic stand-ins (`The API answers Google's own, never this`), and `take-screenshot.ts` renders no grouped average view duration chart.
- **Calendar-matched earlier periods (`apps/web/src/chart-pairing.ts:43-52`)** — Not a defect: `earlierPeriodsOf` calls `periodsOf(earlier, grouping)` when `match !== undefined` and `earlierLaidPeriodsOf` (which calls `periodsOf(laid, grouping)`) when `match === undefined`, so both equal-day and calendar-matched earlier lines go through `averageViewDurationPartOf`.
- **Division by zero or missing `engagedViews` in `averageViewDurationPartOf` (`apps/web/src/chart-grouping.ts:205-216,227-249`)** — Not a defect: `summedColumnsOf(days)` always includes `numberColumns` (`engagedViews`, `views`, `estimatedMinutesWatched`), so `sums.engagedViews` and `sums.estimatedMinutesWatched` are always defined numbers, and `engagedViews === 0 ? 0 : ...` matches Nick's decision and is unit-tested in `chart-grouping.test.ts:578,584-586`.
- **Numbers table coverage (`apps/web/src/numbers-table.ts:58`)** — Not a defect: `chartColumns.averageViewDuration` is `[]` and `ValueColumn` omits `averageViewDuration`, so the numbers table shows no average view duration column that could disagree with the line.
- **`apps/web/src/card-change.ts:452-461` (`views === 0 ? null : averageViewDuration`)** — Not a defect: this is the metric card's change line over YouTube's own `channelTotals`, outside grouped chart points (`#589` explicitly keeps the card on YouTube's own window figure).
- **`docs/research/channel-summary-cards-and-charts.md:160` (open-question research note mentioning "minutes watched over views to date")** — Not a defect: historical pre-implementation research doc recording open design questions, not living architecture documentation.
- **`apps/web/src/metric-plot.ts:93` (`// stillstats#295: each day's own figure, in seconds, in both modes.`)** — Not a defect: `#295` comment uses "day" for `ChartDay` consistently with `metric-plot.ts` (`day: ChartDay`) and makes no claim about `views`.

## Test quality

Tests added/updated: 6 (`chart-grouping.test.ts`: 1; `average-view-duration-chart.test.ts`: 5) · green against `origin/main` (assert nothing new): 0 (all 6 proved red by `~/.claude/bin/red-check origin/main`) · tautology shapes found: 0. Every test states its rule, uses synthetic fixtures with a 4x ratio between `views` and `engagedViews` (plus a 0-`engagedViews`/80-`views` case), and asserts concrete hand-verified outputs (`270`, `0`, `null`, `4:00`, `10:00`, `21:30`, `15:00`, `15:31`, `4:30` / `9:00`).

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm check:private --range origin/main..HEAD`, `pnpm check:private --stdin` (PR title & body), `~/.claude/bin/red-check origin/main`, and all 285 tests in the 5 chart/grouping/table suites pass.
- **Commit hygiene:** Clean single commit (`9b6a6d5f`) with GitHub noreply author/committer and no stray files.
- **Likely reviewer asks:** Optional one-line JSDoc cleanup in `apps/web/src/MetricCharts.tsx:428-429` (Confirmed Issue #1, LOW).

## Verdict

Ready with one LOW documentation follow-up (`apps/web/src/MetricCharts.tsx:428-429`). No CRITICAL, HIGH, or MEDIUM issues found on either axis.
