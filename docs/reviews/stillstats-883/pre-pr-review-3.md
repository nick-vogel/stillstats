# Pre-PR review: stillstats#883 Numbers before upload markers (adversarial)

**Branch:** `stillstats-883-summary-numbers-first` vs `origin/main` (merge-base `2a9a682d113d9ccafdad8dc16db261a0cce55f98`, Merge pull request #884 from nick-vogel/stillstats-881-cache-windows)
**Reviewed at:** HEAD `6ead4ef34e06a8267f4f264044650d49d63d76cd` (stillstats#883 pre-PR review 2) + 0 files with uncommitted changes, 28 files total, +1640 / −119
**Reviewed against:** [stillstats#883](https://github.com/nick-vogel/stillstats/issues/883), `CONTEXT.md` (Upload marker), ADRs 0003, 0006, 0017, 0023 and 0025, repository rules
**Date:** 2026-12-29
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                        | Method                                                                                                                                                                                                             | Result                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                           | Verified origin, instructions, issue, merge base, both commit subjects and clean checkout. Excluded the four prior review artifacts from the attack.                                                               | Passed                                                                                                                                 |
| Project suite                                | `pnpm test` on Node v24.16.0, below the declared minimum                                                                                                                                                           | 8,455 passed, 2 expected failures and 1 timeout at 5 seconds in `apps/web/src/phone-chart-options.test.ts:351`. The full suite is red. |
| Timeout rerun                                | `pnpm test apps/web/src/phone-chart-options.test.ts` on Node v24.22.1                                                                                                                                              | All 9 passed. No repeatable defect established.                                                                                        |
| Focused suites                               | `pnpm test apps/api/src/summary-before-uploads.test.ts apps/web/src/late-upload-markers.test.ts apps/api/src/web-entry.test.ts` on Node v24.22.1                                                                   | 36 passed in 3 files                                                                                                                   |
| Integrated reproduction                      | Real App and summary route, Postgres harness, fake Google. Only summary requests reach the real API. Share the first response across development mounts and delay its delivery until the background read finishes. | Two red cases and a green control on Node v24.22.1                                                                                     |
| 1. Reporting day changes                     | Move the test clock two seconds across Pacific midnight between the two requests.                                                                                                                                  | Broke, first day's marker missing                                                                                                      |
| 2. Read fails after playlist success         | Drop the video details response before delivering the first summary. Count successful playlist requests across the page load.                                                                                      | Broke, two reads of the same page                                                                                                      |
| 3. Successful read finishes early            | Same channel and timing, fixed clock, all Google responses succeed.                                                                                                                                                | Held, one marker and one playlist request                                                                                              |
| 4. Slow cold list and tight gate             | Hold the playlist through the first answer, compare the two responses with an ordinary summary, then refuse the Analytics gate in a separate case.                                                                 | Held, figures first, equal numbers and quota on success, no playlist on gate refusal                                                   |
| 5. Cached, omitted and empty cases           | Exercise the warm answer, bootstrap URL, missing parameter and empty list in the focused suites.                                                                                                                   | Held, no extra request on warm data, complete legacy answer, empty list distinct from pending                                          |
| 6. One format on paid and ended channels     | Seed two formats with different impressions and CTR in Postgres.                                                                                                                                                   | Held, only the selected format counted                                                                                                 |
| 7. Other read finishes during lookup or gate | Hold the cache lookup or Analytics gate until a concurrent read commits.                                                                                                                                           | Held, one playlist read in both orderings                                                                                              |
| 8. Background database error                 | Reject the scope after lookup, drain pending work and try a fresh read.                                                                                                                                            | Held, logged, no unhandled rejection, new read succeeds                                                                                |
| 9. Old or missing replies                    | Switch windows, return, change format, toggle comparison, fail a marker response and return no markers.                                                                                                            | Held, correct cards, charts and marker ownership                                                                                       |
| 10. Invalid requests                         | Send empty, repeated and unknown uploads values through the route.                                                                                                                                                 | Held, 400 before Google                                                                                                                |
| 11. Layout                                   | Ran the two late-marker steps extracted from the Chrome walk against the existing build and branch stub at 1440px and 375px.                                                                                       | Held, identical rounded positions and heights for charts, table and list                                                               |
| 12. Connection changes                       | Run the branch's Postgres membership and revocation cases with a held playlist.                                                                                                                                    | Held, no pending response for a revoked connection or figures for the stranger                                                         |
| Trace and age                                | Inspect the filter allowlist, pending result and timing writes.                                                                                                                                                    | Cleared, neither the parameter value nor a pending timestamp enters these outputs                                                      |

**Overall:** The first answer can render independently and the tested layouts stay put. The second request starts a new summary and loses two facts about the first one, the exact dates and the outcome of a finished, failed read. Fix both before merge.

## Confirmed Issues

### 1. A rolling window loses a visible day's upload at Pacific midnight — MEDIUM

- **Location:** `apps/web/src/ChannelSummaryFigures.tsx:160-164,630-638`, `apps/api/src/channel-summary.ts:333,396`.
- **Attribution:** Introduced. At the merge base, `git show` puts the single summary request at `apps/web/src/ChannelSummaryFigures.tsx:141-143` and its own uploads at line 221. The API used the same daily days at `apps/api/src/channel-summary.ts:440-445`. `git log -S'readLateUploads'` on the component first finds `ded8f3ad` (stillstats#883 Show the channel summary's numbers before the upload markers are read).
- **Real-world trigger:** A creator opens Last 7 days shortly before midnight Pacific, or the browser delays consuming a preloaded summary. The reporting window advances before the second request. A video published on the oldest displayed day loses its marker. The figures remain correct. Missing chart context caps this at MEDIUM.

**Evidence**

```ts
const body = await readAnswer<ChannelSummaryAnswer>(
  `/api/channels/${channelId}/summary?${summaryQueryOf(query)}`,
)
return { uploads: 'uploads' in body ? (body.uploads ?? null) : null }
```

**Failure mode**

With the last reported row on October 3, the first answer at 23:59:59 Pacific starts September 27. At 00:00:01 the four-day processing bound advances to October 4. The second `last7` answer starts September 28. Both requests succeed, but the API filters out the September 27 upload before the page sees it. The chart still starts on September 27. The same upload renders once in the fixed-clock control.

**Recommended fix**

Pass the first answer's actual day bounds to the marker request. For rolling windows with days, use the existing custom range serializer with the first and last displayed days and the original visibility. Keep the initial query, route and preference key unchanged. Keep fixed ranges fixed and handle lifetime and zero-day answers explicitly. A marker request should never replace the figures. Coordinate its request mode with finding 2.

**Remediation brief**

- **Design intent:** Markers belong to the points already on screen. The page alone knows which summary it accepted. Preserve that range even if a new request would choose a later processed day. Keep marker delivery independent of comparison and layout changes.
- **Full surface:** Build the request in `apps/web/src/channel-summary.ts:192-213`, pass the accepted answer through `apps/web/src/ChannelSummaryFigures.tsx:160-164,620-638` and keep the merge at line 248. The range checks are in `apps/api/src/window-query.ts:17-33` and `apps/api/src/calendar-range.ts:45-48,81,87-96,133-140`. Keep the filter in `apps/api/src/channel-summary.ts:288-334`. Match the new follow-up URL in `apps/site/test/screenshot/browser-walk.ts:13815` and check the summary fixtures at `apps/site/test/screenshot/stub-api.ts:447,1502-1513` and `apps/web/src/fake-api.ts:196,249-251`. Add the boundary to `apps/web/src/late-upload-markers.test.ts:108-159` and the API cases in `apps/api/src/summary-before-uploads.test.ts:134-175`.
- **Must preserve:** The first preload at `apps/api/src/web-entry.ts:108-114`, the selected channel, visibility, currency, format and request lifetime, and the one follow-up across comparison changes. Keep the named windows' own comparison calculations on the initial answer. If the range is no longer available, leave the numbers and held rows alone. Never poll or substitute another window.
- **Do not touch:** The processing bound, marker grouping or row geometry. The successful control and Chrome checks below isolate the missing input.
- **Proof:** `docs/reviews/stillstats-883/repro/markers.test.ts`, case `rollover`. Run `pnpm exec vitest run --config docs/reviews/stillstats-883/repro/markers.config.ts --root .`. Line 109 got zero markers instead of one. The control passed.

### 2. A failed video details read makes the page read the playlist twice — MEDIUM

- **Location:** `apps/web/src/ChannelSummaryFigures.tsx:160-164`, `packages/youtube-gateway/src/youtube-gateway.ts:1228-1234,1379-1391,1612-1615,1646-1649,1786-1805`.
- **Attribution:** Introduced. `git show` at the merge base shows the gateway already retired completed reads at line 1574, but the summary waited at `apps/api/src/channel-summary.ts:440` and the page issued one request. `git log -S'summaryDeferredReads'` on that API module and `git log -S'readLateUploads'` on the page both lead to `ded8f3ad` (stillstats#883 Show the channel summary's numbers before the upload markers are read).
- **Real-world trigger:** On a cold open, Google returns the playlist and the video details connection drops. The failure settles while other numbers are being assembled or the first response is in transit. The follow-up repeats work and spends quota on a page that already loaded. The repro uses one API process, one creator and one successful playlist page per read.

**Evidence**

```ts
const existing = allowCoalesce
  ? (inFlight.get(flightKey) ?? flights.get(flightKey))
  : undefined
```

**Failure mode**

Neither map contains a failed read that ended before the new batch began. The failed uploads result has no cache entry. The page asks for an ordinary blocking summary, so the gateway starts a new playlist walk. Two summary requests produced two successful playlist reads and the second summary returned `google_failed`. The 1,200 engaged views and chart remained on screen. The existing failure test checks the refusal and logging but never counts the successful playlist pages preceding the failure.

**Recommended fix**

Distinguish the page's marker follow-up from an independent summary load. Give that follow-up a way to join the deferred read or use its cached success, and recognize a completed failure without starting another playlist walk. One option is a bounded, short-lived reference to the deferred operation scoped to its initiating user and channel, returned with the pending answer and echoed only on the follow-up. Keep ordinary requests free to retry. Avoid a channel-wide negative cache.

**Remediation brief**

- **Design intent:** A page load owns one attempt. A later independent load may try again. Recheck the caller's connection and use the normal scoped cache for data. Keep any completion record bounded, release it on expiry, and retain no playlist payload there. A missing or failed completion on the originating process can leave the markers absent. Preserve ADR 0025's separate-process behavior and keep query values out of traces.
- **Full surface:** Align the query and answer at `packages/api-types/src/channel-summary.ts:28-52,354-364` and exports at `packages/api-types/src/index.ts:60-68`. Parse in `apps/api/src/routes/channel-summary.ts:34-62,74-92` and account for any new key in `apps/api/src/request-trace.ts:23-50`. Carry the intent via `apps/api/src/channel-summary.ts:380,424-438,453-466,587` and `apps/api/src/freshness.ts:60-75`. The gateway owns deferred results and coalescing at `packages/youtube-gateway/src/youtube-gateway.ts:184-218,631-643,1151-1176,1228-1234,1379-1391,1646-1684,1786-1805`. Update the client and fixtures listed in finding 1, including the distinction between first and second requests at `apps/web/src/late-upload-markers.test.ts:98-118`. Cover the settled failure in `apps/api/src/summary-before-uploads.test.ts:282-305` and update the handoff description in `docs/adr/0025-the-uploads-list-answers-stale-while-it-refreshes.md:20`.
- **Must preserve:** Successful joins through slow cache lookups and gates, the existing failure log and reporter, ordinary retry after failure, no wait on the first cold answer, no pending age, and the complete answer without the parameter. If joining or recording a failure itself fails, keep the original failure observable, settle the background work, keep figures visible and finish without polling. Keep `summary-before-uploads.test.ts`, `late-upload-markers.test.ts` and `web-entry.test.ts` green.
- **Do not touch:** The playlist pagination and video batching in `packages/youtube-gateway/src/reads/uploads.ts:190-302` or the video list's ordinary read in `apps/api/src/video-list.ts:547`. The successful control and overlapping batch checks below show the existing success path works.
- **Proof:** `docs/reviews/stillstats-883/repro/markers.test.ts`, case `failure`. Run `pnpm exec vitest run --config docs/reviews/stillstats-883/repro/markers.config.ts --root .`. Line 108 counted two playlist requests instead of one.

## Reviewed and Dismissed

- held: The successful control showed one first-day marker, one playlist request and the original figures after the read had already finished.
- held: The cold answer beat a held playlist and preserved the numbers and quota on success. A refused gate stopped the playlist.
- held: Cached data needed no marker follow-up, bootstrap matched the first query, the legacy request waited and an empty list stayed distinct from a pending list.
- held: Paid and ended Short summaries returned 300 impressions and 0.02 CTR from the selected video alone.
- held: A concurrent read that completed while a batch waited on its lookup or gate was reused.
- held: A rejected database scope left no unhandled rejection and a fresh read succeeded.
- held: Out-of-order windows, a format change, comparison refresh, empty markers and a failed follow-up kept the correct view and row count in the focused DOM suite.
- held: Empty, repeated and unknown uploads choices returned invalid_uploads without any Google call.
- held: The two isolated Chrome steps passed at 1440px and 375px. The full browser walk was not run.
- held: The membership and revoked-connection cases in the Postgres harness returned the expected refusals.
- cleared: `apps/api/src/request-trace.ts:49-51` retains known keys only. `apps/api/src/freshness.ts:61-66` skips pending reads and `packages/youtube-gateway/src/youtube-gateway.ts:1798,1819-1823` supplies no timing indices for them.

## Verdict

Two MEDIUM merge blockers. Zero CRITICAL, HIGH or LOW findings. Re-run the preserved three cases and the project checks before merge.

## Approach decisions

- The page's second request asks for the uploads alone (`uploads=only`) and never starts a read of the list. The gateway's `joinScoped` answers from the cache or from the read already running, as a mode of the batch code that `readManyScoped` uses. This replaces finding 2's option of a completion record, which nothing needs now.
- That request names the first and last day on the charts as a custom range, through the summary's own range serializer. Lifetime, and a new channel's window whose day is past the last processed one, keep the window's name: both start on the creation day.
- A second request that reaches another API process, or one that restarted, before the list is cached gets no markers until the next load. ADR 0025 records it.

## Remediation, 2026-12-29

| Finding         | Commit                                                                       | Proof                                                                                                                                                   | Comments added                                                    | Verify verdict                       |
| --------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------ |
| 2 (MEDIUM)      | `65ec3530` A failed video details read made the page read the playlist twice | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-883/repro/markers.config.ts --root .`, case `failure`                                 | doc comments of the new functions and types, 2 lines in the tests | fixed, one LOW edge (below)          |
| 1 (MEDIUM)      | `aff230f0` A rolling window lost a visible day's upload at Pacific midnight  | red→green: the same command, case `rollover`                                                                                                            | the doc comment of `markersQueryOf`                               | fixed, one LOW regression introduced |
| 1, rework (LOW) | `31c080b1` A new channel's only day kept no marker                           | red→green: `pnpm exec vitest run apps/web/src/channel-summary.test.ts`, "a window whose last day shown is past the last processed day keeps its window" | the same doc comment, reworded, 2 lines in the test               | fixed                                |

Checks at `31c080b1`, on Node v24.22.1: `pnpm test` in two shards, 374 files, 8,469 passed and 2 expected failures. `pnpm test:tooling`, 286 passed. `pnpm typecheck` passed at `aff230f0`, and again in `apps/web` and `apps/api` with the rework. The browser walk's two late marker steps passed at 1440px and 375px, and the full walk was not run.

### Known regressions, deferred

- LOW, from `65ec3530`: "a join can answer null while another reader is taking over the same read". The running read must fail in its database scope or on its own caller's limits, and the other reader must have joined after the request for the markers. The page's own background read always joins first, and a test holds that order. The markers stay out until the next load, with no extra Google call.
- LOW, from `aff230f0`: "A summary read again for its change keeps the days first asked for." It needs the window to move on, the comparison turned on, and the list still out of the cache, all in one load. The newest day's upload then has no marker until the next load. The brief asks for one follow-up across comparison changes.

### Rework briefs

- Achieve: a named window whose last answered day is past the answer's last processed day keeps its name, since the API refuses that custom range. Preserve: every other calendar window names its days, a custom range keeps its own, and a summary with no day asks for nothing. Proof: the test above, and the new channel case in `apps/api/src/summary-before-uploads.test.ts`.
