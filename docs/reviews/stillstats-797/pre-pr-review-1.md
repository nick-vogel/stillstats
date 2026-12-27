# Pre-PR review: stillstats#797 Remove the unneeded lines in the API and the worker

**Branch:** `stillstats-797-api-worker-lines` vs `origin/main` (merge-base `21bd815b`, "Merge pull request #792 from nick-vogel/stillstats-671-pick-insert-owner")
**Reviewed at:** HEAD `0150be61` (Merge remote-tracking branch 'origin/main' into stillstats-797-api-worker-lines, carrying `6f29f4c5`, "stillstats#797 remove the unneeded lines in the API and the worker") + 0 files with uncommitted changes, 106 files total, +979 / −3,481 (net −2,502 lines)
**Reviewed against:** issue `nick-vogel/stillstats#797` (read via `gh`), `AGENTS.md`, `README.md`, `docs/deploy.md`, `docs/release-notes.md`, `docs/adr/0024-pro-in-blocks-of-4-channels-on-the-users-subscription.md`, the global rules in `~/.claude/rules/` and `~/.claude/docs/review/rules/`, and the repo rules in `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`). Fresh whole-branch review (`--fresh`).
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                                            | Method                                                                                                                                                                                                                                   | Result                                                                                                                                        |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint                                                             | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                                                                                                                                               | green (exit 0; 0 errors, 0 `test-limits` violations; pre-existing warnings elsewhere in repo)                                                 |
| Typecheck                                                        | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                   | green (exit 0 across all workspace packages)                                                                                                  |
| Build                                                            | `pnpm build` (`pnpm -r build`)                                                                                                                                                                                                           | green (exit 0 across all workspace packages)                                                                                                  |
| Public-repository privacy check                                  | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                  | green (exit 0 for both)                                                                                                                       |
| Affected app and package suites                                  | `pnpm test apps/api apps/worker packages/api-types packages/database` (real Postgres harness)                                                                                                                                            | green: 116 files passed, 2,225 passed, 1 expected fail (Node v26.3.0 engine warning)                                                          |
| Tooling suite                                                    | `pnpm test:tooling`                                                                                                                                                                                                                      | green: 11 files passed, 300 passed                                                                                                            |
| Eval and browser suites (`pnpm test:evals`, `pnpm test:browser`) | Not run: no eval or site/web UI files changed in this branch                                                                                                                                                                             | not run                                                                                                                                       |
| Full `$BASE` checkout oracle (Phase 4.5)                         | Not run as a full base checkout (`git worktree add` stays out of non-Claude runs); ran `cold-cache-walk.ts` extracted via `git show 21bd815b:apps/api/src/cold-cache-walk.ts` in `mktemp -d` against the new `walk` test's HTTP 500 case | red at `$BASE`: logged `skipped: the channel lists no video` (0 matches for `/skipped: no video list answered/`); green at HEAD               |
| Finding 1 proof (`request-timing.test.ts` coverage loss)         | `node docs/reviews/stillstats-797/repro/request-timing-coverage.mjs` (runs real Vitest on `apps/api/src/request-timing.test.ts` with in-memory Vite mutations of `apps/api/src/request-timing.ts`)                                       | red at HEAD (exit 1): both `close()` guard removal and single-pass `drain()` survived all 28/28 tests                                         |
| Finding 2 proof (`answer-types.ts` remaining stale fixtures)     | `node docs/reviews/stillstats-797/repro/answer-types-stale-fixtures.mjs` (runs `tsc` after fixing only the indicted property on `wrongType`, `googleFormatName`, `summaryAfterPublish`)                                                  | red at HEAD (exit 1): 3 `TS2739`/`TS2741` errors for missing `subscribersGained`, `averageViewDuration`, and `privacy`                        |
| Previous release compatibility (`2026.12.26.1`)                  | `git show 2026.12.26.1:apps/web/src/App.tsx` checked for billing routes                                                                                                                                                                  | held: `2026.12.26.1` already calls `/api/me/checkout` and `/api/me/portal`; no callers of `/api/channels/:channelId/{checkout,portal}` remain |

