# Pre-PR review: stillstats#256 The summary's two gaps (adversarial)

**Branch:** `stillstats-256-summary-section-gaps` vs `origin/main` (merge-base `2978fa4f` Merge pull request #274 from nick-vogel/stillstats-231-name-subscribers-card-glossary)
**Reviewed at:** HEAD `97a47f85e393512e2c44e025484f191140ab953b` (Merge remote-tracking branch 'origin/main' into stillstats-256-summary-section-gaps), 4 files total, +204 / −10 (`apps/web/src/app.css`, `SummaryGrid.tsx`, `ChannelSummaryFigures.tsx`, `apps/site/test/screenshot/browser-walk.ts`)
**Reviewed against:** stillstats#256 and its acceptance criteria, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-06
**Reviewer:** Claude Sonnet 5.5 (medium), adversarial pass

## What was verified and how

| Check                                                           | Method                                                                                                                                                                                              | Result                                                                  |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Empty section start beside "Get more views" (wide)              | Headless Chrome lays out the real `apps/web/src/app.css` on the markup `SummaryGrid` emits: a 12-wide row 1, then "Get more views" and an empty charts child in row 2, both with `data-section-row` | Broke: 24px gap, not 16px (Issue 1)                                     |
| Empty card before the first visible section start (phone)       | Same harness at a 375px container: an empty metric child, then the numbers table                                                                                                                    | Broke: the table starts 8px below the grid's top (Issue 2)              |
| Flag off leaves every gap as today                              | Read: every new rule is under `.summary-grid[data-rhythm]`, and `data-rhythm` is `undefined` when `rhythm` is false; the base has no `data-rhythm` rule                                             | Cleared: `apps/web/src/app.css:1070`, `apps/web/src/SummaryGrid.tsx:89` |
| Order of the creator's own layout (numbers table before charts) | Read: `sectionRows` and the phone rule key on `item.type`, never on a place                                                                                                                         | Cleared: `apps/web/src/SummaryGrid.tsx:69`                              |
| Edit mode's resize pitch                                        | Read: row and column gap stay 1rem, the margin is outside the grid tracks the resize maths reads                                                                                                    | Cleared: `apps/web/src/app.css:1053`                                    |
| Placeholder through the same grid                               | Read: `ChannelSummaryPlaceholder` passes `rhythm` to the same component                                                                                                                             | Cleared: `apps/web/src/ChannelSummaryFigures.tsx:240`                   |
| Section start in row 1                                          | Read: `row > 1` filter and `:not(:first-child)` leave it without a margin                                                                                                                           | Cleared: `apps/web/src/SummaryGrid.tsx:68`                              |
| Double submit, retry, out-of-order event                        | Not applicable: the change is a stylesheet rule and a pure render of props, no writes                                                                                                               | Not applicable                                                          |
| Browser walk and suites on the branch head                      | Not run: the walk needs the full stack and the pass is priced as one cheap run                                                                                                                      | Not run                                                                 |

**Overall:** The rule holds for every layout whose section starts draw something. It breaks by half a rem when a section start draws nothing, which the stylesheet itself says happens (the charts in Revenue only with no revenue): a card beside it still takes the margin, and on a phone a section start after an invisible first card takes it too. Both breaks are cosmetic and none blocks the merge.

## Confirmed Issues

### 1. A card beside a section start that draws nothing still starts 1.5rem down, not 1rem — LOW

- **Location:** `apps/web/src/SummaryGrid.tsx:68` and `apps/web/src/app.css:1224`
- **Attribution:** Introduced. `git show 2978fa4f:apps/web/src/app.css | grep -c 'data-rhythm'` prints 0, and `git log --oneline --reverse -S'data-section-row' 2978fa4f..HEAD` lists the branch's own commits.
- **Real-world trigger:** A layout with the charts 8 wide beside "Get more views" in Revenue only with no revenue, so the charts child renders nothing and is `display: none`. LOW, capped: the cost is 0.5rem on one card; upgrade if the layout is a default one, check via `appliedCopyOf` in `packages/api-types`.
  **Evidence** — `const sectionRows = new Set(rhythm ? items.filter(({ type, row }) => row > 1 && (type === 'charts' || type === 'numbersTable')) ...` marks the row from the item's type alone, and `.summary-grid[data-rhythm] > [data-section-row] { margin-top: 0.5rem; }` applies to every child of it.
  **Failure mode** — With the charts child empty, "Get more views" sits 24px below the card above it where the rule says 16px. Executed: `wideGapGetMoreViewsBelowCard` is `24`.
  **Recommended fix** — The component already knows what each part draws, so it marks `data-section-row` on a row only when its section start renders content, the same place that decides the child is empty today.
  **Remediation brief**
- **Design intent:** 1.5rem at a section boundary exists only when a section starts there. An invisible start is no boundary, so the neighbours keep the 1rem gap.
- **Full surface:** `apps/web/src/SummaryGrid.tsx:68-74` and `:97`, `:113`, `:156`; `apps/web/src/app.css:1070-1073`, `:1220-1226`; the comment at `apps/web/src/app.css:1040-1052`; the placeholder at `apps/web/src/ChannelSummaryFigures.tsx:240`, which always draws a start.
- **Must preserve:** `apps/web/src/summary-grid.test.ts`; the walk's 1440px reading in `apps/site/test/screenshot/browser-walk.ts` that children of one row share a top; the flag-off behaviour.
- **Do not touch:** the flag-off path, cleared above.
- **Proof:** `sh docs/reviews/stillstats-256/repro/run.sh` prints `wideGapGetMoreViewsBelowCard` of `16` after the fix.

### 2. A section start after an invisible first card takes a top margin it should not — LOW

- **Location:** `apps/web/src/app.css:1070`
- **Attribution:** Introduced, same evidence as Issue 1.
- **Real-world trigger:** On a phone, a layout whose first child draws nothing and is followed by the numbers table or the charts. LOW, capped: 0.5rem of extra space at the top of the grid; upgrade if the default layouts can start with an empty card.
  **Evidence** — `.summary-grid[data-rhythm] > :where([data-card-type="charts"], [data-card-type="numbersTable"]):not(:first-child) { margin-top: 0.5rem; }`
  **Failure mode** — `:first-child` counts the `display: none` child, so the first visible section start keeps the margin. Executed: `phoneTableOffsetFromGridTop` is `8`, and it must be `0`.
  **Recommended fix** — Decide it in the same place as Issue 1: the component marks only a start that has something visible before it, and the stylesheet keys on that mark.
  **Remediation brief**
- **Design intent:** the margin is the boundary into a section, so nothing visible above it means no margin.
- **Full surface:** `apps/web/src/app.css:1070-1073`; the grid at `apps/web/src/SummaryGrid.tsx:68-74`; fix together with Issue 1.
- **Must preserve:** the 1.5rem boundary for a start that follows a visible card, pinned by the walk's phone reading.
- **Do not touch:** the 40rem rules.
- **Proof:** `sh docs/reviews/stillstats-256/repro/run.sh` prints `phoneTableOffsetFromGridTop` of `0` after the fix.

## Reviewed and Dismissed

- cleared: `apps/web/src/app.css:1070`, with the flag off no `data-rhythm` attribute exists, so no new rule matches.
- cleared: `apps/web/src/SummaryGrid.tsx:69`, a creator's own order is read from the item's type, so a table before the charts keeps its margin.
- cleared: `apps/web/src/app.css:1053`, the row and column gaps stay 1rem, so edit mode's resize pitch is unchanged.
- cleared: `apps/web/src/ChannelSummaryFigures.tsx:240`, the placeholder uses the same grid with `rhythm`.
- cleared: `apps/web/src/SummaryGrid.tsx:68`, a section start in row 1 gets no margin by the `row > 1` filter.
- not run: a double submit or a retry, because the change writes nothing.
- not run: the browser walk on the branch head, because it needs the full stack, and the narrowed repro above was the cheaper proof.

## Verdict

Two proven breaks, both LOW: the follow-ups are Issues 1 and 2. No MEDIUM or higher break, so nothing blocks the merge.
