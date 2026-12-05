# Pre-PR review: stillstats#217 A cold read waits on the whole uploads list from Google

**Branch:** `stillstats-217-cold-uploads-read` vs `origin/main` (merge-base `d226a61e`, "Merge pull request #224 from nick-vogel/stillstats-222-cap-test-workers")
**Reviewed at:** HEAD `5e6ce42b` (Merge branch 'main' into stillstats-217-cold-uploads-read) + 0 files with uncommitted changes, 0 untracked files, 22 files total, +596 / −61
**Reviewed against:** issue stillstats#217 (body and both comments), ADR 0003, 0006, 0017, 0023 and the branch's own ADR 0025, `AGENTS.md`, `.claude/rules/` (`public-repository`, `row-level-security-tests`, `youtube-test-limits`), the global rule layer, and the commit messages of `3d85cd61`, `51a12c3d`, `c68abcf1`, `16dfed93`. No plan or spec docs name this issue. Fresh whole-branch review (`--fresh`, first review doc in `docs/reviews/stillstats-217/`).
**Date:** 2026-12-04
**Reviewer:** 2 code-review agents + 1 test-audit agent + verify pass

## What was verified and how

| Check                            | Method                                                                                                                                                                                 | Result                                                                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Typecheck                        | `pnpm typecheck`                                                                                                                                                                       | Pass, every package                                                                                                                        |
| Lint                             | `pnpm lint`                                                                                                                                                                            | Exit 0, 44 warnings, none in the working surface                                                                                           |
| Private terms                    | `pnpm check:private --range origin/main..HEAD` and `pnpm check:private`                                                                                                                | Both exit 0                                                                                                                                |
| Whole suite                      | `pnpm test`                                                                                                                                                                            | 272 files, 7,011 passed, 1 expected fail                                                                                                   |
| The branch's five test files     | `pnpm vitest run apps/api/src/kept-uploads.test.ts apps/api/src/cold-cache-walk.test.ts apps/api/src/request-timing.test.ts apps/api/src/traces.test.ts scripts/lib/with-env.test.mjs` | 89 passed                                                                                                                                  |
| Tautology audit                  | The five test files copied into a scratch checkout of `d226a61e`, run there, then rerun with stubs for the exports the base lacks                                                      | All 17 added or changed tests red at the base. 6 are rename-only and go green under a rename shim, as expected. Details under Test quality |
| Finding 1                        | `repro/finding-1-new-upload-reads-twice.test.ts` at HEAD and at `d226a61e`                                                                                                             | HEAD: red, 5 Analytics queries where one first load sends 3. Its control case (same uploads) green. Base: both cases green                 |
| Finding 2                        | `repro/finding-2-gate-failed-still-refreshes.test.ts` at HEAD and at `d226a61e`                                                                                                        | HEAD: red, 2 Data API requests after the gate failed. Base: green, 0                                                                       |
| Finding 3                        | `repro/finding-3-row-outlives-24-hours.test.ts` at HEAD and at `d226a61e`                                                                                                              | HEAD: red, the row is in the table 24 hours after its read. Base: green                                                                    |
| `--age-hours` parsing            | A scratch probe over `walkSettingsOf` and `cacheAgeSqlOf`                                                                                                                              | `07` taken as 7; `7.0`, a leading space, `0`, `24` and an empty value refused; given twice, the last wins                                  |
| `INIT_CWD` through a nested pnpm | A scratch workspace, `INIT_CWD=/foo pnpm run b`                                                                                                                                        | pnpm overwrites it with its own directory (Comment hygiene, entry 2)                                                                       |
| Acceptance criteria 1 and 2      | Not run                                                                                                                                                                                | They need the staging walk after the branch deploys, and staging deploys on a merge to `main`. See Needs Further Investigation A           |
| stdin through `sops exec-env`    | Not run                                                                                                                                                                                | Needs the private secrets repo's key. See Needs Further Investigation C                                                                    |