**Overall:** Almost all of the ~2,502-line cleanup across `apps/api` and `apps/worker` is sound: the runtime simplifications preserve behaviour, the four requested bug fixes (cold cache walk skip reason, real Better Auth ID check in `sign-in.test.ts`, stale shared-database comments, and the four silently-passing object-level checks in `answer-types.ts`) landed cleanly, and lint, typecheck, build, privacy checks, and all 116 affected test files are green. One branch-introduced **MEDIUM** defect blocks the PR: `apps/api/src/request-timing.test.ts` deleted the only two regression tests guarding `close()` against post-close `record()` calls and `settled()` draining sub-batch rows buffered during an in-flight flush, directly violating issue #797's test-removal rule. Two **LOW** items (three remaining stale literals in `apps/api/test/answer-types.ts` and two comment-hygiene slips in `apps/api/src/video-history.ts` and `apps/api/src/video-list.test.ts`) are also quick to clean up before opening the PR. Zero CRITICAL or HIGH defects were found.

## Confirmed Issues

### 1. Deleting `close()` and `settled()` tests leaves `createRequestTimingWriter` shutdown and sub-batch drain unguarded — MEDIUM

- **Location:** `apps/api/src/request-timing.test.ts:1051-1113` (guarding `apps/api/src/request-timing.ts:121,137-140,144,171-175`)
- **Attribution:** introduced in `6f29f4c5` (`stillstats#797 remove the unneeded lines in the API and the worker`). `git show 21bd815b:apps/api/src/request-timing.test.ts` shows both tests on `$BASE` at line 1092 (`settled flushes rows buffered below batchSize while a flush was in flight`) and line 1210 (`record keeps nothing and starts no flush once close has started`); `git log --oneline --reverse -S'record keeps nothing and starts no flush once close has started' 21bd815b..HEAD` names only `6f29f4c5`.
- **Real-world trigger:** Issue #797 explicitly requires: "A test goes only when another test still fails for the same regression, or when `.claude/rules/testing.md` says it should not exist." Neither test violates `.claude/rules/testing.md`, and `apps/api/src/request-timing.test.ts` is the sole test file for `createRequestTimingWriter`. In production (`apps/api/src/server.ts`), `timingWriter.close()` runs during `SIGTERM`/`SIGINT` shutdown before the Postgres pool closes; without a test calling `record()` during and after `close()`, removing `if (closed) return`, `!closed &&`, and `buffer.length = 0` passes the full suite while allowing shutdown races against a closing pool. Likewise, callers relying on `settled()` to drain rows buffered below `batchSize` while a flush is in flight have no test catching a single-pass `drain()`.

**Evidence**

```ts
// apps/api/src/request-timing.ts:121, 137-144, 170-176
      })().finally(() => {
        inFlight = null
        if (!closed && succeeded && buffer.length >= batchSize) {
          void startFlush()
        }
      }),
// ...
  async function drain(): Promise<void> {
    while (inFlight || buffer.length > 0) {
      await (inFlight ?? startFlush())
    }
  }
// ...
    record({ finishedAt, method, route, status, totalMs, reads }) {
      if (closed) return
```

In `apps/api/src/request-timing.test.ts`, every remaining `writer.close()` call (lines 862, 1005, 1047, 1109) runs only in a `finally` cleanup block with no subsequent `record()`, and every remaining in-flight test either uses `batchSize: 1` (lines 676, 799), fills `batchSize` (line 978), or triggers the periodic timer and awaits `secondFlushFinished` before calling `writer.settled()` (lines 1096–1099).

**Failure mode**

Running `node docs/reviews/stillstats-797/repro/request-timing-coverage.mjs` transforms `apps/api/src/request-timing.ts` in memory and executes `apps/api/src/request-timing.test.ts` against Postgres:

