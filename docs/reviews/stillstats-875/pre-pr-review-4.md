# Pre-PR review: stillstats#875 Open a video or Audience without React's 300 ms hold (adversarial, the interrupted run)

**Branch:** `stillstats-875-lazy-screen-hold` vs `origin/main` (merge-base `eca1fc7f`)
**Reviewed at:** HEAD `810bd46f31647a46661497732c3af6db3771afe5`
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass, stopped by its usage limit before it wrote a report

The first run of the adversarial pass left two reproductions and no report. The second run ([pre-pr-review-3.md](pre-pr-review-3.md), Gemini 4 Neon) found no break. It cleared the first finding's path by reading the code (its attack 14) and names neither reproduction. Both were then run again on the same HEAD, and both fail. This doc records them, so the fix and its re-check go through the gate.

## Confirmed Issues

### 1. A click on a screen whose background load failed shows the error in place of a reload, while the other background load is on its way — MEDIUM

- **Location:** `apps/web/src/chunk-error.ts`, `failedAhead` and the timer in `installPreloadErrorHandler`
- **Attribution:** introduced in `daafd150`. On `origin/main` nothing loads in the background, so the click's own failure reloads the page.
- **Real-world trigger:** the file of one screen arrives cut short with a success status, the other screen's file is still on its way on a slow connection, and the creator clicks the first screen. MEDIUM, capped for how rare that is.

**Evidence**

```ts
if (!failedAhead.has(event.payload)) reloadOnce()
```

**Failure mode**

A browser keeps a module that failed to parse and rejects every later import of it with the same error object. The background load puts that object in `failedAhead`, and nothing takes it out. The click's import then fails with the same object, so the handler takes it for the background load's failure and does not reload. In Chrome: 1 page load where 2 are expected, both events carry the same `SyntaxError`, the alert shows, and no reload time is stored.

**Recommended fix**

Let each failed background load excuse one event, not every later one with the same error. Mind two background loads that fail on one file both import: today's build gives `VideoDetail` and `Audience` only files the first screen has loaded already in common, but that is the bundler's choice and can change. Two events would then carry one error object, and neither may reload the page. A set that forgets the error at the first event would reload on the second. A count for each error would not.

**Remediation brief**

- **Design intent:** a background failure reloads nothing and shows nothing. A failure of a file the creator asked for reloads the page once, inside the guard's window.
- **Must preserve:** the held error reports of review 1's fix, the reload guard, and the click that takes over a background load on its way.
- **Do not touch:** `lazy-screen.tsx`'s one pick per mount, the `<Suspense>` wrappers, `ChunkErrorBoundary`, the budget number.
- **Proof:** build the web app, then `node docs/reviews/stillstats-875/repro/retry-cached-error.mjs` exits 0. Add tests to the suite for the same error object on a later click, and for two background loads that fail with one shared error.

### 2. The signed-out test fails when the tests of its file run in another order — LOW

- **Location:** `apps/web/src/app-screens-loaded-ahead.test.ts:54`
- **Attribution:** introduced in `daafd150`.
- **Failure mode:** the test expects no load to have started, but the count holds the loads of a test that ran before it. In the file's own order it passes.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-875/repro/vitest.order.config.ts --root .` fails with 2 loads where 0 are expected.
- **Recommended fix:** a comment above the test says it must run first, since a screen's file loads once a page. A file of its own for this test would hold in any order.

## Reviewed and Dismissed

None. The run ended before it recorded what held.

## Verdict

One MEDIUM merge blocker and one LOW follow-up.

## Remediation: 2026-12-28

| Finding    | Commit                                                                                                   | Proof                                                                                                                                                                          | Comments added                                                                                                                           | Verify verdict      |
| ---------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `34cc9f45` a click on a file that failed to parse in the background shows the error in place of a reload | red→green: `node docs/reviews/stillstats-875/repro/retry-cached-error.mjs` after a build (1 page load, then 2), and the later-click test in `apps/web/src/lazy-screen.test.ts` | 5 lines in `chunk-error.ts` in place of 1 (a browser fails each import of a file that does not parse with one error), 1 in the test file | proved by execution |
| 2 (LOW)    | deferred                                                                                                 |                                                                                                                                                                                |                                                                                                                                          | outside this pass   |

The second new test, two background loads that fail with one shared error, passes on the old code too: it pins that neither reloads the page, and fails when the error is forgotten at its first event.

Must preserve, checked on the fixed code: `vitest.repro.config.ts` of this folder (held error reports, 2 passed), `lazy-screen-hold.ts missing` in Chrome (a click on a file that is still gone reloads once, and so does a click that takes over a load that then fails), and `chunk-error.test.ts` (reload guard). Full suite on Node 24: 365 files, 8,357 tests passed, 2 expected failures. Lint and type check pass.

### Known regressions, deferred

None.

## Approach decisions

- A failed background load excuses one `vite:preloadError` event. `failedAhead` counts the failures for each error object, and the handler's timer takes one off for each event it excuses.
