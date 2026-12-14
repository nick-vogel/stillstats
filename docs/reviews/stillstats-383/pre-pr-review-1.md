# Pre-PR review: stillstats#383 Move "Other sources" note into "Other" heading toggletip (adversarial)

**Branch:** `stillstats-383-other-heading-toggletip` vs `origin/main` (merge-base `153ea857` Merge pull request #380 from nick-vogel/stillstats-245-flags-on-in-staging)
**Reviewed at:** HEAD `8697c7a7b2d0b116780930674e58501fd26306e2` (`stillstats#383 review pass 3: the revenue notes tests set the flag off too`), clean worktree, 17 files total, +688 / −159. Source: `apps/web/src/App.tsx`, `apps/web/src/ChannelSummaryFigures.tsx`, `apps/web/src/MetricCharts.tsx`, `apps/web/src/NumbersTable.tsx`, `apps/web/src/Placeholder.tsx`, `apps/web/src/SortableHeading.tsx`, `apps/web/src/Toggletip.tsx`, `apps/web/src/VideoList.tsx`, `apps/web/src/app.css`, `apps/web/src/card-notes.ts`, `apps/web/src/video-list.ts`. Tests and walk: `apps/web/src/toggletip-presses.ts`, `apps/web/src/other-heading.test.ts`, `apps/web/src/summary-notes.test.ts`, `apps/web/src/placeholder.test.ts`, `apps/web/src/app.test.ts`, `apps/site/test/screenshot/browser-walk.ts`.
**Reviewed against:** `stillstats#383` and its four acceptance criteria; parent epic `stillstats#244` and `stillstats#255`; `AGENTS.md`; `.claude/rules/public-repository.md`. No prior review doc was read.
**Date:** 2026-12-11
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

Every executed attack ran against HEAD `8697c7a7` on Node 26.3.0, Vitest 5.1.2, and headless Chrome against the built web app (`apps/web/dist`) and stub API (`apps/site/test/screenshot/stub-api.ts`). Vitest attacks ran through `docs/reviews/stillstats-383/repro/vitest.config.ts`, reusing the repo's config with `globalSetup` cleared and `include` narrowed to `docs/reviews/stillstats-383/repro/*.test.ts`. Scratch files for attacks that held were deleted; the repro for the single confirmed break is preserved under `docs/reviews/stillstats-383/repro/`.

| Check                                                                                                                | Method                                                                                                                                                                                                                                                                                                                      | Result                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Setup: the branch's modified web suites on HEAD                                                                      | `pnpm exec vitest run apps/web/src/other-heading.test.ts apps/web/src/summary-notes.test.ts apps/web/src/placeholder.test.ts apps/web/src/app.test.ts`                                                                                                                                                                      | 4 files, 843 tests passed                                                                                                                                                                              |
| Setup: types, lint, private terms                                                                                    | `pnpm --filter @creator-analytics/web typecheck`, `pnpm --filter @creator-analytics/site typecheck`, `pnpm exec biome check` on all 17 changed files, `pnpm check:private --range origin/main..HEAD`                                                                                                                        | typecheck passed; biome 0 errors (39 pre-existing `app.css` warnings); `check:private` passed                                                                                                          |
| Setup: API database suites                                                                                           | not run: branch changes no file under `apps/api/` or `packages/`                                                                                                                                                                                                                                                            | not run                                                                                                                                                                                                |
| Setup: full `pnpm test:browser` walk                                                                                 | not run: targeted headless Chrome probes ran directly against `stub-api.ts` and built `apps/web/dist`                                                                                                                                                                                                                       | not run                                                                                                                                                                                                |
| 1. Calling `pressOutside()` twice in one happy-dom test (`apps/web/src/toggletip-presses.ts`)                        | executed in Vitest (`docs/reviews/stillstats-383/repro/press-outside-twice.test.ts`): open and close both tables' `"About other sources"` toggletips via `pressOutside()` in one test                                                                                                                                       | broke: finding 1                                                                                                                                                                                       |
| 2. Flip-run web suites with `STILLSTATS_SUITE_FLAGS` (`release_summary_rhythm: true` alone, and full `staging.json`) | executed in Vitest: 5 suites (`app.test.ts`, `summary-notes.test.ts`, `other-heading.test.ts`, `placeholder.test.ts`, `lazy-charts.test.ts`) with only `release_summary_rhythm: true`, plus all 90 files under `apps/web/src/` with full `staging.json`                                                                     | held (with only `release_summary_rhythm: true`, 4/5 suites passed 100% and the 5 failures in `app.test.ts` are pre-existing #255/#257 grid-row and currency/history-note assertions unrelated to #383) |
| 3. Real Chrome layout, heading height, bounds, occlusion, CSP, and full open/close matrix                            | executed in headless Chrome at 1440×900, 375×812, and 667×320 in Everything and Revenue only on both `.numbers-table` and `.video-list`: click, Enter, Escape, outside click, second click, sort click, unsorted and sorted `"Other ↓"` height vs `"Ads"`, button non-overlap, focus-ring bounds, and CSP listener          | held (`wrapH === adsH` to ≤0.02px, 0 overlaps, 0 viewport overflows, 0 occlusions, 0 CSP violations)                                                                                                   |
| 4. Real Chrome scroll and cross-control interactions                                                                 | executed in headless Chrome: horizontal right-edge scroll, `.numbers-table` sticky vertical scroll (`scrollTop=600`), `.video-list` transformed sticky heading (`--heading-offset: 274.73px`), clicking `"Other"` sort while toggletip is open, and switching directly from numbers-table toggletip to video-list toggletip | held (clean unmount within <50ms, dialog inside viewport, sort succeeds and closes toggletip)                                                                                                          |
| 5. Real Chrome placeholder-to-landed height stability for `[data-card-type="numbersTable"]`                          | executed in headless Chrome via CDP `Fetch.enable` hold on `*/api/channels/*/summary*` at 1440×900 and 375×812 with `revenueSources: true` and `false` under `release_summary_rhythm: true`                                                                                                                                 | held (`dH = 0.00px` in all 4 cases; no `.placeholder-other-sources-note` and no landed `p.note`)                                                                                                       |
| 6. Visibility conditions and edge inputs across layouts and windows                                                  | executed in happy-dom: `revenueSources: false`, `Revenue only` with `revenueColumn: false`, unmonetized channel (`not_monetized`), layout without `revenue` metric, `revenueColumn: false` in `Everything`, and all windows (`last28`, `last90`, `last365`, `lifetime`, `first7`, `first28`)                                | held                                                                                                                                                                                                   |
| 7. Concurrency and unmount transitions                                                                               | executed in happy-dom: clicking `"Hide revenue sources"` while toggletip is open, clicking `"Other"` sort while `GET /api/channels/c-1/videos` is held, switching directly between both tables' toggletips, rapid double click                                                                                              | held                                                                                                                                                                                                   |
| 8. Sort announcement and deep-linked sort contract                                                                   | executed in happy-dom and unit tests: `?sort=-otherSources`, `?sort=otherSources` (flag on and off), `NumbersTable` sort cycle on `"Other"`, `listHeadingOf` and `sortLabelOf` edge inputs                                                                                                                                  | held                                                                                                                                                                                                   |
| 9. Placeholder and Suspense fallback contract                                                                        | executed in happy-dom: `ChannelSummaryPlaceholder` while `/summary` is held, and `SummaryFiguresView` Suspense fallback while lazy `MetricCharts` suspends, with flag on vs off                                                                                                                                             | held                                                                                                                                                                                                   |
| 10. `VideoDetail` numbers table omits `otherNoteInHeading`                                                           | read `apps/web/src/VideoDetail.tsx:270-285,511-517` and `apps/web/src/MetricCharts.tsx:524-529`                                                                                                                                                                                                                             | cleared                                                                                                                                                                                                |
| 11. `SortableHeading` with `sort={null}` and `note`                                                                  | read `apps/web/src/SortableHeading.tsx:26-44`                                                                                                                                                                                                                                                                               | cleared                                                                                                                                                                                                |
| 12. `browser-walk.ts` preference setup and cleanup                                                                   | read `apps/site/test/screenshot/browser-walk.ts:5309,9984-10044`, `apps/web/src/preferences.ts:64`                                                                                                                                                                                                                          | cleared                                                                                                                                                                                                |
| 13. `.video-list thead` stacking context vs portalled `PopoverContent` (`z-index: 2`)                                | read `apps/web/src/app.css:1634-1638,1662-1669,1712-1714` and `apps/web/src/components/ui/popover.tsx:36-44`                                                                                                                                                                                                                | cleared                                                                                                                                                                                                |

**Overall:** All production behaviour for `stillstats#383` holds across happy-dom and real Chrome at 1440×900, 375×812, and 667×320: both tables rename `"Other sources"` to `"Other"`, place `"About other sources"` inside the heading line at identical row height, open and close the toggletip via click, Enter, Escape, outside click, and second press with focus returned, isolate sort clicks from info clicks, remove the under-table line and its placeholder with `0.00px` height drift, and stay intact with `release_summary_rhythm` off. One **LOW** pre-existing break was proved by execution in the newly extracted shared test helper `apps/web/src/toggletip-presses.ts`: calling `pressOutside()` twice in the same test causes infinite recursion in `HTMLElement.prototype.focus` (`RangeError: Maximum call stack size exceeded`). There are no merge blockers; the LOW test-helper defect can be fixed as a follow-up or before merge.

## Confirmed Issues

### 1. Calling `pressOutside()` twice in the same test causes infinite recursion in `HTMLElement.prototype.focus` — LOW

- **Location:** `apps/web/src/toggletip-presses.ts:60-81`
- **Attribution:** pre-existing, exposed (extracted from a file-private helper in `apps/web/src/summary-notes.test.ts` into a shared exported test utility `apps/web/src/toggletip-presses.ts`). `git show 153ea857a29b0f388a0130c9fe824ac41338ecd4:apps/web/src/summary-notes.test.ts | grep -n -A 18 'async function pressOutside'` shows the identical `const focus = HTMLElement.prototype.focus` + `vi.spyOn(HTMLElement.prototype, 'focus')` + `onTestFinished(() => readsOptions.mockRestore())` body on `$BASE`. `git log --oneline --reverse -S'pressOutside' 153ea857a29b0f388a0130c9fe824ac41338ecd4..HEAD` shows commit `47032193` (`stillstats#383 The "Other sources" line moves into a toggletip on an "Other" column heading`) moved it into the shared module `apps/web/src/toggletip-presses.ts` for reuse across toggletip test files.
- **Real-world trigger:** test-only helper; no production user path reaches `apps/web/src/toggletip-presses.ts`. Any test that imports `pressOutside()` and invokes it more than once in the same test case (for example, opening and closing both tables' toggletips via outside clicks, or reopening and re-closing one toggletip) hits an immediate stack overflow and an unhandled Vitest exception. Capped at LOW because there is no production user path.

**Evidence**

```ts
// apps/web/src/toggletip-presses.ts:60-69
export async function pressOutside(): Promise<void> {
  const focus = HTMLElement.prototype.focus
  const readsOptions = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (
    this: HTMLElement,
    options?: FocusOptions,
  ) {
    void options?.preventScroll
    focus.call(this)
  })
  onTestFinished(() => readsOptions.mockRestore())
```

On the first call, `readsOptions` wraps the real `HTMLElement.prototype.focus` and leaves the spy installed until `onTestFinished`. On the second call in the same test, `const focus = HTMLElement.prototype.focus` captures the active Vitest spy, and `vi.spyOn(HTMLElement.prototype, 'focus')` returns that _same_ spy instance; `.mockImplementation(...)` then replaces the spy's implementation with a closure that invokes `focus.call(this)` — i.e., the spy itself — causing unbounded recursion on the next `focus()` call.

**Failure mode**

`docs/reviews/stillstats-383/repro/press-outside-twice.test.ts` opens the numbers table's `"About other sources"` toggletip, closes it with `await pressOutside()` (passes), then opens the video list's `"About other sources"` toggletip and calls `await pressOutside()`: on HEAD it fails with `RangeError: Maximum call stack size exceeded` at `apps/web/src/toggletip-presses.ts:67:11` plus an unhandled exception in Vitest.

**Recommended fix**

```diff
--- a/apps/web/src/toggletip-presses.ts
+++ b/apps/web/src/toggletip-presses.ts
@@ -9,7 +9,7 @@
 // real press and a real Enter in Chrome, and closes it with a real Escape.
 
 import { act } from 'react'
-import { onTestFinished, vi } from 'vitest'
+import { vi } from 'vitest'
 import { settle } from './fake-api.ts'
 
 /** The open toggletips, found by their role in the document's body, as their name and texts. */
@@ -66,16 +66,18 @@ export async function pressOutside(): Promise<void> {
     void options?.preventScroll
     focus.call(this)
   })
-  onTestFinished(() => readsOptions.mockRestore())
-  await act(async () => {
-    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
-    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
-    // A browser takes focus off the popup when the press lands on nothing focusable; happy-dom
-    // moves no focus on a press, so the test does.
-    ;(document.activeElement as HTMLElement | null)?.blur()
-    document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
-    document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
-    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
-  })
-  await settle()
+  try {
+    await act(async () => {
+      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
+      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
+      ;(document.activeElement as HTMLElement | null)?.blur()
+      document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
+      document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
+      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
+    })
+    await settle()
+  } finally {
+    readsOptions.mockRestore()
+  }
 }
```

**Remediation brief**

- **Design intent:** `pressOutside()` temporarily shims `HTMLElement.prototype.focus` so happy-dom reads `options?.preventScroll`, which Base UI probes before returning focus to the trigger button on an outside press. Scoping the spy to the `try { ... await settle() } finally { readsOptions.mockRestore() }` block ensures the real `focus` method is restored as soon as the press and its microtasks finish (even if dispatching or settling throws), so repeated `pressOutside()` calls in one test never wrap the spy in itself and never leak the spy to later steps.
- **Full surface:** `apps/web/src/toggletip-presses.ts:12,60-81`. Its only callers are `apps/web/src/other-heading.test.ts:12,202` and `apps/web/src/summary-notes.test.ts:14,259`.
- **Must preserve:** Keep the existing explanatory comment above `(document.activeElement as HTMLElement | null)?.blur()` at `apps/web/src/toggletip-presses.ts:73-74` (omitted from the diff snippet above only to follow the zero-comment-lines diff rule). Base UI's focus return to the trigger button on an outside press must keep passing in `apps/web/src/other-heading.test.ts` and `apps/web/src/summary-notes.test.ts`.
- **Do not touch:** `press`, `pressEnter`, `click`, and `openToggletips` in `apps/web/src/toggletip-presses.ts:15-53`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-383/repro/vitest.config.ts --root . press-outside-twice` (`docs/reviews/stillstats-383/repro/press-outside-twice.test.ts`, fails 1/1 on HEAD with `RangeError: Maximum call stack size exceeded` and an unhandled Vitest error; must pass after the fix alongside `apps/web/src/other-heading.test.ts` and `apps/web/src/summary-notes.test.ts`).

## Reviewed and Dismissed

- held: flip-run web suites with `STILLSTATS_SUITE_FLAGS` (`release_summary_rhythm: true` alone across `app.test.ts`, `summary-notes.test.ts`, `other-heading.test.ts`, `placeholder.test.ts`, and `lazy-charts.test.ts`, plus full `staging.json` across all 90 files in `apps/web/src/`): zero failures attributable to `stillstats#383`; the 5 failures in `app.test.ts` under `release_summary_rhythm: true` are the pre-existing #255/#257 grid-row and currency/history-note assertions.
- held: real Chrome layout, heading height, bounds, occlusion, CSP, and full open/close matrix at 1440×900, 375×812, and 667×320 in `Everything` and `Revenue only` across both `.numbers-table` and `.video-list` — `"Other"` heading height matched `"Ads"` within 0.02px both unsorted (`19.6px` / `16.9px`) and sorted (`Other ↓`), buttons never overlapped, focus-ring bounds stayed inside `th`, click/Enter/Escape/outside-click/second-click/sort-click all behaved per spec, and 0 CSP violations occurred.
- held: real Chrome scroll and cross-control interactions — right-edge horizontal scroll, `.numbers-table` sticky vertical scroll (`scrollTop=600`), `.video-list` transformed sticky heading (`--heading-offset: 274.73px`), clicking `"Other"` sort while the toggletip was open (closed toggletip and sorted column cleanly), and switching directly from the numbers table's toggletip to the video list's toggletip (first dialog unmounted cleanly within <50ms via Base UI's frame-based unmount).
- held: real Chrome placeholder-to-landed height stability for `[data-card-type="numbersTable"]` at 1440×900 and 375×812 with `revenueSources: true` and `false` under `release_summary_rhythm: true` — `dH = 0.00px` in all four runs (`491.78px` with `revenueSources: true`, `458.39px` with `revenueSources: false`), with no `.placeholder-other-sources-note` and no landed `p.note`.
- held: visibility conditions and edge inputs in happy-dom — `revenueSources: false`, `Revenue only` with `revenueColumn: false`, unmonetized channel (`not_monetized`), layout without `revenue` metric, `revenueColumn: false` in `Everything`, and every window (`last28`, `last90`, `last365`, `lifetime`, `first7`, `first28`) showed the `"Other"` heading and `"About other sources"` toggletip if and only if the column showed, with zero under-table notes.
- held: concurrency and unmount transitions in happy-dom — clicking `"Hide revenue sources"` while the numbers table toggletip was open unmounted the portalled dialog with 0 leaked dialogs; clicking `"Other"` sort while `GET /api/channels/c-1/videos` was held updated the route and sorted cleanly; switching directly between both tables' toggletips left 1 dialog and returned focus to the active table's button on Escape; rapid double-click left `aria-expanded="false"` and 0 dialogs.
- held: sort announcements and deep-linked sort contract — `?window=last28&sort=-otherSources` and `?window=last28&sort=otherSources` announced `"Other, highest first"` / `"Other, lowest first"` with the flag on and `"Other sources, highest first"` with it off; `NumbersTable` sort cycle announced `"Other, highest first"` / `"Other, lowest first"`; `listHeadingOf` and `sortLabelOf` handled `sortKey: undefined`, non-`otherSources` keys, `first7`/`first28`, and default `otherNoteInHeading = false`.
- held: placeholder and Suspense fallback contract in happy-dom — both `ChannelSummaryPlaceholder` (while `/summary` was held) and `SummaryFiguresView`'s Suspense fallback (while lazy `MetricCharts` suspended) omitted `.placeholder-other-sources-note` with `release_summary_rhythm: true` and rendered it with `release_summary_rhythm: false`.
- cleared: `apps/web/src/VideoDetail.tsx:270-285,511-517` and `apps/web/src/MetricCharts.tsx:524-529`, `VideoDetail` does not participate in `release_summary_rhythm` (`stillstats#244` scopes the flag to the channel summary; `VideoDetail` also keeps its visible currency note at `:271`), so omitting `otherNoteInHeading` on `VideoDetail` is intentional and documented.
- cleared: `apps/web/src/SortableHeading.tsx:26-44`, when `sort` is `null` and `note` is present, `heading` falls back to plain `label` inside `<span className="heading-with-info">` beside `<Toggletip note={note} />` with `aria-sort={undefined}`, so no sort button or crash occurs.
- cleared: `apps/site/test/screenshot/browser-walk.ts:5309,9984-10044` and `apps/web/src/preferences.ts:64`, `revenueColumn` defaults to `true` on consented channels and an earlier walk step at `:5309` already persists `revenueSources: false` in the stub before `:9984` runs, while all `summaryLanding` placeholder checks run before `:9984`, so restoring `revenueSources ?? false` in `finally` does not perturb later walk steps.
- cleared: `apps/web/src/app.css:1634-1638,1662-1669,1712-1714` and `apps/web/src/components/ui/popover.tsx:36-44`, `.video-list-scroll` establishes its own stacking context (`position: relative; z-index: 0`), confining `.video-list thead tr:first-child th:first-child` (`z-index: 3`) below the body-portalled `PopoverContent` (`z-index: 2`), also confirmed in Chrome.

## Verdict

Ready to open PR with 1 **LOW** follow-up (0 CRITICAL, 0 HIGH, 0 MEDIUM merge blockers; 1 LOW follow-up: Finding 1 in `apps/web/src/toggletip-presses.ts`).