- Mutation 1 (removing `if (closed) return`, `!closed &&`, and `buffer.length = 0`): **28/28 tests pass** (mutation survives).
- Mutation 2 (replacing `while (inFlight || buffer.length > 0)` in `drain()` with single-pass `if (inFlight) await inFlight; else if (buffer.length > 0) await startFlush()`): **28/28 tests pass** (mutation survives).

**Recommended fix**

Restore both tests in `apps/api/src/request-timing.test.ts` at the end of `describe('seam 6: API requests persist their timing rows in batches (stillstats#709)', ...)`, using `Promise.withResolvers<void>()` like the surrounding tests:

```diff
--- a/apps/api/src/request-timing.test.ts
+++ b/apps/api/src/request-timing.test.ts
@@ -1110,4 +1110,80 @@ describe('seam 6: API requests persist their timing rows in batches (stillstats#
       vi.useRealTimers()
     }
   })
+
+  test('settled flushes rows buffered below batchSize while a flush was in flight', async ({
+    web,
+    clock,
+  }) => {
+    clock.set(noonToday)
+    const { promise: firstFlushBlocked, resolve: releaseFirstFlush } = Promise.withResolvers<void>()
+    let flushCalls = 0
+    const writer = createRequestTimingWriter({
+      database: {
+        asAnonymous: async (work) => {
+          flushCalls += 1
+          if (flushCalls === 1) await firstFlushBlocked
+          return web.asAnonymous(work)
+        },
+      },
+      reporter: recordingReporter(),
+      batchSize: 2,
+      flushIntervalMs: 3_600_000,
+    })
+
+    try {
+      writer.record(sampleTiming('/api/one', 1))
+      writer.record(sampleTiming('/api/two', 2))
+      writer.record(sampleTiming('/api/three', 3))
+      expect(flushCalls).toBe(1)
+
+      const settled = writer.settled()
+      releaseFirstFlush()
+      await settled
+
+      expect(flushCalls).toBe(2)
+      expect((await storedTimingsOf(web)).map(({ route }) => route)).toEqual([
+        '/api/one',
+        '/api/two',
+        '/api/three',
+      ])
+    } finally {
+      releaseFirstFlush()
+      await writer.close()
+    }
+  })
+
+  test('record keeps nothing and starts no flush once close has started', async ({
+    web,
+    clock,
+  }) => {
+    clock.set(noonToday)
+    const { promise: firstFlushBlocked, resolve: releaseFirstFlush } = Promise.withResolvers<void>()
+    let flushCalls = 0
+    const writer = createRequestTimingWriter({
+      database: {
+        asAnonymous: async (work) => {
+          flushCalls += 1
+          if (flushCalls === 1) await firstFlushBlocked
+          return web.asAnonymous(work)
+        },
+      },
+      reporter: recordingReporter(),
+      batchSize: 1,
+      flushIntervalMs: 3_600_000,
+    })
+
+    try {
+      writer.record(sampleTiming('/api/before-close', 1))
+      expect(flushCalls).toBe(1)
+
+      const closing = writer.close()
+      writer.record(sampleTiming('/api/during-close', 2))
+      releaseFirstFlush()
+      await closing
+
+      writer.record(sampleTiming('/api/after-close', 3))
+      await new Promise((resolve) => setImmediate(resolve))
+      await writer.settled()
+
+      expect(flushCalls).toBe(1)
+      expect((await storedTimingsOf(web)).map(({ route }) => route)).toEqual(['/api/before-close'])
+    } finally {
+      releaseFirstFlush()
+      await writer.close()
+    }
+  })
 })
```

**Remediation brief**

