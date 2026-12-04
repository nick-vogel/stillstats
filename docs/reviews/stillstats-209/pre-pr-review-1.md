# Pre-PR review: stillstats#209 Fix lazy chunk timing in focus, chart mount, and browser walk

**Branch:** `stillstats-209-lazy-chunk-walk` vs `origin/main` (merge-base `537c7dfc`, "Merge pull request #214 from nick-vogel/release-2026.12.4")
**Reviewed at:** HEAD `bf23b0fe` (stillstats#209 Settle the review: drop a test that passed before the fix, and reset the launch chart's chunk gate per test) + 0 files with uncommitted changes, 0 untracked files, 6 files total, +306 / −26
**Reviewed against:** issue not read: no network; judged against commits `b0eeb303`, `c776403d`, `e92a3189`, and `bf23b0fe`, `AGENTS.md`, `CLAUDE.md`, `.claude/rules/` (`public-repository.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), `~/.claude/rules/`, `apps/site/test/screenshot/browser-walk.ts`, `apps/web/src/App.tsx`, `apps/web/src/CustomRangeCalendar.tsx`, `apps/web/src/controls-bar.ts`, `apps/web/src/components/ui/popover.tsx`, `apps/web/src/app.css`, and `@base-ui/react`'s `FloatingFocusManager` and `enqueueFocus`. Fresh whole-branch review (`--fresh`, first review doc in `docs/reviews/stillstats-209/`).
**Date:** 2026-12-04
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                       | Method                                                                                                                                                                                                    | Result                                                                                                                                                                                                                                                                                      |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Biome lint on branch files                  | `./node_modules/.bin/biome check` on all 6 changed files (and on `docs/reviews/stillstats-209/repro/`)                                                                                                    | 0 errors, 0 warnings                                                                                                                                                                                                                                                                        |
| Typecheck across workspace                  | `pnpm typecheck` (`pnpm -r typecheck`, 19 workspace packages)                                                                                                                                             | passed cleanly across all packages                                                                                                                                                                                                                                                          |
| Web production build                        | `pnpm --filter @creator-analytics/web build` (`vite build`)                                                                                                                                               | passed cleanly in 648ms (all lazy chunks emitted, including `CustomRangeCalendar`, `LaunchChart`, `MetricCharts`, `Upgrade`)                                                                                                                                                                |
| Targeted unit suites                        | Vitest with a temporary no-DB config (omitting Postgres `globalSetup`) on `screen-ready.test.ts`, `custom-range-focus.test.ts`, `lazy-chart-remount.test.ts`, `components.test.ts`, `chunk-error.test.ts` | 5 files passed, 180 tests passed                                                                                                                                                                                                                                                            |
| Full `apps/web` + `apps/site` non-DB suites | Vitest with temporary no-DB config across `apps/web/` and `apps/site/`                                                                                                                                    | 87 files / 3,113 tests passed; 3 files failed only because of sandbox limits (`apps/site/test/site.test.ts` and `apps/web/test/web.test.ts` require Postgres `workerDatabaseUrls` / dev server, and `apps/web/src/api.test.ts` failed 1 test because sandbox blocks localhost HTTP sockets) |
| Full `pnpm test` (with Postgres)            | live worktree                                                                                                                                                                                             | not run: sandbox blocks `/Users/someone/.docker/config.json` (`EPERM`) and cannot start Testcontainers Postgres                                                                                                                                                                             |
| Browser walk (`pnpm test:browser`)          | live worktree                                                                                                                                                                                             | not run: requires Chrome + local HTTP stub server outside sandbox                                                                                                                                                                                                                           |
| `pnpm check:private --range 537c7dfc..HEAD` | live worktree + manual scan of diff and commit metadata against `.claude/rules/public-repository.md`                                                                                                      | CLI not run (sandbox `EPERM` on `~/.config/stillstats/private-terms.txt`); manual scan found 0 private terms, 0 home paths, 0 disallowed assets, and all 4 commits carry GitHub noreply author/committer                                                                                    |
| GitHub issue `nick-vogel/stillstats#209`    | `gh issue view 209 --repo nick-vogel/stillstats`                                                                                                                                                          | not run: sandbox blocks `~/.config/gh/config.yml` (`EPERM`) and has no network                                                                                                                                                                                                              |
| `screenLanded` stringification & CSS check  | `node -e` `String(screenLanded)`, `happy-dom` `checkVisibility()`, and `apps/web/src/app.css:1194-1200`                                                                                                   | Node TS stripping emits valid browser JS for `browser-walk.ts:368,2851`; `checkVisibility()` returns `false` inside `display: none !important` and `true` for `.visually-hidden`                                                                                                            |
| Whole-surface lazy & Popover audit          | `git grep` for `lazy(`, `let Loaded`, `PopoverContent`, `DialogContent`, `screenLanded`, `ChunkErrorBoundary` across `apps/` and `packages/`                                                              | confirmed only `ChannelSummaryFigures.tsx` uses the `Loaded*` swap pattern (both charts updated) and only `ControlsBar.tsx` renders a lazy child inside a Popover/Dialog                                                                                                                    |
| Base-checkout tautology audit (Phase 4.5)   | Vite `transform` pre-plugin loading `git show 537c7dfc:<path>` for the 3 modified production files in memory without `git worktree add`, running the 3 new/modified test files against `$BASE`            | all 3 new tests failed with real assertion failures against `$BASE` (0 tautologies, 0 removal tests); all 7 pre-existing `screen-ready.test.ts` tests stayed green                                                                                                                          |
| Finding 1 repro & recommended-fix check     | `docs/reviews/stillstats-209/repro/finding-1-focus-raf-race.test.ts` run against HEAD and against the recommended diff in a temporary override                                                            | RED on HEAD (`expected null to be 'focused'`), GREEN with the recommended fix alongside `custom-range-focus.test.ts` (2/2) and `app.test.ts -t "custom range"` (17/17)                                                                                                                      |

**Overall:** Two of the branch's three fixes hold up cleanly: `useChartOfMount` in `ChannelSummaryFigures.tsx` eliminates the mid-mount element-type swap for both `LaunchChart` and `MetricCharts` while preserving synchronous SSR/remount rendering, and `screenLanded` in `screen-ready.ts` accurately ignores React's `display: none !important` Suspense-hidden headings without breaking `.visually-hidden` headings. However, the third fix (`FocusDayOnShow` in `ControlsBar.tsx`) has a confirmed timing hole proved by execution: when the lazy `CustomRangeCalendar` chunk resolves in the ~1–16ms window after Base UI's `initialFocus` microtask has already chosen the empty popup container and before `enqueueFocus`'s `requestAnimationFrame` fires, `FocusDayOnShow` mounts while focus is still on the opener `<select>`, bails out permanently, and leaves focus stuck on `<div role="dialog">` once the frame runs. Fix Finding 1 (and cover the fast-chunk window in `custom-range-focus.test.ts`) before opening the PR, and run `pnpm test:browser` and `pnpm check:private` locally.

## Approach decisions

- `FocusDayOnShow` in `apps/web/src/ControlsBar.tsx` handles both lazy-chunk arrival timings relative to Base UI `FloatingFocusManager`: if focus is already inside the popup container when the Calendar mounts, move focus from the popup itself (`active === shown`) onto `focusTargetDayIn(shown)`; if focus has not entered the popup yet, attach a single-shot `focusin` listener (`{ once: true }`) on the popup (cleaned up on unmount) that moves focus onto `focusTargetDayIn(shown)` only when `event.target === shown`, so a normal `initialFocus` landing on a day button or a user focusing another control disarms it without stealing focus.

## Confirmed Issues

### 1. FocusDayOnShow misses the microtask-to-animation-frame window and leaves focus on the Popover container — MEDIUM

- **Location:** `apps/web/src/ControlsBar.tsx:73-81`
- **Attribution:** introduced (half-fix). `git show 537c7dfc:apps/web/src/ControlsBar.tsx` has no `FocusDayOnShow` (the underlying lazy-chunk focus loss came from `stillstats#146`, merge commit `0f0038ba` "Merge pull request #147 from nick-vogel/stillstats-146-faster-first-data"). Commit `b0eeb303` ("stillstats#209 Move focus onto a Calendar day when its chunk lands after the Popover opens") introduced `FocusDayOnShow` (`git log --oneline --reverse -S'FocusDayOnShow' 537c7dfc..HEAD` -> `b0eeb303`), which fixes chunks arriving after `requestAnimationFrame` (>16ms) but misses chunks arriving between Base UI's `initialFocus` microtask and `enqueueFocus`'s `requestAnimationFrame`.
- **Real-world trigger:** A creator opens "Custom range" from the Date range `<select>` or compact range button for the first time in a tab when `CustomRangeCalendar` (~72 KB, ~21 KB gzipped) loads in 1–16 ms (typical from the browser HTTP cache, a fast CDN connection, or the localhost stub server during `pnpm test:browser`'s `state: custom range Popover` step at `apps/site/test/screenshot/browser-walk.ts:2995-3007`). Focus lands on `<div role="dialog">` instead of the Calendar's focused day, so arrow keys do nothing until the creator clicks or tabs into the grid — the exact symptom `b0eeb303` set out to fix. Rated MEDIUM rather than HIGH because no wrong numbers, data loss, or auth/tenancy breach occur.

**Evidence**

```tsx
// apps/web/src/ControlsBar.tsx:73-81
function FocusDayOnShow({ popup }: { popup: RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    const shown = popup.current
    const active = document.activeElement
    if (!shown || !active || !shown.contains(active) || active.closest('[role="grid"]')) return
    focusTargetDayIn(shown)?.focus()
  }, [popup])
  return null
}
```

In `@base-ui/react/floating-ui-react/components/FloatingFocusManager.mjs:357-420`, Base UI resolves `initialFocus` inside a `queueMicrotask` scheduled from `useIsoLayoutEffect`, and then calls `enqueueFocus(elToFocus, ...)` (`@base-ui/react/floating-ui-react/utils/enqueueFocus.mjs:22`), which defers `elToFocus.focus()` to `requestAnimationFrame`:

```js
// FloatingFocusManager.mjs:367-403 (abridged)
queueMicrotask(() => {
  // initialFocus() runs here: CustomRangeCalendar is still suspended,
  // so focusTargetDayIn(popup.current) is null -> elToFocus = floatingFocusElement (popup)
  void enqueueFocus(elToFocus, { sync: openedByVirtualPress, ... });
});
```

**Failure mode** —

1. Creator picks `"custom"` in the Date range `<select>` (which holds `document.activeElement`).
2. `PopoverContent` mounts with `<CustomRangeCalendar>` suspended behind `<Suspense fallback={null}>`.
3. `FloatingFocusManager`'s layout-effect microtask runs `initialFocus()`, sees no `[role="grid"]`, selects `elToFocus = popup`, and schedules `requestAnimationFrame(() => popup.focus())`. `document.activeElement` is still `<select>`.
4. The `CustomRangeCalendar` chunk finishes loading 1–15 ms later, before the animation frame fires. `<CustomRangeCalendar>` and `<FocusDayOnShow>` mount.
5. `FocusDayOnShow`'s `useEffect` sees `shown.contains(document.activeElement) === false` (focus is still on `<select>`) and returns early; because its dependency array is `[popup]`, it never runs again.
6. The animation frame fires and executes `popup.focus()`. `document.activeElement` ends up on `<div role="dialog">` (`data-day: null`) instead of the focused day button.

Executed proof against HEAD (`./node_modules/.bin/vitest run --config docs/reviews/stillstats-209/repro/finding-1-focus-raf-race.vitest.config.ts`):

```text
FAIL docs/reviews/stillstats-209/repro/finding-1-focus-raf-race.test.ts
AssertionError: expected null to be 'focused' // Object.is equality
  - Expected: "focused"
  + Received: null
```

`apps/web/src/custom-range-focus.test.ts:89` missed this window because `await settle()` sleeps 5 x 20 ms (100 ms) before calling `chunkGate.release()`, guaranteeing the animation frame always fired before the chunk landed.

**Recommended fix**

```diff
--- a/apps/web/src/ControlsBar.tsx
+++ b/apps/web/src/ControlsBar.tsx
@@ -72,9 +72,17 @@
  */
 function FocusDayOnShow({ popup }: { popup: RefObject<HTMLDivElement | null> }) {
   useEffect(() => {
     const shown = popup.current
+    if (!shown) return
     const active = document.activeElement
-    if (!shown || !active || !shown.contains(active) || active.closest('[role="grid"]')) return
-    focusTargetDayIn(shown)?.focus()
+    if (shown.contains(active)) {
+      if (active === shown) focusTargetDayIn(shown)?.focus()
+      return
+    }
+    const onFocusIn = (event: FocusEvent) => {
+      if (event.target === shown) focusTargetDayIn(shown)?.focus()
+    }
+    shown.addEventListener('focusin', onFocusIn, { once: true })
+    return () => shown.removeEventListener('focusin', onFocusIn)
   }, [popup])
   return null
 }
```

Also update `FocusDayOnShow`'s JSDoc (`apps/web/src/ControlsBar.tsx:67-72`) to describe both timings (focus already on the popup container, or arriving on the popup container on the pending focus frame), and add a test case to `apps/web/src/custom-range-focus.test.ts` covering the microtask-to-rAF window and confirming focus outside the Popover or on another control inside the Popover is not stolen.

**Remediation brief**

- **Design intent:** `ControlsBar` renders `CustomRangeCalendar` lazily inside a `PopoverContent` (`<Suspense fallback={null}>`) with `initialFocus={() => focusTargetDayIn(popup.current) ?? true}`. While the chunk is suspended, the popup container has no tabbable descendants, so Base UI's `FloatingFocusManager` evaluates `initialFocus` in a layout-effect microtask, selects the popup `<div>` itself (`shown`), and schedules `shown.focus()` on `requestAnimationFrame` (or synchronously on a screen-reader virtual click). `FocusDayOnShow` sits beside `CustomRangeCalendar` in the same `Suspense` boundary so it mounts the instant the Calendar is in the DOM; it must redirect focus from `shown` onto `focusTargetDayIn(shown)` whether `shown.focus()` ran before mount (slow chunk) or runs on the next frame after mount (fast chunk), while never stealing focus that stayed outside the popup or landed on any descendant control inside the popup (such as a day button, Month/Year dropdown, or Apply button). If `focusTargetDayIn(shown)` returns `null` (e.g., no enabled day has `tabindex="0"`), `?.focus()` is a safe no-op and focus stays on `shown`, where `Escape` still closes the Popover and returns focus to `opener`. If the Popover closes before `focusin` fires, the effect cleanup removes the listener.
- **Full surface:** `apps/web/src/ControlsBar.tsx:67-81` (JSDoc + `FocusDayOnShow`) and `apps/web/src/custom-range-focus.test.ts` (add the fast-chunk rAF-window test and non-steal guard check). Verified via `git grep -n "PopoverContent\|DialogContent" -- apps/web/src/` that no other Popover or Dialog wraps a `lazy()` component; all three callers of `ControlsBar` (`App.tsx:1670`, `Audience.tsx:270`, `VideoDetail.tsx:722`) inherit the fix automatically.
- **Must preserve:**
  - Slow-chunk focus transfer when `CustomRangeCalendar` resolves after `rAF` (`apps/web/src/custom-range-focus.test.ts`).
  - Synchronous/warm-chunk open focus on the Calendar day, ArrowRight/Enter/Space picking, Escape returning focus to `<select>` / compact button, and Apply closing the Popover (`apps/web/src/app.test.ts`, `describe('the custom range Popover')`, lines 6166–6350, 17 tests matching `-t "custom range"`).
  - Non-stealing when focus is already on a Calendar day or another control inside the Popover (changing `shown.contains(active) && !active.closest('[role="grid"]')` to `active === shown` intentionally tightens this: previously, any non-grid descendant inside `shown` could have been stolen from, whereas Base UI's suspended fallback only ever focuses `shown` itself because `<Suspense fallback={null}>` renders no children).
  - Chrome native `<select>` synthetic click suppression (`ControlsBar.tsx:156-166`) and `finalFocus={opener}`.
- **Do not touch:** `apps/web/src/ControlsBar.tsx:196` (`initialFocus={() => focusTargetDayIn(popup.current) ?? true}` — still handles the warm-chunk path cleanly, Reviewed and Dismissed bullet 1); `apps/web/src/ChannelSummaryFigures.tsx` and `apps/site/test/screenshot/screen-ready.ts` (Reviewed and Dismissed bullets 2–4).
- **Proof:**
  - Red now (and must pass after the fix): `./node_modules/.bin/vitest run --config docs/reviews/stillstats-209/repro/finding-1-focus-raf-race.vitest.config.ts`
  - Existing tests that must stay green: `pnpm vitest run apps/web/src/custom-range-focus.test.ts` and `pnpm vitest run apps/web/src/app.test.ts -t "custom range"` (in a local environment with Postgres/Docker running, or via a no-DB Vitest config).

## Needs Further Investigation

None. Every candidate was settled by reading the real code path and executing repros/tests.

## Reviewed and Dismissed

- **`ControlsBar.tsx:196` (`initialFocus` returning `true` when `focusTargetDayIn` is `null`)** — intentional: returning `true` tells Base UI to fall back to the popup element itself while the Calendar is suspended, which keeps keyboard focus inside the dialog so `Escape` closes it and gives `FocusDayOnShow` a clean signal (`active === shown`) once the Calendar lands.
- **`ChannelSummaryFigures.tsx:66-72` (`useState(() => loaded ?? lazyChart)` storing a function component)** — cleared: React invokes the initializer arrow `() => loaded ?? lazyChart` once on mount and stores its return value (`LoadedLaunchChart` or `LazyLaunchChart`) directly without calling the returned function component as an updater; verified via `components.test.ts` (`preloadLaunchChart()` + `renderToStaticMarkup`) and `lazy-chart-remount.test.ts`.
- **`ChannelSummaryFigures.tsx:285-299` (preloaded `LaunchChart` now wrapped in `<ChunkErrorBoundary><Suspense>`)** — cleared: `renderToStaticMarkup` strips `Suspense` markers when children do not suspend (`components.test.ts` passed), and catching render errors in `ChunkErrorBoundary` now matches `SummaryFiguresView`.
- **`ChannelSummaryFigures.tsx:145` (`SummaryFiguresView` / `MetricCharts` lacks a dedicated remount test beside `lazy-chart-remount.test.ts`)** — cleared: both `SummaryFiguresView` and `AfterPublishPlace` delegate to the same 4-line `useChartOfMount` helper (`ChannelSummaryFigures.tsx:66-72`), and no other `let Loaded*` swap exists anywhere in the repository.
- **`apps/site/test/screenshot/screen-ready.ts:16` (`h1.checkVisibility()` on `.visually-hidden` headings and Node TS stripping)** — cleared: `.visually-hidden` (`apps/web/src/app.css:1194-1200`) sets `position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%)` (no `display: none` or `content-visibility: hidden`), verified `checkVisibility() === true` for `.visually-hidden` and `false` under `display: none !important`, and verified `String(screenLanded)` under Node emits valid browser JS for `browser-walk.ts:368,2851`.
- **Root `AGENTS.md` alongside `CLAUDE.md`** — cleared: `CLAUDE.md` is a single-line `@AGENTS.md` include (`ff7578b1`), so Claude Code loads `AGENTS.md` rather than shadowing it.

## Minor / nits

- `apps/web/src/custom-range-focus.test.ts:101` and `apps/web/src/lazy-chart-remount.test.ts:138` call `root.unmount()` after the final `expect(...)` without a `try { ... } finally { act(() => root.unmount()) }` wrapper (compare `apps/web/src/lazy-charts.test.ts:152-154`); on a test failure the React root stays mounted until process exit, though `afterEach` clears `document.body.innerHTML`.

## Test quality

tests added: 3 (`screen-ready.test.ts` +1, `custom-range-focus.test.ts` +1, `lazy-chart-remount.test.ts` +1) · green against `$BASE` (assert nothing new): 0 · tautology shapes found: 0 · removal tests found: 0.

All 3 added tests were executed against `$BASE` (`537c7dfc`) using an in-memory Vite `transform` override of the 3 modified production files (`screen-ready.ts`, `ControlsBar.tsx`, `ChannelSummaryFigures.tsx`) without modifying the worktree:

- `apps/site/test/screenshot/screen-ready.test.ts:57` — failed at `$BASE` (`expected true to be false`), passes at HEAD.
- `apps/web/src/lazy-chart-remount.test.ts:116` — failed at `$BASE` (`expect(marked).toBe(shown)` failed because the chart remounted a new DOM node), passes at HEAD.
- `apps/web/src/custom-range-focus.test.ts:74` — failed at `$BASE` (`expected null to be 'focused'`), passes at HEAD. Note: it covers only the slow-chunk path (>100 ms, after `rAF`); Finding 1's remediation adds the fast-chunk microtask-to-rAF case.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm --filter @creator-analytics/web build`, and `biome check` on all 6 branch files pass; targeted non-DB Vitest suites (180/180) and all 87 non-DB `apps/web` + `apps/site` test files (3,113/3,113) pass. Run full `pnpm test`, `pnpm test:browser`, and `pnpm check:private --range origin/main..HEAD` locally outside the sandbox before pushing.
- **Commit hygiene:** Working tree had 0 uncommitted changes before this review; only `docs/reviews/stillstats-209/` was written by this review. Commit the review doc and its `repro/` files (or remediate Finding 1 first via `/pr-review-remediate`).
- **Likely reviewer asks:** Proof from a local `pnpm test:browser` run that the custom range Popover, launch chart, and Upgrade navigation steps all pass end-to-end in Chrome after fixing Finding 1.

## Verdict

**Not ready to open a PR.** Gate before opening:

1. Remediate **Finding 1 (MEDIUM)** in `apps/web/src/ControlsBar.tsx` (`FocusDayOnShow` microtask-to-rAF timing hole) and add the corresponding fast-chunk + non-steal regression test in `apps/web/src/custom-range-focus.test.ts`, verifying `docs/reviews/stillstats-209/repro/finding-1-focus-raf-race.test.ts` turns red-to-green.
2. Run `pnpm test:browser`, `pnpm test`, and `pnpm check:private --range origin/main..HEAD` locally (not runnable inside the sandbox).

## Remediation, 2026-12-04

| Finding    | Commit                                                                                                                  | Proof                                                                                                                                                                                                                                                                                                    | Comments added                                                                                  | Verify verdict      |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `54f53be1` stillstats#209 pre-PR review 1 finding 1: Catch the Popover focus frame that lands after the Calendar mounts | red→green: `pnpm vitest run apps/web/src/custom-range-focus.test.ts` (the repro, moved into the suite as "moves focus onto the day when the chunk lands before the Popover focus frame runs"), and the repro config itself; preserve: `pnpm vitest run apps/web/src/app.test.ts -t "custom range"` 17/17 | 2 kept: the rewritten `FocusDayOnShow` docblock, and the test's note on why it holds the frames | proved by execution |

The brief also asked for a non-steal test (focus outside the Popover, or on another control in it, stays put). It is left out: on `origin/main` there is no `FocusDayOnShow`, so such a test passes before the change and breaks `tests-can-go-red.md`. The `{ once: true }` listener and the `event.target === shown` check carry that guard.

### Known regressions, deferred

None.

### Rework briefs

None.

### Approach decisions (remediation)

- `FocusDayOnShow` covers both chunk timings with the brief's mechanism: focus already on the popup moves at once, and otherwise one `focusin` on the popup itself moves it. No in-repo precedent for a lazy child inside a Popover exists; it follows Base UI's own order (`initialFocus` in a microtask, `enqueueFocus` on the next frame).
