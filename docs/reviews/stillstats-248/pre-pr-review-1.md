# Pre-PR review: stillstats#248 The summary's earlier range and the change on five cards (adversarial)

**Branch:** `stillstats-248-earlier-range-sum-cards` vs `origin/main` (merge-base `ebfe5ea6` Merge pull request #300 from nick-vogel/stillstats-287-release-chart-toggles-flag)
**Reviewed at:** HEAD `e39e7413b53cb641e3e6f881fdab0608d1c0db57` (Merge remote-tracking branch 'origin/main' into stillstats-248-earlier-range-sum-cards), clean worktree, 25 files total, +1174 / −61
**Reviewed against:** stillstats#248 and its acceptance criteria, `AGENTS.md`, `.claude/rules/`, the global rules in `~/.claude/rules/`
**Date:** 2026-12-07
**Reviewer:** Claude Fable 5.2 (high), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                                                                                 | Method                                                                                                                                                                                                                                                                                                                                                      | Result                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A 403 on the earlier revenue read, alone in its probe group, then Google answering revenue again                                                                                                                                                      | `docs/reviews/stillstats-248/repro/earlier-read.test.ts` on the API harness (real Postgres, fake Google), with the comparison on and off                                                                                                                                                                                                                    | Broke with the comparison on: the summary's own revenue reads are answered `not_monetized` from the earlier read's 24-hour entry, with no Google call (Issue 1). Passes with it off |
| A cold summary with exactly the summary's own six Analytics queries left before the reserve                                                                                                                                                           | Same file, same harness, `quotaUsage` set to 90,000 − 6                                                                                                                                                                                                                                                                                                     | Broke with the comparison on: 503 `quota_reserved` where the comparison off answers 200 (Issue 2)                                                                                   |
| A difference smaller than the card's unit can write (watch hours, revenue)                                                                                                                                                                            | `node docs/reviews/stillstats-248/repro/change-rounding.ts`, the real `changeLineOf`                                                                                                                                                                                                                                                                        | Broke: "+0.0 (+10.0%)", "Up 10.0%, 0.0 more than the previous 28 days" (Issue 3)                                                                                                    |
| The change line's other edge inputs: zero against zero, a fall to zero, a huge rise, negative revenue on either side, a one-day range, `de-DE`, a refused earlier revenue                                                                             | Node script over `changeLineOf`                                                                                                                                                                                                                                                                                                                             | Held                                                                                                                                                                                |
| The earlier range's dates across a leap day, a year end and a one-day range                                                                                                                                                                           | Node script over `earlierRangeOf`, seven ranges                                                                                                                                                                                                                                                                                                             | Held: every earlier range has the range's day count and ends the day before its start                                                                                               |
| Two cold summaries of one window at once                                                                                                                                                                                                              | API harness, `Promise.all` of two reads                                                                                                                                                                                                                                                                                                                     | Held: both 200, the same earlier part, two earlier queries in total                                                                                                                 |
| A channel younger than its calendar window                                                                                                                                                                                                            | API harness, a channel created 2026-09-25, Last 28 days                                                                                                                                                                                                                                                                                                     | Held: `too_new` over 2026-09-15 to 2026-09-24, no earlier query (see Reviewed and Dismissed for its wording)                                                                        |
| The summary view's change across card states: comparison off with an earlier part answered, comparison on with none, no revenue reported, `not_monetized` with `too_new`, `consent_missing` with a refused read, an answer with no subscribers gained | Node script over `summaryViewOf`                                                                                                                                                                                                                                                                                                                            | Held                                                                                                                                                                                |
| The public repository rule on the branch's commits, and em-dashes in shipped copy                                                                                                                                                                     | `pnpm --silent check:private --range origin/main..HEAD`; a scan of the added lines outside docs and tests                                                                                                                                                                                                                                                   | Held: exit 0, no term printed; no em-dash added                                                                                                                                     |
| ADR 0013 and CONTEXT.md carry the change and the two terms (criterion 11)                                                                                                                                                                             | `git diff ebfe5ea6 -- CONTEXT.md docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md`                                                                                                                                                                                                                                                                | Held: **Earlier range** and **Change** defined, with Delta, trend and comparison under Avoid; the ADR's list names the change                                                       |
| Fix audit: the recommended diffs of Issues 1 and 3                                                                                                                                                                                                    | A temp clone of HEAD with both diffs applied: the two repros, then `apps/api/src/channel-summary.test.ts`, `packages/youtube-gateway`, `packages/database/test/read-cache.test.ts`, `apps/web/src/card-change.test.ts`, `apps/web/src/channel-summary.test.ts`, the type check of the gateway, the API and the web app, and `biome check` on the four files | Issue 1's test and the rounding script pass; 210 of 210 tests pass; type check exit 0; lint clean. Issue 2's test still fails there, as no diff is recommended for it               |
| Setup: the suites beside the change, on the branch head                                                                                                                                                                                               | `pnpm exec vitest run apps/api/src/channel-summary.test.ts packages/youtube-gateway packages/fake-google apps/web/src/card-change.test.ts apps/web/src/channel-summary.test.ts`                                                                                                                                                                             | 332 of 332 pass                                                                                                                                                                     |
| Setup: type check on the branch head                                                                                                                                                                                                                  | `pnpm typecheck`                                                                                                                                                                                                                                                                                                                                            | Exit 0                                                                                                                                                                              |
| The full suite, the browser walk, the real Google                                                                                                                                                                                                     | Not run here                                                                                                                                                                                                                                                                                                                                                | Not run: see Reviewed and Dismissed                                                                                                                                                 |

**Overall:** The earlier range's dates, its `too_new` rule, its flags and preference gates, its cache key and its 24-hour window all hold under attack, and so does every approved text for a difference the card can write. Three things do not hold. The earlier revenue read sits in the revenue probe group with a 24-hour entry, so one 403 on it answers the summary's own revenue as "not in the Partner Program" for up to a day (Issue 1, the merge blocker). At one exact quota value the earlier read's query takes the one the summary's own revenue needed (Issue 2). A difference below the card's precision prints a signed zero (Issue 3). Fix Issue 1 before the merge; Issues 2 and 3 each need a word from Nick and can follow.

## Confirmed Issues

### 1. A 403 on the earlier revenue read answers the summary's own revenue reads as `not_monetized` for up to 24 hours — MEDIUM

- **Location:** `apps/api/src/channel-summary.ts:47-52` (the probe group), `packages/youtube-gateway/src/reads/channel-revenue.ts:35-39` (the 24-hour entry), `packages/youtube-gateway/src/youtube-gateway.ts:1126-1130` and `1141-1148` (a cached refusal of the group answers its misses)
- **Attribution:** Introduced. `git show ebfe5ea6:apps/api/src/channel-summary.ts | grep -n -A5 'const summaryRevenueProbe'` prints three members, each a 6-hour read. `git log --oneline --reverse -S"'earlierChannelRevenue'," ebfe5ea6..HEAD -- apps/api/src/channel-summary.ts` prints `4c2fc284` (stillstats#248 Read the summary's earlier range and answer its totals), which added the fourth member and its 24-hour read. The same repro passes with `release_card_comparison` off.
- **Real-world trigger:** Google answers a 403 to the earlier revenue report at a moment when that read is the only miss of its group, then answers revenue again. The earlier read is the lone miss routinely: its entry ends 24 hours after its read while the summary's own entries, read again every 6 hours, are still warm, and also after a preference flip or the flag flip. The gateway reads only the status (`youtube-gateway.ts:969`: any 403 on a monetary read is `not_monetized`), and the repo's own fake models Google's `quotaExceeded` as a 403 (`packages/fake-google/src/index.ts:155-160`), so the 403 need not be about the Partner Program. No such 403 has been seen on a channel inside the program. **MEDIUM, capped** for that unproven trigger, kept at MEDIUM and not LOW because the wrong result is about money. Upgrade to HIGH if the staging or production API log holds the warn line "answered a revenue read with a 403" for a channel that showed revenue the same day: search the log for that message. No user meets it today: `release_card_comparison` is off in `apps/api/flags/production.json` and `staging.json`.

**Evidence** —

```ts
// apps/api/src/channel-summary.ts:47
const summaryRevenueProbe = new Set([
  'channelRevenue',
  'channelDailyRevenue',
  'channelRevenueByFormat',
  'earlierChannelRevenue',
] as const)
// packages/youtube-gateway/src/reads/channel-revenue.ts:35
export const earlierChannelRevenue: ReadDefinition<ChannelRevenueRequest, Revenue> = {
  ...channelRevenue,
  cacheKey: (request) => revenueKeyOf('earlierChannelRevenue', request),
  cacheWindowMs: 24 * hourMs,
}
```

**Failure mode** — The run, on a channel with revenue consent that earns 42.8: every read lands at noon; the summary is read again 23.9 hours later, which reads its own entries again; one second past 24 hours only the earlier entries have expired, and Google answers the earlier revenue report with a 403. That answer is right so far: `revenue.estimatedRevenue` 42.8 from the cache, `earlier.totals.revenue` `{"refusal":"not_monetized"}`. Google then answers revenue again. At 30.5 hours the summary's own revenue entries are over and the earlier refusal's 24 hours are not, so the cache lookup finds a refusal in the group and hands it to the three misses:

```
the comparison on after {"refusal":"not_monetized"} ...
the comparison on revenue queries in the last read 0
AssertionError: expected { refusal: 'not_monetized' } to match object { estimatedRevenue: 42.8 }
```

The revenue card says the channel is outside the YouTube Partner Program, and the RPM line, the revenue chart and the revenue notes go with it, with no call to Google, until the earlier entry expires 24 hours after the 403. On the base a 403 answers the group for 6 hours at most, since every member's entry ends together. The wrong answer is per window, format and currency: another window has another earlier key.

**Recommended fix** — A `not_monetized` refusal of the earlier revenue read lives 6 hours, as the reads it can answer do. The value keeps its 24 hours.

```diff
--- a/packages/youtube-gateway/src/read-definition.ts
+++ b/packages/youtube-gateway/src/read-definition.ts
@@ -38,5 +38,6 @@ export interface ReadDefinition<R, V> {
   staleWindowMs?: number
+  refusalWindowMs?: number
   fetch(google: GoogleCalls, request: R): Promise<V>
 }
--- a/packages/youtube-gateway/src/reads/channel-revenue.ts
+++ b/packages/youtube-gateway/src/reads/channel-revenue.ts
@@ -36,4 +36,5 @@ export const earlierChannelRevenue: ReadDefinition<ChannelRevenueRequest, Revenu
   ...channelRevenue,
   cacheKey: (request) => revenueKeyOf('earlierChannelRevenue', request),
   cacheWindowMs: 24 * hourMs,
+  refusalWindowMs: 6 * hourMs,
 }
--- a/packages/youtube-gateway/src/youtube-gateway.ts
+++ b/packages/youtube-gateway/src/youtube-gateway.ts
@@ -478,8 +478,19 @@
-type CacheWindows = Pick<ReadDefinition<never, unknown>, 'cacheWindowMs' | 'staleWindowMs'>
+type CacheWindows = Pick<
+  ReadDefinition<never, unknown>,
+  'cacheWindowMs' | 'staleWindowMs' | 'refusalWindowMs'
+>
 
-function expiresAtOf({ cacheWindowMs, staleWindowMs = 0 }: CacheWindows, now: Date): Date {
-  return new Date(now.getTime() + cacheWindowMs + staleWindowMs)
+function expiresAtOf(
+  { cacheWindowMs, staleWindowMs = 0, refusalWindowMs }: CacheWindows,
+  payload: CachedPayload<unknown>,
+  now: Date,
+): Date {
+  const lifeMs =
+    'refusal' in payload && refusalWindowMs !== undefined
+      ? refusalWindowMs
+      : cacheWindowMs + staleWindowMs
+  return new Date(now.getTime() + lifeMs)
 }
@@ -752,7 +763,7 @@
       payload,
       fetchedAt: tx.now,
-      expiresAt: expiresAtOf(definition, tx.now),
+      expiresAt: expiresAtOf(definition, payload, tx.now),
@@ -1393,7 +1404,7 @@
                   payload: outcome.payload,
                   fetchedAt: tx.now,
-                  expiresAt: expiresAtOf(definition, tx.now),
+                  expiresAt: expiresAtOf(definition, outcome.payload, tx.now),
```

Audited line by line in a temp clone of HEAD. A value's expiry is unchanged for every read: `cacheWindowMs + staleWindowMs`. A refusal's expiry is unchanged for every read but `earlierChannelRevenue`, the only one that sets `refusalWindowMs`. The fix adds no catch, retry or fallback, so it has no failure path of its own. With it, the repro's Issue 1 test passes, 210 of 210 neighbouring tests pass, and the type check and lint are clean.

**Remediation brief**

- **Design intent:** A `not_monetized` refusal is Google's answer about the channel today, cached like a value for the read's window (`youtube-gateway.ts:156-158`). A probe group lets one cached refusal answer every miss of the group, so a channel outside the program costs one revenue call a window. That is sound only while a member's refusal lives no longer than the entries it can answer: 6 hours. The earlier reads keep a value 24 hours because an earlier range's numbers change little once read. That reason does not carry to a refusal. After the fix a 403 on the earlier revenue read can answer the summary's own revenue for at most 6 hours from the 403, the base's reach, and the next read after that asks Google.
- **Full surface:** `packages/youtube-gateway/src/read-definition.ts:40` (the new field, with its doc comment saying what it bounds and that unset means the value's window); `packages/youtube-gateway/src/youtube-gateway.ts:478-483` (`CacheWindows`, `expiresAtOf`, and its doc comment at `:480`, which says "a value" and now covers a refusal too: reword it in the same commit); both writes of the read cache, `youtube-gateway.ts:755` (`readThrough`) and `:1396` (the wave), which are the symmetric pair and the only callers of `expiresAtOf` (`git grep -n expiresAtOf`); `packages/youtube-gateway/src/reads/channel-revenue.ts:31-39` (the field, and the reason in the read's doc comment). `earlierChannelTotals` needs nothing: it asks no monetary scope, so it is never `not_monetized`. The regression test goes in `apps/api/src/channel-summary.test.ts`, in "seam 1: the earlier range of the channel summary", written from the repro with that file's own `earningCreator`, `startComparingApi` and `revenueQueriesOf`.
- **Must preserve:** A channel outside the program still stops after one revenue call and its earlier part still carries `not_monetized` (`channel-summary.test.ts`, "a channel outside the YouTube Partner Program stops after one revenue call, and its earlier part carries not_monetized as its revenue", and the base's revenue tests in "seam 1: revenue in the channel summary"). The earlier value's 24-hour window ("a cold summary makes two Analytics queries more, one within 24 hours makes none for the earlier range, and one 24 hours after its read reads it again"). The uploads' stale window, which `expiresAtOf` adds for a value. The `read_cache_expiry_within_24_hours` constraint (`packages/database/test/read-cache.test.ts`).
- **Do not touch:** The 403 mapping at `youtube-gateway.ts:969` and `:628`, which reads only the status. It is on the base and a separate question. The short-circuit at `youtube-gateway.ts:1141-1148` itself, and the group's membership: taking the earlier read out of the group costs a channel outside the program a second revenue call, against the ticket.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-248/repro/vitest.config.ts --root . -t "403 on the earlier revenue read"` fails now under "with the comparison on" and passes after. It needs Docker for the database harness.

### 2. At one exact quota value the earlier read's query refuses the summary it was never to refuse — LOW

- **Location:** `apps/api/src/channel-summary.ts:233-261` (the earlier totals join the wave outside the probe group), `packages/youtube-gateway/src/youtube-gateway.ts:1514-1539` (the primary wave runs before the deferred revenue reads), `apps/api/src/channel-summary.ts:64-66` (a refused revenue read refuses the summary)
- **Attribution:** Introduced by `4c2fc284` (stillstats#248 Read the summary's earlier range and answer its totals). The same run with `release_card_comparison` off answers 200.
- **Real-world trigger:** A cold summary of a channel with revenue consent that starts when the day's Analytics queries left before the reserve number exactly six, the summary's own count. That is one value of a counter that runs to 90,000, on a day that reaches the reserve at all, and the next cold read is refused on either code path. LOW, capped for no plausible user path, and behind the flag.

**Evidence** —

```ts
// apps/api/src/channel-summary.ts:233
const earlierReads = earlierRequest
  ? ([
      { name: 'earlierChannelTotals', request: earlierRequest },
      { name: 'earlierChannelRevenue', request: { ...earlierRequest, currency } },
    ] as const)
  : ([] as const)
```

**Failure mode** — With six queries left: the last processed day takes one, the gate (`channelTotals`) one, and the primary wave three (the daily series, the revenue probe, and `earlierChannelTotals`, which is in no probe group). One is left for the deferred wave's three reads. `channelDailyRevenue` takes it, `channelRevenueByFormat` is refused `quota_reserved`, and `revenuePartOf` refuses the whole summary:

```
the comparison on quota boundary 503 {"refusal":"quota_reserved"}
AssertionError: expected 503 to be 200
```

With the comparison off the same six queries land the summary. The ticket says the earlier read "never refuses the summary itself". Here the earlier read succeeds, and its spend does the refusing.

**Recommended fix** — No diff on this branch. This is a decision for Nick, and the recommendation is to accept it as a follow-up: the window is one quota value, and holding the letter means the earlier reads take quota only after every read of the summary's own has, which puts them in a last wave of their own. That costs one more Google round trip on every cold comparing read and departs from the ticket's "same parallel wave".

**Remediation brief**

- **Design intent:** Each wave reserves what the day's quota still allows (`reserveUpTo`, `youtube-gateway.ts:1294-1295`) and its reads draw from that in input order. The summary's own revenue reads are split across two waves by the probe, so a read that joins the first wave draws ahead of the two in the second. The earlier part is optional by design: it may be refused, the summary may not be refused for it.
- **Full surface:** `packages/youtube-gateway/src/youtube-gateway.ts:1490-1540` (wave planning) and `ReadManyOptions` at `:166-179`, were the letter to be held; `apps/api/src/channel-summary.ts:226-261` (the batch and its comment).
- **Must preserve:** The earlier reads in the summary's parallel wave on every other quota value, the two-queries-more count and the one-revenue-call rule (`channel-summary.test.ts`, "seam 1: the earlier range of the channel summary").
- **Do not touch:** `revenuePartOf` refusing the summary on a `quota_reserved` revenue read. It is the base's behaviour and the suite pins it ("a summary that would spend the reserved Analytics quota is refused with quota_reserved, and the log names no channel").
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-248/repro/vitest.config.ts --root . -t "quota left covers exactly"` fails now under "with the comparison on". It keeps failing if the decision is to accept; delete the test from the repro then, and record the decision on the epic.
- **Escalation:** Nick decides between accepting the one-value window and the last-wave design. Do not build the last-wave design without that word.

### 3. A difference smaller than the card's unit can write prints a signed zero, and reads as a rise or a fall of nothing — LOW

- **Location:** `apps/web/src/card-change.ts:85-91`
- **Attribution:** Introduced. `apps/web/src/card-change.ts` is not on the base (`git show ebfe5ea6:apps/web/src/card-change.ts` fails), and `git log --oneline --reverse -S"difference === 0" ebfe5ea6..HEAD -- apps/web/src/card-change.ts` prints `e7a01014` (stillstats#248 Show the change on the engaged views, watch hours, revenue, views and subscribers gained cards).
- **Real-world trigger:** A small channel, or a one-day custom range, whose watch time in the two ranges differs by one or two minutes (under 0.05 hours), or whose revenue differs by under half a cent. The user path is plain: open the dashboard with the comparison on. LOW: a confusing line, no wrong figure on the card itself, and behind the flag.

**Evidence** —

```ts
// apps/web/src/card-change.ts:85
const difference = current - before
const size = textOf(Math.abs(difference), locale)
const sign = signOf(difference)
if (difference === 0) {
  const percent = before === 0 ? enDash : percentOf(0, locale)
  return { text: `${size} (${percent})`, spoken: `No change from ${previous}` }
}
```

**Failure mode** — The no-change test reads the raw figures, and the text is written from the rounded one. `node docs/reviews/stillstats-248/repro/change-rounding.ts`:

```
FAIL watch hours, 11 minutes against 10: "+0.0 (+10.0%)" / "Up 10.0%, 0.0 more than the previous 28 days"
FAIL watch hours, 598 minutes against 600: "−0.0 (−0.3%)" / "Down 0.3%, 0.0 less than the previous 28 days"
FAIL watch hours, 2 minutes against none: "+0.0 (–)" / "0.0 more than the previous 28 days, which had none"
FAIL revenue, 12.344 against 12.341: "+$0.00 (+0.0%)" / "Up 0.0%, $0.00 more than the previous 28 days"
```

The card shows the same figure for both ranges ("0.2" hours against "0.2"), and the line under it says it rose by nothing.

**Recommended fix** — A difference the card's unit writes as zero is no change: the approved no-change text, in a case the ticket did not spell out. The texts in this file change only with Nick (`card-change.ts:11-12`), so get his yes on this reading before it lands.

```diff
--- a/apps/web/src/card-change.ts
+++ b/apps/web/src/card-change.ts
@@ -85,7 +85,7 @@ export function changeLineOf(
   const difference = current - before
   const size = textOf(Math.abs(difference), locale)
   const sign = signOf(difference)
-  if (difference === 0) {
+  if (size === textOf(0, locale)) {
     const percent = before === 0 ? enDash : percentOf(0, locale)
     return { text: `${size} (${percent})`, spoken: `No change from ${previous}` }
   }
```

Audited: an exact zero still takes this branch, since its size is `textOf(0)`. Every difference the unit can write takes the branches below as before, and past this branch `difference` is never zero, so `sign` and `more` are unchanged there. With the diff the script prints "0.0 (0.0%)" and "No change from the previous 28 days" for the first two cases, "0.0 (–)" for the third and "$0.00 (0.0%)" for the fourth, and exits 0; `apps/web/src/card-change.test.ts` and `apps/web/src/channel-summary.test.ts` pass. The fix adds no fallback path.

**Remediation brief**

- **Design intent:** The line states the change in the card's own unit, as the card writes its figure (watch hours to one decimal, money to the currency's minor unit), so what the line says must agree with the two figures a reader could set side by side. No colour, arrow or emphasis (ADR 0011). Every text is Nick's, approved word for word on stillstats#248.
- **Full surface:** `apps/web/src/card-change.ts:88`, the one site: `changeLineOf` is the only writer of the line (`git grep -n "changeLineOf("` finds its definition and `apps/web/src/channel-summary.ts:215`). The regression test goes in `apps/web/src/card-change.test.ts`, beside the no-change case.
- **Must preserve:** "0 (0.0%)" and "No change from the previous 28 days" for equal figures, "0 (–)" for zero against zero, and every text for a rise, a fall and a zero base (`apps/web/src/card-change.test.ts`, "the five comparing cards' change against the earlier range (stillstats#248)").
- **Do not touch:** The percent beside a real difference, such as "+5 (+0.0%)" for 100,005 views against 100,000. It is the approved one-decimal percent of a difference the card does write (Reviewed and Dismissed).
- **Proof:** `node docs/reviews/stillstats-248/repro/change-rounding.ts` exits 1 now and 0 after.

## Reviewed and Dismissed

- held: the change line over zero against zero ("0 (–)"), equal figures ("0 (0.0%)"), a fall to zero ("−3 (−100.0%)"), a rise from 1 to 2,000,000,000, negative revenue on either side, a one-day range ("the previous day", "Previous day unavailable"), `de-DE` digits and a refused earlier revenue, in a Node script over `changeLineOf`.
- held: a real difference whose percent rounds to zero prints "+5 (+0.0%)" and "Up 0.0%, 5 more than the previous 28 days": the approved one-decimal percent, and the difference is real and written. Nick may still want to see it.
- held: `earlierRangeOf` over 2024-03-01 alone, 2024-03-01 to 2025-02-28, 2025-03-01 to 2026-02-28, a week from 2026-01-01, 2026-03-09 alone, 28 days from 2026-11-02 and the 366 days to 2024-02-29: each earlier range has the same day count and ends the day before the start.
- held: two cold summaries of Last 7 days at once on the API harness: both 200, equal earlier parts, two earlier queries in total.
- held: a channel created 2026-09-25 on Last 28 days answers `too_new` over 2026-09-15 to 2026-09-24 with no earlier query. The window holds 10 days, so the cards read "Channel is newer than the previous 10 days" under Last 28 days: the ticket's letter (the text comes from the earlier range's day count), and a wording Nick may want to see.
- held: `summaryViewOf` gives no change with the comparison off and an earlier part answered, none with the comparison on and no earlier part, an empty line on a revenue card that shows a sentence (no revenue reported, `not_monetized` with `too_new`, `consent_missing` with a refused read), and no change on average view duration, impressions or CTR.
- held: `pnpm --silent check:private --range origin/main..HEAD` exits 0 and prints no term, and the added lines outside docs and tests hold no em-dash.
- held: CONTEXT.md defines **Earlier range** and **Change** with Delta, trend and comparison under Avoid, and ADR 0013's list names the change against the earlier range.
- cleared: `packages/youtube-gateway/src/youtube-gateway.ts:1393-1397` and `packages/database/src/youtube-gateway.ts:30-33`, the 24-hour entry cannot break the read cache's constraint: `fetchedAt` and `expiresAt` come from one `tx.now`, exactly 24 hours apart, and the check is `<=`.
- cleared: `apps/api/src/flags.ts:8-9`, a flag cannot change under the route's `compare`, read once when the route is built: the values file is read once at start.
- cleared: `apps/api/src/preferences.ts:107-109`, the currency is the same after the swap to `readPreferences`: `readCurrency` was `currencyOf(await readPreferences(tx))`.
- cleared: `apps/api/src/app.ts:395` and `apps/api/src/routes/channel-summary.ts:73`, the only callers of `channelSummaryRoute` and `summariseChannel`, and `compare` is off by default.
- cleared: `apps/web/src/Cards.tsx:73-80`, a card with no `change`, as on every other screen that draws `MetricCard`, draws no change line: both branches test `change`.
- cleared: no file under `apps/web` reads or writes `compareToEarlierRange` (`git grep -n compareToEarlierRange -- apps/web` finds none), so no switch on this branch can leave a summary with a stale earlier part.
- cleared: `packages/youtube-gateway/src/reads/result-table.ts:17`, an earlier range Google answers no row for reads as zeros, which the line writes as a zero base.
- cleared: `packages/youtube-gateway/src/youtube-gateway.ts:1353-1357`, a `google_failed` or `quota_reserved` earlier read is never cached, so the next summary asks again.
- cleared: `packages/youtube-gateway/src/youtube-gateway.ts:1060` and `:1093-1099`, revenue consent revoked with an earlier revenue value still cached: the authority refusal is settled before the cache is read.
- cleared: `apps/api/src/channel-summary.ts:90-97`, a `google_failed` earlier revenue read beside a good earlier totals read refuses the earlier part whole: the type's doc says so (`packages/api-types/src/channel-summary.ts:198-203`), and the summary stands.
- cleared: no list of read names outside the catalogue and the summary's probe group needs the two new reads (`git grep -n "channelRevenueByFormat"` finds only those).
- not run: a non-refusal error thrown inside the earlier fetch, which `refusalOf` rethrows (`youtube-gateway.ts:653`) and which would fail the whole summary: the fake Google has no switch for a malformed report body.
- not run: the full suite and the browser walk. The nine suite files beside the change ran, 332 of 332.
- not run: the real Google. The fake cannot show whether Google answers a 403 to a revenue report of a channel inside the Partner Program, or its real quota accounting. Nick reading his own channel on staging with both flags on covers the change against Studio's two ranges.

## Verdict

Three proven breaks: one MEDIUM, two LOW.

- **Issue 1 (MEDIUM, capped) blocks the merge.** The fix is the four-file diff above, audited in a clone.
- **Issue 2 (LOW)** is a follow-up, and a decision for Nick: accept the one-value quota window, or hold the ticket's letter at the cost of a slower cold read.
- **Issue 3 (LOW)** is a follow-up: a one-line fix that shows the approved no-change text, once Nick agrees that a difference too small for the card's unit is no change.

## Remediation (2026-12-07)

| Finding    | Commit                                                                                                  | Proof                                                                                                                                                                                                                                                         | Comments added                                                                                                                                    | Verify verdict                                                                                                                                                                                                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM) | `d2dc0742` A 403 on the earlier revenue read held the range's own revenue at not_monetized for 24 hours | red→green: `pnpm exec vitest run apps/api/src/channel-summary.test.ts -t "not_monetized from the earlier revenue read"`, and `pnpm exec vitest run --config docs/reviews/stillstats-248/repro/vitest.config.ts --root . -t "403 on the earlier revenue read"` | 3 (the test's two timing notes, and the `refusalWindowMs` field doc; the `expiresAtOf` and `earlierChannelRevenue` docs were reworded, not added) | proved by execution: red before (the range's own revenue answered `{ refusal: 'not_monetized' }`), green after, with `apps/api/src/channel-summary.test.ts`, `packages/youtube-gateway` and `packages/database/test/read-cache.test.ts` passing. No disprove agent: the orchestrator's brief allows this lane one child, spent on the gate. |
| 2 (LOW)    | deferred                                                                                                |                                                                                                                                                                                                                                                               |                                                                                                                                                   | needs Nick's decision, as the verdict says                                                                                                                                                                                                                                                                                                  |
| 3 (LOW)    | deferred                                                                                                |                                                                                                                                                                                                                                                               |                                                                                                                                                   | needs Nick's decision, as the verdict says                                                                                                                                                                                                                                                                                                  |

### Known regressions, deferred

None.

## Approach decisions

- A cached refusal's lifetime: a read definition may set `refusalWindowMs`, which `expiresAtOf` applies to a refusal payload at both cache writes. `earlierChannelRevenue` sets it to `channelRevenue.cacheWindowMs` rather than the brief's literal `6 * hourMs`, so the earlier read's refusal can never outlive the range's own if that window moves. The precedent is the read definition's own optional `staleWindowMs`, which `expiresAtOf` already reads the same way.
