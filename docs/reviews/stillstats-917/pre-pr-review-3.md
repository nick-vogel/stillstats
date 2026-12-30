# Pre-PR review: stillstats#917 Keep Studio's hover card 10px above the dot from day to day

**Branch:** `stillstats-917-hover-card` vs `882a5e19e36885b625ef82cdec8fa31cb1fa2377` (`stillstats#917 Show a day's engaged views in the card Studio opens on its Views chart`, merge-base `882a5e19e36885b625ef82cdec8fa31cb1fa2377`, `--fresh`)
**Reviewed at:** HEAD `530f090c02ea25961d92ab5f7e74d4ea3637156a` (`stillstats#917 Keep Studio's hover card 10px above the dot from day to day`), clean tree at start (0 uncommitted files, 0 untracked files), 9 files total (3 code and test files from `530f090c`, +121 / -53; 6 prior review docs and repros from `34a67115` and `d4cf6be1`), +993 / -53
**Reviewed against:** `nick-vogel/stillstats#917`, `AGENTS.md`, `.claude/rules/*`, `~/.claude/rules/*`, `~/.claude/docs/review/rules/*`, `docs/adr/0008-studio-only-extension-on-the-official-api.md`, `docs/reviews/stillstats-917/pre-pr-review-1.md`, and `docs/reviews/stillstats-917/pre-pr-review-2.md`
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                                            | Method                                                                                                                                                                                                                                                                                         | Result                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full extension unit test suite                                   | `pnpm exec vitest run apps/extension/`                                                                                                                                                                                                                                                         | Passed (40 files, 1,334/1,334 tests, including `chart-line.test.ts` and `page-boundary.test.ts`)                                                                                                                                                                                                                    |
| Extension typecheck and MV3 builds                               | `pnpm --filter @creator-analytics/extension typecheck` and `pnpm --filter @creator-analytics/extension build`                                                                                                                                                                                  | Passed (0 type errors; Chrome MV3 and Firefox MV3 builds succeeded)                                                                                                                                                                                                                                                 |
| Lint, test-limits, private-terms, and em-dash checks             | `pnpm exec biome check apps/extension/src/surfaces/hover-card.ts apps/extension/src/surfaces/render.ts apps/extension/src/surfaces/chart-line.test.ts`, `node lint/test-limits.mjs`, `pnpm check:private --range 882a5e19e36885b625ef82cdec8fa31cb1fa2377..HEAD`, em-dash grep on `apps/` diff | Passed (0 Biome diagnostics, 0 test-limits failures, 0 private terms, 0 em-dashes in added `apps/` lines)                                                                                                                                                                                                           |
| Tautology audit (Phase 4.5) on added and modified tests          | Temp Vitest harness (`mktemp -d`, `git show 882a5e19:...` for `hover-card.ts` and `render.ts` via Vite resolve aliases) + mutation checks against `render.ts:498`                                                                                                                              | 2 new hover-position tests failed red against `$BASE` (`882a5e19`); all 3 cases of modified `is not moved past the top of the window, dot at %i` passed green at `$BASE` AND all 36 tests passed when dropping `room &&` from `render.ts:498` (Confirmed Issue #1, MEDIUM); 0 removal tests                         |
| Phase 5 verification probes                                      | Temp Vitest suite (`mktemp -d`) probing mid-hover `viewsChartLine.draw()` redraws, `x1`-only moves, `placed.top` subpixel discontinuity, `!stands` `lift` insertion, unused `host` allocation, and 9-step varying `dotTop` sequences                                                           | Confirmed Issue #2 (LOW) on mid-hover redraws; cleared 9-step varying `dotTop` sequence and `!stands` / `x1`-only candidates                                                                                                                                                                                        |
| Preserved repro for Confirmed Issue #2                           | `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/vitest.config.ts --root . docs/reviews/stillstats-917/repro/hover-card-redraw.test.ts`                                                                                                                                        | 2/2 repro cases fail red on HEAD `530f090c` (`expected 30 to be 10`), proving Finding 2                                                                                                                                                                                                                             |
| Prior review repros on HEAD `530f090c`                           | `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/vitest.config.ts --root . docs/reviews/stillstats-917/repro/hover-card.test.ts` and `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/adversarial.vitest.config.ts --root .`                                   | All prior LOW repros still fail red (3/3 in `hover-card.test.ts`, 4/4 in `adversarial-breaks.test.ts`); `530f090c` did not claim to address them                                                                                                                                                                    |
| Full `$BASE` worktree test run and live Studio Chrome hand check | Not run                                                                                                                                                                                                                                                                                        | `git worktree add` stays out of non-Claude runs (base oracle ran via `git show` into `mktemp -d`); live Chrome check in real Studio (light/dark themes, positive `+20px` `lift` CSS, window-top placement at 100% and zoomed viewports, 365-day chart) remains required before enabling `release_studio_chart_line` |

**Overall:** Commit `530f090c` solves the day-to-day hover card over-lift cleanly by measuring `placed` before removing the previous day's row, using `lift.isConnected` as the placement sentinel, and applying both negative and positive `margin-top` offsets while leaving a card clamped at the window's top unmoved. Zero CRITICAL or HIGH defects were found; one MEDIUM test-coverage gap survived verification (`is not moved past the top of the window, dot at %i` passes green at `$BASE` and fails to go red when the new `room &&` guard in `render.ts:498` is deleted), alongside two LOW findings (a mid-hover chart redraw losing Studio's measured `placed.height` and one inaccurate test comment). Fix Finding 1 (a one-line assertion tightening in `chart-line.test.ts:513`) before opening the PR; Findings 2 and 3 can be fixed now or tracked as follow-ups alongside the open LOW items from Reviews 1 and 2.

## Approach decisions

- **Chart labels (carried forward from `stillstats#866`):** A label is never parsed. The browser writes each expected time or number in the page's language (`Intl.DateTimeFormat` / `Intl.NumberFormat`), and the label must equal one of its forms, less spacing, punctuation, and leading zeros.
- **The line's place (carried forward from `stillstats#866`):** Measured from where its own host lands, never from Studio's chart container (`position: static`), and only once the key (`data-chart-line`) is up.
- **Hover-card day lookup (`stillstats#917`, carried forward from Review 1):** Nothing in Studio's hover card is read. The hovered day is mapped geometrically from `line.dot-follow-domain-line` against `.mouseCapturePane` via `pointAt` (`< 0.25`-day tolerance), using the `DayPoint[]` already computed for the chart line, and suppressed immediately whenever the period chip or x-axis date labels no longer match the active line.
- **Hover-card vertical placement (`stillstats#917`, added by `530f090c`):** Studio reuses `ytcp-hover-card-view-model` with the previous day's row still attached and clears `.aplos-hovercard-content` (detaching `lift`) each time it places the card. `keepHoverRow` therefore treats `ours?.lift.isConnected && ours.body === card?.body` as the same placement, measures `placed` _before_ removing the old row when Studio re-placed the card, and offsets `lift.style.marginTop` by `room && -Math.min(added, room)` so the card stays 10 px above the dot across row/no-row transitions while remaining unmoved when clamped at `hoverCardTop` (`10px`).
- **Top-of-window test (`stillstats#917`, added by review 3's remediation):** A card clamped at the window's top is asserted at exactly `hoverCardTop` (`toBe(10)`), never as a lower bound, as the neighbouring `gap()` tests assert exactly `10`.

## Prior-review closure

This run is `--fresh` against `882a5e19` (evaluating the follow-up commit `530f090c` rather than a remediation round). Commit `530f090c` did not touch `apps/extension/src/surfaces/chart-line.ts` or claim to close the LOW findings from `pre-pr-review-1.md` (Findings 1–3) or `pre-pr-review-2.md` (Findings 1–4): **0 fixed, 0 partially fixed, all prior LOW items remain open follow-ups** (all 3 tests in `repro/hover-card.test.ts` and all 4 tests in `repro/adversarial-breaks.test.ts` still fail red on HEAD `530f090c`).

## Confirmed Issues

### 1. `is not moved past the top of the window, dot at %i` asserts `.toBeGreaterThanOrEqual(10)`, passing at `$BASE` and leaving `renderHoverRow`'s new `room &&` guard untested — MEDIUM

- **Location:** `apps/extension/src/surfaces/chart-line.test.ts:508-515`, `apps/extension/src/surfaces/render.ts:496-498`
- **Attribution:** Introduced in `530f090c02ea25961d92ab5f7e74d4ea3637156a` (`stillstats#917 Keep Studio's hover card 10px above the dot from day to day`). `git show 882a5e19e36885b625ef82cdec8fa31cb1fa2377:apps/extension/src/surfaces/chart-line.test.ts` had `'is not lifted past the top of the window'` asserting exact `'-15px'` / `'0px'` lifts; `530f090c` replaced it with `.toBeGreaterThanOrEqual(10)` and added `room &&` in `render.ts:498`.
- **Real-world trigger:** Test coverage gap (per `tautology-audit.md` and `tests-can-go-red`, rated MEDIUM). Commit `530f090c` added the `room &&` guard in `render.ts:498` so that a card clamped at the window's top (`placed.top <= 10`, placed beside the dot) is not pushed downward by `+20px` when moving from a processed day to an unprocessed day (`added = -20`). `test.each([113, 98, 91])` loops over `share` in `[0, 1 / 6, 1]` specifically to hit that transition, yet its `.toBeGreaterThanOrEqual(10)` assertion passes even when `room &&` is removed (`top = 30 >= 10`) or when the partial lift at `dotTop = 113, share = 0` is removed (`top = 25 >= 10`).

**Evidence** — `apps/extension/src/surfaces/chart-line.test.ts:508-515` and `apps/extension/src/surfaces/render.ts:495-498`:

```ts
  test.each([113, 98, 91])('is not moved past the top of the window, dot at %i', async (at) => {
    await showPage('video-analytics-hub-7-days')
    dotTop = at
    for (const share of [0, 1 / 6, 1]) {
      await cardAt(share)
      expect(cardBody()?.getBoundingClientRect().top).toBeGreaterThanOrEqual(10)
    }
  })
```

```ts
  const added = body.getBoundingClientRect().height - placed.height
  const room = Math.max(0, placed.top - hoverCardTop)
  const lift = hostOf(document, surface, '')
  lift.style.marginTop = `${room && -Math.min(added, room)}px`
```

**Failure mode** — Proved by execution:

1. Running HEAD's `chart-line.test.ts` against `$BASE` (`882a5e19`) `hover-card.ts` + `render.ts` passes all 3 cases (`dot at 113`, `98`, `91`).
2. Deleting `room &&` from `render.ts:498` (`-Math.min(added, room)`) leaves 36/36 tests in `chart-line.test.ts` passing even though `share = 1` moves the window-top card down to `top = 30`. Even setting `lift.style.marginTop = "999px"` passes all 3 cases of this test.
3. Tightening `.toBeGreaterThanOrEqual(10)` to `.toBe(10)` passes 3/3 on HEAD (all 9 `(dotTop, share)` combinations place `cardBody().getBoundingClientRect().top` at `10`) and fails red on all three mutations: dropping `room &&` (`expected 30 to be 10`, 3/3 fail), dropping the top clamp (`expected 5 to be 10` / `expected -10 to be 10`, 3/3 fail), and zeroing the lift (`expected 25 to be 10` at `dotTop = 113`, 1/3 fail).

**Recommended fix** — Tighten the assertion to `.toBe(10)` and name the exact rule in the test title:

```diff
--- a/apps/extension/src/surfaces/chart-line.test.ts
+++ b/apps/extension/src/surfaces/chart-line.test.ts
@@ -505,12 +505,12 @@ describe('the card Studio opens on a hovered day', () => {
     }
   })
 
-  test.each([113, 98, 91])('is not moved past the top of the window, dot at %i', async (at) => {
+  test.each([113, 98, 91])('stays at the top of the window, dot at %i', async (at) => {
     await showPage('video-analytics-hub-7-days')
     dotTop = at
     for (const share of [0, 1 / 6, 1]) {
       await cardAt(share)
-      expect(cardBody()?.getBoundingClientRect().top).toBeGreaterThanOrEqual(10)
+      expect(cardBody()?.getBoundingClientRect().top).toBe(10)
     }
   })
```

**Remediation brief**

- **Design intent:** `renderHoverRow` (`render.ts:495-498`) enforces two window-top invariants: (1) lifting up when `added > 0` stops at `hoverCardTop` (`10px`), using whatever `room` exists (`dotTop = 113, share = 0` lifts `-15px` from `25` to `10`), and (2) when Studio already placed the card at `hoverCardTop` (`room === 0`), `room &&` keeps `marginTop` at `0px` even when `added < 0` (`share = 1` stays at `10`, never dropping to `30`). Asserting `.toBe(10)` across `[113, 98, 91] × [0, 1 / 6, 1]` pins both invariants.
- **Full surface:** `apps/extension/src/surfaces/chart-line.test.ts:508-515`. No production code changes needed; `render.ts:498` already implements both invariants.
- **Must preserve:** All 36 tests in `apps/extension/src/surfaces/chart-line.test.ts` stay green on current HEAD, and removing `room &&` in `render.ts:498` must turn all 3 `stays at the top of the window` cases red.
- **Do not touch:** `apps/extension/src/surfaces/render.ts:495-498` (`room && -Math.min(added, room)` is already correct for the integer `placed.top === 10` boundary).
- **Proof:** `pnpm exec vitest run apps/extension/src/surfaces/chart-line.test.ts -t "stays at the top of the window"` passes after the edit, and temporarily removing `room &&` in `apps/extension/src/surfaces/render.ts:498` fails 3/3 (`expected 30 to be 10`).

### 2. `viewsChartLine.draw()` redrawing while Studio's hover card is open loses Studio's measured `placed.height`, shifting the card 20px too high until the next hover — LOW

- **Location:** `apps/extension/src/surfaces/hover-card.ts:71-79`, `apps/extension/src/surfaces/chart-line.ts:182-195`
- **Attribution:** Introduced in `530f090c02ea25961d92ab5f7e74d4ea3637156a` in interaction with pre-existing `chart-line.ts:182-195`. At `$BASE` (`882a5e19`), `renderHoverRow` measured `body` height _after_ `remove()`, whereas `530f090c` depends on measuring `card.body.getBoundingClientRect()` _before_ `remove()` to capture the height Studio placed the card with; `viewsChartLine.draw()` calls `takeDown()` (which strips our row and lift via `up.stopHoverRow()`) immediately before starting a fresh `keepHoverRow()`.
- **Real-world trigger:** While the creator hovers a day on "7 days", "28 days", "90 days", or "365 days" after hovering a processed day (so Studio placed `.aplos-hovercard` for the 98 px body height), `viewsChartLine.draw()` redraws the line (for instance, because an element between `up.host`'s containing block and `.aplos-chart-container` shifts layout, or Studio redraws the `<svg>` y-axis scale) while `.aplos-hovercard` remains open. **LOW:** purely a transient 20 px vertical offset that self-heals on the next hovered day, never shows a wrong number, and requires a chart redraw mid-hover without Studio replacing `.aplos-hovercard-content`.

**Evidence** — `apps/extension/src/surfaces/chart-line.ts:182-195` and `apps/extension/src/surfaces/hover-card.ts:71-79`:

```ts
      takeDown()
      keyChartLine(figure, true)
      const host = renderChartLine({
        document,
        surface: 'analytics',
        holder: chart.holder,
        box,
        points,
      })
      const stopHoverRow =
        line.length === undefined
          ? undefined
          : keepHoverRow({ document, section, chart, locale, line: host, ...line })
```

```ts
    const same = ours?.lift.isConnected && ours.body === card?.body ? ours : undefined
    if (same && same.point === point) return
    const placed = same?.placed ?? card?.body.getBoundingClientRect()
    remove()
    if (!card || !placed) return
```

**Failure mode** — After hovering Day 0 -> Day 1 (`cardTop = 280`, height 98, `lift = 0px`, `gap = 10px`), a mid-hover redraw calls `takeDown()` (removing `host` and `lift`, shrinking `body` to 78 px while `.aplos-hovercard` stays at `top = 280`). The fresh `keepHoverRow()` runs `fill()` with `ours === undefined`, reads `placed = { top: 280, height: 78 }`, appends the row (98 px), computes `added = +20`, and applies `lift = -20px`, pushing the card to `top = 260` (`gap = 30px`). Similarly, on Day 6 (unprocessed) after Day 1 (`cardTop = 280`, `lift = +20px`, `gap = 10px`), `takeDown()` drops `lift` and the fresh `keepHoverRow()` computes `added = 0` (`lift = 0px`), leaving `gap = 30px`. Proved by execution in `docs/reviews/stillstats-917/repro/hover-card-redraw.test.ts` (`Finding 2a` and `Finding 2b`: `expected 30 to be 10`).

**Recommended fix** — Carry the live `placed.height` for the same `body` across `takeDown()` -> `keepHoverRow()` in `viewsChartLine.draw()`, while re-reading `body.getBoundingClientRect().top` fresh after `takeDown()` removes `lift`:

```diff
--- a/apps/extension/src/surfaces/render.ts
+++ b/apps/extension/src/surfaces/render.ts
@@ -479,7 +479,7 @@ export function renderHoverRow({
   surface: ExtensionSurface
   content: Element
   body: Element
-  placed: DOMRect
+  placed: Pick<DOMRect, 'top' | 'height'>
   figure: string | undefined
 }): { lift: HTMLElement; remove: () => void } {
   const row = element(document, 'div', { className: 'row' })
--- a/apps/extension/src/surfaces/hover-card.ts
+++ b/apps/extension/src/surfaces/hover-card.ts
@@ -34,6 +34,7 @@ export function keepHoverRow({
   points,
   length,
   locale,
+  was,
 }: {
   document: Document
   section: Element
@@ -42,15 +43,19 @@ export function keepHoverRow({
   points: readonly DayPoint[]
   length: number
   locale: string | undefined
-}): () => void {
+  was?: { body: Element; height: number } | undefined
+}): {
+  stop(): void
+  placed(): { body: Element; height: number } | undefined
+} {
   const words = hubPeriodIn(section)?.words
   const labels = labelsOf(chart)
   const numbers = new Intl.NumberFormat(locale)
+  let prior = was
   let ours:
     | (ReturnType<typeof renderHoverRow> & {
         body: Element
-        /** Where the body stood, and how high, when Studio placed the card. */
-        placed: DOMRect
+        placed: Pick<DOMRect, 'top' | 'height'>
         point: DayPoint | undefined
       })
     | undefined
@@ -70,7 +75,14 @@ export function keepHoverRow({
     // Studio takes the lift out with the card's content each time it places the card.
     const same = ours?.lift.isConnected && ours.body === card?.body ? ours : undefined
     if (same && same.point === point) return
-    const placed = same?.placed ?? card?.body.getBoundingClientRect()
+    const rect = !same ? card?.body.getBoundingClientRect() : undefined
+    const placed =
+      same?.placed ??
+      (rect && {
+        top: rect.top,
+        height: prior?.body === card?.body ? prior.height : rect.height,
+      })
+    prior = undefined
     remove()
     if (!card || !placed) return
     const { content, body } = card
@@ -83,8 +95,12 @@ export function keepHoverRow({
   const around = chart.holder.parentElement
   if (around) observer.observe(around, { childList: true, subtree: true, attributeFilter: ['x1'] })
   fill()
-  return () => {
-    observer.disconnect()
-    remove()
+  return {
+    stop() {
+      observer.disconnect()
+      remove()
+    },
+    placed: () =>
+      ours?.lift.isConnected ? { body: ours.body, height: ours.placed.height } : undefined,
   }
 }
--- a/apps/extension/src/surfaces/chart-line.ts
+++ b/apps/extension/src/surfaces/chart-line.ts
@@ -60,7 +60,7 @@ export function viewsChartLine({ ask, locale }: Pick<SurfaceOptions, 'ask' | 'lo
         section: Element
         words: string
         drawnFor: string
-        stopHoverRow: (() => void) | undefined
+        hoverRow: ReturnType<typeof keepHoverRow> | undefined
       }
     | undefined
   let resized: ResizeObserver | undefined
@@ -68,7 +68,7 @@ export function viewsChartLine({ ask, locale }: Pick<SurfaceOptions, 'ask' | 'lo
   function takeDown(): void {
     if (!up) return
     up.host.remove()
-    up.stopHoverRow?.()
+    up.hoverRow?.stop()
     keyChartLine(up.figure, false)
     resized?.disconnect()
     up = undefined
@@ -179,6 +179,7 @@ export function viewsChartLine({ ask, locale }: Pick<SurfaceOptions, 'ask' | 'lo
         return JSON.stringify([points, words, ...place.map(Math.round)])
       }
       if (up?.host.isConnected && up.figure === figure && up.drawnFor === drawnFrom(up.host)) return
+      const was = up?.hoverRow?.placed()
       takeDown()
       keyChartLine(figure, true)
       const host = renderChartLine({
@@ -188,11 +189,11 @@ export function viewsChartLine({ ask, locale }: Pick<SurfaceOptions, 'ask' | 'lo
         box,
         points,
       })
-      const stopHoverRow =
+      const hoverRow =
         line.length === undefined
           ? undefined
-          : keepHoverRow({ document, section, chart, locale, line: host, ...line })
-      up = { host, figure, section, words, drawnFor: drawnFrom(host), stopHoverRow }
+          : keepHoverRow({ document, section, chart, locale, line: host, was, ...line })
+      up = { host, figure, section, words, drawnFor: drawnFrom(host), hoverRow }
       if (typeof ResizeObserver !== 'undefined') {
         // Studio may move its chart with no change to the page's elements, as a window resize does.
         resized = new ResizeObserver(() => passAgain())
```

**Remediation brief**

- **Design intent:** `keepHoverRow` remembers the height Studio placed `card.body` with (`ours.placed.height`) for as long as `ours.lift.isConnected` holds. When `viewsChartLine.draw()` tears down and recreates the chart line mid-hover, `takeDown()` removes both `host` and `lift` before the new `keepHoverRow` measures `card.body`. Passing `{ body, height }` from the previous `keepHoverRow` (only when `ours.lift.isConnected` before `takeDown()`, and consumed once on the initial `fill()` so it never outlives the redraw) preserves Studio's measured height while reading `rect.top` live after `takeDown()` removes the old `lift`.
- **Full surface:** `apps/extension/src/surfaces/render.ts:482` (`renderHoverRow` `placed` type), `apps/extension/src/surfaces/hover-card.ts:29-90` (`keepHoverRow` parameter, `prior` one-shot handoff, and `{ stop, placed }` return), and `apps/extension/src/surfaces/chart-line.ts:63, 71, 182-195` (sole caller of `keepHoverRow`).
- **Must preserve:** Genuine takedowns (period switch, flag off, tab leave, invalid chart) must still call `hoverRow.stop()` and leave zero `[data-stillstats-surface="analytics"]` elements in `.aplos-hovercard` (`apps/extension/src/surfaces/chart-line.test.ts`: `'is left with nothing of ours by ...'`). Initial hover cards open before `days` resolves (`'that was open before the line came gets its row with the line'`) have `was === undefined` and must still measure `rect.height` fresh. If Studio already replaced `.aplos-hovercard-content` before `draw()`, `ours.lift.isConnected` is `false`, so `placed()` returns `undefined` and the new `keepHoverRow` measures fresh.
- **Do not touch:** `apps/extension/src/surfaces/render.ts:495-499` lift calculation and `apps/extension/src/surfaces/hover-card.ts:71-73` `same` sentinel logic (verified in Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/vitest.config.ts --root . docs/reviews/stillstats-917/repro/hover-card-redraw.test.ts` (2/2 fail red on HEAD `530f090c`, must pass after fix alongside `pnpm exec vitest run apps/extension/src/surfaces/chart-line.test.ts`).

### 3. Comment hygiene — LOW (aggregated)

- `apps/extension/src/surfaces/chart-line.test.ts:476` — `// The first two follow a day with no row, the rest a day with one, which Studio measures.` → `// Covers hovering after no row (6, 0, 5, 3) and after a row Studio measured (1, 1, 2, 6).`

## Needs Further Investigation

### A. Live Studio Chrome check: positive `margin-top` (`+20px`) inside `.aplos-hovercard-content` and `placed.top` at the window's top (`render.ts:495-499`)

- Commit `530f090c` introduces positive `lift.style.marginTop` (e.g. `20px`) when moving from a processed day to an unprocessed day, and gates both directions on `room = Math.max(0, placed.top - hoverCardTop)` (`hoverCardTop = 10`).
- Two things cannot be observed in jsdom (no stylesheets, no real layout):
  1. **Card container styling under positive `margin-top`:** Verify in Chrome (light and dark themes) on a processed-to-unprocessed hover transition that `.aplos-hovercard` / `.aplos-hovercard-content` does not paint a 20 px empty band inside its background or drop shadow above `ytcp-hover-card-view-model`.
  2. **Step discontinuity at `placed.top === 10`:** `room && -Math.min(added, room)` returns `0px` at `placed.top === 10` and jumps discontinuously to `+20px` at `placed.top === 10.5` when `added === -20` (confirmed in jsdom probe: `{ at10: '0px', at10_5: '20px' }`). Because `placed` is measured on `ytcp-hover-card-view-model` (`body`), verify in Chrome at 100% and 125% browser zoom when Studio clamps the card beside a high dot that `body.getBoundingClientRect().top` actually lands at `<= 10` (no outer `.aplos-hovercard` top padding/border or subpixel fractional `10.x` triggering a 20 px downward jump on an unprocessed day).
- Review 1's live Studio Chrome checks (365-day guide-line pixel snapping vs `pointAt`'s `< 0.25`-day tolerance, and light/dark theme visual check) also remain open until verified on real Studio before enabling `release_studio_chart_line`.

## Reviewed and Dismissed

- **Prepending `lift` into `.aplos-hovercard-content` when `point === undefined` (unprocessed day, between days, or `!stands` before `sweep()`) (`apps/extension/src/surfaces/hover-card.ts:75-79`)** — Required both to shift the card back down when Studio placed it with the prior day's row still inside `body` (`added < 0`) and as the DOM sentinel (`ours.lift.isConnected`) detecting whether Studio cleared `.aplos-hovercard-content`; when `added === 0` it is an invisible 0 px shadow host, and `takeDown()` removes it completely on period switch, flag off, or tab leave (verified by `apps/extension/src/surfaces/chart-line.test.ts:603-606`).
- **Reusing `same.placed` when Studio updates `x1` without clearing `.aplos-hovercard-content` (`apps/extension/src/surfaces/hover-card.ts:71-73`)** — Necessary because while `lift` remains connected, `body.getBoundingClientRect()` already includes the extension's `margin-top` and row height; Studio clears `.aplos-hovercard-content` each time it re-places the card (observed in Chrome on 2026-12-29), so reusing `same.placed` keeps the unlifted placement accurate unless Studio moves `.aplos-hovercard` vertically without replacing its content.
- **Formatting of `-0` and `placed.top <= 10` in `${room && -Math.min(added, room)}px` (`apps/extension/src/surfaces/render.ts:496-498`)** — `Math.max(0, placed.top - hoverCardTop)` clamps `placed.top <= 10` to `0` (`'0px'`), and when `room > 0 && added === 0`, JS template interpolation formats `-0` as `'0px'`.
- **Day-to-day varying `dotTop` across boundary transitions (`apps/extension/src/surfaces/hover-card.ts:65-79`, `apps/extension/src/surfaces/render.ts:495-499`)** — Verified across a 9-step probe (`dotTop` 388, 200, 120, 113, 450, 100, 388 across processed and unprocessed days): every unclamped transition kept `gap === 10px` (including `dotTop = 120`, where `room = 2` and `added = -20` applied `+20px`), and every clamped transition stayed at `top = 10px`.
- **Page-boundary privacy and API constraints (`apps/extension/test/page-boundary.test.ts`, ADR 0008)** — `530f090c` adds only `getBoundingClientRect()` layout reads, zero text/attribute/style reads, and zero API requests; all 3 `page-boundary.test.ts` checks pass.

## Minor / nits

- `apps/extension/src/surfaces/render.ts:485-494`: `row` and `host` (including `attachShadow({ mode: 'open' })` and a `<style>` element with `hoverRowStyle`) are allocated even when `figure === undefined`, left detached, and discarded in `remove()`; moving `host` creation inside `if (figure !== undefined)` avoids 2 `attachShadow` calls per hover over an unprocessed day.
- `apps/extension/src/surfaces/hover-card.ts:78-79`: `renderHoverRow`'s DOM edits still trigger one redundant `MutationObserver` callback per hover before the `same && same.point === point` early return (carried over from Review 1).

## Test quality

Tests added/modified in `882a5e19..HEAD`: 7 test blocks (10 cases) in `apps/extension/src/surfaces/chart-line.test.ts` (2 new tests, 1 rewritten `test.each` with 3 cases, 4 modified existing tests) · removal tests: 0 · tautology shapes found: 1 weakened assertion (`is not moved past the top of the window, dot at %i`, Confirmed Issue #1, MEDIUM) · green against `$BASE` (`882a5e19`):

- **Failed red against `$BASE` (2/2 new hover-positioning tests):** `'stays as far above the dot as Studio puts it, whichever day came before'` and `'stays where it is when Studio changes something in it on the same day'` both fail red against `882a5e19`'s `hover-card.ts` + `render.ts` (`expected 30 to be 10`).
- **Passed green against `$BASE` (3/3 rewritten top-of-window cases — Confirmed Issue #1):** `test.each([113, 98, 91])('is not moved past the top of the window, dot at %i', ...)` passes all 3 cases unchanged against `$BASE` and passes 36/36 when `room &&` is removed from `render.ts:498`; strengthen `.toBeGreaterThanOrEqual(10)` to `.toBe(10)`.
- **Modified existing tests (4 blocks):** 3 dropped the old `'-20px'` string check from `inCard()` (superseded by the new `gap() === 10` tests), and `'is left with nothing of ours by ...'` strengthened takedown assertions to verify zero `[data-stillstats-surface="analytics"]` hosts (both row and `lift`) remain in `.aplos-hovercard`.
- `// Limits:` and `// Hand check (stillstats#917)` header in `apps/extension/src/surfaces/chart-line.test.ts:1-13` satisfies `.claude/rules/youtube-test-limits.md`. Full Vitest run on a `$BASE` worktree was not run (`git worktree add` stays out of non-Claude runs); base oracle ran via `git show 882a5e19:...` into `mktemp -d`.

## Before opening the PR

- **CI readiness:** `pnpm exec vitest run apps/extension/` (40 files, 1,334/1,334 tests), `pnpm --filter @creator-analytics/extension typecheck`, `pnpm --filter @creator-analytics/extension build` (Chrome and Firefox MV3), `pnpm exec biome check` on all 3 touched code/test files, `node lint/test-limits.mjs`, and `pnpm check:private --range 882a5e19e36885b625ef82cdec8fa31cb1fa2377..HEAD` all pass on HEAD `530f090c`.
- **Commit hygiene:** Clean working tree at start; commit `docs/reviews/stillstats-917/pre-pr-review-3.md` and `docs/reviews/stillstats-917/repro/hover-card-redraw.test.ts` separately with `stillstats#917 pre-PR review 3` (after fixing Finding 1, or before remediation).
- **Likely reviewer asks:** Tightening `is not moved past the top of the window, dot at %i` to `.toBe(10)` (Finding 1) so the new `room &&` guard is covered, and confirming the live Studio Chrome hand check (including positive `margin-top` CSS and window-top placement at 100% and zoomed viewports) before turning `release_studio_chart_line` on.

## Verdict

**Not ready to open PR** — **0 CRITICAL, 0 HIGH, 1 MEDIUM, 2 LOW** confirmed findings. Gate before opening the PR: fix **Finding 1 (MEDIUM)** (`apps/extension/src/surfaces/chart-line.test.ts:508-515`) so `renderHoverRow`'s new `room &&` guard has real red-to-green test coverage. **Finding 2 (LOW)** and **Finding 3 (LOW, Comment hygiene)** can be fixed in the same pass or tracked as follow-ups alongside the open LOW items from Reviews 1 and 2, and the live Studio Chrome hand check remains required before enabling `release_studio_chart_line`.

## Remediation — 2026-12-29

| Finding    | Commit                                                            | Proof                                                                                                                                                                                                                            | Comments added | Verify verdict                 |
| ---------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------ |
| 1 (MEDIUM) | `a982e704` the top-of-window test passed with the card moved down | red→green: `pnpm exec vitest run apps/extension/src/surfaces/chart-line.test.ts -t "stays at the top of the window"` fails 3/3 with `room &&` removed from `render.ts:498` (`expected 30 to be 10`), passes 3/3 with it in place | 0              | proved by execution            |
| 2 (LOW)    | — deferred                                                        | —                                                                                                                                                                                                                                | —              | below MEDIUM, out of this pass |
| 3 (LOW)    | — deferred                                                        | —                                                                                                                                                                                                                                | —              | below MEDIUM, out of this pass |

Two more mutations of `render.ts:498` with `room &&` kept, each run once: the clamp to `room` dropped (`room && -added`) fails 1/3 (dot at 113, `expected 5 to be 10`), and a lift of `0px` fails 1/3 (dot at 113, `expected 25 to be 10`).
