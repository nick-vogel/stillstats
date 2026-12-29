# Pre-PR review: stillstats#875 Open a video or Audience without React's 300 ms hold

**Branch:** `stillstats-875-lazy-screen-hold` vs `origin/main` (merge-base `eca1fc7f2883d9abad421acdd6db9d8f3aa328ad`, "Merge pull request #867 from nick-vogel/release-2026.12.28")
**Reviewed at:** HEAD `daafd1509c4c0e86138918cab7b4728161ba8346` (stillstats#875 Open a video or Audience without React's 300 ms hold) + 0 files with uncommitted changes, 6 files total, +698 / −11
**Reviewed against:** `nick-vogel/stillstats#875`, `AGENTS.md`, `.claude/rules/`, global review rules (`~/.claude/rules/`, `~/.claude/docs/review/rules/`), `stillstats#209`, and `stillstats#155` (`bca15114`)
**Date:** 2026-12-28
**Reviewer:** Gemini through Antigravity (Gemini Neon High) + verify pass

Local runs used Node 26.3.0, while `package.json` asks for Node 24.

## What was verified and how

| Check                                                             | Method                                                                                                                                                                                                                | Result                                                                                                                                                         |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint and test limits                                              | `pnpm lint` and `pnpm exec biome check` on all 6 changed files plus the preserved repro                                                                                                                               | Exit 0; 0 diagnostics on all changed files and repro                                                                                                           |
| Typecheck                                                         | `pnpm --filter @creator-analytics/web typecheck`                                                                                                                                                                      | Clean                                                                                                                                                          |
| Private terms                                                     | `node scripts/check-private-terms.mjs --range origin/main..HEAD`                                                                                                                                                      | Exit 0                                                                                                                                                         |
| Initial JS budget                                                 | `apps/web/test/initial-javascript.test.ts` (via temporary no-DB Vitest config)                                                                                                                                        | 8 of 8 passed                                                                                                                                                  |
| Targeted web unit suites                                          | Temporary no-DB Vitest config on `lazy-screen.test.ts`, `app-screens-loaded-ahead.test.ts`, `chunk-error.test.ts`, `lazy-chart-remount.test.ts`, `phone-video-list-chunk-error.test.ts`, `initial-javascript.test.ts` | 6 files, 28 of 28 passed (5 `act(...)` stderr warnings in `app-screens-loaded-ahead.test.ts`; Finding 3)                                                       |
| Full `apps/web` non-DB suite                                      | Temporary no-DB Vitest config on `apps/web/{src,test}/**/*.test.ts`                                                                                                                                                   | 145 of 146 files passed (4,194 tests); `apps/web/test/web.test.ts` (3 tests) requires Postgres `globalSetup`                                                   |
| Chrome repro (`cost` and `missing`)                               | Built `apps/web` to a temp folder, ran `node docs/reviews/stillstats-875/repro/lazy-screen-hold.ts cost` and `missing` against `head`                                                                                 | Initial JS 744,971 B (243,929 B gzip); `VideoDetail` + `Audience` 37,569 B (13,426 B gzip); all 5 missing-file cases match expected reload and retry behavior  |
| Browser walk                                                      | `pnpm test:browser`                                                                                                                                                                                                   | Passed, 325 steps, 0 CSP violations                                                                                                                            |
| Finding 1 repro                                                   | `pnpm exec vitest run --config docs/reviews/stillstats-875/repro/vitest.repro.config.ts`                                                                                                                              | 2 of 2 failed red (`report` called 1 time instead of 0 before reload); recommended fix verified green across 6 scenarios on a scratch copy of `chunk-error.ts` |
| Finding 2 leak proof                                              | Scratch Vitest test importing `apps/web/src/lazy-screen.tsx` and `apps/web/src/chunk-error.ts`                                                                                                                        | Proved unsettled `loadAhead()` leaks into module-level `loadsAhead` (`event.defaultPrevented === false`, sync `reload` calls `0` in following test)            |
| Tautology audit (static)                                          | Read all 11 added tests in `lazy-screen.test.ts` and `app-screens-loaded-ahead.test.ts` for removal tests and tautology shapes                                                                                        | 0 removal tests, 0 tautologies; missing fallback coverage on `unlessReloading` (Finding 1)                                                                     |
| Not run: base-checkout test oracle and `clicks` timing vs `$BASE` | Non-Claude reviewer rules forbid `git worktree add` against `$BASE`                                                                                                                                                   | Not run for that reason                                                                                                                                        |
| Not run: Postgres-backed tests                                    | Root `pnpm test` and `apps/web/test/web.test.ts` require Postgres `globalSetup`; no infrastructure started                                                                                                            | Not run for that reason                                                                                                                                        |

**Overall:** The core `lazyScreen` preloading mechanism works cleanly: it preserves component identity across load (`stillstats#209`), stays within the initial JS budget, skips signed-out visitors, passes all 325 steps of `pnpm test:browser`, and passes all 5 missing-chunk Chrome cases. One MEDIUM regression was introduced in `chunk-error.ts`: deferring `reloadOnce()` to `setTimeout` whenever any background `loadAhead()` is in flight lets React's `ChunkErrorBoundary` invoke `onCaughtError` before `reloading` becomes `true`, bypassing `unlessReloading` (`stillstats#155`) and sending false error reports to GlitchTip before the reload lands. Fix Finding 1 before opening the PR; Findings 2 and 3 are low-severity test hygiene fixes.

## Approach decisions

- **`lazyScreen` component identity:** mirrors `useChartOfMount` in `apps/web/src/ChannelSummaryFigures.tsx:86-91` (`stillstats#209`) by choosing `Loaded ?? Lazy` once per mount in `useState(() => Loaded ?? Lazy)`, so a mounted screen never swaps component types when its chunk resolves.
- **Preload-error reporting during in-flight `loadAhead` (`apps/web/src/chunk-error.ts`):** track pending `vite:preloadError` decision timers in a module-level `Set` and queue `unlessReloading` callbacks while any decision timer is pending, flushing them only once all pending timers finish and only when `!reloading`, with `dispose()` cancelling pending timers and clearing deferred reports.

## Confirmed Issues

### 1. `unlessReloading` reports false missing-chunk errors while a background `loadAhead` is in flight, and `dispose()` does not cancel pending preload timers — MEDIUM

- **Location:** `apps/web/src/chunk-error.ts:56-62`, `apps/web/src/chunk-error.ts:130-145`
- **Attribution:** introduced in `daafd150` (`stillstats#875 Open a video or Audience without React's 300 ms hold`). `git show eca1fc7f:apps/web/src/chunk-error.ts` lines 95-100 called `event.preventDefault()`, set `reloading = true`, and called `reload()` synchronously inside `vite:preloadError` with no `setTimeout` deferral.
- **Real-world trigger:** After a deploy removes old chunk hashes, a creator on a slow connection (> 300 ms latency) either clicks a video or another lazy screen (such as Settings) shortly after the 1,000 ms timer starts `VideoDetail.loadAhead()` and `Audience.loadAhead()` together (`App.tsx:895-898`), or clicks a screen before 1,000 ms whose slow 404 arrives after `loadAhead()` starts at 1,000 ms. While the other screen's background load keeps `loadsAhead.size > 0`, React's Suspense fallback has already passed its 300 ms hold, so the rejected `import()` commits `ChunkErrorBoundary` and runs `onCaughtError` before `setTimeout` runs `reloadOnce()`. This regresses `stillstats#155` (`bca15114`: "Keep a false error out of the reports when the app reloads for a missing file") and violates `test-every-fallback-path` (the new `loadsAhead.size > 0` branch in `installPreloadErrorHandler` had no test covering `unlessReloading`).

**Evidence** — `apps/web/src/chunk-error.ts:56-62` and `apps/web/src/chunk-error.ts:127-145`:

```ts
export function unlessReloading<Args extends unknown[]>(
  report: (...args: Args) => void,
): (...args: Args) => void {
  return (...args) => {
    if (!reloading) report(...args)
  }
}
```
```ts
  const listener: EventListener = (event: Event & { payload?: unknown }) => {
    // Vite rejects the import with this same error when the event is not prevented.
    missingChunkErrors.add(event.payload)
    if (loadsAhead.size > 0) {
      // The event does not say whose import failed, and a click's can fail beside a background
      // load. Left to Vite, the error reaches its own load before the next timer runs.
      setTimeout(() => {
        if (!failedAhead.has(event.payload)) reloadOnce()
      })
      return
    }
    if (reloadOnce()) event.preventDefault()
  }
  target.addEventListener('vite:preloadError', listener)
  return () => {
    target.removeEventListener('vite:preloadError', listener)
    reloading = false
  }
```

**Failure mode** — When `loadsAhead.size > 0`, `listener` returns without calling `event.preventDefault()` or setting `reloading = true`, scheduling `reloadOnce()` in a `setTimeout` macrotask. Vite immediately rethrows `event.payload`, rejecting the clicked screen's `import()`. When Suspense's 300 ms hold has already elapsed, React catches the rejection in `ChunkErrorBoundary` and invokes `onCaughtError` (`unlessReloading(errorReporting.reportReactError)` at `apps/web/src/main.tsx:59`) before the `setTimeout` fires. Because `reloading` is still `false`, `unlessReloading` forwards the missing-chunk `TypeError` to GlitchTip right before `setTimeout` reloads the page. In addition, calling `dispose()` while a `setTimeout` is still queued does not cancel it, so a disposed listener can still invoke `reloadOnce()`. Executed proof: `pnpm exec vitest run --config docs/reviews/stillstats-875/repro/vitest.repro.config.ts` fails both `lazyScreen` and `plainLazy` cases with `expected "vi.fn()" to be called +0 times, but got 1 times` while `reload` is called `1` time.

**Recommended fix** —

```diff
--- a/apps/web/src/chunk-error.ts
+++ b/apps/web/src/chunk-error.ts
@@ -47,17 +47,24 @@ function pageLoadedByReload(): boolean {
 /** Whether the page is on its way out, reloading for a missing chunk. */
 let reloading = false
 
+const pendingTimers = new Set<ReturnType<typeof setTimeout>>()
+const deferredReports: Array<() => void> = []
+
 /**
  * An error callback that says nothing while the page reloads for a missing chunk. Vite answers an
  * import whose error the handler below prevented with no module, so the screen's `lazy` throws a
  * TypeError before the reload lands, which names no fault of the screen.
  */
 export function unlessReloading<Args extends unknown[]>(
   report: (...args: Args) => void,
 ): (...args: Args) => void {
   return (...args) => {
-    if (!reloading) report(...args)
+    if (reloading) return
+    if (pendingTimers.size > 0) {
+      deferredReports.push(() => report(...args))
+      return
+    }
+    report(...args)
   }
 }
 
@@ -128,17 +135,28 @@ export function installPreloadErrorHandler({
     // Vite rejects the import with this same error when the event is not prevented.
     missingChunkErrors.add(event.payload)
     if (loadsAhead.size > 0) {
       // The event does not say whose import failed, and a click's can fail beside a background
       // load. Left to Vite, the error reaches its own load before the next timer runs.
-      setTimeout(() => {
-        if (!failedAhead.has(event.payload)) reloadOnce()
+      const timer = setTimeout(() => {
+        pendingTimers.delete(timer)
+        try {
+          if (!failedAhead.has(event.payload)) reloadOnce()
+        } finally {
+          if (pendingTimers.size === 0) {
+            for (const report of deferredReports.splice(0)) {
+              if (!reloading) report()
+            }
+          }
+        }
       })
+      pendingTimers.add(timer)
       return
     }
     if (reloadOnce()) event.preventDefault()
   }
   target.addEventListener('vite:preloadError', listener)
   return () => {
     target.removeEventListener('vite:preloadError', listener)
+    for (const timer of pendingTimers) clearTimeout(timer)
+    pendingTimers.clear()
+    deferredReports.length = 0
     reloading = false
   }
 }
```

**Remediation brief**

- **Design intent:** `installPreloadErrorHandler` cannot tell synchronously from Vite's `vite:preloadError` event whether `event.payload` belongs to an active background `loadAhead()` or a clicked `import()`, so when `loadsAhead.size > 0` it leaves the event unprevented and decides in a `setTimeout` once promise rejections have populated `failedAhead`. Because React can catch the unprevented rejection and invoke `onCaughtError` before that `setTimeout` runs, `unlessReloading` must hold error reports while any preload decision timer is pending and flush them only after all pending timers settle and only if `!reloading`. When the reload guard blocks reload (or when the preload error belonged to a background load while an unrelated render error occurred), `!reloading` remains `true` and every deferred report still surfaces to GlitchTip; if `reload()` itself throws, `reloading` is already `true` and the `finally` block drains `deferredReports` cleanly without leaking closures.
- **Full surface:**
  - `apps/web/src/chunk-error.ts:48-62` (`reloading`, `pendingTimers`, `deferredReports`, `unlessReloading`)
  - `apps/web/src/chunk-error.ts:130-145` (`listener` deferred timer branch and `dispose` cleanup)
  - `apps/web/src/lazy-screen.test.ts:62-75` and `:120-160` (wire `unlessReloading` in `open()` or dedicated tests covering: clicked `lazyScreen` and plain `lazy` failing beside in-flight `loadAhead` suppress `report`, reload-guard-blocked failure still calls `report`, unrelated render error during failed background load still calls `report`, and `dispose()` cancels pending timer)
- **Must preserve:**
  - Synchronous `unlessReloading` execution when `loadsAhead.size === 0` (`pendingTimers.size === 0`), pinned by `apps/web/src/chunk-error.test.ts:62-80`.
  - Reload guard window (`guardWindowMs`), storage-failure fallback (`loadedByReload`), and `ChunkErrorBoundary` "newer version" wording, pinned by `apps/web/src/chunk-error.test.ts:82-232`.
  - Background load failures never reload and never block a subsequent click from retrying, pinned by `apps/web/src/lazy-screen.test.ts:77-159` and `docs/reviews/stillstats-875/repro/lazy-screen-hold.ts missing`.
  - When reload is suppressed by the reload guard during an in-flight `loadAhead` (or an unrelated render error occurs during a failed background load), the original error still surfaces through `unlessReloading` (`test-every-fallback-path`).
- **Do not touch:** `ChunkErrorBoundary.tsx` and the `<Suspense>` wrappers in `apps/web/src/App.tsx` (issue #875 explicitly requires both to stay unchanged; `ChunkErrorBoundary`'s brief flash before `window.location.reload()` unloads the page is pre-existing, see Reviewed and Dismissed).
- **Proof:**
  - Red now, green after fix: `pnpm exec vitest run --config docs/reviews/stillstats-875/repro/vitest.repro.config.ts`
  - Regression check after adding permanent tests to `apps/web/src/lazy-screen.test.ts`: `pnpm exec vitest run apps/web/src/lazy-screen.test.ts apps/web/src/chunk-error.test.ts` (or with a no-DB Vitest config).

### 2. Two tests in `lazy-screen.test.ts` leave background loads unsettled, leaking entries into module-level `loadsAhead` — LOW

- **Location:** `apps/web/src/lazy-screen.test.ts:134`, `apps/web/src/lazy-screen.test.ts:146`
- **Attribution:** introduced in `daafd150` (`stillstats#875 Open a video or Audience without React's 300 ms hold`).
- **Real-world trigger:** Test-only (no production user path). Any test added after line 134 in `lazy-screen.test.ts`, or a shuffled run (`--sequence.shuffle`), inherits `loadsAhead.size >= 1` from earlier tests and silently exercises the deferred `setTimeout` branch (`event.defaultPrevented === false`, `reload` not called synchronously) instead of the `loadsAhead.size === 0` path.

**Evidence** — `apps/web/src/lazy-screen.test.ts:130-149`:

```ts
    const video = fileOf('video')
    const Video = lazyScreen(video.load)
    Video.loadAhead()
    if (loading) lazyScreen(fileOf('audience').load).loadAhead()
```
```ts
  const video = fileOf('video')
  lazyScreen(video.load).loadAhead()
  lazyScreen(fileOf('audience').load).loadAhead()
```

**Failure mode** — Neither test settles `audience.loads[0]`, so `loadsAhead.delete(ahead)` in `apps/web/src/chunk-error.ts:87-92` never runs. Because `loadsAhead` is module-level state and `dispose()` does not clear it, two leaked tokens remain in `loadsAhead` for every subsequent test in the Vitest worker. Verified by a scratch test running a clean `vite:preloadError` after an unsettled `loadAhead()`: `event.defaultPrevented` stayed `false` and `reload` had `0` synchronous calls.

**Recommended fix** —

```diff
--- a/apps/web/src/lazy-screen.test.ts
+++ b/apps/web/src/lazy-screen.test.ts
@@ -131,7 +131,11 @@ test.each([
     const video = fileOf('video')
     const Video = lazyScreen(video.load)
     Video.loadAhead()
-    if (loading) lazyScreen(fileOf('audience').load).loadAhead()
+    if (loading) {
+      const audience = fileOf('audience')
+      lazyScreen(audience.load).loadAhead()
+      onTestFinished(() => audience.loads[0]?.land())
+    }
 
     open(Video)
     video.loads[0]?.lose()
@@ -143,8 +147,10 @@ test.each([
 test("another screen's clicked file reloads the page while a background load is out, and a background load's own failure does not", async () => {
   const reload = pageReloads()
   const video = fileOf('video')
+  const audience = fileOf('audience')
   lazyScreen(video.load).loadAhead()
-  lazyScreen(fileOf('audience').load).loadAhead()
+  lazyScreen(audience.load).loadAhead()
+  onTestFinished(() => audience.loads[0]?.land())
   video.loads[0]?.lose()
   await settled()
   expect(reload).not.toHaveBeenCalled()
```

**Remediation brief**

- **Design intent:** `loadsAhead` in `apps/web/src/chunk-error.ts` is module-level state whose entries clear only when a background load settles or is claimed by `askAhead()`. Tests that start a dummy in-flight `loadAhead()` must settle it in `onTestFinished` (or before the test returns) so tests remain order-independent.
- **Full surface:**
  - `apps/web/src/lazy-screen.test.ts:134`
  - `apps/web/src/lazy-screen.test.ts:146`
- **Must preserve:** Both tests must still keep `audience` in flight while `video` and `settings` fail during the test body; settle `audience` only in `onTestFinished` (after assertions). Note: `onTestFinished` runs in LIFO order, so register `audience.loads[0]?.land()` after `pageReloads()` (so `audience` resolves cleanly before `dispose()`, or `land()` never triggers `vite:preloadError` anyway).
- **Do not touch:** `apps/web/src/lazy-screen.test.ts:163` (`open(Opened)` does not add to `loadsAhead`).
- **Proof:** `pnpm exec vitest run --sequence.shuffle apps/web/src/lazy-screen.test.ts` (and verify a trailing test with no active `loadAhead()` observes `event.defaultPrevented === true`).

### 3. `app-screens-loaded-ahead.test.ts` calls `mountFromBootstrap` before `IS_REACT_ACT_ENVIRONMENT` is set, emitting five React `act(...)` errors to stderr — LOW

- **Location:** `apps/web/src/app-screens-loaded-ahead.test.ts:48-55`
- **Attribution:** introduced in `daafd150` (`stillstats#875 Open a video or Audience without React's 300 ms hold`).
- **Real-world trigger:** Test-only (every run of `apps/web/src/app-screens-loaded-ahead.test.ts` prints five `The current testing environment is not configured to support act(...)` warnings to stderr).

**Evidence** — `apps/web/src/app-screens-loaded-ahead.test.ts:36-56`:

```ts
setAppHooks()
...
test("the video screen's and Audience's files load a second after a signed-in load, and never for a signed-out visitor", async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  installFakeApi()
  const signedOut = await mountFromBootstrap({ signedIn: false }, clientSettings)
```

**Failure mode** — `renderApp` (`apps/web/src/fake-api.ts:1555`) sets `globalThis.IS_REACT_ACT_ENVIRONMENT = true`, while `mountFromBootstrap` (`apps/web/src/fake-api.ts:1609`) does not; every other caller (`bootstrap.test.ts:29`, `chunk-error.test.ts:36`, `phone-video-list-chunk-error.test.ts:43`) sets it in `beforeEach`. Because test 1 calls `mountFromBootstrap` before `render()`, React prints five `act(...)` environment errors to stderr on every run.

**Recommended fix** —

```diff
--- a/apps/web/src/app-screens-loaded-ahead.test.ts
+++ b/apps/web/src/app-screens-loaded-ahead.test.ts
@@ -8,7 +8,7 @@
 import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
 import { act } from 'react'
-import { expect, test, vi } from 'vitest'
+import { beforeEach, expect, test, vi } from 'vitest'
 import { linkNamed, render, setAppHooks } from './app-test-kit.ts'
 import { fakeVideo, installFakeApi, mountFromBootstrap, settle } from './fake-api.ts'
 
@@ -34,6 +34,9 @@ const clientSettings: ClientSettingsAnswer = {
 }
 
 setAppHooks()
+beforeEach(() => {
+  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
+})
```

**Remediation brief**

- **Design intent:** Match the nearest in-repo precedent (`apps/web/src/bootstrap.test.ts:29`, `apps/web/src/chunk-error.test.ts:36`, `apps/web/src/lazy-screen.test.ts:14`) so `mountFromBootstrap` runs with `IS_REACT_ACT_ENVIRONMENT = true` before `render()` has been called.
- **Full surface:**
  - `apps/web/src/app-screens-loaded-ahead.test.ts:10`, `:36` (or alternatively set `IS_REACT_ACT_ENVIRONMENT = true` inside `mountFromBootstrap` in `apps/web/src/fake-api.ts:1609`, mirroring `renderApp` at `:1555`).
- **Must preserve:** All 3 tests in `apps/web/src/app-screens-loaded-ahead.test.ts` pass with zero stderr output.
- **Do not touch:** `setAppHooks()` in `apps/web/src/app-test-kit.ts`.
- **Proof:** `pnpm exec vitest run apps/web/src/app-screens-loaded-ahead.test.ts` (passes 3/3 with no `stderr | ... The current testing environment is not configured to support act(...)` lines).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`lazyScreen`'s `useState(() => Loaded ?? Lazy)` under React StrictMode and cross-video navigation (`stillstats#209`)** — `useState` invokes the initializer once per mount (twice with identical result in StrictMode), so an already-mounted `<VideoDetail>` stays `<Lazy>` across prop changes (such as switching videos) and never remounts when `Loaded` populates; mirrors `useChartOfMount` in `apps/web/src/ChannelSummaryFigures.tsx:86-91`.
- **Unhandled promise rejection on failed `loadAhead()`** — `read().finally(...)` handles `read()`'s rejection and `loadAhead` synchronously attaches both fulfillment and rejection handlers via `loading.then(..., onRejected)`, so failed background loads do not trigger `unhandledrejection` or Sentry/GlitchTip startup buffering (`apps/web/src/deferred-error-reporting.ts:42-44`).
- **StrictMode double-effect and early sign-out on `App.tsx:892-900`** — `useEffect` returns `() => clearTimeout(timer)`, so StrictMode's mount-unmount-mount starts a single timer and signing out before 1,000 ms cancels it cleanly.
- **Vite 8.4.1 `vite:preloadError` error-object identity** — inspected Vite's built `__vitePreload` in `dist/assets/shared-*.js`: when `!event.defaultPrevented`, Vite throws the exact `event.payload` reference, which propagates unchanged through `import().then((m) => m.VideoDetail)` -> `read()` -> `.finally(...)` -> `failedAhead.add(error)`.
- **`ChunkErrorBoundary` visible alert flash before `window.location.reload()`** — pre-existing on `$BASE`: even when `event.preventDefault()` is called synchronously, Vite resolves `import()` to `undefined`, `.then((m) => m.Screen)` throws a `TypeError` caught by `ChunkErrorBoundary` while the browser unloads, and `isMissingChunk` returns `true` whenever `reloading` is `true` so the alert shows the "newer version" message.
- **Module-level `Loaded` carried from test 1 to tests 2–3 in `apps/web/src/app-screens-loaded-ahead.test.ts`** — intentional and documented (`// First in the file`); tests 2 and 3 still call `await pass(1_000)` so each passes standalone when run with `-t`.
- **Unbounded growth of `failedAhead` in `apps/web/src/chunk-error.ts:75`** — bounded in production to at most two background loads per page load (`VideoDetail` and `Audience` in `App.tsx:895-898`).
- **`docs/reviews/stillstats-875/repro/lazy-screen-hold.ts`** — verified `cost` and `missing` in headless Chrome against built `head`; no private terms (`pnpm check:private` clean) and no `measured-claims` issues.

## Minor / nits

- `apps/web/src/lazy-screen.test.ts:42` (`fileOf`): returning `undefined as unknown as ComponentType` when `event.defaultPrevented` is true differs slightly from `App.tsx`'s `import(...).then((m) => m.VideoDetail)`, which throws `TypeError` reading `.VideoDetail` off `undefined`. Not a defect in `lazy-screen.tsx` (`Loaded` stays falsy `undefined`, so `Loaded ?? Lazy` stays `Lazy`), though throwing a `TypeError` when `event.defaultPrevented` is true would mirror Vite + `App.tsx` more closely.
- `apps/web/src/chunk-error.ts:82-85` (`loadAhead`): if a future caller passed a non-async `load` that throws synchronously before returning a Promise, `ahead` would stay in `loadsAhead`; current callers pass `async` `read()`.

## Test quality

Tests added: 11 (8 in `apps/web/src/lazy-screen.test.ts`, 3 in `apps/web/src/app-screens-loaded-ahead.test.ts`) · green against `$BASE`: not run (non-Claude reviewer rules forbid `git worktree add` against `$BASE`) · removal tests found: 0 · tautology shapes found: 0.

- Every new test states a concrete rule from `stillstats#875` or `stillstats#209`, asserts real rendered DOM or reload/load counts, and both test files carry explicit `// Limits:` headers pointing to Chrome verification.
- Gap (Finding 1, `test-every-fallback-path`): `lazy-screen.test.ts` passes `onCaughtError: () => {}` and never tests `unlessReloading` on the new `loadsAhead.size > 0` deferred reload path, which hid the false GlitchTip reporting regression.
- Hygiene (Findings 2 and 3): settle the dummy `audience` promises in `lazy-screen.test.ts:134, 146` via `onTestFinished`, and set `IS_REACT_ACT_ENVIRONMENT = true` in `app-screens-loaded-ahead.test.ts` before `mountFromBootstrap` runs.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm --filter @creator-analytics/web typecheck`, `pnpm check:private --range origin/main..HEAD`, `apps/web/test/initial-javascript.test.ts`, 145 non-DB `apps/web` test files (4,194 tests), and `pnpm test:browser` (325 steps) all pass. Full `pnpm test` (with Postgres) should be run after remediation.
- **Commit hygiene:** working tree was clean at review start (`daafd150`). After remediating Finding 1 (and optionally Findings 2–3), run `pnpm check:private --range origin/main..HEAD` before pushing.
- **Likely reviewer asks:** confirm the `unlessReloading` regression test covers both the reload-allowed case (0 reports) and the reload-guard-blocked case (1 report) when another `loadAhead()` is in flight.

## Verdict

**Not ready to open a PR as-is.**

- **Gate before opening PR:** fix **Finding 1 (MEDIUM)** in `apps/web/src/chunk-error.ts` and add its regression tests in `apps/web/src/lazy-screen.test.ts`, verified red→green against `docs/reviews/stillstats-875/repro/vitest.repro.config.ts`.
- **Optional in the same pass or follow-up:** **Findings 2 and 3 (LOW)** in `apps/web/src/lazy-screen.test.ts` and `apps/web/src/app-screens-loaded-ahead.test.ts`.

## Remediation — 2026-12-28

| Finding    | Commit                                                                           | Proof                                                                                                                                                                                         | Comments added                                                                               | Verify verdict      |
| ---------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `12555b13` a missing file is reported as an error while a background load is out | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-875/repro/vitest.repro.config.ts` (2 failed, then 2 passed), and 3 of the 5 new tests in `apps/web/src/lazy-screen.test.ts` | 2 lines in `chunk-error.ts` (React can catch the error before the timer), 6 in the test file | proved by execution |
| 2 (LOW)    | — deferred                                                                       | —                                                                                                                                                                                             | —                                                                                            | outside this pass   |
| 3 (LOW)    | — deferred                                                                       | —                                                                                                                                                                                             | —                                                                                            | outside this pass   |

The other 2 new tests (the reload guard holds the page, a render error beside a failed background load) pass on the old code too: they pin that a held report is still sent, and fail when the flush is taken out. Full suite on Node 24 before the commit: 365 files, 8,355 tests passed, 2 expected failures. Two comments in the test file were removed after that run, and the web tests around the change were run again.

### Known regressions, deferred

None.