- **Design intent:** `createRequestTimingWriter` (`apps/api/src/request-timing.ts`) buffers timing rows in memory with at most one flush in flight. `settled()` loops until both `inFlight` and `buffer` are empty so callers can await every recorded row even when the trailing buffer sits below `batchSize`. `close()` flips `closed = true`, cancels the interval timer, drops buffered rows, refuses any `record()` call arriving during or after `close()`, and awaits the single in-flight flush so graceful shutdown never starts a new Postgres insert against a closing pool.
- **Full surface:** `apps/api/src/request-timing.test.ts:1051-1113` (append both tests inside `describe('seam 6: API requests persist their timing rows in batches (stillstats#709)', ...)`). No production file needs changes.
- **Must preserve:** All 28 existing tests in `apps/api/src/request-timing.test.ts` (including the fake-timer periodic-tick test at line 1051, which must keep `vi.useRealTimers()` in its `finally` block so subsequent tests run on real timers), and `finally` cleanup (`releaseFirstFlush()` + `await writer.close()`) in both restored tests.
- **Do not touch:** Leave `apps/api/src/request-timing.ts` untouched, and do not restore the two deleted `with errorTrackingReporter` tests (reviewed and dismissed below: `errorTrackingReporter` logging is already covered by `packages/reporter/src/index.test.ts`).
- **Proof:** `node docs/reviews/stillstats-797/repro/request-timing-coverage.mjs` (fails on HEAD with exit 1 because both mutations survive; must exit 0 after remediation) and `pnpm test apps/api/src/request-timing.test.ts` (must pass all 30 tests).

### 2. Three remaining fixtures in `apps/api/test/answer-types.ts` still omit required fields — LOW

- **Location:** `apps/api/test/answer-types.ts:38-52` (`wrongType`), `apps/api/test/answer-types.ts:90-119` (`googleFormatName`), `apps/api/test/answer-types.ts:184-198` (`summaryAfterPublish`)
- **Attribution:** pre-existing, exposed (half-fixed in `6f29f4c5`, violating `whole-surface-of-a-change`). `git show 21bd815b:apps/api/test/answer-types.ts` shows all three fixtures already lacked those fields at base (lines 36, 86, 180). Commit `6f29f4c5` updated `missingField`, `rowWithoutScheduled`, `revenueWithoutNoFormatAmount`, and `wrongChannel`, leaving these three behind.
- **Real-world trigger:** Developer or reviewer maintaining `apps/api/test/answer-types.ts` (no user path; capped at LOW). Because these three fixtures put `@ts-expect-error` on the individual property line (`fetchedAt`, `format`, `window`), widening that property's type still emits `TS2578: Unused '@ts-expect-error' directive` (verified by widening `fetchedAt` to `string | Date`), so they do not silently mask a regression today. However, TypeScript suppresses missing-property diagnostics on an object literal that already has a property-level error, leaving three invalid fixtures that fail for unrelated missing properties whenever the indicted property is fixed.

**Evidence**

```ts
// apps/api/test/answer-types.ts:38-52 (missing subscribersGained and averageViewDuration)
export const wrongType = {
  window: 'lifetime',
  format: 'all',
  engagedViews: 1,
  views: 1,
  estimatedMinutesWatched: 1,
  revenue: { refusal: 'consent_missing' },
  daily: [],
  uploads: [],
  lastProcessedDay: '2026-10-04',
  creationDay: '2019-02-28',
  // @ts-expect-error The web app reads a date as an ISO string, never a Date.
  fetchedAt: new Date(),
  fromCache: false,
} satisfies ChannelSummaryAnswer
```

`googleFormatName` (lines 90–119) similarly omits `privacy: 'public'` on its `VideoRow`, and `summaryAfterPublish` (lines 184–198) omits `subscribersGained` and `averageViewDuration` on `ChannelSummaryAnswer`.

**Failure mode**

