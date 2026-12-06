# Pre-PR review: stillstats#243 "Subscribers gained" in the "Subscribers" group of "Add card" (adversarial)

**Branch:** `stillstats-243-subscribers-gained-section` vs `origin/main` (merge-base `fed9aa5197f257cb2bfb39fe07fdc905735d17d2`, Merge pull request #242 from nick-vogel/release-2026.12.5.1)
**Reviewed at:** HEAD `7dbd8222bd057502c47e1756a179298f7722dd21` (stillstats#243 Act on the code review: trim the comments that restate the catalog, drop an absence-only assertion, and name the metric card rule in the glossary), 6 files total, +54 / -25
**Reviewed against:** stillstats#243 (move "Subscribers gained" into the "Subscribers" section beside "Subscribers"), `AGENTS.md`, `.claude/rules/public-repository.md`
**Date:** 2026-12-05
**Reviewer:** Claude Sonnet 5.5 (medium), adversarial pass

## What was verified and how

| Check                                                          | Method                                                                                       | Result                                                                                                                                                        |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which card types `isMetricCard` accepts                        | Plain script importing `packages/api-types/src/index.ts`, filtering `Object.keys(cardTypes)` | Held: exactly engagedViews, watchTime, revenue, views, averageViewDuration, impressions, ctr, subscribersGained. `subscribers` is excluded.                   |
| `cardGroups` order                                             | Same script                                                                                  | Held: metric, subscribers, charts, numbersTable, getMoreViews.                                                                                                |
| "Add card" output with an empty layout                         | Script calling `addCardGroupsOf`                                                             | Held: "Subscribers" holds Subscribers then Subscribers gained, and "Metric cards" no longer holds Subscribers gained.                                         |
| Summary grid with `subscribersGained` outside the metric group | Script calling `summaryGridOf` with the card present, then absent from the view              | Held: it still gets its card, it keeps its place in the layout, and it is dropped when the view has no card for it.                                           |
| Metric set                                                     | Read `apps/web/src/metric-set.ts:43`                                                         | Held: it reads `cardTypes[type].metrics`, never the group, so the figures a layout asks for are unchanged.                                                    |
| Callers of `group` and `MetricCardType`                        | `git grep` over `apps` and `packages`                                                        | Held: the only group readers are `layout-edit.ts:286` and the grid. `channel-summary.ts:80` takes `MetricCardType`, which still includes `subscribersGained`. |
| Saved layouts and `isLayout`                                   | Read `layouts.ts:200-241`                                                                    | Held: validation is keyed by card type, not group, so a layout saved before this change loads unchanged.                                                      |
| Type narrowing of the new `isMetricCard` guard                 | `pnpm exec tsc --noEmit` in `apps/web`                                                       | Held: clean.                                                                                                                                                  |
| Public-repository rules                                        | Read the diff                                                                                | Held: no private names, no real data, no home paths.                                                                                                          |
| Web test suite                                                 | Not run: the vitest run over the whole app exceeded the pass's time budget                   | Not run.                                                                                                                                                      |

**Overall:** No attack produced a wrong result. The group change touches only where "Add card" lists the card, and the metric test no longer keys off the group, so the grid and the metric set behave as before. The card order inside "Add card" depends on the key order of `cardTypes`, and the new order puts Subscribers before Subscribers gained as the ticket asks.

## Confirmed Issues

None.

## Reviewed and Dismissed

- Subscribers gained dropped from the grid because it is no longer in the `metric` group: executed, the grid still builds its item and card.
- A layout saved with `subscribersGained` loses its place or fails validation: dismissed by reading `isLayout`, which checks the card type and not the group.
- The metric set gaining or losing `subscribersGained`: dismissed, it comes from each card's `metrics`.
- Order of "Add card" groups or cards depending on object key order elsewhere: `git grep` shows `Object.keys(cardTypes)` only in `layout-edit.ts:283`.
- A double submit, a retry or a failed write: not run. The change adds no state, request or write, so these angles do not apply.
- Empty or malformed layout input against `addCardGroupsOf`: executed with an empty layout, and the function reads only `cards`.
- The full web test suite against the branch: not run, for the time budget above. CI is green per the ask.

## Verdict

No proven break.
