# Pre-PR review: stillstats#881 Keep five Analytics reads inside the 24-hour cache limit (adversarial)

**Branch:** `stillstats-881-cache-windows` vs `origin/main` (merge-base `eca1fc7f2883d9abad421acdd6db9d8f3aa328ad`, Merge pull request #867 from nick-vogel/release-2026.12.28)
**Reviewed at:** HEAD `64db43572a194fa5c804aafa42006ea6df41b949` (stillstats#881 pre-PR review 1), clean tree at start, 16 files total, +160 / -41
**Reviewed against:** [stillstats#881](https://github.com/nick-vogel/stillstats/issues/881), ADRs 0006 and 0025, `.claude/rules/`
**Date:** 2026-12-28
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                | Method                                                                                                                                                                                                                             | Result                     |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Existing suites on HEAD                                                                              | `pnpm exec vitest run packages/youtube-gateway/src/cache-windows.test.ts packages/youtube-gateway/src/cache-sweep.test.ts apps/api/src/channel-summary.test.ts apps/api/src/year-report.test.ts apps/api/src/kept-uploads.test.ts` | 5 files, 151 passed        |
| Typecheck, lint and public-repo check                                                                | `pnpm --filter @creator-analytics/youtube-gateway typecheck`, `pnpm --filter @creator-analytics/api typecheck`, `pnpm exec biome check` on all 11 changed TS files, `pnpm check:private --range eca1fc7f..HEAD`                    | All passed, 0 issues       |
| Attack 1: pre-deploy 24h rows read between 23h and 24h via `readManyScoped`                          | `pnpm exec vitest run --config docs/reviews/stillstats-881/repro/vitest.config.ts --root .` against Postgres and the API (`/summary`, `/year-report`, `gateway.readScoped`)                                                        | **Broke**, Finding 1 (LOW) |
| Attack 2: worst-case sweep alignment (+1 ms past the hour) and exact 23h boundary for all five reads | Executed probe against Postgres + `sweepExpiredCache` + `readManyScoped` at `t0 + 23h - 1ms`, `18:00:00Z`, `19:00:00Z` (`23h 59m 59.999s`), `t0 + 24h`, and top-of-hour `t0`                                                       | Held                       |
| Attack 3: `cache-windows.test.ts` red-check against `$BASE` and mutation checks                      | Imported `$BASE`'s `catalogue` in a temporary directory and ran `cache-windows.test.ts` logic against `$BASE`, `HEAD`, and mutated definitions (`stale=18h`, `refusal=24h`, `23h+1ms`)                                             | Held                       |
| Attack 4: differential catalogue check (`$BASE` vs `HEAD`) and unlisted-read scan                    | Script compared all 36 `catalogue` entries (`cacheWindowMs`, `staleWindowMs`, `refusalWindowMs`, `needs`) and scanned every export in `packages/youtube-gateway/src/reads/`                                                        | Held                       |
| Attack 5: concurrent requests at simultaneous 23h expiry of `uploads` and earlier reads              | Fired 3 concurrent `/summary?window=last7` and 3 concurrent `/year-report?year=2025` requests at exact `t0 + 23h`                                                                                                                  | Held                       |
| Attack 6: failure paths at 23h expiry (403 `not_monetized` refusal window and 500 non-caching)       | Executed probe against Postgres + fake Google returning 403 (`earlierChannelRevenue`, `earlierChannelDailyRevenue`) and 500 (`earlierChannelTotals`, `endedYearTotals`) at `t0 + 23h`                                              | Held                       |
| Attack 7: `uploads` + earlier-range freshness interaction at `22.9h`, `23h - 1ms`, and `23h`         | Executed probe against `/summary?window=last7` across `t0`, `22.9h`, `23h - 1ms`, and `23h`                                                                                                                                        | Held                       |
| Attack 8: docs, ADR 0025, submitted text immutability, OAuth 1,000-char limit, untouched invariants  | Script diffed fenced submitted blocks in `docs/oauth-verification.md` and `docs/audit-application.md`, measured replacement length (988 chars), and verified `packages/database/`, `apps/site/`, `apps/worker/` untouched          | Held                       |
| Attack 9: non-finite `cacheWindowMs` (`NaN`) bypassing `cache-windows.test.ts`                       | Inspected `catalogue` definitions and TypeScript types; `NaN` cannot be written by any real read definition                                                                                                                        | Cleared                    |
| Attack 10: `gateway.readCached` reading expired rows for the five reads                              | Inspected callers with `git grep readCached` (`apps/api/src/channel-list.ts:19`, `apps/api/src/web-entry.ts:212`)                                                                                                                  | Cleared                    |

**Overall:** All five Analytics reads now expire at 23 hours, leave `read_cache` inside 24 hours under the hourly sweep even in the worst-case +1 ms clock alignment, and fail the new catalogue test on `$BASE`. One low-severity pre-existing gateway edge case is exposed during the 24 hours after deploy: `readManyThrough` answers pre-deploy 24-hour rows as `stale` with a background refresh between 23 and 24 hours even when `staleWindowMs` is unset, bypassing `probeMissGroup` if the channel left the YouTube Partner Program. No MEDIUM-or-higher breaks were found; the branch is ready to merge with Finding 1 tracked as a follow-up.

## Confirmed Issues

### 1. `readManyThrough` answers pre-deploy 24-hour rows as `stale` and refreshes in the background for reads with no `staleWindowMs` — LOW

- **Location:** `packages/youtube-gateway/src/youtube-gateway.ts:1231-1236,1252-1257`
- **Attribution:** Pre-existing, exposed. `git show eca1fc7f:packages/youtube-gateway/src/youtube-gateway.ts | sed -n '1231,1236p'` shows the identical `if (cached && (!stale || mode === 'answer'))` branch on `$BASE`. On `$BASE`, every read without `staleWindowMs` wrote `expiresAt = fetchedAt + cacheWindowMs`, so `expiresAt > now` and `isPastWindow(...)` could never both hold. Commit `81deea75` (`stillstats#881 Five Analytics reads expire after 23 hours, not 24`, confirmed by `git log --oneline --reverse -S'23 * hourMs' eca1fc7f..HEAD`) shrinks `cacheWindowMs` from 24 hours to 23 hours on five reads with no `staleWindowMs`, exposing that branch on every row stored before the deploy.
- **Real-world trigger:** During the 24 hours after this branch deploys (or after any future deploy that shortens a read's `cacheWindowMs`), a creator loads the channel summary or Year report between 23 and 24 hours after a pre-deploy read whose `read_cache` row still carries `expires_at = fetched_at + 24h`. Impact is transient (a one-hour window per pre-deploy row) and returns valid pre-deploy cached figures with their true `fetchedAt` while refreshing in the background, so this is rated LOW.

**Evidence**

```ts
const cached = cacheLookup.cachedByKey.get(key)
const stale =
  cached !== undefined &&
  isPastWindow(catalogue[item.name], cached.fetchedAt, cacheLookup.now)
if (cached && (!stale || mode === 'answer')) {
  if (stale) staleByKey.set(key, item)
```

Unlike `readThrough` (`packages/youtube-gateway/src/youtube-gateway.ts:813`), which checks `!isPastWindow(...)` and misses on any row past `cacheWindowMs`, `readManyThrough` never checks `(catalogue[item.name].staleWindowMs ?? 0) > 0`.

**Failure mode**

Seed `read_cache` rows for `earlierChannelTotals`, `earlierChannelDailySeries`, `earlierChannelRevenue`, `earlierChannelDailyRevenue`, and `endedYearTotals` with `fetched_at = t0` and `expires_at = t0 + 24h` (the exact rows written by `$BASE`). Advance the clock to `t0 + 23.5h` and call `gateway.readScoped(..., 'earlierChannelTotals', ...)` or `GET /api/channels/:id/year-report?year=2025`:

1. `cacheLookup` returns the row because `expires_at > tx.now` (`24h > 23.5h`).
2. `isPastWindow` returns `true` (`23h <= 23.5h`), so `readManyThrough` returns `fromCache: true`, emits `Server-Timing` descriptions such as `endedYearTotals stale Google` and `earlierChannelRevenue stale Google`, and queues `refreshInBackground(runScope, channelId, due)` — contradicting `read-definition.ts:44` ("Unset, none: past its window the read waits on Google") and ADR 0025 ("Only the uploads list has one").
3. If the channel also left the YouTube Partner Program before `t0 + 23.5h`, `GET /api/channels/:id/summary?window=last7` returns `revenue: { refusal: 'not_monetized' }` beside stale `earlier.totals.revenue: { estimatedRevenue: 123.45, currency: 'USD' }`, and `refreshInBackground` calls `readManyThrough(runScope, channelId, due, undefined, 'refresh')` without `probeMissGroup`, spending two extra Google Analytics revenue queries instead of short-circuiting on the cached refusal.

Proved by execution: `pnpm exec vitest run --config docs/reviews/stillstats-881/repro/vitest.config.ts --root .` fails both tests on `HEAD`.

**Recommended fix**

```diff
--- a/packages/youtube-gateway/src/youtube-gateway.ts
+++ b/packages/youtube-gateway/src/youtube-gateway.ts
@@ -1231,8 +1231,9 @@
       const cached = cacheLookup.cachedByKey.get(key)
       const stale =
         cached !== undefined &&
         isPastWindow(catalogue[item.name], cached.fetchedAt, cacheLookup.now)
-      if (cached && (!stale || mode === 'answer')) {
-        if (stale) staleByKey.set(key, item)
+      const canAnswerStale = stale && (catalogue[item.name].staleWindowMs ?? 0) > 0
+      if (cached && (!stale || (canAnswerStale && mode === 'answer'))) {
+        if (canAnswerStale) staleByKey.set(key, item)
```

**Remediation brief**

- **Design intent:** Only reads that declare a positive `staleWindowMs` (currently `uploads` alone, per ADR 0025) may answer stale from `read_cache` while refreshing in the background. Any other read whose cached row is past `cacheWindowMs` must be treated as a cache miss and wait on Google synchronously, matching `readThrough` (`youtube-gateway.ts:813`) and honoring `probeMissGroup`, `optionalMisses`, and `gateMiss`. If the synchronous Google call fails or hits quota reserve on a pre-deploy row past 23 hours, returning the refusal (with `earlier` reads remaining `optionalMisses` in `channel-summary.ts`) is the intended behavior rather than serving the expired row.
- **Full surface:** `packages/youtube-gateway/src/youtube-gateway.ts:1231-1236` (`readManyThrough`). The symmetric single-read path `readThrough` (`packages/youtube-gateway/src/youtube-gateway.ts:813`) already treats `isPastWindow` as a miss. `readCached` (`packages/youtube-gateway/src/youtube-gateway.ts:1768-1792`) only reads `channelSnippet` (callers `apps/api/src/channel-list.ts:19` and `apps/api/src/web-entry.ts:212`) and needs no change.
- **Must preserve:** Stale-while-revalidate for `uploads` (`staleWindowMs: 17 * hourMs`) in `apps/api/src/kept-uploads.test.ts`, `apps/api/src/request-timing.test.ts`, and `apps/api/src/cold-cache-walk.test.ts`; fresh hits (`!stale`) and `mode === 'refresh'` cache bypass for `uploads`; all tests in `apps/api/src/channel-summary.test.ts`, `apps/api/src/year-report.test.ts`, and `packages/youtube-gateway/src/cache-windows.test.ts`.
- **Do not touch:** The five 23-hour `cacheWindowMs` definitions, `earlierChannelRevenue`/`earlierChannelDailyRevenue` 6-hour `refusalWindowMs`, `cache-windows.test.ts`, `sweepExpiredCache`, and `readCached` (all Reviewed and Dismissed below).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-881/repro/vitest.config.ts --root .` runs `docs/reviews/stillstats-881/repro/pre-deploy-stale.test.ts` (2 tests fail on `HEAD`; both must pass after the fix).

## Reviewed and Dismissed

- held: Attack 2 — all five reads (`earlierChannelTotals`, `earlierChannelDailySeries`, `earlierChannelRevenue`, `earlierChannelDailyRevenue`, `endedYearTotals`) seeded at `19:00:00.001Z` hit cache at `23h - 1ms` with zero Google calls, miss and re-query Google at exact `23h`, and are all deleted by `sweepExpiredCache` at the `19:00:00.000Z` hourly tick (`23h 59m 59.999s`, inside 24 hours); a top-of-hour read at `19:00:00.000Z` is deleted at exact `23h` (`18:00:00.000Z`).
- held: Attack 3 — running the `cache-windows.test.ts` check against `$BASE`'s `catalogue` fails and names all five reads (8 payload entries: answer and refusal for `earlierChannelTotals`, `earlierChannelDailySeries`, `endedYearTotals`; answer only for `earlierChannelRevenue`, `earlierChannelDailyRevenue`), passes on `HEAD`, and catches mutated windows (`stale=18h`, `refusal=24h`, `23h+1ms`).
- held: Attack 4 — differential script across all 36 `catalogue` entries confirmed only `cacheWindowMs` on the exact five reads changed (`86400000` to `82800000`), `refusalWindowMs` stayed `6 * hourMs` on both earlier revenue reads, and every `ReadDefinition` export in `packages/youtube-gateway/src/reads/` is registered in `catalogue`.
- held: Attack 5 — three concurrent `/summary?window=last7` requests at exact `t0 + 23h` (simultaneous expiry of `uploads` and all four earlier reads) and three concurrent `/year-report?year=2025` requests at `t1 + 23h` all returned 200 and coalesced via singleflight into one set of Google calls.
- held: Attack 6 — at `t0 + 23h`, Google 403 on `earlierChannelRevenue` and `earlierChannelDailyRevenue` cached `not_monetized` for 6 hours (hit at `29h - 1ms`, swept and recovered at `29h`), and Google 500 on `earlierChannelTotals` and `endedYearTotals` cached nothing in `read_cache`.
- held: Attack 7 — `/summary?window=last7` freshness across `t0`, `22.9h` (uploads stale refresh + earlier hit -> `fromCache: false, fetchedAt: t0`), `23h - 1ms` (`fromCache: true, fetchedAt: t0`), and `23h` (`fromCache: false, fetchedAt: t0 + 22.9h`) behaved as expected.
- held: Attack 8 — fenced submitted text in `docs/oauth-verification.md` and `docs/audit-application.md` is byte-identical to `$BASE`, the next verification justification is 988 characters (under 1,000), `packages/database/`, `apps/site/`, and `apps/worker/` are untouched, and `pnpm check:private --range eca1fc7f..HEAD` passed.
- cleared: Attack 9 — `packages/youtube-gateway/src/reads/*.ts`, non-finite `cacheWindowMs` (`NaN`) cannot reach `catalogue` because every read uses compile-time numeric constants (`N * hourMs`), so this would be a manufactured input with no writer path.
- cleared: Attack 10 — `apps/api/src/channel-list.ts:19` and `apps/api/src/web-entry.ts:212`, `gateway.readCached` is only ever called for `channelSnippet` (6-hour window, unchanged by this branch), never for any of the five reads.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW. Ready to merge with follow-up: no MEDIUM-or-higher breaks block merge, and Finding 1 (LOW) can be addressed in a follow-up.
