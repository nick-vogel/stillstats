# Pre-PR review: stillstats#254 Prefactor: metric cards of different heights share a summary grid row (adversarial)

**Branch:** `stillstats-254-cards-share-grid-row` vs `origin/main` (merge-base `37b15ae2ec3e0f49d6994dda7efca5008c1d7e4f`, Merge pull request #252)
**Reviewed at:** HEAD `f57eb5efd23a07df5ae932a0782a7a9b79794606` (stillstats#254 Prefactor: metric cards of different heights share a summary grid row), 4 files total, +168 / −21
**Reviewed against:** stillstats#254 and its acceptance criteria; `AGENTS.md` and `.claude/rules/public-repository.md`
**Date:** 2026-12-05
**Reviewer:** Claude Sonnet 5.5 (medium), adversarial pass

## What was verified and how

| Check                                                            | Method                                                                           | Result                                                                                                                                           |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Suite on branch head                                             | `pnpm exec vitest run apps/web/src/summary-grid.test.ts`                         | 7 passed                                                                                                                                         |
| Attack 1: edge input, empty list                                 | repro via narrowed vitest config: `placementsOf([])`                             | held: returns `[]`, the `Math.max` of an empty row is never reached                                                                              |
| Attack 2: edge input, width over 12 with mixed heights           | repro: widths 20, 12, 1 at heights 3, 2, 4                                       | held: widths clamp to 12, each card wraps to its own row, rows 1, 4, 6                                                                           |
| Attack 3: row advance with a taller later item                   | repro: heights 2, 4, 3 at width 6                                                | held: first two share row 1 at height 4, third starts at row 5                                                                                   |
| Attack 4: order dependence, "Get more views" after a tall metric | repro: metric(1), metric(3), GMV                                                 | held: GMV starts its own row 4                                                                                                                   |
| Attack 5: order dependence, "Get more views" first               | repro: GMV, metric(1), metric(3)                                                 | held: the metric shares with GMV only at equal height, the tall one takes row 2                                                                  |
| Attack 6: charts and numbers rows                                | repro: metric(3), metric(2), charts, metric(3)                                   | held: charts keep their own row 4, the next metric starts row 5                                                                                  |
| Attack 7: GMV runs and metric after them                         | repro: GMV, GMV, metric(3), GMV                                                  | held: three separate rows, as before                                                                                                             |
| Attack 8: concurrency                                            | not applicable, pure synchronous function                                        | cleared: `apps/web/src/summary-grid.ts:58-87`                                                                                                    |
| Attack 9: failure paths                                          | not applicable, no I/O                                                           | cleared: `apps/web/src/summary-grid.ts:58-87`                                                                                                    |
| Attack 10: callers, shape change                                 | `git grep` for `placementsOf`, `summaryPlacesOf`, `summaryGridOf`, `--card-rows` | cleared: only `SummaryGrid.tsx:78` reads the new field and the stylesheet at `apps/web/src/app.css:1139` reads the custom property it feeds      |
| Attack 11: promise, every built-in layout places as before       | every card type has 3 rows or, for GMV, charts and numbers table, 1 row          | cleared: `packages/api-types/src/layouts.ts:59-75`, so mixed heights are unreachable by a real layout and `rowRows` equals `rows` for every item |
| Attack 12: browser rendering of a card spanning a taller row     | needs the browser walk                                                           | not run: no mixed height exists in a real layout, so the walk cannot show it, and the plain script cannot render CSS                             |

**Overall:** The placement rule holds against every input I could build, including synthetic heights no real card has yet. Real layouts cannot reach the new behaviour, so the branch is a no-change prefactor as the ticket says.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: empty list, `placementsOf([])` returns `[]`.
- held: width over 12 with mixed heights wraps one card per row at rows 1, 4, 6.
- held: heights 2 and 4 side by side take row height 4, the next row starts at 5.
- held: "Get more views" after metric cards of heights 1 and 3 starts its own row.
- held: "Get more views" first, then a one-row metric shares its row, then a three-row metric starts the next.
- held: charts keep their own row between metric cards of different heights.
- held: two "Get more views" cards, a metric card, then another "Get more views" place on three rows.
- cleared: concurrency, `apps/web/src/summary-grid.ts:58-87`, a pure synchronous function.
- cleared: failure paths, `apps/web/src/summary-grid.ts:58-87`, no I/O.
- cleared: callers, `apps/web/src/SummaryGrid.tsx:78` is the only reader of `rowRows`.
- cleared: every built-in and saved layout, `packages/api-types/src/layouts.ts:59-75`, every metric card is 3 rows.
- not run: browser rendering of a card spanning a taller row, unreachable by a real layout and the plain script cannot render CSS.

## Verdict

No proven break. Ready to open the PR. The repro files were deleted because every attack held.
