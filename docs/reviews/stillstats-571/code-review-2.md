# Code Review Re-check — `stillstats#571` (PR #585)

- **Re-checked doc:** `docs/reviews/stillstats-571/code-review-1.md`
- **Branch:** `stillstats-571-phone-chart-first` (`841de4434c9d052294f271bdec1320c46124c1b9`)
- **PR:** `nick-vogel/stillstats#585`
- **Scope (fixes checked):**
  - `841de4434c9d052294f271bdec1320c46124c1b9` — `stillstats#571 code review pass 1 finding STD-1: open the saved-order walk steps with a proof`
  - PR #585 body edit (outside git) for `STD-2` (and `SPEC-2`'s PR body wording)
- **Disposition carried from `code-review-1.md`:** `STD-1` and `STD-2` confirmed for fix (`SPEC-2` PR body updated alongside `STD-2`); `STD-3`, `STD-4`, and `SPEC-2` code comments deferred as `LOW`; `SPEC-1` dismissed.

## 1. Is each fixed finding closed?

### STD-1 — Closed

- **Original finding:** Browser-walk steps 3 and 4 (`apps/site/test/screenshot/browser-walk.ts`) asserted only that layouts kept their saved order, so both passed unchanged on `origin/main` (`~/.claude/rules/tests-can-go-red.md`) and omitted the `#570` positive-gate precedent (`~/.claude/docs/review/rules/nearest-in-repo-precedent.md`, `browser-walk.ts:9926-9938`).
- **Fix checked:** Commit `841de4434c9d052294f271bdec1320c46124c1b9` adds a shared helper `chartFirstProof(problems, where)` (`apps/site/test/screenshot/browser-walk.ts:11968-11986`) and calls it at the opening of both Step 3 (`:12101`, inside `withFlags(chartFirstFlags, ...)` and `withNoChartChoice(...)`) and Step 4 (`:12136-12138`, wrapped in `withFlags(chartFirstFlags, () => withNoChartChoice(...))`).
- **Verification:**
  - `chartFirstProof` sets `{ ...narrow, mobile: true }` (375x812), saves `{ layout: { ...everythingCopy } }`, navigates to `/app/?window=last28`, waits for `landed()`, reads `readChartFirst()`, and pushes a failure to `problems` unless `read?.order.slice(0, 3).join() === 'engagedViews,charts,+'`.
  - On `origin/main` (and on any build where phone chart-first does not activate), `Everything` renders in saved order (`engagedViews,watchTime,revenue,...`) and `.summary-add-chart` (`+`) does not render, so `chartFirstProof` records a problem and fails both steps.
  - Both steps share one helper mirroring the `#570` positive-gate proof (`browser-walk.ts:9926-9938`), and the commit message names the precedent.

### STD-2 — Closed

- **Original finding:** The prose takeaway in PR #585's body (`## The first-screen check moves out of this ticket`) dropped the `"at most"` ceiling qualifier and omitted the unmeasured `"Chart options"` button height when summarizing `#572`'s estimated first-screen plot positions (`~/.claude/rules/measured-claims.md`).
- **Fix checked:** Live PR body from `gh pr view 585 -R nick-vogel/stillstats --json body` (`## The first-screen fit is #572's and #583's`).
- **Verification against `~/.claude/rules/measured-claims.md`:**
  - The takeaway now explicitly qualifies the saving as a ceiling and names what stays unmeasured:
    > `With the sheet, the plot starts at most this high, before the "Chart options" button's room, which this estimate leaves out: at 375x812 the whole plot fits, its bottom at most 49px above the fold with Last 28 days (84px with 2025); at 360x640 its top is at most 28px above the fold with Last 28 days (72px with 2025); and at 320x568 it starts below the fold, where the bar alone ends at 340 to 465px. A button taller than 49px puts the 375x812 plot's bottom past the fold with Last 28 days.`
  - Arithmetic matches the table (`812 - 763 = 49px`, `812 - 728 = 84px`, `640 - 612 = 28px`, `640 - 568 = 72px`, and `320x568` starts at `769`/`645` below `568` with the bar ending at `340` to `465`).
  - Scope stays explicit (`On that sample`, single sample channel and layout, headless Chrome).
  - The `SPEC-2` PR body edit also landed cleanly: the section heading and opening paragraph now reflect the 2026-12-19 scope move to `#572` (375 by 812) and `#583` (360 by 640 and 320 by 568), and the `Verification` bullet matches the updated Steps 3 and 4.

## 2. Did a fix break something that worked?

No regressions found.

- **Static checks:**
  - `pnpm --filter @creator-analytics/site typecheck` exited `0`.
  - `npx biome check apps/site/test/screenshot/browser-walk.ts` exited `0` (4 pre-existing `useOptionalChain` warnings at lines 9612-9790, none in the changed lines `11968-12183`).
- **State and cleanup check in `apps/site/test/screenshot/browser-walk.ts`:**
  - In Step 3 (`:12095-12130`), `chartFirstProof` replaces `Emulation.setDeviceMetricsOverride({ ...narrow, mobile: true })` and leaves the viewport at `{ ...narrow, mobile: true }`; the subsequent loop immediately overwrites preferences (`noChartsCards`, then `everythingCopy` with `chartChoice: []`), and `withNoChartChoice` / `withFlags` restore preferences, flags, and viewport in `finally`.
  - In Step 4 (`:12132-12183`), `chartFirstProof` runs inside its own `withFlags(chartFirstFlags, () => withNoChartChoice(...))`, so its `finally` blocks reset flags, saved preferences, and viewport before the parity loop begins. All existing Step 3 and Step 4 assertions remain intact.
- **PR #585 body:** No claims or numbers were broken or stripped in the update.

## Confirmed Issues

None.

BEGIN FINDINGS
No findings.
END FINDINGS