Running `node docs/reviews/stillstats-797/repro/answer-types-stale-fixtures.mjs` fixes only the three indicted properties (`fetchedAt`, `format`, `window`) in a temporary copy and runs `tsc`, which still exits non-zero with three unrelated diagnostics: `TS2739` missing `subscribersGained, averageViewDuration` on `wrongType` and `summaryAfterPublish`, and `TS2741` missing `privacy` on `googleFormatName`.

**Recommended fix**

```diff
--- a/apps/api/test/answer-types.ts
+++ b/apps/api/test/answer-types.ts
@@ -41,6 +41,8 @@ export const wrongType = {
   engagedViews: 1,
   views: 1,
   estimatedMinutesWatched: 1,
+  subscribersGained: 1,
+  averageViewDuration: 1,
   revenue: { refusal: 'consent_missing' },
   daily: [],
   uploads: [],
@@ -98,6 +100,7 @@ export const googleFormatName = {
       durationSeconds: null,
       publishedAt: null,
       scheduled: false,
+      privacy: 'public',
       // @ts-expect-error The web app knows the product's formats, never Google's content types.
       format: 'shorts',
       engagedViews: 0,
@@ -188,6 +191,8 @@ export const summaryAfterPublish = {
   engagedViews: 0,
   views: 0,
   estimatedMinutesWatched: 0,
+  subscribersGained: 0,
+  averageViewDuration: 0,
   revenue: { refusal: 'consent_missing' },
   daily: [],
   uploads: [],
```

**Remediation brief**

- **Design intent:** Every export in `apps/api/test/answer-types.ts` should be valid under its `satisfies` target except for the single defect named by its `@ts-expect-error` comment, so type-checking isolates the exact contract under test.
- **Full surface:** `apps/api/test/answer-types.ts:38-52` (`wrongType`), `apps/api/test/answer-types.ts:90-119` (`googleFormatName`), and `apps/api/test/answer-types.ts:184-198` (`summaryAfterPublish`). All 14 other exports in `apps/api/test/answer-types.ts` were checked by mutation and already fail only on their indicted defect.
- **Must preserve:** Keep every `@ts-expect-error` directive and its target line intact, and keep `pnpm --filter @creator-analytics/api typecheck` green.
- **Do not touch:** Leave the other 14 exports in `apps/api/test/answer-types.ts` and the type definitions in `packages/api-types` untouched.
- **Proof:** `node docs/reviews/stillstats-797/repro/answer-types-stale-fixtures.mjs` (fails on HEAD with 3 missing-property errors; must exit 0 after remediation) and `pnpm --filter @creator-analytics/api typecheck` (must pass).

### 3. Comment hygiene — LOW (aggregated)

