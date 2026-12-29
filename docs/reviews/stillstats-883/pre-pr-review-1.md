# Pre-PR review: stillstats#883 Show the channel summary's numbers before the upload markers are read

**Branch:** `stillstats-883-summary-numbers-first` vs `origin/main` (merge-base `2a9a682d113d9ccafdad8dc16db261a0cce55f98`, Merge pull request #884 from nick-vogel/stillstats-881-cache-windows)
**Reviewed at:** HEAD `ded8f3ad61ec43e68d1bece45837c75d16cf567a` (stillstats#883 Show the channel summary's numbers before the upload markers are read), clean tree at start, 24 files total, +1219 / -119
**Reviewed against:** [stillstats#883](https://github.com/nick-vogel/stillstats/issues/883), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), global review rules, `CONTEXT.md`, ADR 0023, ADR 0025
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                                                  | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Result                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Workspace build                                                        | `pnpm build` (`pnpm -r build` across 19 workspace packages)                                                                                                                                                                                                                                                                                                                                                                                                                                            | Passed                                                                                                                                                                                                                                                                                                                                                                   |
| Typecheck                                                              | `pnpm typecheck` (`pnpm -r typecheck` across all workspace packages)                                                                                                                                                                                                                                                                                                                                                                                                                                   | Passed                                                                                                                                                                                                                                                                                                                                                                   |
| Lint and test-limits                                                   | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and `pnpm exec biome check` on all touched TS/TSX files                                                                                                                                                                                                                                                                                                                                                                                     | Passed (0 errors; 0 warnings on all 20 non-screenshot touched files; pre-existing warnings only in untouched lines of `browser-walk.ts` and `stub-api.ts`)                                                                                                                                                                                                               |
| Public repository hygiene                                              | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Passed (0 findings)                                                                                                                                                                                                                                                                                                                                                      |
| Web and gateway Vitest suites                                          | `pnpm exec vitest run apps/web/src/late-upload-markers.test.ts apps/web/src/channel-summary.test.ts apps/web/src/components.test.ts apps/web/src/app.test.ts apps/web/src/app-video.test.ts apps/web/src/chart-toggles.test.ts apps/web/src/placeholder.test.ts apps/web/src/upload-markers.test.ts apps/web/src/earlier-line.test.ts apps/web/src/chart-grouping.test.ts packages/youtube-gateway/src/`                                                                                               | 16 files, 620/620 passed                                                                                                                                                                                                                                                                                                                                                 |
| API Vitest suites                                                      | `pnpm exec vitest run apps/api/src/summary-before-uploads.test.ts apps/api/src/channel-summary.test.ts apps/api/src/web-entry.test.ts apps/api/src/request-timing.test.ts apps/api/src/traces.test.ts apps/api/src/channel-history.test.ts`                                                                                                                                                                                                                                                            | 6 files, 221/221 passed                                                                                                                                                                                                                                                                                                                                                  |
| Stale-uploads and lazy-chart Vitest suites                             | `pnpm exec vitest run apps/api/src/kept-uploads.test.ts apps/web/src/lazy-charts.test.ts apps/web/src/lazy-chart-remount.test.ts`                                                                                                                                                                                                                                                                                                                                                                      | 3 files, 17/17 passed                                                                                                                                                                                                                                                                                                                                                    |
| Phase 5 API & gateway adversarial probes                               | Temporary Vitest probe against `startApi` + real Postgres + fake Google testing: (1) concurrent `/summary?uploads=when-cached` + `/videos` + follow-up `/summary` coalescing to 1 `/playlistItems` call while `/summary` answers before playlist release; (2) 7h-stale `uploads` with `uploads=when-cached` answering `uploads` in 1 request with background refresh; (3) warm numbers + cold `uploads` returning `fromCache: true`, `uploadsPending: true`, and no `uploads` entry in `Server-Timing` | All 3 scenarios held                                                                                                                                                                                                                                                                                                                                                     |
| Phase 5 Web UI probe (Compare-ON race with empty uploads)              | Preserved Vitest repro `docs/reviews/stillstats-883/repro/compare-refresh-empty-uploads.test.ts` (`happy-dom` against `App` + `fake-api.ts`)                                                                                                                                                                                                                                                                                                                                                           | Confirmed defect (Finding 2): marker rows drop from 2 to 0 when Compare refresh lands with `uploads: []` before `readLateUploads` settles                                                                                                                                                                                                                                |
| Differential check against `$BASE` (`summaryQueryOf`, `summaryViewOf`) | Temp Node script importing HEAD `apps/web/src/channel-summary.ts` and `$BASE` (`git show 2a9a682d:apps/web/src/channel-summary.ts`) over 4 query shapes and 2 summary bodies (non-empty and empty `uploads`)                                                                                                                                                                                                                                                                                           | Byte-identical across all 6 cases                                                                                                                                                                                                                                                                                                                                        |
| Phase 4.5 tautology audit                                              | Audited all 22 new tests across `apps/api/src/summary-before-uploads.test.ts`, `apps/web/src/late-upload-markers.test.ts`, and `apps/site/test/screenshot/browser-walk.ts` plus modified tests in `apps/api/src/web-entry.test.ts` against `$BASE` (`git show 2a9a682d:...`)                                                                                                                                                                                                                           | 0 removal tests; 0 tautology shapes; 1 test fails to verify the in-flight state and passes unchanged against `$BASE` (Finding 1); 4 scope-preservation tests pass at `$BASE` only because `$BASE` ignored unknown `uploads=when-cached` and are kept (see Test quality). Full Vitest run on a `$BASE` checkout not run (`git worktree add` stays out of non-Claude runs) |
| Full `pnpm test` and `pnpm test:browser`                               | Not run                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Targeted suites covered 25 files (858 tests) across every touched package; headless Chrome walk (`pnpm test:browser`) should run before merge per `apps/site/test/screenshot/browser-walk.ts`                                                                                                                                                                            |

**Overall:** The core numbers-first delivery in `stillstats#883` is solid: cold every-format summaries return numbers immediately with `uploadsPending: true`, start `uploads` in the background via `deferMisses`, coalesce cleanly across concurrent `/videos` and follow-up `/summary` requests (including the cache-lookup/gate boundary closed by `flightsOfBatches`), preserve one-format paid/ended waiting, preserve cached/stale one-request answers, and keep preload URLs aligned with client fetches. One MEDIUM test-quality finding blocks the PR: the unauthorized-user / revoked-connection test in `apps/api/src/summary-before-uploads.test.ts` never asserts that the deferred read remained held in flight while the stranger queried, so it passes unchanged against `$BASE`. Three LOW findings (a narrow Compare-ON empty-uploads layout-collapse race, a walked-past `satisfies` tightening in `routes/channel-summary.ts`, and two restating JSDoc comments) are non-blocking.

## Confirmed Issues

### 1. Unauthorized-user test never verifies the deferred read stayed in flight and passes unchanged against `$BASE` — MEDIUM

- **Location:** `apps/api/src/summary-before-uploads.test.ts:327-361`
- **Attribution:** Introduced in `ded8f3ad` (`apps/api/src/summary-before-uploads.test.ts` is a new file; absent at `$BASE` `2a9a682d`).
- **Real-world trigger:** Test-coverage gap (`tests-can-go-red`, `tautology-audit.md`): `holdPlaylist(api)` auto-releases after 1,000 ms (`L80`), and line 341 ignores the first response without asserting `uploadsPending: true` or `playlist.isHeld()`. If `uploads=when-cached` regresses to blocking (as at `$BASE`) or slows past 1 s under CI load, `holdPlaylist` silently expires before `stranger` runs, and the test still passes green without exercising an in-flight deferred read.

**Evidence** — `apps/api/src/summary-before-uploads.test.ts:339-348`:

```ts
    const playlist = holdPlaylist(api)

    await readSummary(browser, channelId, whenCached)
    const strangers = await Promise.all([
      readSummary(stranger, channelId, whenCached),
      readSummary(stranger, channelId, {}),
    ])
    playlist.release()
    await api.gateway.refreshesSettled()
```

**Failure mode** — Against `$BASE` (`2a9a682d`, where `uploads=when-cached` was ignored and `/summary` waited for the playlist), `await readSummary(browser, channelId, whenCached)` blocks until `holdPlaylist`'s 1,000 ms timer fires and releases the playlist; `strangers` then runs against an idle gateway and receives `not_connected`, `revoked` receives `connection_revoked`, and the test passes green without ever observing `uploadsPending` or an in-flight read. Compare with line 131-139 in the same file, which captures `first` and `playlist.isHeld()`.

**Recommended fix** — Capture the first response and assert both `uploadsPending: true` and that the playlist stayed held while `stranger` ran:

```diff
-    await readSummary(browser, channelId, whenCached)
+    const first = await readSummary(browser, channelId, whenCached)
     const strangers = await Promise.all([
       readSummary(stranger, channelId, whenCached),
       readSummary(stranger, channelId, {}),
     ])
+    const heldDuringStranger = playlist.isHeld()
     playlist.release()
@@
+    expect(first.body.uploadsPending).toBe(true)
+    expect(heldDuringStranger).toBe(true)
     expect(strangers.map(({ body }) => body)).toEqual([
```

**Remediation brief**

- **Design intent:** `summary-before-uploads.test.ts` proves that an in-flight deferred `uploads` read started by an authorized member never answers a non-member (RLS checks in Step 1 of `runBatch` precede singleflight joining), and that a revoked connection receives `connection_revoked` rather than `uploadsPending`. To keep that guard real, the test must prove the first request returned `uploadsPending` and the playlist remained held while `stranger` queried.
- **Full surface:** `apps/api/src/summary-before-uploads.test.ts:341-360` only.
- **Must preserve:** All existing assertions in `apps/api/src/summary-before-uploads.test.ts` (including both `strangers` receiving `not_connected` and `revoked` receiving `connection_revoked`), and the `holdPlaylist` 1,000 ms timeout guard against hangs.
- **Do not touch:** Do not weaken or delete the four scope-preservation tests at `apps/api/src/summary-before-uploads.test.ts:176-206`, `227-260`, and `307-325` (see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run apps/api/src/summary-before-uploads.test.ts` (and verify the updated test fails if `deferMisses` is temporarily removed in `apps/api/src/channel-summary.ts:437`).

---

### 2. Marker rows collapse when a Compare-ON refresh lands with empty uploads before `readLateUploads` settles — LOW

- **Location:** `apps/web/src/ChannelSummaryFigures.tsx:233-238`, `apps/web/src/ChannelSummaryFigures.tsx:652-685`
- **Attribution:** Introduced in `ded8f3ad` (`git show 2a9a682d:apps/web/src/ChannelSummaryFigures.tsx` had neither `markersPlace` nor `lateUploads`).
- **Real-world trigger:** A creator with the Compare switch turned off opens a cold channel (uploads list out of cache after 23 h) on a window with zero uploads (`uploads: []`), then switches Compare on after the background uploads read has reached the API cache and before the page's in-flight `readLateUploads` request returns. Consequence is a 1.5 to 3 rem vertical shift on a zero-upload window with no wrong numbers or lost work; attainability requires all four conditions at once, so severity is LOW.

**Evidence** — `apps/web/src/ChannelSummaryFigures.tsx:233-238`:

```tsx
  // Once held, the marker rows' place stays held, so the page never moves under them.
  const markersPlace: MarkerRowPlace | undefined = lateUploads
    ? 'kept'
    : view.uploads
      ? undefined
      : 'reading'
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-883/repro/compare-refresh-empty-uploads.test.ts`):

1. Initial `readSummary` (`uploads=when-cached`) returns `uploadsPending: true`, so `view.uploads === null`, `lateUploads === null`, and `markersPlace === 'reading'` (2 `.placeholder-upload-markers` rows rendered). `readLateUploads` starts in flight.
2. User toggles Compare on; `refreshOwed` calls `readSummary` (`uploads=when-cached`), which now hits the cached empty uploads list and returns `{ ..., uploads: [] }` (no `uploadsPending`) before `readLateUploads` settles.
3. `setRead(refreshed)` sets `read.body` with `uploads: []`, turning `uploadsOwed` from `true` to `false` and cancelling `readLateUploads` while `lateUploads` remains `null`.
4. `markersPlace` evaluates `lateUploads ? 'kept' : view.uploads ? undefined : 'reading'` to `undefined` (because `[]` is truthy), so `<UploadMarkers uploads={[]} place={undefined} />` returns `null`. Marker row count drops from `2` to `0` (`AssertionError: expected +0 to be 2`), collapsing 3 rem of height below the charts.

**Recommended fix** — Carry `uploadsOwed` and `setLateUploads` in `refreshNow`, and when a Compare refresh replaces a pending summary with one that already carries `uploads`, record `lateUploads` in the same update so `markersPlace` transitions from `'reading'` to `'kept'` instead of `undefined`:

```diff
-  const refreshNow = useRef({ owed: refreshOwed, key: readKey, setRead })
+  const refreshNow = useRef({
+    owed: refreshOwed,
+    key: readKey,
+    setRead,
+    uploadsOwed,
+    setLateUploads,
+  })
   useEffect(() => {
-    refreshNow.current = { owed: refreshOwed, key: readKey, setRead }
+    refreshNow.current = { owed: refreshOwed, key: readKey, setRead, uploadsOwed, setLateUploads }
   })
@@
       if (
         refreshed.key === refreshNow.current.key &&
         refreshNow.current.setRead === setRead &&
         refreshed.offsLanded === offsLandedNow.current &&
         !('refusal' in refreshed.body) &&
         !('error' in refreshed.body)
       ) {
+        if (refreshNow.current.uploadsOwed && 'uploads' in refreshed.body) {
+          refreshNow.current.setLateUploads({ uploads: refreshed.body.uploads ?? null })
+        }
         setRead(refreshed)
       }
```

**Remediation brief**

- **Design intent:** `ChannelSummaryFigures` holds the upload marker rows' height (`markersPlace: 'reading'` then `'kept'`) for any `readKey` whose initial summary landed with `uploadsPending: true`, so a zero-upload window or failed marker read never collapses the charts card. A Compare-ON refresh (`refreshOwed`) replaces `read` for the same `readKey` without clearing `lateUploads`; if that refresh carries `uploads` before `readLateUploads` resolves, `lateUploads` must also be populated so `markersPlace` stays `'kept'`.
- **Full surface:** `apps/web/src/ChannelSummaryFigures.tsx:652-686` and regression test in `apps/web/src/late-upload-markers.test.ts`.
- **Must preserve:**
  - When the initial summary was NOT pending (`uploadsOwed === false`), an empty `uploads: []` must keep `markersPlace === undefined` (no empty marker rows rendered; pinned by `apps/web/src/components.test.ts:1603-1604`).
  - When the Compare refresh still answers `uploadsPending: true` (`'uploads' in refreshed.body` is false), `readLateUploads` stays in flight without being re-sent or overwritten (pinned by `apps/web/src/late-upload-markers.test.ts:238-251`).
  - Changing window, format, visibility, currency, or channel changes `readKey`, so `useRequestState(readKey)` resets `lateUploads` to `null` and ignores any stale `setLateUploads` call (pinned by `apps/web/src/late-upload-markers.test.ts:205-236`).
- **Do not touch:** `apps/web/src/UploadMarkers.tsx:328-336` and `apps/web/src/MetricCharts.tsx:638-640` (already render `'reading'` / `'kept'` / `undefined` cleanly).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-883/repro/vitest.config.ts --root . docs/reviews/stillstats-883/repro/compare-refresh-empty-uploads.test.ts` (currently red: `expected +0 to be 2`; must pass green after the fix) and `pnpm exec vitest run apps/web/src/late-upload-markers.test.ts apps/web/src/components.test.ts`.

---

### 3. `repeatedSummaryRefusals` still uses `Record<string, ErrorCode>` instead of `Record<keyof ChannelSummaryQuery, ErrorCode>` — LOW

- **Location:** `apps/api/src/routes/channel-summary.ts:34-38`
- **Attribution:** Pre-existing, untouched (`git show 2a9a682d:apps/api/src/routes/channel-summary.ts` lines 33-36 already wrote `satisfies Record<string, ErrorCode>`), walked past when editing the same object in `ded8f3ad` (`leave-the-code-better`, `nearest-in-repo-precedent`).
- **Real-world trigger:** Compile-time safety only (no runtime defect today, because every key of `ChannelSummaryQuery` is present in `repeatedSummaryRefusals`). Without pinning keys to `keyof ChannelSummaryQuery`, a future parameter added to `ChannelSummaryQuery` would not trigger a typecheck error if omitted from `repeatedSummaryRefusals`, unlike `routes/videos.ts:139`, `routes/video-detail.ts:25`, `routes/retention-curves.ts:16`, and `routes/year-report.ts:16`.

**Evidence** — `apps/api/src/routes/channel-summary.ts:34-38`:

```ts
const repeatedSummaryRefusals = {
  ...repeatedChannelQueryRefusals,
  visibility: 'invalid_visibility',
  uploads: 'invalid_uploads',
} satisfies Record<string, ErrorCode>
```

**Failure mode** — Adding a new query parameter to `ChannelSummaryQuery` compiles even if `repeatedSummaryRefusals` omits it, allowing duplicate occurrences of that parameter to bypass `singleQueryOf`.

**Recommended fix** — Import `ChannelSummaryQuery` from `@creator-analytics/api-types` and tighten the `satisfies` constraint:

```diff
 import {
   type ChannelSummaryAnswer,
+  type ChannelSummaryQuery,
   type ErrorAnswer,
@@
 const repeatedSummaryRefusals = {
   ...repeatedChannelQueryRefusals,
   visibility: 'invalid_visibility',
   uploads: 'invalid_uploads',
-} satisfies Record<string, ErrorCode>
+} satisfies Record<keyof ChannelSummaryQuery, ErrorCode>
```

**Remediation brief**

- **Design intent:** Every route's `repeated*Refusals` table maps every key of its `*Query` interface from `@creator-analytics/api-types` to an `ErrorCode` so `singleQueryOf` rejects repeated query parameters in deterministic check order and the compiler enforces completeness.
- **Full surface:** `apps/api/src/routes/channel-summary.ts:1-12` and `apps/api/src/routes/channel-summary.ts:34-38`.
- **Must preserve:** Key order in `repeatedSummaryRefusals` (`window`, `from`, `to`, `format`, `visibility`, `uploads`) and all tests in `apps/api/src/channel-summary.test.ts` and `apps/api/src/summary-before-uploads.test.ts`.
- **Do not touch:** `apps/api/src/window-query.ts:63-68` (`repeatedChannelQueryRefusals` already satisfies `Record<ChannelQueryParameter, ErrorCode>`).
- **Proof:** `pnpm --filter @creator-analytics/api typecheck && pnpm exec vitest run apps/api/src/summary-before-uploads.test.ts apps/api/src/channel-summary.test.ts`.

---

### 4. Comment hygiene — LOW (aggregated)

- `packages/api-types/src/channel-summary.ts:50` — `/** The values of the summary's \`uploads\` parameter. */`→ delete (restates`export const summaryUploadsChoices = ['when-cached'] as const`immediately below`uploads?: SummaryUploadsChoice`; violates `comments-must-be-load-bearing`, introduced in `ded8f3ad`).
- `apps/web/src/UploadMarkers.tsx:306` — `/** The place to hold with no marker to show, or none. */` → delete (repeats `MarkerRowPlace`'s JSDoc 25 lines above at `UploadMarkers.tsx:273-278`; violates `comments-must-be-load-bearing`, introduced in `ded8f3ad`).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/api/src/summary-before-uploads.test.ts:176-206`, `227-260`, `307-325` (four new tests pass unchanged against `$BASE`) — cleared: they pass at `$BASE` only because `$BASE` ignored unknown `uploads=when-cached` and always waited; against HEAD, each directly guards an acceptance criterion of `stillstats#883` (cached one-request answer, omitted-parameter default, paid/ended one-format waiting for `countedVideos`, and `gateMiss` stopping `deferMisses` when `channelTotals` fails). Do not delete or weaken them.
- `packages/youtube-gateway/src/youtube-gateway.ts:639-644`, `1228-1234`, `1379-1390` (`flightsOfBatches` lifetime, cross-channel isolation, and `{ retry: true }` handling) — cleared: keys include `channelId` via `singleflightKey(channelId, entry[0])`, `flights` is removed from `flightsOfBatches` in `finally`, `seenFlights.has(existing)` prevents re-joining a settled `{ retry: true }` promise on retry, and Step 1 RLS/authority checks run before `missesByKey`.
- `packages/youtube-gateway/src/youtube-gateway.ts:1786-1806` (`deferMisses` interaction with `gateMiss`, `onRead`, `refreshesSettled`, and duplicate items in a batch) — cleared: `gateEntry` is extracted before `rest` and `gatedOut ? [] : ...` blocks deferred starts when the gate fails; `indices: []` keeps deferred reads out of `timings` / `onRead`; `followInBackground` registers the promise in `refreshes` so `refreshesSettled()` awaits it; and every duplicate index in `indices` receives `{ ok: false, pending: true }`.
- `apps/api/src/web-entry.ts:108-115` (`preloadUrlsFor` always appends `uploads=when-cached`, including when `format !== 'all'`) — cleared: matches `numbersFirstQueryOf` (`apps/web/src/channel-summary.ts:210-214`) byte-for-byte including parameter order, so `<link rel="preload" as="fetch" crossorigin="use-credentials">` matches the client's `readSummary` fetch on every format while the API gates `deferMisses` on `format === 'all'`.
- `apps/api/src/freshness.ts:61-66` (ignoring `PendingRead` in `scopedFreshnessTracker`) — cleared: a deferred read has no answer in the response, and warm numbers with cold `uploads` honestly report `fromCache: true` alongside `uploadsPending: true` (verified by Phase 5 probe 3).
- `apps/api/src/request-trace.ts:33` (`uploads: true` in `filterNames`) — cleared: required by `satisfies Record<FilterName, true>`, exposes only the parameter name (`uploads`) and never a value or ID (ADR 0023), and distinguishes numbers-first requests from marker follow-ups in traces.
- `apps/web/src/ChannelSummaryFigures.tsx:635-637` (`latestOnly` `onFail` callback beside `readLateUploads` which uses non-throwing `readAnswer`) — cleared: `latestOnly` requires its third argument by signature, and `AdminFeedback.tsx:105` / `AdminGrants.tsx:92` follow the same pattern.
- `apps/site/test/screenshot/browser-walk.ts:13815` (`pattern: '*/api/channels/*/summary?window=last28'`) — cleared: no trailing wildcard, so CDP `Fetch` intercepts only the marker follow-up request and lets the initial `window=last28&uploads=when-cached` request land.

## Minor / nits

- `apps/api/src/summary-before-uploads.test.ts:456-487`: the test is named `a read whose database scope fails is logged and reported, never an unhandled rejection, and the next read tries again`, and asserts `api.logs`, `unhandled`, and `next`, but does not assert `api.reporter.reports` (unlike `apps/api/src/kept-uploads.test.ts:262`, which covers `followInBackground`'s `reporter?.report` call for `refreshInBackground`). Adding `expect(api.reporter.reports).toContainEqual(expect.objectContaining({ message: 'A read no answer waited on failed', error: scopeFailure, context: { channelId, reads: 'uploads' } }))` would align the assertions with the test name.
- `apps/api/src/summary-before-uploads.test.ts:505-510`: the cross-process test creates `other` with `createLogger(() => {})` and no `reporter`, which is fine for its positive assertion.

## Test quality

Tests added/modified: 22 new tests (`apps/api/src/summary-before-uploads.test.ts`: 14 including `test.for` × 2; `apps/web/src/late-upload-markers.test.ts`: 7; `apps/site/test/screenshot/browser-walk.ts`: 1 across 2 widths) plus updated preload expectations in `apps/api/src/web-entry.test.ts` and type-narrowing updates in `apps/api/src/channel-summary.test.ts` · green against `$BASE`: 5 (`summary-before-uploads.test.ts:176, 194, 227, 307, 327`; 4 are valid scope-preservation guardrails that pass at `$BASE` only because `$BASE` ignored unknown `uploads=when-cached`; 1 at line 327 is Finding 1 because it omits assertions that the deferred read returned `uploadsPending` and remained held while `stranger` ran; full Vitest run on a `$BASE` worktree not run because `git worktree add` stays out of non-Claude runs) · removal tests found: 0 · tautology shapes found: 0. Both new test files carry complete `// Limits:` headers naming what `fake-google` / `happy-dom` cannot observe and the human/Chrome step that covers it (`youtube-test-limits`).

## Before opening the PR

- **CI readiness:** `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, and 25 affected Vitest files (858 tests) all passed. Run `pnpm test` (full suite on Node 24; this session ran on Node v26.3.0) and `pnpm test:browser` (headless Chrome walk covering the new `stillstats#883` layout-stability check) before opening the PR.
- **Commit hygiene:** Clean single commit (`ded8f3ad`) before this review doc and `repro/`. Keep `docs/reviews/stillstats-883/pre-pr-review-1.md` and `docs/reviews/stillstats-883/repro/` in the review trail (or drop `repro/` if Finding 2 is deferred to a follow-up ticket).
- **Likely reviewer asks:** Fix Finding 1 (MEDIUM) before opening the PR; decide whether to fix Finding 2 (LOW) in-branch or defer it; run the third-family adversarial pass required by `stillstats#883`.

## Verdict

**Not ready to open a PR** (0 CRITICAL, 0 HIGH, 1 MEDIUM, 3 LOW).

- **Gate before PR:** Fix **Finding 1 (MEDIUM)** in `apps/api/src/summary-before-uploads.test.ts:341-360` so the unauthorized-user test asserts `uploadsPending: true` and `playlist.isHeld()` while `stranger` queries.
- **Optional / follow-up:** Findings 2, 3, and 4 (all LOW) do not gate the PR.

## Remediation, 2026-12-29

| Finding    | Commit                                                                                                          | Proof                                                                                                                                                                                                                                                                                                                    | Comments added | Verify verdict             |
| ---------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | -------------------------- |
| 1 (MEDIUM) | `2dbdcbb9` stillstats#883 pre-PR review 1 finding 1: the stranger test passed without a deferred read in flight | red then green: `pnpm exec vitest run apps/api/src/summary-before-uploads.test.ts`. With the `deferMisses` line taken out of `apps/api/src/channel-summary.ts`, the old test passed and the new one failed on `uploadsPending`; with the line back, 16 passed. Full `pnpm test` on Node 24: 8456 passed, 2 expected fail | 0              | fixed, proved by execution |
| 2 (LOW)    | none, deferred                                                                                                  | none                                                                                                                                                                                                                                                                                                                     | none           | out of this pass's scope   |
| 3 (LOW)    | none, deferred                                                                                                  | none                                                                                                                                                                                                                                                                                                                     | none           | out of this pass's scope   |
| 4 (LOW)    | none, deferred                                                                                                  | none                                                                                                                                                                                                                                                                                                                     | none           | out of this pass's scope   |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- A test that needs a deferred read in flight proves it: it asserts `uploadsPending` on the first answer and `playlist.isHeld()` before the release, as the first test in `summary-before-uploads.test.ts` does.