**Overall:** The stale read does what ADR 0025 says in the common case: a list past 6 hours answers at once, one background read replaces it, concurrent stale reads share that read, and a failed refresh is logged or reported and tried again. Three things the ADR claims do not hold as written, each proved by a test that is red on the branch and green on the base: a new upload makes the per-video reads run twice (acceptance criterion 3), a failed Analytics gate no longer stops the uploads read, and a kept list stays in the table up to an hour past ADR 0006's 24 hours (acceptance criterion 4). Findings 2 and 3 are small code fixes. Finding 1 needs Nick's decision first.

## Approach decisions

- **A changed uploads list under a stale answer (finding 1):** accept the second round of per-video reads and record it, with no new mechanism. The cost is inherent in answering a kept list: the reads batched by it are keyed on its video ids. **This is a recommendation, and it changes acceptance criterion 3, so it waits on Nick's yes.** If the answer is no, the fix is a split ticket (batch keys that survive a new upload), never an in-place patch on this branch.
- **A stale answer under a failed gate (finding 2):** the gate's result decides the refresh, in the one place that already knows it, `readManyThrough`. No second flag and no caller-side change.
- **The retention window against the hourly sweep (finding 3):** shorten the stale window so that expiry plus one sweep period stays inside 24 hours. The sweep's schedule and the read cache's constraint stay as they are.

## Confirmed Issues

### 1. After a new upload, the per-video reads run twice, so a kept list costs more quota than the miss it replaced — MEDIUM