- `apps/api/src/video-history.ts:281-293` — stray duplicate `/**` on line 281 and truncated JSDoc on `countedDaysOf` starting mid-sentence (`* day, or in a calendar window or lifetime...`) after inserting `videoRangeOf` inside the old comment → remove the stray `/**` on line 281 and restore `countedDaysOf`'s opening JSDoc line (`* The days a video's history numbers count: its whole window after publish, none with no publish`).
- `apps/api/src/video-list.test.ts:1355` — `// The same 1,200 uploads and slices.` fused immediately below the paragraph describing those 1,200 uploads and slices after the intervening test was deleted → drop the orphaned `The same 1,200 uploads and slices.` sentence and merge the two comment paragraphs into one.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/api/src/activity-days.ts:29` removing `try/catch` around `await next()` — Hono's `compose` (`apps/api/node_modules/hono/dist/compose.js`) catches every `Error` inside `dispatch(i + 1)` and runs `onError` before `await next()` resolves, so the removed `try/catch` never ran for thrown `Error` instances; `recorded` still attaches its rejection handler eagerly so no unhandled rejection can leak.
- `apps/api/src/routes/billing.ts:225` early-returning `if (!billing) return` instead of per-route 404 guards — `apps/api/src/app.ts:521` registers `signedIn.all('*', (c) => c.json({ error: 'not_found' } satisfies ErrorAnswer, 404))` behind the `signedIn` auth middleware, so unauthenticated requests still get 401 and authenticated requests still get 404 `{ error: 'not_found' }`.
- Removal of legacy `POST /api/channels/:channelId/checkout` and `POST /api/channels/:channelId/portal` routes — Pro Blocks shipped in `2026.11.30` (10 releases ago); `git show 2026.12.26.1:apps/web/src/App.tsx` confirms the previous release already calls `/api/me/checkout` and `/api/me/portal`, zero callers remain in the codebase, and `README.md`, `packages/api-types/src/billing.ts`, and `checkout.test.ts`/`portal.test.ts` were updated consistently (remember to keep the `removes: true` note for the next release note).
- `apps/api/src/app.ts:539` simplifying `if (response) ... else c.header(...)` to `response?.headers.set(...)` — `@hono/node-server/dist/serve-static.mjs` always returns `c.body(...)` (a `Response`) whenever it does not call `next()` (which sets `missing = true` and returns early).
- `apps/api/src/flags.ts:34` dropping the `defaults` map in favour of `values[name] ?? false` — `FlagDefinition` (`packages/api-types/src/flags.ts:6-24`) types `default: false` as a literal on both `ReleaseFlag` and `OpsFlag`.
- `apps/api/src/video-list.ts:161` always calling `readBatch(restQueries)` even when `queries.length === 1` — `readManyThrough` (`packages/youtube-gateway/src/youtube-gateway.ts:1164`) short-circuits immediately on `items.length === 0` with zero database or Google calls.
- `apps/api/src/sponsor-report.ts:196` passing `publishDay` instead of `awaiting ? null : publishDay` to `sponsorPartialOf` — `daysProcessedSince` (`packages/api-types/src/days.ts:143-146`) already clamps `Math.max(0, daysFrom(publishDay, lastProcessedDay) + 1)` to `0` whenever `awaiting` is true.
- `apps/api/src/routes/{preferences,saved-layouts,sponsor-report,year-report-metrics}.ts` replacing `jsonOf(await c.req.text())` with `await c.req.json().catch(() => undefined)` — Hono's `bodyLimit` middleware (`apps/api/node_modules/hono/dist/middleware/body-limit/index.js`) enforces `maxSize` and throws 413 before calling `next()`, so `.catch(() => undefined)` mirrors `routes/events.ts` and `routes/feedback.ts` and cannot swallow 413.
- `apps/api/src/billing.ts:383,566,575` using `schedule && idOf(schedule)`, `latest && idOf(latest)`, and `payment && idOf(payment)` — Stripe's `Subscription.schedule` is `string | Stripe.SubscriptionSchedule | null` (matching `packages/fake-stripe/src/index.ts:170,279,1450`), and `pendingAddOf` immediately checks `if (!invoiceId)` and `if (!paymentIntentId)`.
- `apps/api/Dockerfile` and `apps/worker/Dockerfile` runtime-env comments — `docs/deploy.md`, "Dokploy" lists every API runtime env var accurately (including `OPENPANEL_WEB_CLIENT_ID`), and `apps/worker/Dockerfile` now lists `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `TOKEN_ENCRYPTION_KEYS` matching `apps/worker/src/worker.ts:51-54`.
- `apps/api/src/perf-pull.ts:515` removing the custom `EEXIST` re-wrap in `writePerfPull` — `writeFile(..., { flag: 'wx' })` still prevents overwriting and throws Node's `EEXIST` with the file path, verified by `apps/api/src/perf-pull.test.ts:720`.
- Deleted tests verified covered elsewhere or excluded by `.claude/rules/testing.md` / `tests-state-a-rule`:
  - `apps/api/src/flag-values.test.ts` (4 `setFlagValue` tests) — covered in `apps/api/src/flags-command.test.ts:78-112`.
  - `apps/api/src/web-entry.test.ts` (`a failed index.html read resets the cache`) — duplicate of `loadIndexHtml recovers after an initial missing index.html error` at line 371 of the same file.
  - `apps/api/src/connect.test.ts` & `apps/api/src/revenue-consent.test.ts` (`withholdIdTokenSubject`, `malformIdToken`) — covered in `packages/token-vault/src/token-vault.test.ts:681-715`, while `without a refresh token` still tests the API's log line in both files.
  - `apps/api/src/subscription-revenue.test.ts` (OpenPanel ID/UA/IP privacy test) — `receiveSubscriptionPayment` and `receiveTip` both call `eventRelay.sendServerEvent({ name: 'revenue', __revenue, currency })`, whose header/body privacy is tested in `apps/api/src/stripe-events.test.ts:325-342` (and `subscription-revenue.test.ts` asserts the exact OpenPanel payload shape).
  - `apps/api/src/video-detail.test.ts` (unprocessed/scheduled `sincePublish` and revenue tests, `no countries` test) — covered by `apps/api/src/video-detail.test.ts:473,520` and `apps/api/src/video-revenue.test.ts:1022-1095`; `no countries` was an absence/removal test (`tests-can-go-red`).
  - `apps/api/src/feedback.test.ts` (type label copy tests, 255-char `replyTo`, 429 no-email) — wording tests violate `.claude/rules/testing.md` rule 2 and `tests-state-a-rule`; 254/255 length is covered in `packages/api-types/src/feedback.test.ts:41-46`; 429 and 400 share the same `if ('refusal' in outcome) return ...` branch before `feedbackNotifier.notify` (`apps/api/src/routes/feedback.ts:30-37`).
  - `apps/api/src/request-timing.test.ts` (2 `with errorTrackingReporter` log-line tests) — `errorTrackingReporter` logging is covered by `packages/reporter/src/index.test.ts:124`.
  - `apps/worker/test/worker.test.ts` (`STILLSTATS_ENVIRONMENT` unset/unknown) — `deploymentOf` is covered by `packages/releases/test/deployment.test.ts:40-42` and called first by `readWorkerBootConfig`.
  - `apps/api/src/video-list.test.ts` (`twenty list requests in flight at once` and its non-Google `// Limits:` note) — the deleted comment explicitly noted it was a non-deterministic smoke test whose deterministic guards live in `packages/database/test/scopes.test.ts`; no Google `// Limits:` header (`.claude/rules/youtube-test-limits.md`) was removed (verified by `node lint/test-limits.mjs`).
  - `apps/api/src/saved-layouts.test.ts` (`isLayoutNameTaken` unit tests) — covered immediately below via route tests (`name` -> 409, `id` -> 500).
  - `apps/api/src/video-list.test.ts` & `apps/api/src/video-detail.test.ts` (`ytimg.com` regex checks) — exact `https://i.ytimg.com/...` URLs are asserted verbatim at `video-list.test.ts:112-166` and `video-detail.test.ts:138-149`, and CSP host rules live in `packages/visual-system/test/content-security-policy.test.ts:34-51`.
  - `apps/api/src/preferences.test.ts` (individual field round-trip tests and `VEF` currency) — covered by `every value the shared types allow is saved and read back` (`preferences.test.ts:319`) and the consolidated `chartChoice` `test.for` (`preferences.test.ts:380`).
  - `apps/api/src/video-history.test.ts` (`leaves out an upload younger than the window`) — exercises the same `heldCountOf(...) === videoWindowDays[window]` predicate already covered at `video-history.test.ts:175`.
  - `apps/api/src/channel-summary.test.ts` & `apps/api/src/video-revenue.test.ts` (old pre-versioned cache key migration tests) — `channelDailySeries:v2`, `videoRevenue:v2`, and `videoDailyRevenueRows:v2` shipped in prior releases.

