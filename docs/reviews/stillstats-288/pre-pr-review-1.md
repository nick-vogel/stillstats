# Pre-PR review: stillstats#288 The summary's days carry subscribers gained, subscribers lost and average view duration (adversarial)

**Branch:** `stillstats-288-summary-days-subscribers-duration` vs `origin/main` (merge-base `433b1ab5` Merge pull request #301 from nick-vogel/stillstats-248-earlier-range-sum-cards)
**Reviewed at:** HEAD `3423cbf2ca21b2a79b9f90a3e0d6796199d672d3` (Merge remote-tracking branch 'origin/main' into stillstats-288-summary-days-subscribers-duration), clean worktree, 13 files total, +562 / −138
**Reviewed against:** stillstats#288 and its acceptance criteria, the "New daily fields" and "Net subscribers counts every format" decisions of its parent stillstats#246, `AGENTS.md`, `.claude/rules/`, the global rules in `~/.claude/rules/`
**Date:** 2026-12-07
**Reviewer:** Claude Fable 5.2 (high), adversarial pass

## What was verified and how

| Check                                                                                                            | Method                                                                                                                                                                                                                                                                                                                         | Result                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Lifetime with a format, after every format's Lifetime was read and Google then processed another day             | `docs/reviews/stillstats-288/repro/every-format-days.test.ts`, first test, on the API harness (real Postgres, fake Google)                                                                                                                                                                                                     | **Broke** (Issue 1): `daily` runs to 2026-10-05, `everyFormatSubscribers` ends on 2026-10-04                          |
| Lifetime with a format, after another window was read and Google then processed a day with no row for the format | Same file, second test                                                                                                                                                                                                                                                                                                         | **Broke** (Issue 1): `everyFormatSubscribers` runs to 2026-10-05, `daily` ends on 2026-10-04                          |
| A cold summary of every format: the reads its `Server-Timing` header lists against the queries Google answered   | `docs/reviews/stillstats-288/repro/duplicate-read-timing.test.ts`                                                                                                                                                                                                                                                              | **Broke** (Issue 2): one day by day query at Google, `channelDailySeries miss` listed twice with the same Google time |
| A format's summary, its own reads all cached, while the Analytics API answers 500                                | `docs/reviews/stillstats-288/repro/every-format-read-outage.test.ts` at the head, and on a temp copy with the 12 changed source files at their `433b1ab5` versions                                                                                                                                                             | **Broke** (Issue 3): 502 at the head, 200 on the base                                                                 |
| Lifetime with a format on a cold cache                                                                           | API harness, one read after `setLastProcessedDay`                                                                                                                                                                                                                                                                              | Held                                                                                                                  |
| The last 7 days with a format, after every format was read and Google then processed another day                 | API harness, the first repro's steps with `window=last7`                                                                                                                                                                                                                                                                       | Held                                                                                                                  |
| Two formats' summaries at once on a cold cache                                                                   | API harness, `Promise.all` of Shorts and videos                                                                                                                                                                                                                                                                                | Held: one unfiltered day by day query, both answers aligned and equal                                                 |
| A channel created today, Lifetime with a format                                                                  | API harness, creation time at the clock's now                                                                                                                                                                                                                                                                                  | Held: both lists empty                                                                                                |
| The sample channel's losing day                                                                                  | Node script over `sample-channel.ts`: every format's gained against `subscribersLostOn` on the last nine days                                                                                                                                                                                                                  | Held: 2026-10-11 gains 3 and loses 8, inside the last 7 days                                                          |
| Fix audit: the recommended diffs of Issues 1, 2 and 3 together                                                   | A temp copy of HEAD with the three diffs applied: the four repro tests, then `apps/api/src/channel-summary.test.ts`, `request-timing.test.ts`, `cold-cache-walk.test.ts`, `traces.test.ts`, `video-list.test.ts` and `packages/youtube-gateway`, the type check of the gateway and the API, and `biome check` on the two files | 4 of 4 repro tests pass, 297 of 297 suite tests pass, both type checks and the lint pass                              |
| Setup: the suites beside the change, on the branch head                                                          | `pnpm exec vitest run apps/api/src/channel-summary.test.ts packages/fake-google/src/fake-google.test.ts apps/api/src/video-detail.test.ts apps/api/src/request-timing.test.ts apps/api/src/cold-cache-walk.test.ts`                                                                                                            | 334 of 334 pass                                                                                                       |
| Setup: type check on the branch head                                                                             | `pnpm typecheck`                                                                                                                                                                                                                                                                                                               | Pass                                                                                                                  |
| Setup: lint of the repro folder                                                                                  | `pnpm exec biome check docs/reviews/stillstats-288`                                                                                                                                                                                                                                                                            | Pass                                                                                                                  |
| The full suite, the browser walk and its screenshots, the real Google                                            | Not run here                                                                                                                                                                                                                                                                                                                   | Not run                                                                                                               |

**Overall:** The six metrics ride in the one day by day query, the v3 cache key keeps an old entry out, the fake and the sample channel answer the new metrics with a losing day, and on every calendar window the whole channel's subscribers line up with the format's days. Three things do not hold, each LOW. On Lifetime with a format, the two day lists end on different days once Google processes a day between two reads (Issue 1), which no screen reads yet. A summary of every format lists its daily series read twice in `Server-Timing` and the request line (Issue 2). A format's summary that the base answers from the cache is refused when the every-format read alone has to go to a failing Google (Issue 3). None blocks the merge. Issue 1 is worth fixing before the net subscribers chart reads the field.

## Confirmed Issues

### 1. On Lifetime with a format, `everyFormatSubscribers` does not hold the days of `daily` once Google processes a day between two reads — LOW

- **Location:** `apps/api/src/channel-summary.ts:327-340`, with `apps/api/src/daily-series.ts:17-18`
- **Attribution:** introduced. `git show 433b1ab5:apps/api/src/channel-summary.ts | grep -c everyFormatSubscribers` prints 0, and `git log --oneline --reverse -S'everyFormatSubscribers' 433b1ab5..HEAD` names `3c368303` (stillstats#288 The summary's days carry subscribers gained, subscribers lost and average view duration).
- **Real-world trigger:** a creator has the summary open on Lifetime around the hour Google publishes a new day, and picks a format inside the six-hour cache window. In one order the format's series is read fresh and gains the new day while every format's series comes from the cache without it. In the other, the format has no row on the new day, so its days end on the cached last processed day while every format's fresh series runs one day further. **LOW, capped:** no screen reads the field at this head (`git grep -n everyFormatSubscribers -- apps/web/src` prints nothing), so there is no user path yet. Upgrade to MEDIUM once the net subscribers chart of stillstats#246 reads it, check via that grep.

**Evidence** — `apps/api/src/channel-summary.ts:289` and `:327-340` each call `everyDayOf` on their own series:

```ts
const daily = everyDayOf(range, processedThrough, series.value, noChannelDay)
// ...
everyFormatSubscribers: everyDayOf(
  range,
  processedThrough,
  everyFormatSeries.value,
  noChannelDay,
).map(({ day, subscribersGained, subscribersLost }) => ({
```

and `apps/api/src/daily-series.ts:17-18` ends each list at that series' own latest row:

```ts
const latest = [processedThrough, ...rowOf.keys()].sort().at(-1) ?? processedThrough
const lastDay = latest < endDate ? latest : endDate
```

**Failure mode** — a calendar window and a custom range end on `processedThrough` (`apps/api/src/calendar-range.ts:85` and `:97`), so `lastDay` is capped there for both lists and they match. Lifetime ends today (`apps/api/src/calendar-range.ts:81`), so each list runs to its own series' latest row. The two series have separate cache entries, fetched at different times, so their latest rows differ whenever Google processes a day between the two fetches. The executed run: with the last processed day cached as 2026-10-04, `daily` answered 2026-09-28 to 2026-10-05 and `everyFormatSubscribers` 2026-09-28 to 2026-10-04 in the first test, and the reverse in the second. `packages/api-types/src/channel-summary.ts:270-275` promises "the whole channel's subscribers gained and lost on each day of `daily`, in the same order". A chart that walks the two lists by position reads past the end of one of them, and one that walks `everyFormatSubscribers` alone draws a different last day from every other chart.

**Recommended fix** — lay every format's rows on the days of `daily`, as `withRevenueOf` lays revenue on them:

```diff
--- a/apps/api/src/channel-summary.ts
+++ b/apps/api/src/channel-summary.ts
@@
   averageViewDuration: 0,
 }
 
+function everyFormatSubscribersOf(
+  daily: { day: string }[],
+  everyFormat: ChannelDayTotals[],
+): NonNullable<ChannelSummaryAnswer['everyFormatSubscribers']> {
+  const rowOf = new Map(everyFormat.map((row) => [row.day, row]))
+  return daily.map(({ day }) => {
+    const { subscribersGained, subscribersLost } = rowOf.get(day) ?? noChannelDay
+    return { day, subscribersGained, subscribersLost }
+  })
+}
+
 type RevenuePart =
@@
       daily: history.daily,
       ...(everyFormatSeries
-        ? {
-            everyFormatSubscribers: everyDayOf(
-              range,
-              processedThrough,
-              everyFormatSeries.value,
-              noChannelDay,
-            ).map(({ day, subscribersGained, subscribersLost }) => ({
-              day,
-              subscribersGained,
-              subscribersLost,
-            })),
-          }
+        ? { everyFormatSubscribers: everyFormatSubscribersOf(daily, everyFormatSeries.value) }
         : {}),
```

**Remediation brief**

- **Design intent:** `daily` is the spine of the summary's answer. Everything else by day is laid on its days: revenue through `withRevenueOf` (`apps/api/src/daily-series.ts:33-44`, "A revenue row for a day the series does not run to is left out"), the stored history through `withHistoryOf`, and the uploads through `dailyDays`. `everyFormatSubscribers` holds one entry for each day of `daily`, in the same order, with every format's row for the day or zeros when that series holds no row for it. The new function needs a doc comment in the repo's style that says so.
- **Full surface:** `apps/api/src/channel-summary.ts:327-340` (the answer's field) and a new function beside `noChannelDay` at `apps/api/src/channel-summary.ts:44-52`. `history.daily` holds the same days as `daily` (`apps/api/src/channel-history.ts:87-90` maps one to one), so passing `daily` is right. The stub API already builds both lists from one `daysOf(chosen.range)` (`apps/site/test/screenshot/stub-api.ts:245` and `:308`) and needs no change. No other caller builds the field.
- **Must preserve:** on a calendar window the answer is unchanged, pinned by `apps/api/src/channel-summary.test.ts:751` ("a %s summary carries the whole channel's subscribers gained and lost on each of its days, a losing day among them and zeros for a day YouTube leaves out, read with no filter") and `:786`. `everyDayOf` stays as it is, with its two other callers (`apps/api/src/channel-summary.ts:289`, `apps/api/src/video-detail.ts:320`). Dropped on purpose: `everyFormatSubscribers` no longer runs to every format's own latest row, which is the defect.
- **The fix's own failure:** in the first test's order, every format's cached series holds no row for the newly processed day, so that day answers 0 gained and 0 lost until the cached entry is replaced, at most six hours later (`packages/youtube-gateway/src/reads/channel-daily-series.ts:39`). That is the same zero `withRevenueOf` already answers for a revenue day the cache lacks. The remediation's test asserts that zero by value (`test-every-fallback-path`). An answer that says "not known yet" for such a day would need a nullable day in the type and is outside this finding.
- **Do not touch:** `everyDayOf`'s "or to Google's latest row should it answer a later one" (`apps/api/src/daily-series.ts:17`), which is on the base and sets where `daily` ends.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-288/repro/vitest.config.ts --root . every-format-days` fails both tests now and passes both after. The preserved repro is `docs/reviews/stillstats-288/repro/every-format-days.test.ts`, with its helpers in `docs/reviews/stillstats-288/repro/harness.ts`.

### 2. A summary of every format lists its daily series read twice in `Server-Timing` and the request line, each with the Google time of the one query — LOW

- **Location:** `apps/api/src/channel-summary.ts:276`, reported through `packages/youtube-gateway/src/youtube-gateway.ts:1558-1563`
- **Attribution:** pre-existing, exposed. The gateway has emitted one timing for each item of a batch, items that share one cache key included, since before the branch: `git diff --stat 433b1ab5 -- packages/youtube-gateway/src/youtube-gateway.ts` prints nothing. This branch makes it reachable: `git log --oneline --reverse -S"{ name: 'channelDailySeries', request: range }" 433b1ab5..HEAD` names `3c368303`, the first batch to send one key twice. The repro cannot run on the base as written, since the base's query asks three metrics.
- **Real-world trigger:** every summary with no format chosen, cold or warm. There is no user path: a creator sees nothing. The request line of each such summary, its `Server-Timing` header and the cold-cache walk that reads the header (`apps/api/src/cold-cache-walk.ts:58-77`) count one read and its Google time twice. **LOW, capped:** no user path.

**Evidence** — `apps/api/src/channel-summary.ts:268` and `:276` send one cache key twice with no format chosen:

```ts
{ name: 'channelDailySeries', request },
// ...
{ name: 'channelDailySeries', request: range },
```

and `packages/youtube-gateway/src/youtube-gateway.ts:1438-1448` writes the one flight's timing to each index, which `:1559-1563` emits:

```ts
for (const timing of timings) {
  if (timing) onRead?.(timing)
}
```

**Failure mode** — the executed run: a cold `window=last7` summary, one unfiltered day by day query in `api.google.analyticsRequests`, and the header `read4-google;desc="channelDailySeries miss Google";dur=1.9, ... read9-google;desc="channelDailySeries miss Google";dur=1.9`. `ReadTiming` says `googleMs` is the time "inside its YouTube API calls" (`packages/youtube-gateway/src/youtube-gateway.ts:54-59`), and the second entry made no call. Summed over the request, Google's time is overstated by the series' whole query, and the count of cold reads by one, in the numbers the walk records for the summary.

**Recommended fix** — the gateway reports each distinct read of a batch once:

```diff
--- a/packages/youtube-gateway/src/youtube-gateway.ts
+++ b/packages/youtube-gateway/src/youtube-gateway.ts
@@
     if (mode === 'answer') {
-      for (const timing of timings) {
-        if (timing) onRead?.(timing)
-      }
+      const reported = new Set<string>()
+      for (const [index, timing] of timings.entries()) {
+        const key = keys[index]
+        if (!timing || key === undefined || reported.has(key)) continue
+        reported.add(key)
+        onRead?.(timing)
+      }
     }
```

**Remediation brief**

- **Design intent:** a batch may name one read twice, and the gateway answers both places from one cache row or one flight (`missesByKey`, `packages/youtube-gateway/src/youtube-gateway.ts:1100` and `:1146-1148`). `onRead` describes reads, not places in a batch: one timing for each distinct cache key, in input order, the same on a cold and on a warm batch. The comment above the loop (`:1558`) gains the rule.
- **Full surface:** `packages/youtube-gateway/src/youtube-gateway.ts:1558-1563` only. `keys` is in scope from `:1066`. The freshness tracker (`apps/api/src/freshness.ts:56-59` and `:64-68`) reads the results, never the timings, and takes a minimum and an `every`, so a repeated result changes nothing there.
- **Must preserve:** the input order of the timings and one timing for every distinct read, pinned by `apps/api/src/request-timing.test.ts:154` and `:252`, `apps/api/src/cold-cache-walk.test.ts`, `apps/api/src/traces.test.ts:145` and the `packages/youtube-gateway` suites. A refused or gated-out item keeps reporting as it does now. Dropped on purpose: the second timing of an item whose cache key an earlier item of the same batch carries.
- **Do not touch:** the every-format read's fixed place in the batch (`apps/api/src/channel-summary.ts:246-248` and `:276`). It keeps the typed tuple's places fixed while the earlier reads stay the only optional tail, and the gateway reads the key once. A follower of another request's flight still reports that flight's Google time (`packages/youtube-gateway/src/youtube-gateway.ts:1210-1220`), since that request did wait on it.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-288/repro/vitest.config.ts --root . duplicate-read-timing` fails now and passes after. The preserved repro is `docs/reviews/stillstats-288/repro/duplicate-read-timing.test.ts`.

### 3. A format's summary that the base answers from the cache is refused when the every-format read alone meets a failing Google — LOW

- **Location:** `apps/api/src/channel-summary.ts:283-285`
- **Attribution:** introduced. The repro passes on a copy of the tree with the branch's 12 changed source files at their `433b1ab5` versions and fails at the head, and `git log --oneline --reverse -S'everyFormatSubscribers' 433b1ab5..HEAD` names `3c368303`.
- **Real-world trigger:** the every-format series and the format's own reads sit in the cache with different ages, which happens whenever a creator reads every format first and a format later. Once the every-format entry leaves the cache, the format's summary needs one query, and a failing Analytics API, an exhausted Analytics quota or one failed query refuses the whole summary, where the base answers it from the cache. The user path is real, a "Google failed" refusal in place of the Shorts summary, but it needs a Google failure inside that window, and the outcome is a refusal, never a wrong figure. The read feeds no screen at this head. **LOW.**

**Evidence** — `apps/api/src/channel-summary.ts:283-285`:

```ts
// With a format chosen, the whole channel's subscribers gained and lost by day.
const everyFormatSeries = creatorContentType ? everyFormatRead : undefined
if (everyFormatSeries && !everyFormatSeries.ok) return everyFormatSeries
```

**Failure mode** — the executed run: every format's last 7 days read at 19:00 Pacific Time, Shorts at 23:00, the reporting day turns and the last processed day is read again under its new key, and at 01:30 every format's series has left the cache (six hours, `packages/youtube-gateway/src/reads/channel-daily-series.ts:39`) while the Shorts reads stay until 05:00. With the Analytics API answering 500, the Shorts summary answers 502 at the head and 200 on the base. The summary's other optional part refuses alone: `earlierPartOf` (`apps/api/src/channel-summary.ts:90-93`), "Any other refusal of either read refuses the earlier part alone, never the summary."

**Recommended fix** — a refused every-format read leaves the summary standing, without the field:

```diff
--- a/apps/api/src/channel-summary.ts
+++ b/apps/api/src/channel-summary.ts
@@
   if (!totals.ok) return totals
   if (!series.ok) return series
-  // With a format chosen, the whole channel's subscribers gained and lost by day.
-  const everyFormatSeries = creatorContentType ? everyFormatRead : undefined
-  if (everyFormatSeries && !everyFormatSeries.ok) return everyFormatSeries
+  const everyFormatSeries = creatorContentType && everyFormatRead.ok ? everyFormatRead : undefined
   const revenue = revenuePartOf(revenueTotals, revenueDays, revenueByFormat, currency)
```

**Remediation brief**

- **Design intent:** the summary's own reads (totals, series, revenue, uploads) decide whether it answers. A part read for one chart refuses alone, as the earlier part does. With a format chosen, `everyFormatSubscribers` is present when its read answered and absent when it was refused, and the net subscribers chart of stillstats#246 draws only when the days carry its figures. A refusal is never cached for this read, so the next summary asks Google again.
- **Full surface:** `apps/api/src/channel-summary.ts:283-285`. Two comments state the old rule and change with it: the field's doc at `packages/api-types/src/channel-summary.ts:270-275` ("Absent with no format, which reads them in `daily` and costs no extra query" gains "and when its read was refused, which never refuses the summary"), and `summariseChannel`'s doc at `apps/api/src/channel-summary.ts:188-200`, which names the field. The stub API always answers the field with a format (`apps/site/test/screenshot/stub-api.ts:305-316`) and stays as it is.
- **Must preserve:** a refusal that covers the whole channel still refuses the summary through `totals` at `apps/api/src/channel-summary.ts:281`: the batch checks the connection once for every item (`packages/youtube-gateway/src/youtube-gateway.ts:1073` and `:1105-1111`), and a failed gate read answers its refusal to every other miss (`:1519-1523`). The suites that pin the refusals are `apps/api/src/channel-summary.test.ts` (`:1032`, "a summary whose uploads read Google stops answering partway gets google_failed", and the `failAnalytics` tests at `:1573`, `:1882`, `:1972` and `:2137`). The freshness of the answer counts only reads that answered (`apps/api/src/freshness.ts:56-59`), so a refused every-format read adds nothing to it. Dropped on purpose: the summary's refusal on a refused every-format read.
- **The fix's own failure:** the fix adds a fallback, the absent field, and `test-every-fallback-path` asks for a test that asserts it: the preserved repro, with one more line that the answer has no `everyFormatSubscribers`. The refusal no longer reaches the creator, so what must still surface is the gateway's own log line for the failed call, which this change leaves alone.
- **Do not touch:** `if (!series.ok) return series` at `apps/api/src/channel-summary.ts:282`. The format's own series is the summary's spine, and its refusal refuses the summary on the base too. A cold format summary with one query too few left in the quota is refused at the head where the base answered: the epic accepts that query ("costs one more query per cache window only when that read is not already cached"), and this fix happens to answer that summary too.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-288/repro/vitest.config.ts --root . every-format-read-outage` fails now with 502 and passes after. The preserved repro is `docs/reviews/stillstats-288/repro/every-format-read-outage.test.ts`.

## Reviewed and Dismissed

- held: Lifetime with a format on a cold cache. API harness, one read with the last processed day at 2026-10-05 and no Shorts row that day: both lists run 2026-09-28 to 2026-10-05.
- held: the last 7 days with a format, after every format was read and Google then processed another day. API harness: both lists end on the cached last processed day, since a calendar window ends there (`apps/api/src/calendar-range.ts:85`).
- held: two formats' summaries at once on a cold cache. API harness, `Promise.all`: one unfiltered day by day query at Google, both answers aligned with their `daily`, and the two `everyFormatSubscribers` equal.
- held: a channel created today, Lifetime with a format. API harness: 200, `daily` and `everyFormatSubscribers` both empty.
- held: the sample channel's losing day. Node script over `apps/site/test/screenshot/sample-channel.ts`: on 2026-10-11 every format gains 3 and loses 8, the day sits inside the last 7 of the sample, and no other of the last nine days nets below zero by accident of the formula.
- cleared: `apps/api/src/calendar-range.ts:97`, a custom range with a format cannot split the two lists, since a range ending after the last processed day is refused before any metric read.
- cleared: `packages/youtube-gateway/src/reads/channel-daily-series.ts:38`, an entry cached in the old shape cannot be read as the every-format series, since both places of the batch take their key from the one v3 `cacheKey`, and the branch's own test covers a v2 entry (`apps/api/src/channel-summary.test.ts`, "a daily series cached before its days carried subscribers gained and lost and average view duration is read again from Google").
- cleared: `packages/youtube-gateway/src/reads/result-table.ts:13-22`, a day row with a null or missing metric from Google reads as 0, never `NaN` or `undefined`, for each of the six.
- cleared: `packages/fake-google/src/reports/daily-totals.ts:32-37`, the fake's day report cannot swallow a query it should refuse, since every metric must be one of its day metrics and an empty `metrics` is none of them.
- cleared: `apps/api/src/channel-summary.ts:255-280`, the every-format read cannot land in the earlier reads' places, since the batch is a typed tuple with the earlier reads as its only optional tail, and `pnpm typecheck` passes.
- cleared: `packages/api-types/src/channel-summary.ts:265-269`, a zero average view duration on a day with no row is the answer's own promise ("A day YouTube reports no numbers for has zeros"), and the ticket asks for it.
- cleared: `packages/youtube-gateway/src/youtube-gateway.ts:1099` and `:1118`, a stale every-format entry named twice in one batch starts one background refresh, since the stale items are kept by cache key.
- cleared: `apps/api/src/video-detail.ts:320-324`, the video detail's days keep their three zeros through the new `zero` argument, typed against the day's own shape.
- cleared: no screen changes. The diff touches no file under `apps/web/src`, and `git grep -n "everyFormatSubscribers\|subscribersLost" -- apps/web/src` prints nothing, so no screen reads a new field, by name or by walking a day's keys.
- not run: whether the real Analytics API still answers the six metrics by day, unfiltered and under each format filter. It needs a signed-in channel, which this pass has none of. The ticket's live check of 2026-12-07 covers it, and the read's comment records it.

## Verdict

Three proven breaks, all LOW, and no merge blocker.

- **Issue 1 (LOW, follow-up):** on Lifetime with a format, `everyFormatSubscribers` and `daily` end on different days once Google processes a day between two reads. Capped at LOW because no screen reads the field yet. It becomes MEDIUM the day the net subscribers chart reads it, so fix it before that ticket lands.
- **Issue 2 (LOW, follow-up):** a summary of every format reports its daily series read twice in `Server-Timing` and the request line.
- **Issue 3 (LOW, follow-up):** a format's summary the base answers from the cache is refused when the every-format read alone meets a failing Google.

The three recommended diffs were applied together on a temp copy of HEAD: the four repro tests pass, and the 297 tests of the suites beside them stay green.
