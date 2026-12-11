# Speed baseline

The baseline of creator-analytics#1037 (Make Stillstats faster), written for creator-analytics#1056. Every fix ticket the epic files cites a number from this file. It also feeds the framework decision in stillstats#215: how much of the wait is the browser and its startup, which a client cache and router could change, and how much is the server and Google, which they could not.

Measured on 2026-12-04, from production data between 2026-11-25 01:43 UTC and 2026-12-04 20:02 UTC. Measured again on 2026-12-11, after the first fixes: see "After the first fixes".

## The sources

- **GlitchTip** (self-hosted), project `stillstats-server`: a trace of every API request since 2026-11-25 01:43 UTC, when `GLITCHTIP_TRACES_SAMPLE_RATE` went to 1.0 on production (the first trace in every group is from that minute). That is 9.8 days at 1.0, past the seven the ticket asks for. GlitchTip gives each route's count, p50 and p95 for the whole period. Its percentiles come in coarse steps (30, 59, 343, 4,806, 9,300 ms recur across routes), so read them as bands, not exact values. Its span breakdown needs DuckDB, which this instance does not run, so the read breakdown comes from the API log line below. Its date filter selects groups, not traces, so it cannot split a route's numbers by date.
- **The API log line** on main-box (`API request`, creator-analytics#1051): each request's total and each read's name, cache result, Google time and database time. Container logs reach back only to the last deploy, so this covers 2026-12-04 18:16 to 20:02 UTC, 129 requests, all after the stillstats#146 release.
- **OpenPanel**: every `web_vital`, `answer_shown` and `extension_surface_shown` event. 301 answers from 25 sessions on 22 devices, 183 web vitals, and 711 extension figures, 215 of them timed.
- **The staging walk** (creator-analytics#1055): see "The cold and warm walk".

Percentiles in this file are computed from the raw events, linear between ranks, except GlitchTip's.

### One release splits the data

stillstats#146 (Cut time to first data displayed by more than 50%) reached production in release 2026.12.4 at 18:07 UTC on 2026-12-04. It went out before the baseline was written, against #1037's rule of no fix before the baseline. It cut the startup chain from four serial round trips to two preloaded reads, split the bundle and gave hashed assets `Cache-Control: public, max-age=31536000, immutable` and compression, and ran a route's Google reads in concurrent waves. Its own benchmark (200 uploads, 40 ms Google latency, 40 ms round trip) took warm `/app/` to first data from 1,267 ms to 369 ms, and cold from 2,703 ms to 583 ms.

So this file reports two periods:

- **Before #146**, 2026-11-25 to 2026-12-04 18:07 UTC: the baseline proper, 298 of the 301 answers and nearly every trace.
- **After #146**, the two hours since: 3 answers, 2 web vitals and the 129 logged requests. Too few to set a budget on. Enough to show which costs #146 left in place.

## Web vitals (p75 is the budget)

Before #146. The budget is p75 LCP under 2,500 ms and p75 INP under 200 ms.

| Screen            | LCP n | LCP p50 | LCP p75 | LCP p95 | INP n | INP p75 |
| ----------------- | ----: | ------: | ------: | ------: | ----: | ------: |
| `/app/`           |    86 |   1,296 |   1,848 |   2,775 |    60 |      40 |
| `/app/videos/:id` |    10 |   1,010 |   1,127 |   4,022 |    12 |      40 |
| `/app/retention`  |     6 |     516 |     904 |   1,109 |     7 |      60 |
| `/app/audience`   |     0 |         |         |         |     0 |         |

Every screen with data already meets the budget at p75. Audience sent no web vital in the period, so it has no number yet. After #146 there is one load of `/app/`, LCP 696 ms and INP 160 ms.

LCP is the wrong measure of the wait here: it fires on the largest paint, which is often the screen's frame with placeholders, so a 1.8 s LCP sits beside a 2.5 s cold answer. The answer times below are the wait a creator feels.

## The time to the answer

`answer_shown`: from navigation start (a load, so the startup chain counts) or from the input (a change) to the rendered answer. Warm means every read came from the cache (`hit`, or `stored` for the retention comparison's stored curves); cold means at least one read went to Google (`miss`). Before #146, in ms:

| Screen            | Kind   | Cache |   n |   p50 |   p75 |   p95 |
| ----------------- | ------ | ----- | --: | ----: | ----: | ----: |
| `/app/`           | load   | warm  |  75 |   919 | 1,292 | 1,903 |
| `/app/`           | load   | cold  |  33 | 2,536 | 3,122 | 4,817 |
| `/app/`           | change | warm  | 118 |   571 |   745 | 1,120 |
| `/app/`           | change | cold  |   8 | 2,509 | 4,627 | 5,772 |
| `/app/videos/:id` | load   | warm  |  23 |   496 |   872 | 2,619 |
| `/app/videos/:id` | load   | cold  |  16 | 2,397 | 2,508 | 2,842 |
| `/app/audience`   | load   | warm  |   6 |   134 |   289 |   395 |
| `/app/audience`   | load   | cold  |   4 | 1,895 | 2,150 | 2,463 |
| `/app/retention`  | load   | warm  |  11 |   416 | 1,082 | 3,110 |
| `/app/retention`  | change | warm  |   4 | 1,160 | 1,204 | 1,302 |

The changes on `/app/`, by what changed:

| Trigger | Cache |   n |   p50 |   p75 |   p95 |
| ------- | ----- | --: | ----: | ----: | ----: |
| filter  | warm  |  70 |   591 |   724 | 1,011 |
| sort    | warm  |  26 |   505 |   568 | 1,161 |
| page    | warm  |   8 |   478 |   524 |   721 |
| window  | warm  |  18 |   908 | 1,130 | 1,307 |
| window  | cold  |   8 | 2,509 | 4,627 | 5,772 |

Every cold change was a window change: the filters, sorts and pages always found their reads cached.

After #146, three answers so far: a warm `/app/` load in 598 ms, a cold one in 6,220 ms, and a cold window change in 1,566 ms.

## The API per route

GlitchTip, the whole period at a sample rate of 1.0 (nearly all before #146), the budget screens' routes and the startup reads, in ms:

| Route                                           |     n | p50 |    p95 |
| ----------------------------------------------- | ----: | --: | -----: |
| `GET /api/channels/:channelId/videos`           | 1,235 | 343 |  4,806 |
| `GET /api/channels/:channelId/summary`          |   228 | 663 |  9,300 |
| `GET /api/channels/:channelId/videos/:videoId`  |    54 | 427 |  2,484 |
| `GET /api/channels/:channelId/audience`         |    15 |  59 | 17,996 |
| `GET /api/channels/:channelId/retention-curves` |    38 |  24 |    177 |
| `GET /api/channels`                             |   398 |  30 |    343 |
| `GET /api/me`                                   |   156 |   7 |     30 |
| `GET /api/me/entitlements`                      |   135 |  38 |     73 |
| `GET /api/me/preferences`                       |   131 |  30 |     59 |
| `GET /api/me/support`                           |   200 |  24 |     59 |
| `GET /api/client-settings`                      |   301 |   1 |      2 |
| `POST /api/events`                              |   289 | 275 |  1,284 |

A 401 to 404 answer sends no trace (ADR 0023), so the refusals are not in these numbers.

## Where a request's time goes

The API log line after #146, 129 requests, in ms. "In process" is the request's total less its reads' Google and database time: the route's own work, the session read, serialising and compressing the answer.

| Route               |   n | Total p50 | Total p95 | In process p50 | In process p95 | With a cold read |
| ------------------- | --: | --------: | --------: | -------------: | -------------: | ---------------: |
| `GET .../videos`    |  60 |       400 |     1,239 |            381 |            486 |               20 |
| `GET .../summary`   |   3 |     1,235 |     4,352 |            292 |            302 |                2 |
| `GET /api/channels` |  12 |        32 |       155 |             32 |            100 |                1 |

The slowest requests, read by read (Google ms, database ms):

- **A cold video list, 5,621 ms.** `uploads` missed and took 5,004 ms of Google time; `videoMetrics` 382 and `videoRevenue` 260 more. The uploads list alone is 89% of the request.
- **A cold video list in a window after publish, 2,783 ms.** Nine `videoDailyRows` reads and nine `videoDailyRevenueRows` reads, every one a miss at 155 to 387 ms of Google time each. Their Google time adds up to about 4.8 s inside a 2.8 s request, so they run about two at a time.
- **The same list warm, 885 to 958 ms.** All 20 reads hit, with 2 to 62 ms of database time each, and still close to 900 ms: the in-process time grows with the reads it joins.
- **A cold channel summary, 4,698 ms.** The same 5,004 ms `uploads` miss, beside six analytics reads of 129 to 678 ms each.

A warm video list spends about 380 ms in process on every request, filter, sort or page alike, where `GET /api/channels` spends 32 ms with the same session read. #146's benchmark measured warm `/summary` plus `/videos` at 42 ms on 200 uploads, so the cost grows with the channel's uploads, which is the suspect: `listVideos` builds every upload's row before it cuts out a page.

## The cold and warm walk

Run on staging on 2026-12-04, 20:53 to 20:54 UTC, after stillstats#146, on the maintainer's channel just reconnected to Google. The cache was not cleared with the printed statement, since no one ran it as the superuser; the reconnect left the channel with no cached reads except those its first `/app/` load had just made: the uploads list and the `last28` reads. So the cold pass is cold for every other window, and never for the uploads list. Times in ms, from the `Server-Timing` header. A read can miss with no Google time when it refuses (revenue on a channel without it), so "reads to Google" counts only the misses that called Google. Google time can pass the total, because #146 runs a route's reads in waves.

| Read                    | Window   | Cold total | Cold reads to Google | Cold Google time | Warm total | Warm in process |
| ----------------------- | -------- | ---------: | -------------------: | ---------------: | ---------: | --------------: |
| `/app/` summary         | lifetime |        628 |               2 of 9 |              346 |        187 |             182 |
| `/app/` video list      | lifetime |      1,505 |               1 of 5 |              271 |      1,133 |           1,122 |
| `/app/videos/:id`       | lifetime |        607 |              6 of 11 |            1,227 |         30 |              15 |
| `/app/` summary         | last7    |        349 |               2 of 9 |              196 |        118 |             113 |
| `/app/` video list      | last7    |        836 |               1 of 5 |              354 |        554 |             542 |
| `/app/videos/:id`       | last7    |        334 |              5 of 11 |              635 |         38 |              21 |
| `/app/audience`         | last7    |        382 |              8 of 10 |            1,259 |         21 |              19 |
| `/app/` summary         | last28   |        159 |               0 of 9 |                0 |        174 |             167 |
| `/app/` video list      | last28   |        545 |               0 of 5 |                0 |        531 |             512 |
| `/app/videos/:id`       | last28   |        356 |              4 of 11 |              500 |         31 |              14 |
| `/app/audience`         | last28   |        340 |              8 of 10 |            1,164 |         12 |              10 |
| `/app/` summary         | last90   |        436 |               2 of 9 |              217 |        230 |             223 |
| `/app/` video list      | last90   |        785 |               1 of 5 |              242 |        706 |             682 |
| `/app/videos/:id`       | last90   |         37 |              0 of 11 |                0 |         39 |              19 |
| `/app/audience`         | last90   |        423 |              8 of 10 |            1,595 |         15 |              13 |
| `/app/` summary         | last365  |        441 |               2 of 9 |              214 |        204 |             198 |
| `/app/` video list      | last365  |      1,120 |               1 of 5 |              240 |        990 |             975 |
| `/app/videos/:id`       | last365  |         38 |              0 of 11 |                0 |         38 |              18 |
| `/app/audience`         | last365  |      1,254 |              8 of 10 |            3,027 |         16 |              15 |
| `/app/` video list      | first1   |      1,406 |             10 of 14 |            1,771 |      1,076 |           1,045 |
| `/app/videos/:id`       | first1   |        507 |              5 of 12 |              494 |        263 |             243 |
| `/app/` video list      | first7   |      1,531 |              9 of 14 |            1,473 |      1,011 |             984 |
| `/app/videos/:id`       | first7   |        670 |              5 of 12 |              500 |        285 |             266 |
| `/app/` video list      | first28  |      1,438 |              9 of 14 |            1,510 |      1,058 |           1,038 |
| `/app/videos/:id`       | first28  |        388 |              0 of 12 |                0 |        284 |             267 |
| `/app/` video list      | first90  |      1,841 |              9 of 15 |            1,726 |      1,306 |           1,277 |
| `/app/videos/:id`       | first90  |        304 |              0 of 12 |                0 |        309 |             289 |
| `/app/` video list      | first365 |      2,969 |             10 of 17 |            2,954 |      1,905 |           1,876 |
| `/app/videos/:id`       | first365 |        342 |              0 of 12 |                0 |        364 |             332 |
| `/app/retention` curves | none     |         18 |               0 of 1 |                0 |         17 |               9 |
| `/app/retention` picker | none     |      1,149 |               0 of 5 |                0 |      1,188 |           1,175 |

What the walk shows:

- **The list rebuild is larger on staging than on production.** A warm video list spends 512 to 1,876 ms in process, with no Google time and 11 to 31 ms of database time. It is largest in the windows after publish (984 to 1,876 ms), which join a daily row per upload. The retention picker spends 1,175 ms in process warm, on the same uploads. Staging runs on its own box and database, so its size differs from production's 381 ms p50; the two agree on the cause, cause 2.
- **With the uploads list cached, a cold window adds 0.1 to 1.1 s of Google time to the video list** (first365: 2,969 ms cold, 1,905 warm). Audience is all Google: 340 to 1,254 ms cold, 12 to 21 ms warm. A cold uploads list, which the walk could not reach, adds the 5.0 s the production log shows (cause 1).
- **Every cold answer the walk made is under the 3,000 ms cold-cache target**, the slowest the first365 video list at 2,969 ms. A cold uploads read is what breaks the target, so stillstats#217 has to rerun the walk with the cache cleared, uploads included.

## The extension

`extension_surface_shown`, from a surface's element appearing to its figure showing, before #146, in ms:

| Surface                  | Cache |   n |   p50 |   p75 |    p95 |
| ------------------------ | ----- | --: | ----: | ----: | -----: |
| Studio card              | warm  | 127 |   647 |   811 |  2,550 |
| Studio card              | cold  |  23 | 7,287 | 9,426 | 14,110 |
| Studio content list      | warm  |  23 | 1,314 | 1,527 |  4,024 |
| youtube.com feed         | warm  |  14 | 2,755 | 3,242 |  4,127 |
| youtube.com channel page | warm  |  10 | 3,226 | 3,613 |  6,427 |
| youtube.com watch page   | warm  |   9 | 2,398 | 3,277 |  3,589 |
| youtube.com Shorts       | warm  |   4 |    28 |   687 |  2,267 |

215 of the 711 events carry a time; the rest came from extension builds before the timing (creator-analytics#1054). After #146: four warm cards at a p75 of 1,760 ms and one cold card at 3,489 ms.

- **creator-analytics#540 (public pages read a channel's pills page by page):** a public page's pill takes 3.2 to 3.6 s at p75 even when every read came from the cache, five times a warm Studio card's 811 ms. That gap is the paging #540 describes, 50 uploads a request, each one rebuilding the whole list (cause 2 below).
- **creator-analytics#555 (the channel page and Shorts sweeps scan every tile on every tick):** the event times the figure, not the tick, so it cannot prove or rule out the sweep's cost. The channel page's 3,613 ms p75 is the upper bound of what the sweep could add, and it shares the public pages' paging; Shorts, at 687 ms p75, shows no wait to fix. #555 still needs the Chrome performance trace its body asks for.

## The named suspects

Each is proved or ruled out with its number.

1. **The browser keeping no answer: proved.** 49 of the 130 changes before #146 (38%) were the second change of the same control within a minute of the first, a sort or filter toggled back, and so most likely an answer the browser had already shown; they took 43 s. 81 of the 108 `/app/` loads were the same screen and window loaded again in a session, a median 72 s after the first, and took 104 s. Every one went back to the API. The count is an estimate: the events carry what changed, never its value, so a toggle that went on to a third state counts as a return.
2. **The startup chain: proved before #146, fixed by #146.** A warm `/app/` load took a median 919 ms and a warm change 571 ms. The 348 ms between them is the startup a load pays and a change does not: the chain of client settings, then `me`, then four reads, round trip after round trip, and the bundle. The chain's own server time is small (client settings 1 ms, `me` 7 ms, the four reads 24 to 38 ms at p50), so nearly all of it is round trips and the bundle. #146 removed the chain; its effect needs a week of loads to read.
3. **The reads awaited one after another in one transaction: proved, partly fixed by #146.** After #146 a cold window change still reads its 18 daily batches about two at a time, 2.8 s for 4.8 s of Google time. Before #146 the cold window change took a median 2,509 ms and a p95 of 5,772 ms.
4. **The video list rebuilding every upload per page: proved.** About 380 ms in process on every warm `GET .../videos` after #146, 12 times the 32 ms of `GET /api/channels`, and two thirds of a warm change's 571 ms median. It is the one cost every filter, sort and page pays, warm or cold.
5. **The `quota_usage` row lock: not seen.** No logged request shows a database wait that a lock would explain: the largest database time is 553 ms, on a request whose `uploads` miss wrote its result. The log line times the read's database work and cannot tell a lock wait from a write, so this rules out a frequent wait, not a rare one. stillstats#155 finding 4 keeps the case open.
6. **The session read on every signed-in request: ruled out.** `GET /api/me` answers at a p50 of 7 ms and `GET /api/channels`, which reads the session and one table, in 32 ms in process. A cookie cache would save at most a few ms a request.
7. **The single bundle with no cache headers or compression: proved before #146, fixed by #146.** #146 measured the initial JavaScript at 967.8 KB (312.9 KB gzip) before and 617.0 KB (203.4 KB gzip) after. Production now serves six initial JavaScript files, 679,579 bytes, about 223 KB compressed, every one `immutable`, so a repeat visit downloads none of it. Fetched one after another, each on a new connection, the four large ones take 0.9 to 1.0 s; a browser fetches them at once over one connection, in roughly a third of that. The bundle was part of the 348 ms startup gap in suspect 2, not more.

## Ranked causes

Share of the felt wait: the sum of every `answer_shown` time before #146, 353.6 s over 298 answers. The shares overlap (a revisit can also be cold), so they do not add up to 100%.

| Rank | Cause                                       |                                                                                                                             Share of felt wait | Number                                                                                                                      | Fix                                                                    |
| ---: | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------: | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
|    1 | Cold Google reads, chiefly the uploads list |                                                                                                               33% (116 s over 61 cold answers) | A cold answer waits a median 1.6 to 1.9 s longer than the same answer warm; one cold `uploads` read is 5.0 s of Google time | stillstats#217                                                         |
|    2 | The video list rebuilt on every request     | 25% (about 380 ms on each of 234 `/app/` answers, measured after #146 and assumed the same before, where `GET .../videos` had a p50 of 343 ms) | 381 ms p50 in process on a warm `GET .../videos`                                                                            | stillstats#218                                                         |
|    3 | The browser keeping no answer               |                                                                            12% for the toggled-back changes, up to 42% with the repeated loads | 49 changes and up to 81 loads went back to the API for an answer already shown                                              | stillstats#219, in TanStack Query after #217 and #218 (stillstats#215) |
|    4 | The startup chain and the bundle            |                                                                                                                                17% before #146 | 348 ms per load                                                                                                             | #146, shipped; the bundle-size guard holds it: stillstats#220          |
|    5 | The `quota_usage` lock, the session read    |                                                                                                                      not measurable / under 1% |                                                                                                                             | none                                                                   |

For stillstats#215, which decided on these numbers (no framework migration; the browser cache is TanStack Query, after #217 and #218): of the wait before #146, the part a client cache and router could remove is at most cause 3, between 12% and 42%, and cause 4, which #146 has already removed without one. Causes 1 and 2, 58% together, are on the server: a client cache cannot make a first look at a window faster, and only a revisit skips the list rebuild. A creator who never returns to an answer gets nothing from a client cache, and every creator gets something from causes 1 and 2.

### The p75 wait, cause by cause

The same causes against the p75 answer on `/app/` before #146, which is where 234 of the 298 answers were:

| Answer      |      p75 | Server: cold Google reads | Server: list rebuild |         Browser: startup and bundle |                                                                                 Browser: no answer kept |
| ----------- | -------: | ------------------------: | -------------------: | ----------------------------------: | ------------------------------------------------------------------------------------------------------: |
| Warm change |   745 ms |                         0 |   about 380 ms (51%) |                                   0 |   46 of the 118 warm changes are returns; a client cache saves at most each one's wait, less its render |
| Cold change | 4,627 ms |      about 3,880 ms (84%) |    about 380 ms (8%) |                                   0 | 0: a first look, or a read past the server cache's window, where stillstats#219 shows no browser answer |
| Warm load   | 1,292 ms |                         0 |   about 380 ms (29%) | about 348 ms (27%), removed by #146 |                     68 of the 75 warm loads repeat a window, 32 of them coming back from another screen |
| Cold load   | 3,122 ms |      about 1,830 ms (59%) |   about 380 ms (12%) | about 348 ms (11%), removed by #146 | 0: a first look, or a read past the server cache's window, where stillstats#219 shows no browser answer |

The cold Google share is the cold p75 less the warm p75 of the same answer. The reads awaited in one transaction sit inside the cold Google share (they make it longer, not separate). The session read is under 32 ms of any answer (under 5% of a warm change), and the `quota_usage` lock was not seen.

## Budgets

Set on 2026-12-04, from these numbers.

- **API p95 budget for the hot reads, warm:** 1,000 ms for `GET .../videos` and `GET .../summary`, 500 ms for every other budget route. Today a warm video list is 400 ms at p50 and 1,239 ms at p95 after #146, so the rebuild fix has to land to meet it.
- **The cold-cache target:** a cold answer on any budget screen at p75 under 3,000 ms from the input, so the first look at a window is no more than about three times a warm one. Before #146 a cold `/app/` load was 3,122 ms at p75 and a cold window change 4,627 ms.
- **The change budget, warm:** p75 under 500 ms for a filter, sort or page change on `/app/`. Before #146 it was 724, 568 and 524 ms.

## After the first fixes

Measured on 2026-12-11, from production data between 2026-12-05 03:12 UTC and 2026-12-11 14:14 UTC, 6.5 days. `GLITCHTIP_TRACES_SAMPLE_RATE` was 1.0 for all of it.

### The releases in the window

- **2026.12.4.1**, deployed 2026-12-05 03:12 UTC: stillstats#217 (a read within 23 hours of the last uploads list answers it `stale` while it refreshes, instead of waiting on Google; with no entry, or one older than 23 hours, it still waits, ADR 0025), stillstats#218 (the video list no longer rebuilds every upload per request) and stillstats#220 (the initial JavaScript budget, a build guard that changes nothing a creator sees).
- **2026.12.5**, released 2026-12-05 15:32 UTC: the Subscribers card. No speed change.
- **2026.12.5.1**, released 2026-12-05 18:51 UTC: the sign-in screen's header and footer. No speed change. 60 of the window's 77 answers ran on it, and production still runs it.

Each fix below is read against "Before #146", the baseline proper, since 2026.12.4 (#146) shipped 9 hours before 2026.12.4.1. Those 9 hours hold 5 answers, 4 web vitals and 12 extension figures, too few to read as #146's own result, so this file reports no number for #146 alone.

### How much data

77 answers from 17 sessions on 16 devices, 66 web vitals and 137 extension figures, all timed. That is a quarter of the baseline's 298 answers. Read each p75 below with its n: one session can move a percentile drawn from 5 events.

The API log line covers less than the window. The API container restarted on 2026-12-10 07:02 UTC on the same release, and its logs reach back only to that restart, so the read breakdown covers 2026-12-10 07:23 to 2026-12-11 14:08 UTC, 390 requests. GlitchTip still cannot split by date, so its route numbers are for the whole period since 2026-11-25.

### Web vitals

| Screen            | LCP n | LCP p75 | LCP p95 | INP n | INP p75 | Before #146: LCP p75, INP p75 |
| ----------------- | ----: | ------: | ------: | ----: | ------: | ----------------------------: |
| `/app/`           |    28 |   1,610 |   2,764 |    26 |      70 |                     1,848, 40 |
| `/app/videos/:id` |     2 |   1,950 |   1,952 |     7 |     260 |                     1,127, 40 |
| `/app/retention`  |     0 |         |         |     1 |      40 |                       904, 60 |
| `/app/audience`   |     0 |         |         |     2 |      46 |                               |

`/app/` meets the budget (LCP 2,500 ms, INP 200 ms) at p75. `/app/videos/:id` misses INP at 260 ms, on 7 reports. A report is one screen view's INP: the slowest of its interactions after skipping the slowest one for every 50 interactions, as web.dev defines INP (`inpOf` in `apps/web/src/screen-timing.ts`). So 7 reports are 7 screen views. The two slowest, 432 and 456 ms, came from two views in one session within one minute, and the other five are 40 to 88 ms. That is too few to call a miss of the stillstats#215 trigger, and it is the number to watch.

### The time to the answer

After the first fixes, in ms, beside the same row before #146:

| Screen            | Kind   | Cache |   n |   p50 |   p75 |   p95 | Before: n, p75, p95 |
| ----------------- | ------ | ----- | --: | ----: | ----: | ----: | ------------------: |
| `/app/`           | load   | warm  |  24 |   404 |   599 | 1,500 |    75, 1,292, 1,903 |
| `/app/`           | load   | cold  |  15 | 1,954 | 2,788 | 3,545 |    33, 3,122, 4,817 |
| `/app/`           | change | warm  |  18 |   295 |   358 | 1,179 |     118, 745, 1,120 |
| `/app/`           | change | cold  |   5 | 1,464 | 1,758 | 1,876 |     8, 4,627, 5,772 |
| `/app/videos/:id` | load   | warm  |   6 |   388 | 1,517 | 1,897 |      23, 872, 2,619 |
| `/app/videos/:id` | load   | cold  |   3 | 1,476 | 1,620 | 1,735 |    16, 2,508, 2,842 |
| `/app/videos/:id` | change | cold  |   1 |   555 |   555 |   555 |                     |
| `/app/audience`   | load   | cold  |   3 | 1,076 | 1,106 | 1,131 |     4, 2,150, 2,463 |
| `/app/retention`  | load   | warm  |   2 |   464 |   492 |   514 |    11, 1,082, 3,110 |

The changes on `/app/`, by what changed:

| Trigger | Cache |   n |   p50 |   p75 |   p95 | Before: n, p75 |
| ------- | ----- | --: | ----: | ----: | ----: | -------------: |
| filter  | warm  |  15 |   294 |   309 |   531 |        70, 724 |
| sort    | warm  |   0 |       |       |       |        26, 568 |
| page    | warm  |   0 |       |       |       |         8, 524 |
| window  | warm  |   3 | 1,140 | 1,268 | 1,371 |      18, 1,130 |
| window  | cold  |   5 | 1,464 | 1,758 | 1,876 |       8, 4,627 |

A warm `/app/` answer, load or change, now takes about half as long at p75 as it did before #146, and so does a warm retention load. A cold answer takes 11 to 62% less, by screen. The exception is a warm `/app/videos/:id` load, 1,517 ms at p75 from 872, on 6 loads. The share of answers that were cold rose, from 61 of 298 (20%) to 27 of 77 (35%). A likely reason, not measured: with fewer visits, more of them came after the read cache's window had run out.

### The budgets

- **The cold-cache target, p75 under 3,000 ms (stillstats#217):** met on every budget screen with a cold answer: `/app/` load 2,788 ms (n 15), `/app/` change 1,758 (n 5), `/app/videos/:id` load 1,620 (n 3), `/app/audience` load 1,106 (n 3). Retention had no cold answer. The `/app/` load clears the target by 212 ms, so it is the one to watch.
- **The change budget, warm p75 under 500 ms for a filter, sort or page change (stillstats#218):** met for filters, 309 ms (n 15, from 724). No sort or page change was made in the window, so those two have no production number yet.
- **The API p95 budget, warm:** met on the three routes the API log line holds enough warm requests for: `GET .../videos` 217 ms (n 44) and `GET .../summary` 230 ms (n 5), against 1,000; `GET /api/channels` 46 ms (n 18), against 500. The other budget routes, `GET .../videos/:videoId`, `GET .../audience` and `GET .../retention-curves`, had one warm request or none in the log, so they get no verdict here.

### The API per route

The API log line, 2026-12-10 07:23 to 2026-12-11 14:08 UTC, in ms. Cold means at least one read went to Google; a miss that refuses (revenue on a channel without it) makes no Google call and counts as warm. "In process" is as in "Where a request's time goes".

| Route               | Cache |   n | Total p50 | Total p75 | Total p95 | In process p50 | In process p95 | Before: total p50, p95; in process p50 |
| ------------------- | ----- | --: | --------: | --------: | --------: | -------------: | -------------: | -------------------------------------: |
| `GET .../videos`    | warm  |  44 |        52 |        63 |       217 |             35 |            167 |               400, 1,239; 381 (all 60) |
| `GET .../videos`    | cold  |  19 |     1,423 |     1,759 |     1,996 |             38 |            785 |                                        |
| `GET .../summary`   | warm  |   5 |        64 |       133 |       230 |             49 |            202 |              1,235, 4,352; 292 (all 3) |
| `GET .../summary`   | cold  |  11 |     1,331 |     1,823 |     2,064 |             68 |            169 |                                        |
| `GET /api/channels` | warm  |  18 |        29 |        35 |        46 |             29 |             46 |                   32, 155; 32 (all 12) |

The "before" column is the log line after #146 and before the fixes, 2026-12-04 18:16 to 20:02 UTC.

- **In the log's 31 hours, the uploads list never waited on Google.** Of 81 `uploads` reads, 61 hit and 20 answered `stale` with no Google wait; none missed. Before the fixes one cold `uploads` read took 5,004 ms.
- **The list rebuild is gone.** A warm video list spends 35 ms in process at p50, from 381 ms, about what `GET /api/channels` spends.
- **In the log, what a cold answer waits on is the analytics reads.** The slowest cold video list, 2,680 ms, waited on `videoMetrics` (1,118 ms of Google time) and `videoRevenue` (603 ms). The slowest cold summary, 2,118 ms, read eight analytics batches of 134 to 370 ms each.

GlitchTip, the whole period since 2026-11-25 at a sample rate of 1.0, so the baseline's traces are still in it:

| Route                                           |     n | p50 |   p95 | At the baseline: n, p50, p95 |
| ----------------------------------------------- | ----: | --: | ----: | ---------------------------: |
| `GET /api/channels/:channelId/videos`           | 1,858 | 275 | 3,095 |            1,235, 343, 4,806 |
| `GET /api/channels/:channelId/summary`          |   312 | 663 | 9,300 |              228, 663, 9,300 |
| `GET /api/channels/:channelId/videos/:videoId`  |    71 | 427 | 2,484 |               54, 427, 2,484 |
| `GET /api/channels/:channelId/audience`         |    23 | 663 | 3,857 |               15, 59, 17,996 |
| `GET /api/channels/:channelId/retention-curves` |    40 |  24 |    59 |                  38, 24, 177 |
| `GET /api/channels`                             |   573 |  30 |   427 |                 398, 30, 343 |
| `POST /api/events`                              |   514 | 221 | 1,030 |              289, 275, 1,284 |

`GET /api/me/entitlements` and `GET /api/me/preferences` have sent no trace since 2026-12-04 15:19 UTC: the startup chain #146 removed is gone in production too.

### The extension

`extension_surface_shown`, in ms:

| Surface                  | Cache |   n |   p50 |   p75 |   p95 | Before #146: n, p75 |
| ------------------------ | ----- | --: | ----: | ----: | ----: | ------------------: |
| Studio card              | warm  | 101 |   353 |   491 |   674 |            127, 811 |
| Studio card              | cold  |  26 | 2,902 | 3,952 | 5,367 |           23, 9,426 |
| youtube.com feed         | warm  |   2 | 1,038 | 1,092 | 1,135 |           14, 3,242 |
| youtube.com channel page | warm  |   4 |   768 |   947 | 1,045 |           10, 3,613 |
| youtube.com watch page   | warm  |   4 |   924 |   980 | 1,110 |            9, 3,277 |

The public pages, which read a channel's pills page by page (creator-analytics#540), now show a warm pill in about 1 s at p75, from 3.2 to 3.6 s. That fits #218, since each page no longer rebuilds the whole list, though the extension's timing does not show where the time went. On 10 events this is a direction, not a figure.

### The causes, after the fixes

Share of the felt wait: the sum of every `answer_shown` time in the window, 73.6 s over 77 answers (an average of 0.96 s an answer, from 1.19 s before #146). The method is the baseline's, and on the data before #146 it gives the baseline's shares again. The shares overlap, so they do not add up to 100%.

| Rank | Cause                                   | Before #146 | After the fixes | Number after                                                                                                                   |
| ---: | --------------------------------------- | ----------: | --------------: | ------------------------------------------------------------------------------------------------------------------------------ |
|    1 | Cold Google reads                       |         33% |             51% | 37.3 s over 27 cold answers; in the API log they are analytics reads, never the uploads list                                   |
|    2 | The video list rebuilt on every request |         25% |              3% | 35 ms, the warm video list's in-process p50 from the API log, taken for each of 62 `/app/` answers as the baseline took 380 ms |
|    3 | The browser keeping no answer           |   12 to 42% |       4% to 25% | below                                                                                                                          |
|    4 | The startup chain and the bundle        |         17% |              8% | 109 ms, `/app/`'s warm load median less its warm change median, taken for each of 53 loads on every screen                     |

Causes 2 and 4 take one typical figure for every answer, as the baseline did, so they are estimates of size, not each answer's own cost. Cause 1's share grew because the others shrank and more answers were cold, not because a cold answer got slower: a cold answer is 11 to 62% faster at p75 than before #146, by screen.

### Cause 3, the browser keeping no answer

This is what stillstats#219 targets. Its share splits three ways, because a cache held in the page's memory, as TanStack Query keeps it, can shorten a return inside the page and not a page loaded again:

| Part                                                                   | Before #146                    | After the fixes            | An in-memory cache can shorten it |
| ---------------------------------------------------------------------- | ------------------------------ | -------------------------- | --------------------------------- |
| A change toggled back (the second change of a control within a minute) | 49 of 130 changes, 43.0 s, 12% | 7 of 24 changes, 2.9 s, 4% | yes, down to its render           |
| An `/app/` window loaded again, coming back from another screen        | 32 loads, 30.6 s, 9%           | 7 loads, 2.0 s, 3%         | yes, down to its render           |
| An `/app/` window loaded again by a reload or a new tab                | 49 loads, 73.3 s, 21%          | 14 loads, 13.9 s, 19%      | no                                |

**What stillstats#219 as written can save on the counted returns, by this estimate: at most 7% of the felt wait after the fixes (2.9 plus 2.0 s of 73.6), down from 21% before #146.** It is a ceiling, since `answer_shown` runs through the render, which a cached answer still pays. Counting the reloads, which only an answer kept across a page load could save, the ceiling is 25%, from 42%. The returns' own waits are short now: the 7 toggled-back changes took a median 296 ms (544 ms for the 49 before #146), and the 7 returns to `/app/` from another screen a median 264 ms (886 ms for the 32 before). Every part is an estimate, with two limits. The events carry what changed, never its value, so a control changed from A to B and then to C within a minute counts the second change as a return though C was never shown. And a load counted as a reload is one whose session's previous answer was on the same screen, since the events carry no flag for a page load.

### The p75 wait, cause by cause

The same causes against the p75 answer on `/app/` after the fixes, where 62 of the 77 answers were:

| Answer      |      p75 | Server: cold Google reads | Server: list rebuild | Browser: startup and bundle |                                                                                 Browser: no answer kept |
| ----------- | -------: | ------------------------: | -------------------: | --------------------------: | ------------------------------------------------------------------------------------------------------: |
| Warm change |   358 ms |                         0 |    about 35 ms (10%) |                           0 |     7 of the 18 warm changes are returns; a client cache saves at most each one's wait, less its render |
| Cold change | 1,758 ms |      about 1,400 ms (80%) |     about 35 ms (2%) |                           0 | 0: a first look, or a read past the server cache's window, where stillstats#219 shows no browser answer |
| Warm load   |   599 ms |                         0 |     about 35 ms (6%) |          about 109 ms (18%) |                      18 of the 24 warm loads repeat a window, 7 of them coming back from another screen |
| Cold load   | 2,788 ms |      about 2,190 ms (79%) |     about 35 ms (1%) |           about 109 ms (4%) | 0: a first look, or a read past the server cache's window, where stillstats#219 shows no browser answer |

The rebuild and startup columns take one typical figure for every row (the warm video list's in-process p50 and the warm load and change medians' gap), as the before table did, so they size each cause at p75 rather than measure it there. The cold Google column is the cold p75 less the warm p75 of the same answer.

A cold answer can still be a return: 3 of the window's 21 repeated `/app/` loads were cold, after their reads had outlived the server cache. Before #146, 13 of the 81 repeated loads were cold, and 3 of the 49 changes counted as returns were cold. The browser cache saves none of them: stillstats#219's acceptance criteria show no browser answer past the server cache's window.

## The sample rate

`GLITCHTIP_TRACES_SAMPLE_RATE` stayed at 1.0 on production from 2026-11-25 01:43 UTC through the window above. creator-analytics#1056 records its drop to 0.1 and the read-back.

## Method

The numbers come from the GlitchTip API (`transaction-groups`), OpenPanel's export API (`/export/events`, its first page read again one event a page, since that page drops rows), and `dokploy-tools logs api`, read on 2026-12-04 and again on 2026-12-11 with read-only credentials. From stillstats#393, `pnpm perf:pull` reads all three for a window into one folder, the API's request timings from the admin route (stillstats#392) in place of the log, which keeps only the time since the container last started; `apps/api/src/perf-pull-cli.ts` holds its steps. The changes counted as returns are the even ones in a run of the same trigger and filter within 60 s in one session; the repeated loads are `/app/` loads whose window the session had already loaded.