## Minor / nits

- `apps/api/src/audience.test.ts:654` and `apps/api/src/feedback.test.ts:448` each remain wrapped in a single-row `test.for([...])` after trimming their other rows; plain `test(...)` reads cleaner.
- `apps/api/src/routes/billing.ts:227,268`: `startCheckout` and `openPortal` each have one caller after removing the legacy channel aliases, though keeping them as named handlers is readable.

## Test quality

- Tests added: 2 new tests (`apps/api/src/cold-cache-walk.test.ts:359` `test.each` with 2 cases; `apps/api/src/sign-in.test.ts:160` moved from `support.test.ts` to run real Better Auth instead of `randomUUID()`), plus consolidated `test.for` cases and route-inventory assertions (`apps/api/src/sign-in.test.ts:531,565-566`).
- Green against `$BASE` (assert nothing new): 0 vacuous new tests. The new `cold-cache-walk.test.ts` `500` case was executed against `$BASE`'s `cold-cache-walk.ts` (`git show 21bd815b:apps/api/src/cold-cache-walk.ts`) and failed red as expected (`skipped: the channel lists no video` instead of `skipped: no video list answered`). `sign-in.test.ts:160` passes against `$BASE`'s Better Auth (it replaces `support.test.ts:128`, which previously tested `randomUUID()` rather than Better Auth, asserting an external Stripe `client_reference_id` format contract rather than a new branch behaviour). Full base-checkout runs of the remaining modified test files were not run (`git worktree add` stays out of non-Claude runs).
- Tautology / removal shapes found: 0 in added tests. (Coverage loss from deleted tests is tracked in Confirmed Issue 1; stale type-check fixtures in `answer-types.ts` are tracked in Confirmed Issue 2.)

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `pnpm test:tooling`, and all 116 test files in `apps/api`, `apps/worker`, `packages/api-types`, and `packages/database` pass. Note: local checks ran on Node `v26.3.0` (engine specifies `>=24.22.1 <25`); CI runs on Node 24.
- **Commit hygiene:** Working tree had 0 uncommitted changes before this review. Remediate Finding 1 (and optionally Findings 2–3) via `/pr-review-remediate docs/reviews/stillstats-797/pre-pr-review-1.md`.
- **Likely reviewer asks:** Issue #797 requires the PR body to give the net lines removed (`-2,502` on current HEAD, updated after remediation) and name every December 2026 audit finding in `apps/api` and `apps/worker` that was left in place, with the reason. Also keep the `removes: true` note in the PR description for the removed `/api/channels/:channelId/checkout` and `/api/channels/:channelId/portal` routes so `/release-notes` marks the next release accurately (`docs/release-notes.md`).

