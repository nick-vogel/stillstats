# Code Review Re-check — `stillstats#572` (PR #586)

- **Re-checked doc** `docs/reviews/stillstats-572/code-review-1.md`
- **Branch** `stillstats-572-chart-options-sheet`
- **PR** `nick-vogel/stillstats#586`
- **Scope** Only `b5f2864dad3d9b05891484197371d7e5f71b5bd5` — `stillstats#572 code review pass 1 finding 3: the button's longest name never runs into a long heading` against its parent.
- **Prior-review closure** Finding 3 is closed. Findings 1 and 2 remain deferred as LOW.

## 1. Is each fixed finding closed?

### Finding 3 — Closed

At 320×568 with Quarter and Running total selected, the first heading ran into the button for Subscribers gained. The Engaged views and views heading grew taller than its placeholder.

- **Parent** I repeated the pass 1 `hb-shape` measurements with the bundled fonts. At a 16px root the unwrapped label measured 171.81px. The 225.81px button left 54.19px of the 280px row before its left edge. “Subscribers” measured 92.87px including letter spacing, overlapping the button by about 39px.
- **Fix** In `apps/web/src/app.css:3727–3748` the button is capped at 140px. Its icon, gap, padding and borders leave 94px for text. “Quarterly ·” measured 77.88px and “Running total” 91.05px. The 8px row gap leaves 132px for the heading. Both “Subscribers” and “Engaged views” (109.73px) fit, with “gained” or “and views” on the second line.
- **Height** Two 15px button lines plus 12px of padding and 2px of border equal the 44px minimum. Two heading lines take 37.8px. The button therefore sets the same 44px row height as the loading shape in `apps/web/src/app.css:3754–3759` and `apps/web/src/Placeholder.tsx:308–314`.
- **Walk** I read the new step in `apps/site/test/screenshot/browser-walk.ts:12841–12923` for both cards. After fonts load it checks the spoken name, heading text rectangles against the button, label containment, page overflow and the 44px landed row. `chartsLanding` at lines 11248–11308 compares held and landed charts card heights within 0.5px. I did not rerun `pnpm test:browser`. The dimensions above are CSS calculations from font advances.

## 2. Did a fix break something that worked?

No regressions found. A one-line label keeps the same 44px minimum as on the parent. The new walk uses the existing flag and preference wrappers, and `withNoChartChoice` resets the viewport in its cleanup.

`git diff --check HEAD^ HEAD`, `pnpm --filter @creator-analytics/site typecheck` and Biome checks on both changed files passed. All 45 Biome warnings were outside the changed lines.

## Confirmed Issues

None.

BEGIN FINDINGS
No findings.
END FINDINGS
