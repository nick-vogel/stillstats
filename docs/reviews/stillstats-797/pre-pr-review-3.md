# Pre-PR review: stillstats#797 Remove the unneeded lines in the API and the worker (adversarial)

**Branch:** `stillstats-797-api-worker-lines` vs `origin/main` (merge-base `220741bfee4530381874c1c7ca98c8950a693b93`, Merge pull request #807 from nick-vogel/stillstats-671-log-values)
**Reviewed at:** HEAD `d1fadcb56fb1b38be1a2ca4e79614bfc06c322b9` (stillstats#797 pre-PR review 2, heading in the template's form) + 0 files with uncommitted changes, 0 untracked files, 110 files total (44 non-test source/config/helper files, 62 test files, 4 audit-trail files under `docs/reviews/stillstats-797/` excluded from the attack), +1582 / −3435
**Reviewed against:** stillstats#797, parent epic stillstats#793, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`)
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                            | Method                                                                                                                                                                                                                                                                                                | Result                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and baseline                                                                                                            | Verified `origin` remote (`nick-vogel/stillstats.git`), clean working tree, HEAD `d1fadcb5`, merge-base `220741bf`, and commit objects via `git cat-file -t`                                                                                                                                          | Correct repo and branch                                                                                                                       |
| Public repository check                                                                                                          | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                        | Passed                                                                                                                                        |
| Typecheck and lint                                                                                                               | `pnpm typecheck && pnpm lint` (including `node lint/test-limits.mjs`)                                                                                                                                                                                                                                 | Passed                                                                                                                                        |
| Targeted API and worker suites                                                                                                   | `pnpm exec vitest run` over 15 changed API and worker test files (`activity-days`, `add-block`, `checkout`, `cold-cache-walk`, `flag-values`, `flags`, `perf-pull`, `portal`, `remove-block`, `sponsor-report`, `video-history`, `web-entry`, `deleted-videos`, `reporting-jobs`, `retention-curves`) | 15 files, 437 tests passed                                                                                                                    |
| A. `apps/api/test/answer-types.ts` single-slip check                                                                             | Fixed only the single error described by each `@ts-expect-error` across all 17 fixtures and ran `tsc -p` against `apps/api/tsconfig.json`                                                                                                                                                             | Broke, issue 2 (3 of 17 fixtures still fail `tsc` on unrelated missing fields)                                                                |
| B. `apps/api/src/activity-days.ts` rejection and concurrency                                                                     | Mounted `recordActivityDay` in Hono with `app.onError`, delayed `database.asUser`, threw a non-`Error` value from the route, and also tested `Error` + DB failure                                                                                                                                     | Broke, issue 1 (`next()` rejection exits before `recorded` settles; `Error` + DB failure double-`onError` is pre-existing)                    |
| C. `apps/api/src/billing.ts` `idOf` refactor (`schedule`, `latest_invoice`, `payment_intent`, `product`)                         | Probed `createBilling.previewRemoval` with an omitted `schedule` against a local HTTP stub and checked `stripe` TypeScript declarations and `fake-stripe`                                                                                                                                             | Cleared (omitted `schedule` is a manufactured input; `Stripe.Subscription.schedule` is non-optional `string \| SubscriptionSchedule \| null`) |
| D. `apps/api/src/cold-cache-walk.ts` skipped detail logs, `targetOriginOf`, and `isInternalId`                                   | Ran `walk` against a local HTTP stub returning `500`, `200 {videos:[]}`, and `200 {videos:[...]}` across windows, tested 9 `targetOriginOf` edge URLs, and checked `packages/database/src/jobs.ts:112-117`                                                                                            | Held                                                                                                                                          |
| E. `apps/api/src/perf-pull.ts` existing-folder overwrite guard                                                                   | Called `writePerfPull` against a temporary folder already containing `manifest.json` and inspected error and directory contents                                                                                                                                                                       | Held (`outRefusalOf` refuses before writing any file)                                                                                         |
| F. `apps/api/src/routes/{preferences,saved-layouts,sponsor-report,year-report-metrics}.ts` `c.req.json().catch(() => undefined)` | Tested `text/plain` JSON, malformed JSON, mid-stream abort, and inspected Hono `bodyLimit` middleware and `routes/{events,feedback}.ts`                                                                                                                                                               | Held                                                                                                                                          |
| G. `apps/api/src/routes/billing.ts` early `if (!billing) return` and removed `/channels/:channelId/{checkout,portal}` aliases    | Probed all 9 Pro routes on `createApi({ billing: undefined })` both signed out and signed in, and grepped the repo for old alias callers                                                                                                                                                              | Held                                                                                                                                          |
| H. `apps/api/src/app.ts` `/app/assets/*` `Cache-Control` and `apps/api/src/web-entry.ts` `preloadUrlsFor`                        | Sent GET, HEAD, valid Range (206), invalid Range (416), and missing asset (404) requests to `createApi`, and probed `preloadUrlsFor` with missing and bogus params                                                                                                                                    | Held                                                                                                                                          |
| I. `apps/api/src/flags.ts` `flagsOf` default-off and mutation isolation                                                          | Probed `flagsOf({})`, mutated the returned `values()` object, and checked `FlagDefinition` (`default: false`)                                                                                                                                                                                         | Held                                                                                                                                          |
| J. `apps/api/src/{video-list,sponsor-report,video-history,channel-history,uploads}.ts` helper refactors                          | Tested `noAddedMetrics` keys, `daysProcessedSince` awaiting/null cases, `videoRangeOf`/`countedDaysOf` edge dates, and inspected `readManyScoped` on `[]`                                                                                                                                             | Held                                                                                                                                          |
| K. `packages/database/src/connections.ts` `enqueueForRoster` and `packages/api-types/src/layouts.ts` `isPlainObject`             | Invoked all three worker roster enqueuers against a fake `Scoped<'system'>` transaction and tested `isPlainObject` across 10 JS value kinds                                                                                                                                                           | Held                                                                                                                                          |
| L. Unexported symbols, inlined wrappers/errors, and `// Limits:` / RLS preservation                                              | Verified zero external callers via `git grep`, `pnpm typecheck`, and `node lint/test-limits.mjs`                                                                                                                                                                                                      | Cleared                                                                                                                                       |

**Overall:** Production behaviour across the refactored API and worker modules holds on every user path tested, and the public-repository, typecheck, lint, and targeted test checks are all green. Two LOW issues surfaced by execution: `recordActivityDay` no longer awaits its in-flight database write if `next()` rejects (reachable only on a non-`Error` throw or an `onError` failure), and three negative type fixtures in `apps/api/test/answer-types.ts` remain stale because they omit required fields added to `ChannelSummaryAnswer` and `VideoRow`. Neither blocks the merge; both are small follow-ups.

## Confirmed Issues

### 1. `recordActivityDay` leaves its concurrent database write unawaited when `next()` rejects — LOW

- **Location:** `apps/api/src/activity-days.ts:29-31`
- **Attribution:** Introduced. `git show 220741bf:apps/api/src/activity-days.ts` wrapped `await next()` in a `try`/`catch` so `await recorded` ran before `handlerError` was rethrown. `git log --oneline --reverse -S'handlerThrew' 220741bf..HEAD` points to `6f29f4c5` (`stillstats#797 remove the unneeded lines in the API and the worker`), which removed the `try`/`catch` and `handlerThrew` guard.
- **Real-world trigger:** Requires a downstream route handler or dependency to reject with a non-`Error` value (which bypasses Hono's `err instanceof Error && onError` check in `hono/dist/compose.js:36` and rejects `await next()`), or `app.onError` itself to throw, or `recordActivityDay` to run without an `onError` handler. No route handler in `apps/api/src/` throws a non-`Error` directly, and `createApi` always registers `app.onError` (`apps/api/src/app.ts:304-308`), so there is no plausible user path in current production code. LOW, capped: upgrade to MEDIUM if any downstream handler or library on the seven channel read routes can reject with a non-`Error` value or if `reporter.report` inside `app.onError` can throw.

**Evidence**

```ts
    const recorded = database
      .asUser(userId, (scope) =>
        scope.sql
          .insert(activityDays)
          .values({ userId, day: utcDayOf(scope.now) })
          .onConflictDoNothing(),
      )
      .then(
        () => ({ ok: true as const }),
        (error: unknown) => ({ ok: false as const, error }),
      )
    await next()
    const outcome = await recorded
    if (!outcome.ok) throw outcome.error
```

**Failure mode** — When a downstream handler throws a non-`Error` value (`throw 'non-error-rejection'`) while `database.asUser` is still pending (50 ms delay), Hono rethrows from `await next()` without invoking `onError`. On HEAD, `recordActivityDay` exits immediately with `settledWhenRejected: false`, leaving the `activity_days` transaction running in the background after the request has already rejected (`settledAfterWait: true` 80 ms later), contradicting its own invariant comment at lines 15-16. On `220741bf`, `await recorded` ran before rethrowing so the write always settled first.

**Recommended fix**

```diff
--- a/apps/api/src/activity-days.ts
+++ b/apps/api/src/activity-days.ts
@@ -26,7 +26,11 @@ export function recordActivityDay(database: WebDatabase) {
         () => ({ ok: true as const }),
         (error: unknown) => ({ ok: false as const, error }),
       )
-    await next()
+    try {
+      await next()
+    } finally {
+      await recorded
+    }
     const outcome = await recorded
     if (!outcome.ok) throw outcome.error
   })
```

**Remediation brief**

- **Design intent:** `recordActivityDay` starts an idempotent `activity_days` upsert concurrently with the route handler so it stays off the critical path while guaranteeing the database write has settled before the middleware exits, whether the downstream handler returns a refusal, handles an `Error`, or rejects out of `next()`.
- **Full surface:** `apps/api/src/activity-days.ts:29-31` and its unit/integration suite `apps/api/src/activity-days.test.ts`. Its seven mounts (`apps/api/src/routes/audience.ts:32`, `apps/api/src/routes/channel-summary.ts:61`, `apps/api/src/routes/retention-curves.ts:37`, `apps/api/src/routes/sponsor-report.ts:35`, `apps/api/src/routes/video-detail.ts:32`, `apps/api/src/routes/videos.ts:136`, `apps/api/src/routes/year-report.ts:26`) need no changes.
- **Must preserve:** Concurrent execution of the upsert alongside `next()`; immediate rejection attachment via `.then(..., error => ({ ok: false, error }))` so a fast DB error while `next()` is pending never becomes an unhandled rejection; rethrowing `outcome.error` when `next()` resolves normally and the DB write failed; preserving `next()`'s rejection over `outcome.error` when `next()` throws (guaranteed because `recorded` never rejects inside `finally`). Pin with `pnpm exec vitest run apps/api/src/activity-days.test.ts`.
- **Do not touch:** Do not change the double-`onError` path when a route throws a normal `Error` and `database.asUser` also rejects (pre-existing on `220741bf`, handled inside Hono `compose.js`), and do not move the upsert before `await next()` (which would put it back on the critical path).
- **Proof:** `node docs/reviews/stillstats-797/repro/activity-days-unawaited-write.mjs` from the repo root. Exits 1 on HEAD (`settledWhenRejected: false`); must exit 0 (`settledWhenRejected: true`) after the fix, alongside `pnpm exec vitest run apps/api/src/activity-days.test.ts`.

### 2. Three fixtures in `apps/api/test/answer-types.ts` still omit required fields — LOW

- **Location:** `apps/api/test/answer-types.ts:38-53` (`wrongType`), `apps/api/test/answer-types.ts:90-119` (`googleFormatName`), `apps/api/test/answer-types.ts:183-198` (`summaryAfterPublish`)
- **Attribution:** Pre-existing, exposed (partially fixed). `git show 220741bf:apps/api/test/answer-types.ts` already omitted `subscribersGained` and `averageViewDuration` on `wrongType` and `summaryAfterPublish` and omitted `privacy` on `googleFormatName`. Commit `6f29f4c5` (`stillstats#797 remove the unneeded lines in the API and the worker`) updated `missingField`, `rowWithoutScheduled`, `revenueWithoutNoFormatAmount`, and `wrongChannel` in the same file to satisfy stillstats#797's acceptance criterion ("the type checks that pass for another reason"), leaving these three fixtures stale.
- **Real-world trigger:** Compile-time type-fixture file only; no runtime user path. Because each of the three `@ts-expect-error` directives sits on the specific invalid property line (`fetchedAt`, `format`, `window`) rather than on `satisfies`, widening those property types still triggers `TS2578` (unused `@ts-expect-error`), so no type regression is silently masked today. However, fixing only the single slip each fixture tests still fails `tsc` on unrelated missing fields. LOW, capped: compile-time test fixture staleness with no user path.

**Evidence**

```ts
export const wrongType = {
  window: 'lifetime',
  format: 'all',
  engagedViews: 1,
  views: 1,
  estimatedMinutesWatched: 1,
  revenue: { refusal: 'consent_missing' },
  // ... missing subscribersGained and averageViewDuration
  // @ts-expect-error The web app reads a date as an ISO string, never a Date.
  fetchedAt: new Date(),
  fromCache: false,
} satisfies ChannelSummaryAnswer
```

**Failure mode** — TypeScript suppresses the object-level missing-property diagnostic (`TS2739` / `TS2741`) on `satisfies` when a property inside the object literal already fails type checking. Replacing only the one tested defect in `wrongType` (`fetchedAt: '2026-10-06T00:00:00.000Z'`), `googleFormatName` (`format: 'short'`), or `summaryAfterPublish` (`window: 'last7'`) fails `tsc` with `TS2739` (missing `subscribersGained`, `averageViewDuration`) and `TS2741` (missing `privacy`). All 14 other fixtures in `apps/api/test/answer-types.ts` compile with zero errors when their single tested slip is fixed.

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
@@ -95,6 +97,7 @@ export const googleFormatName = {
       thumbnails: [],
       durationSeconds: null,
       publishedAt: null,
+      privacy: 'public',
       scheduled: false,
       // @ts-expect-error The web app knows the product's formats, never Google's content types.
       format: 'shorts',
@@ -186,6 +189,8 @@ export const summaryAfterPublish = {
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

- **Design intent:** Every export in `apps/api/test/answer-types.ts` represents a complete, valid answer object except for the single defect named by its `// @ts-expect-error` comment, so `pnpm typecheck` pins only that contract rule.
- **Full surface:** `apps/api/test/answer-types.ts:41-44`, `apps/api/test/answer-types.ts:95-100`, and `apps/api/test/answer-types.ts:186-191`. No runtime code or other test files depend on these exports.
- **Must preserve:** Keep all 17 `@ts-expect-error` directives active and failing for their named slips under `pnpm --filter @creator-analytics/api typecheck` and `pnpm typecheck`. Do not alter `packages/api-types`.
- **Do not touch:** The 14 other fixtures in `apps/api/test/answer-types.ts` already pass the single-slip check cleanly.
- **Proof:** `node docs/reviews/stillstats-797/repro/answer-types-single-slip.mjs` from the repo root. Exits 1 on HEAD with `TS2739` on `wrongType` and `summaryAfterPublish` and `TS2741` on `googleFormatName`; must exit 0 (`PASS` on all three) after the fix, and `pnpm --filter @creator-analytics/api typecheck` must still pass.

## Reviewed and Dismissed

- cleared: C. `apps/api/src/billing.ts:383` (`schedule: schedule && idOf(schedule)`) returns `undefined` instead of `null` only if `subscription.schedule` is omitted from JSON; `Stripe.Subscription.schedule` (`apps/api/node_modules/stripe/esm/resources/Subscriptions.d.ts:249`) is non-optional `string | SubscriptionSchedule | null` and both Stripe's REST API and `packages/fake-stripe` always send `null`, so an omitted field is a manufactured input with no real producer, while `latest && idOf(latest)` (`:566`) and `payment && idOf(payment)` (`:575`) are both guarded by truthiness checks (`if (!invoiceId)`, `if (!paymentIntentId)`).
- held: D. `apps/api/src/cold-cache-walk.ts` logged `no video list answered` when `videoList` answered `500` on `lifetime`, switched to `the channel lists no video` after `200 {"videos":[]}` on `last7`, ran `videoDetail` once `last28` returned a video, rejected non-HTTPS non-loopback and malformed origins in `targetOriginOf` while accepting `localhost`, `127.0.0.1`, `[::1]`, and `https:`, and `isInternalId` (`packages/database/src/jobs.ts:112-117`) uses the identical UUID regex as the removed `isInternalChannelId`.
- held: E. `apps/api/src/perf-pull.ts` `writePerfPull` against a directory already holding `manifest.json` refused up front in `outRefusalOf` before creating any of the other three files, leaving only `manifest.json` untouched; `perfPullSettingsOf` delegates to the identical `targetOriginOf` check.
- held: F. `apps/api/src/routes/{preferences,saved-layouts,sponsor-report,year-report-metrics}.ts` `await c.req.json().catch(() => undefined)` parses valid JSON regardless of `Content-Type` (including `text/plain`), returns `400` on malformed JSON, sits behind `bodyLimit` (which buffers chunked bodies and rejects >64 KB with `413` before the route runs), and matches the existing pattern in `apps/api/src/routes/events.ts:61` and `apps/api/src/routes/feedback.ts:20`.
- held: G. `apps/api/src/routes/billing.ts` with `billing: undefined` returned `401` when signed out and `404 {"error":"not_found"}` when signed in across all 9 Pro routes via `signedIn`'s catch-all (`apps/api/src/app.ts:540`), with zero callers remaining in `apps/`, `packages/`, or `docs/` for the removed pre-blocks `/channels/:channelId/{checkout,portal}` aliases.
- held: H. `apps/api/src/app.ts:552-562` returned `Cache-Control: public, max-age=31536000, immutable` on GET `200`, HEAD `200`, Range `206`, and invalid Range `416`, and `private, no-store` on missing `404` under `/app/assets/*`; `preloadUrlsFor` in `apps/api/src/web-entry.ts` ignored bogus query values and preserved valid `pageSize` and `historyEnabled` gating.
- held: I. `apps/api/src/flags.ts` `flagsOf({})` returned `false` for all registered flags, resisted caller mutation of the `values()` object, and `FlagDefinition` (`packages/api-types/src/flags.ts:6-24`) statically restricts every flag's `default` to `false`.
- held: J. `noAddedMetrics` in `apps/api/src/uploads.ts` omits `averageViewPercentage` from own keys, `daysProcessedSince` clamps awaiting (`publishDay > processedThrough`) and `null` to `0` (matching the removed ternary in `apps/api/src/sponsor-report.ts:196`), `videoRangeOf` and `countedDaysOf` match base behaviour on `null` and post-end publish days, and `readManyScoped` (`packages/youtube-gateway/src/youtube-gateway.ts:1164`) short-circuits on `[]` without opening a transaction or calling Google when `daysAfterPublish` has a single slice.
- held: K. `enqueueForRoster` (`packages/database/src/connections.ts:108-112`) called `tx.enqueue` with `{ channelId }` and `{ throttle: { key: channelId, seconds: 86400 } }` identically across `enqueueDeletedVideoChecks`, `enqueueReportingJobs`, and `enqueueRetentionCurveRefreshes`, and `isPlainObject` (`packages/api-types/src/layouts.ts:201`) matched the removed local copy in `apps/api/src/saved-layouts.ts` across all 10 tested value kinds.
- cleared: L. All unexported symbols (`RequestTimingsRange`, `requestBodyLimit`, `stripeEventBodyLimit`, `AuthOptions`, `portalMetadataKey`, `removalMetadataKey`, `LifetimeOrCalendarWindow`, `customRangeOf`, `calendarRangeOf`, `cacheOf`, `curveReadsPerRun`), removed unused helpers (`readVideoFormat`), inlined error classes (`UnsentEmailError`, `BouncedEmailError`), and moved Better Auth ID test (`apps/api/src/sign-in.test.ts:160-164`, now exercising real Better Auth sign-in instead of `flows.ts`'s `randomUUID()` seeder) have zero broken callers under `pnpm typecheck`, and `node lint/test-limits.mjs` confirms all Google `// Limits:` headers remain intact.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW. Ready to merge with follow-ups: neither LOW finding is a merge blocker.