- **Location:** `packages/youtube-gateway/src/youtube-gateway.ts:1101` (the stale answer), with `packages/youtube-gateway/src/reads/video-metrics.ts:71` (the batch key) and `apps/api/src/uploads.ts:35` (`uploadBatchesOf`)
- **Attribution:** introduced. `repro/finding-1-new-upload-reads-twice.test.ts` passes both cases at `d226a61e` and fails its second case at HEAD. The stale answer arrives in `3d85cd61` (stillstats#217 The uploads list answers stale for up to 24 hours while it refreshes).
- **Real-world trigger:** a creator publishes a video, then opens Stillstats between 6 and 24 hours after their last visit. That is the visit this branch exists to speed up, and a new upload is a common reason to make it.

**Evidence**

```ts
// packages/youtube-gateway/src/reads/video-metrics.ts:71
const key = `${cacheKeyPrefix}:${startDate}:${endDate}:${videoIdsKeyOf(videoIds)}`
```

```ts
// packages/youtube-gateway/src/youtube-gateway.ts:1101
const stale =
  cached !== undefined &&
  isPastWindow(catalogue[item.name], cached.fetchedAt, cacheLookup.now)
if (cached && (!stale || mode === 'answer')) {
```

**Failure mode.** Every per-video read is keyed on the ids of its batch, and a batch holds up to 500 uploads in playlist order, so one new upload changes the key of every batch read. Those reads share the uploads' 6 hours, so they expire with it. On the base, the visit past 6 hours misses the uploads, reads the new list, and reads each batch once. On the branch, that visit answers the old list, reads each batch for the old ids, and the background refresh then stores the new list. The next visit builds its keys from the new list, misses every batch again, and reads them a second time. Proof: for the video list over `lifetime`, one first load sends 3 Analytics queries; the two loads 7 hours later send 5 on the branch and 3 on the base. Analytics queries count against `quota_usage` like any other call. The second visit also waits on those reads again, though never on the uploads list.

ADR 0025 says "A refresh costs no more quota than the miss it replaces" and that a stale list "costs nothing new". Both hold for the uploads read alone and fail for the reads batched by it. Acceptance criterion 3 is "No read costs more YouTube quota than before, as the quota tests show", and the branch's quota test (`apps/api/src/kept-uploads.test.ts:97`) counts playlist requests only.

**Recommended fix.** Record the cost, and pin it with a test, after Nick accepts it:

1. `docs/adr/0025-the-uploads-list-answers-stale-while-it-refreshes.md:11`: replace the first sentence with "A refresh costs no more Data API quota than the miss it replaces: it reads once per stale load, and a refresh already running is joined, not repeated. When the list changed while it was kept, the reads batched by its video ids are read once for the kept list and once more for the new one, so that visit and the next cost one more round of per-video Analytics queries than a miss did."
2. Same file, line 7: "The list is the one read where a stale answer costs nothing new." becomes "The list is the one read where a stale answer shows nothing wrong."
3. Move the repro's second case into `apps/api/src/kept-uploads.test.ts` as a test named for the real rule, "after a new upload, the load after the refresh reads the per-video batches once more, and no other read", asserting that the third load's Analytics queries are exactly the per-video ones (read them from `api.google.analyticsRequests`, written out as literals), and that a fourth load sends none.
4. Nick amends acceptance criterion 3 on the issue to name the exception.

**Remediation brief**

- **Design intent:** the gateway caches each read under its own key for 6 hours. Per-video reads are batched by the uploads list and keyed on the batch's video ids, so they are only reusable while the list they were built from is the list in hand. A stale uploads answer hands the caller the old list on purpose (ADR 0025), so its dependents are read for the old ids. Correct behaviour after this fix: unchanged code, an ADR that states the true cost, and a test that fails if the cost grows past one extra round.
- **Full surface:** `docs/adr/0025-the-uploads-list-answers-stale-while-it-refreshes.md:7` and `:11`; `apps/api/src/kept-uploads.test.ts` (new test, beside the quota test at `:97`); `docs/reviews/stillstats-217/repro/finding-1-new-upload-reads-twice.test.ts` (its second case leaves once the suite test exists; its first case is a control and leaves with it). Every route that batches by the uploads pays the same cost and needs no change: `apps/api/src/video-list.ts`, `channel-summary.ts`, `video-detail.ts`, `upgrade-preview.ts`, `video-format.ts`, all through `uploadBatchesOf`.
- **Must preserve:** the four tests in `apps/api/src/kept-uploads.test.ts`; the stale answer itself. Do not make the stale load wait on the refresh: at 7 hours the batch reads always miss, so waiting would undo the ticket.
- **Do not touch:** the in-flight filter in `refreshInBackground` (`youtube-gateway.ts:990`), which is a saved lookup and not a correctness guard (see Reviewed and Dismissed).
- **Proof:** `./node_modules/.bin/vitest run --config docs/reviews/stillstats-217/repro/review-1.vitest.config.ts finding-1` is red now (`expected 5 to be 3`) and stays red by design if the cost is accepted. The remediation's own proof is the new suite test: red against a version that expects no extra round, green with the written-out per-video queries.
- **Escalation:** if Nick does not accept the cost, stop. A mechanism that keeps batch keys stable across a new upload touches every per-video read's cache key and belongs in its own ticket.

### 2. A failed Analytics gate no longer stops the uploads read: a kept list still refreshes — LOW

- **Location:** `packages/youtube-gateway/src/youtube-gateway.ts:1551`
- **Attribution:** introduced. `repro/finding-2-gate-failed-still-refreshes.test.ts` is green at `d226a61e` (0 Data API requests) and red at HEAD (2). Line 1551 arrives in `3d85cd61`.
- **Real-world trigger:** the Analytics API fails or refuses while a creator loads the channel summary between 6 and 24 hours after their last visit. LOW: the spend is one uploads read per channel per 6 hours, since a refresh that lands makes the list fresh again. Upgrade to MEDIUM if a gate can fail for a reason that is steady for a channel rather than an outage. Check which refusals `runWave` can return for `channelTotals` without caching them.

**Evidence**

```ts
// packages/youtube-gateway/src/youtube-gateway.ts:1502
      let gatedOut = false
      if (gateEntry) {
        const gateMap = await runWave([gateEntry])
        const gateResult = gateMap.get(gateEntry[0])
        if (gateResult && !gateResult.ok) {
          gatedOut = true
// ...
// packages/youtube-gateway/src/youtube-gateway.ts:1551
    if (staleByKey.size > 0) refreshInBackground(runScope, channelId, [...staleByKey.values()])
```

**Failure mode.** `apps/api/src/channel-summary.ts:168` promises that "`gateMiss: 'channelTotals'` guarantees a failing Analytics API stops before spending any Data API quota on `uploads`". On the base an uploads list past 6 hours is a miss, sits behind the gate, and is never read when the gate fails. On the branch it is answered stale before the gate runs, and the refresh fires whatever the gate returned. Proof: with Analytics answering 500 and the uploads 7 hours old, `readManyScoped` with `gateMiss: 'channelTotals'` sends 2 Data API requests at HEAD and none at the base.

**Recommended fix**

```diff
     // Step 2: Run cache misses in waves (gate -> primary + first probe -> deferred probes).
+    let gatedOut = false
     if (missesByKey.size > 0) {
```

```diff
-      let gatedOut = false
       if (gateEntry) {
```

```diff
-    if (staleByKey.size > 0) refreshInBackground(runScope, channelId, [...staleByKey.values()])
+    if (!gatedOut && staleByKey.size > 0) {
+      refreshInBackground(runScope, channelId, [...staleByKey.values()])
+    }
```

Audit of this diff: hoisting `gatedOut` changes nothing by itself. The new condition drops one behaviour on purpose, the refresh after a failed gate. Nothing else moves. The fix adds no catch or fallback. When the gate keeps failing, the kept list keeps answering until its expiry, then misses and is gated out, as on the base.

**Remediation brief**

- **Design intent:** `gateMiss` names one read that must answer from Google before any other miss of the same call spends quota. A stale answer is a cache answer for the caller and a deferred miss for Google, so the gate has to cover the deferred half. A stale item's own result stays `ok`, as a fresh hit's does when the gate fails.
- **Full surface:** `packages/youtube-gateway/src/youtube-gateway.ts:1489`, `:1502`, `:1551`. The eight callers that pass `gateMiss` need no change (`apps/api/src/channel-summary.ts:184`, `upgrade-preview.ts:130`, `audience.ts:73`, `since-publish.ts:118` and `:144`, `video-list.ts:627`, `video-detail.ts:288`, `sponsor-report.ts:155`); only `channel-summary.ts` reads the uploads in a gated call today. Move the repro into `apps/api/src/kept-uploads.test.ts` as the regression test.
- **Must preserve:** a refresh still starts when the call has no gate, when the gate read was a cache hit, and when the gate answered `ok`. Pinned by the four tests in `apps/api/src/kept-uploads.test.ts`, by `apps/api/src/request-timing.test.ts:296` and by `apps/api/src/scoped-reads.test.ts:313`.
- **Do not touch:** the comment at `apps/api/src/channel-summary.ts:168`. It is true again once this lands.
- **Proof:** `./node_modules/.bin/vitest run --config docs/reviews/stillstats-217/repro/review-1.vitest.config.ts finding-2` is red now (`expected 2 to be +0`) and must pass after.

### 3. A kept uploads list stays in the table up to an hour past ADR 0006's 24 hours — MEDIUM

- **Location:** `packages/youtube-gateway/src/reads/uploads.ts:104`, with `packages/youtube-gateway/src/youtube-gateway.ts:481` (`expiresAtOf`) and `packages/database/src/jobs.ts:42` (`cacheSweep: '0 * * * *'`)
- **Attribution:** introduced. `repro/finding-3-row-outlives-24-hours.test.ts` is green at `d226a61e` and red at HEAD. `staleWindowMs` arrives in `3d85cd61`.
- **Real-world trigger:** every creator who reads their uploads and does not come back within 24 hours. No read replaces the row, so it lives to its expiry and then waits for the next sweep on the hour. MEDIUM, capped there: the row is never served past 24 hours (both lookups filter on `expires_at`), so this is a retention claim missed by up to an hour and never a wrong answer.

**Evidence**

```ts
// packages/youtube-gateway/src/reads/uploads.ts:100
  cacheWindowMs: 6 * hourMs,
// ...
  staleWindowMs: 18 * hourMs,
```

```ts
// packages/youtube-gateway/src/youtube-gateway.ts:481
function expiresAtOf({ cacheWindowMs, staleWindowMs = 0 }: CacheWindows, now: Date): Date {
  return new Date(now.getTime() + cacheWindowMs + staleWindowMs)
}
```

**Failure mode.** The row's expiry is its read plus exactly 24 hours, which the constraint `read_cache_expiry_within_24_hours` admits (`<=`). The sweep runs on the hour and deletes only rows already expired (`packages/database/drizzle/0009_retention_timers.sql:2`). A list read at ten past the hour is still unexpired at the sweep 23 hours 50 minutes later and is deleted 24 hours 50 minutes after its read, later still if pg-boss starts the job late. Proof: the repro reads the uploads at 19:10, runs the sweep at 19:00 the next day, and finds the row in the table at 19:10. On the base the longest any row lived was about 7 hours. ADR 0006 says free tier data is "cached for 24 hours or less", ADR 0025 says "the list is never kept longer", and acceptance criterion 4 is that ADR 0006 holds.

**Recommended fix**

```diff
-  staleWindowMs: 18 * hourMs,
+  staleWindowMs: 17 * hourMs,
```

with the text that names 24 hours changed to match (Full surface). Audit of this diff: it shortens how long a list answers stale, from 24 hours after its read to 23. Nothing else reads the value. The walk's `--age-hours 23` would then expire the list, which is the clear, so its upper bound moves to 22 with it.

**Remediation brief**

- **Design intent:** ADR 0006's 24 hours is a published limit on how long free tier data exists, and the read cache holds it in two parts: a constraint on each row's expiry and an hourly sweep that deletes expired rows. A row therefore exists for its expiry plus up to one sweep period. Until this branch no read came within 17 hours of the limit. Correct behaviour: the expiry of every read plus one hour is at most 24 hours after its read.
- **Full surface:**
  - `packages/youtube-gateway/src/reads/uploads.ts:103` ("for up to 24 hours" becomes 23) and `:104`.
  - `docs/adr/0025-the-uploads-list-answers-stale-while-it-refreshes.md:1`, `:3` and `:9`: 23 hours kept, and line 9 says why: the sweep runs hourly, so 23 hours of expiry is what keeps the row inside ADR 0006's 24.
  - `CONTEXT.md:264` ("kept for 24" becomes 23).
  - `apps/api/src/kept-uploads.test.ts:66` (the describe's name).
  - `apps/api/src/cold-cache-walk.ts:199`, `:204`, `:205`, `:397`, `:447` and `apps/api/src/cold-cache-walk-cli.ts` (the `--age-hours` paragraph): the range 1 to 23 becomes 1 to 22, and the comment at `:204` names 23 as the age that expires every row.
  - `apps/api/src/cold-cache-walk.test.ts:142`, `:145`, `:505` to `:511`: the range in two test names, the `/1 to 23/` pattern, and `'23'` joins the refused values.
  - No change: `docs/oauth-verification.md:101` and `:139` and `docs/audit-application.md:194` say "at most 24" and "up to 24", which stay true as upper bounds, and `:139` quotes a line for a form with a character limit.
  - Move the repro into `packages/youtube-gateway/src/cache-sweep.test.ts` or `apps/api/src/kept-uploads.test.ts` as the regression test.
- **Must preserve:** every read still expires within the constraint; the four `kept-uploads` tests use 7 hours and keep passing; `apps/api/src/cold-cache-walk.test.ts:331` ages by 7 and keeps passing.
- **Do not touch:** the sweep's schedule (`packages/database/src/jobs.ts:42`) and the constraint. A more frequent sweep narrows the overrun and never closes it.
- **Proof:** `./node_modules/.bin/vitest run --config docs/reviews/stillstats-217/repro/review-1.vitest.config.ts finding-3` is red now (the `uploads:v5` row is returned) and must pass after.

### 4. Comment hygiene — LOW (aggregated)

- `apps/api/src/cold-cache-walk-cli.ts:3`: "in every preset window, cold and then warm" → "in every preset window, cold and then warm, or with `--age-hours` filled, aged and then warm"
- `apps/api/src/cold-cache-walk.ts:474` and `apps/api/src/cold-cache-walk-cli.ts:18`: "a relative file is the directory pnpm ran from's" → add "through `pnpm cold-cache-walk` that is the repository root, since the env wrapper runs the package script from there"
- `apps/api/src/cold-cache-walk.ts:397` (`walkUsage`): "Usage: pnpm --filter @creator-analytics/api cold-cache-walk ..., and CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET for staging" → name `pnpm cold-cache-walk` for staging, which reads the token from the local env, and the per-package command for a local API
- `apps/api/src/cold-cache-walk.ts:280`: "Set CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET." → "Check CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET in the local env (`pnpm env:check`)." Through the wrapper a shell value loses to the local env, so "set" sends Nick to the wrong place
- `scripts/check-local-env.mjs:6`: "It audits what `pnpm migrate` and `pnpm build:extension:staging` would start from" → add `pnpm cold-cache-walk`
- `docs/deploy.md:26`: the service token is described as the extension build's alone → add that the staging walk sends it too (`pnpm cold-cache-walk`)
- `apps/api/src/cold-cache-walk.test.ts:641`: describe "the clear prompt" → "the prepare prompt", since `promptPrepare` now prints the clear or the age statement

## Needs Further Investigation

### A. Acceptance criteria 1 and 2 are unproven, and criterion 2 as written is not what this fix speeds up

The branch cannot show either: the walk needs the fix on staging, and staging deploys on a merge to `main`. Nick's comment of 2026-12-04 on the issue says to measure before and after it ships, so this is not a gate. Two things to settle when the walk runs:

- Criterion 2 names "a cold `GET .../videos`". The walk's cold pass clears the cache, and after a clear, or more than 24 hours after the last read, the uploads read still misses and waits on Google as before. Only the aged pass (`--age-hours 7`) shows the gain. Either the criterion is amended to name the aged pass, or it stays unmet.
- How many real cold reads fall between 6 and 24 hours after the channel's last read. A creator who visits once a day at the same hour arrives just past 24 hours and gains nothing. The production request log's `cache` values for `uploads` over a week after release answer it: the share of `stale` against `miss`.

### B. Whether the background refresh's Google calls join the request's trace

`refreshInBackground` starts inside the request, before `readManyThrough` returns, so it inherits the request's async context. `onRead` is suppressed for it, so `Server-Timing` and the request line are clean. Not checked: whether the refresh's HTTP spans attach to the request's transaction when they finish before it ends, which would put Google spans in a trace that says `cache: hit` (ADR 0023). A test in `apps/api/src/traces.test.ts` that holds the response open past the refresh and reads the transaction's spans would settle it.

### C. Whether the walk's Enter prompt reaches stdin through `sops exec-env`

`scripts/lib/run-child.mjs` spawns with `stdio: 'inherit'`, and the per-package walk already prompted through `pnpm --filter`. The new layer is `sops exec-env`. The first real `pnpm cold-cache-walk` run on Nick's Mac settles it.

## Reviewed and Dismissed

- The in-flight filter in `refreshInBackground` (`youtube-gateway.ts:990`) survives deletion with every test green. It saves a cache lookup; `runWave`'s single flight is what keeps Google to one read. Not a guard, so no test owes it.
- `apps/api/src/kept-uploads.test.ts:97` has a quota assertion that is green at the base. It states an invariant ("no more than before"), which is necessarily true before, and its `fromCache` assertion is red there. Keep it.
- Six changed walk tests go green at the base under a rename shim (`clearCache` to `prepareCache`, `promptClear` to `promptPrepare`). They are older tests carried through a rename by `51a12c3d`, not new claims.
- `expect(statements).toEqual([cacheAgeSqlOf(channelId, 7)])` at `cold-cache-walk.test.ts:331` computes its expectation with the helper. `c68abcf1` removed the string-shape test on purpose; this line pins "once, this channel, 7 hours", and the statement's effect is observed by running it in Postgres.
- An upload count that reads as a real channel's, in `uploads.ts:102`, ADR 0025 and `kept-uploads.test.ts:2`: the same figure is already public on the base (`README.md:87`, `apps/worker/src/retention-curves.ts:29`, `apps/api/src/video-list.test.ts:14`), from the first public commit. Not this branch's disclosure.
- `refreshesSettled()` on the `YouTubeGateway` interface is used by tests only. No other implementer exists (every stand-in is a `Pick`), so nothing breaks; the alternative is a test-only export of the set.
- A handler in `refreshInBackground` that itself throws would be an unhandled rejection. The production reporter writes a log line and calls the error tracker, neither of which throws in practice. Both failure paths of the refresh have tests (`kept-uploads.test.ts:122` and `:151`), and the second asserts the original error is the one reported.
- `runScope` used after the response: it is `(work) => database.asUser(userId, work)` and holds no connection or signal of the request.
- The transaction read (`youtube-gateway.ts:718`) and `readCached`: the first treats a value past its window as a miss, and the only `readCached` callers read `channelSnippet`.
- A revoked connection: its status is checked before any cached row is used, stale or fresh.
- `isPastWindow` ignores whether a read has a stale window. Unreachable today: every other read expires at its window, and the lookup filters on expiry.
- The 24-hour constraint under the age statement: both columns move together, so the difference holds.
- `CLAUDE.md` beside `AGENTS.md` at the root: `CLAUDE.md` is one line that imports `AGENTS.md`, so both load.
- The base: no `origin/project/*` branch exists and the archived `creator-analytics-1037-*` epic branch is not an ancestor of HEAD, so `origin/main` is the target.

## Minor / nits

- The aged pass measures the requested hours plus whatever age the cache already had, since age mode never clears before its fill pass. With the documented `--age-hours 7` the result is the same whatever the prior age (uploads stale, everything else missed). With a low or high value on a cache that is already hours old, a read can land on the wrong side of its window. Printing the clear before the fill pass would make every value exact.
- `youtube-gateway.ts:1008`: the refresh's error handler calls `logger.error` and then `reporter?.report`, and the API's reporter logs each report itself, so a failed refresh writes the same error line twice.
- `cold-cache-walk.ts:71` lists `'hit'` and `'stale'` by hand where the file already imports `isOneOf`; a fourth cache result would read back as `miss` with no type error.
- `cold-cache-walk.test.ts:142` names two rules in one test (the channel id and the hours), and `:505`'s refusal pattern `/--age-hours/` matches every refusal, since the usage line holds the flag. Only `ok === false` carries that half.
- `--age-hours` with no value answers "Unknown option", the message path the older flags already use.
- A rollback to the base within 24 hours of this release would serve kept lists as fresh hits with no refresh, up to their expiry. `fetchedAt` still shows their age. Worth a line in the release note if a rollback is ever on the table.

## Test quality

Tests added: 11. Changed: 6, all rename-only. Green against `d226a61e` unmodified: 0. Tautology shapes found: 0 (no removal test, mocked unit, call-shaped assertion, snapshot or assertion-free test).

- Red by a failed assertion at the base: `cold-cache-walk.test.ts:46` and `:505`.
- Red at the base only once a stub supplies what the base lacks, then by assertion: `cold-cache-walk.test.ts:142` and `:331`, `request-timing.test.ts:296`, `traces.test.ts:162`, `kept-uploads.test.ts:122`.
- Red at the base with no `expect` reached: `kept-uploads.test.ts:67` and `:97` (the read blocks on the held Google and times out), `kept-uploads.test.ts:151` (the scope failure rejects the read), `scripts/lib/with-env.test.mjs:178` (the unit throws "not a profile"). Each is the base behaviour the test exists to rule out.
- All four files that use `packages/fake-google` open with a limits statement, and `kept-uploads.test.ts` names the human step.
- Gaps this review's findings fill: no test counts Analytics queries across a changed list (finding 1), a stale list under a failed gate (finding 2), or how long a kept row exists (finding 3). `promptPrepare` is tested with the clear preparation only.

## Before opening the PR

- **CI readiness:** typecheck, lint, the private-terms check and the whole suite pass at `5e6ce42b`.
- **Commit hygiene:** the tree is clean. This review adds `docs/reviews/stillstats-217/` (this doc and four files under `repro/`), untracked. The repro tests run only through their own config, never in `pnpm test`.
- **Likely reviewer asks:** the walk's aged pass before and after on staging (A); whether acceptance criterion 3 allows the second round of per-video reads (finding 1); the PR body should not close the issue until the staging walk is in.

## Verdict

**Not ready as-is; ready after two small fixes and one decision.** The gate:

- Fix finding 3 (MEDIUM) and finding 2 (LOW) before the PR opens. Each is a few lines with a red test waiting.
- Finding 1 (MEDIUM) needs Nick's decision before the PR opens: accept the extra round of per-video reads and record it in ADR 0025 and the issue, or split a ticket for batch keys that survive a new upload.
- Finding 4 (comment hygiene) can ride in the same remediation as one commit.
- A, B and C are follow-ups: A and C settle on the first staging walk after the merge, B is a ticket.

## Remediation, 2026-12-04

Remediation scope: Nick accepted finding 1's cost and asked for findings 2 and 4 in this PR (2026-12-04).

| Finding             | Commit                                                                         | Proof                                                                                                                                                                                    | Comments added | Verify verdict                                                                                           |
| ------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM)          | `09dc73ca` After a new upload, the per-video reads run once more than a miss   | red→green: `./node_modules/.bin/vitest run apps/api/src/kept-uploads.test.ts -t 'after a new upload'` (red expecting no extra round: received the two per-video queries for the new ids) | 1              | fixed: cost accepted, recorded in ADR 0025 and pinned at one round (proved by execution)                 |
| 2 (LOW)             | `ab699b2a` A failed Analytics gate still refreshed a kept uploads list         | red→green: `./node_modules/.bin/vitest run apps/api/src/kept-uploads.test.ts -t 'failed Analytics gate'` (red: expected 3 to be +0)                                                      | 0              | fixed (proved by execution; request-timing, scoped-reads, channel-summary and the gateway package green) |
| 3 (MEDIUM)          | `9d157170` A kept uploads list stayed in the table up to an hour past 24 hours | red→green: `./node_modules/.bin/vitest run apps/api/src/kept-uploads.test.ts -t 'left the table 24 hours'`                                                                               | 5              | fixed (proved by execution)                                                                              |
| 4 (LOW, aggregated) | `2670b6d4` Four walk comments and lines still described the old way to run it  | read against the code; the walk tests green                                                                                                                                              | 0              | fixed: four lines here, the other three by the merge of main at `9a3ae4a2`                               |

The full suite passes after the round: 272 files, 7015 tests. Finding 1's and 2's repros moved into `apps/api/src/kept-uploads.test.ts` and left `repro/`.

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Finding 1: the extra round of per-video reads after a new upload is accepted, not engineered away. Batch keys that survive a new upload would touch every per-video read's cache key, which is a ticket of its own.
- Finding 2: the gate covers the deferred half of a stale answer, so a failed `gateMiss` read skips the background refresh while the kept value still answers. This mirrors how the gate already holds back every other miss of the same call.