## Verdict

**Not ready to open PR** — fix **Confirmed Issue 1 (MEDIUM)** (`apps/api/src/request-timing.test.ts` missing `close()` and `settled()` regression tests) before opening the PR. Confirmed Issues 2 and 3 (**LOW**) are small and worth folding in during remediation, or can be tracked as follow-ups.

## Remediation, 2026-12-27

| Finding    | Commit                                                                                                           | Proof                                                                                                                                                                                         | Comments added | Verify verdict             |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | -------------------------- |
| 1 (MEDIUM) | `aeb1aa0b` stillstats#797 pre-PR review 1 finding 1: restore the tests for the timing writer's close and settled | red then green: `node docs/reviews/stillstats-797/repro/request-timing-coverage.mjs` (both mutations survived, then both caught); `pnpm test apps/api/src/request-timing.test.ts` (30 passed) | 0              | fixed, proved by execution |
| 2 (LOW)    | none, deferred                                                                                                   | none                                                                                                                                                                                          | none           | out of this pass's scope   |
| 3 (LOW)    | none, deferred                                                                                                   | none                                                                                                                                                                                          | none           | out of this pass's scope   |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Coverage of `createRequestTimingWriter`: restore the two deleted tests, with `Promise.withResolvers` as the tests around them use, and leave `request-timing.ts` unchanged.
