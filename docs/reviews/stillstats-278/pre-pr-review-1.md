# Pre-PR review: stillstats#278 The change on the impressions, CTR and average view duration cards (adversarial)

**Branch:** `stillstats-278-ratio-history-cards` vs `origin/main` (merge-base `dfa3ccc0` Merge pull request #312 from nick-vogel/stillstats-277-change-line-place)
**Reviewed at:** HEAD `9ffaa479733b8e030b82116d7b07f1fb5a2d6691` (stillstats#278 Say which change lines the one-line rule cuts short since the merge with #277), clean worktree, 13 files total, +904 / −117. Source: `apps/api/src/channel-history.ts` (+96 / −34), `apps/api/src/channel-summary.ts` (+23 / −10), `apps/web/src/card-change.ts` (+156 / −45), `apps/web/src/channel-summary.ts` (+44 / −7), `apps/web/src/app.css` (+3 / −1), `packages/api-types/src/channel-summary.ts` (+26), `packages/api-types/src/index.ts` (+2), `apps/api/test/start-api.ts` (+5). Tests: `apps/api/src/channel-history.test.ts` (+235 / −1), `apps/api/src/channel-summary.test.ts` (+3 / −16), `apps/web/src/card-change.test.ts` (+308). Records: `CONTEXT.md`, `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md`.
**Reviewed against:** stillstats#278, its body and its decision comment of 2026-12-09; the sections of its parent stillstats#245 it implements (the earlier range is whole or nothing, the change's form, the earlier read's cost, the two release flags, the 1440x900 and 375px approval sizes); `AGENTS.md` and `.claude/rules/` (`public-repository`, `row-level-security-tests`, `youtube-test-limits`).
**Date:** 2026-12-09
**Reviewer:** Claude Fable 5.2 (reasoning effort 30), adversarial pass

## What was verified and how

Web attacks ran the real `summaryViewOf` and the real change builders as plain `node` scripts. The browser attack ran the real web app, built as the browser walk builds it and served by the walk's stub API (`apps/site/test/screenshot/stub-api.ts`) with the paid sample channel and both card flags on, in headless Google Chrome 158.

| Check                                                                                                  | Method                                                                                                                            | Result                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: the branch's suites on the head                                                                 | `pnpm exec vitest run apps/api/src/channel-summary.test.ts apps/api/src/channel-history.test.ts apps/web/src/card-change.test.ts` | 3 files, 146 tests, green                                                                                                                      |
| Setup: types                                                                                           | `pnpm typecheck`                                                                                                                  | green                                                                                                                                          |
| Setup: lint of the changed source and the repros                                                       | `pnpm exec biome check` on those files                                                                                            | no error. One warning, `useMathMinMax` at `apps/api/src/channel-history.ts:135`, whose suggested `Math.min` would be wrong on two date strings |
| Setup: private terms                                                                                   | `pnpm check:private --range origin/main..HEAD` and `pnpm check:private`                                                           | pass                                                                                                                                           |
| Setup: the whole browser walk                                                                          | `pnpm test:browser`                                                                                                               | not run: this pass ran one narrowed browser repro in place of the full walk                                                                    |
| Attack 1: "No stored history for the previous 28 days" at the default card width, 1440x900 and 375x812 | `node docs/reviews/stillstats-278/repro/stored-history-sentence-cut-short.ts`                                                     | **Broke** (finding 1)                                                                                                                          |
| Attack 2: the day count on a card that compares over the history's lag                                 | `node docs/reviews/stillstats-278/repro/lag-change-carries-no-day-count.ts`                                                       | **Broke** (finding 2)                                                                                                                          |
| Attack 3: average view duration of a range with no views against one with views                        | `node docs/reviews/stillstats-278/repro/no-views-average-view-duration-change.ts`                                                 | **Broke** (finding 3)                                                                                                                          |
| Attack 4: the CTR line over 72,036 pairs of rates in four locales                                      | scratch script on `ctrChangeOf`                                                                                                   | held                                                                                                                                           |
| Attack 5: the average view duration line over 96 pairs, half seconds and hours included                | scratch script on `summaryViewOf`                                                                                                 | held                                                                                                                                           |
| Attack 6: the impressions and CTR lines in 16 states of the history and the earlier part               | scratch script on `summaryViewOf`                                                                                                 | held                                                                                                                                           |
| Attack 7: the API's earlier days against what the web compares, over 40,000 random histories           | scratch script on `earlierHistoryDaysOf` and `summaryViewOf`                                                                      | held                                                                                                                                           |
| Attack 8: an em-dash in a line the branch adds to `apps/` or `packages/`                               | `git diff dfa3ccc0 -- apps packages`, added lines searched                                                                        | held                                                                                                                                           |

**Overall:** The arithmetic holds: every CTR and duration line the sweeps produced had the right sign, unit and screen reader text, and the API and the web app agree on which days a lag comparison counts in all 40,000 random histories. Three breaks are in what the card shows around that arithmetic. The stored-history sentence is cut short at both sizes the summary is approved at, a lag comparison shows no day count although the ticket's decision says the card carries one, and a range with no views shows a fall in a duration it does not have. All three sit behind `release_card_comparison`, which is off in production.

## Confirmed Issues

### 1. "No stored history for the previous 28 days" is cut short on the impressions and CTR cards at 1440x900 and at 375px — MEDIUM

- **Location:** `apps/web/src/card-change.ts:165-168`, cut by `apps/web/src/app.css:883-887`
- **Attribution:** introduced. The one-line rule is on the base, where every sentence has a short form: `git show dfa3ccc0:apps/web/src/app.css | grep -n -A8 'never wraps (stillstats issue 277)'` reads "in place of a sentence its short form". The sentence with no short form is this branch's: `git log --oneline --reverse -S'No stored history for' dfa3ccc0..HEAD -- apps/web/src/card-change.ts` names `3c114498` (stillstats#278 Show the change on the impressions, CTR and average view duration cards), and `9ffaa479` (stillstats#278 Say which change lines the one-line rule cuts short since the merge with #277) records the cut in two comments.
- **Real-world trigger:** a paid channel whose stored history does not reach back two ranges, which is every new subscriber on the default window, Last 28 days, for its first weeks, and any channel on Last 365 days until it holds two years. The built-in Everything layout gives both cards 4 columns. The sentence is 42 characters, 378px in the line's JetBrains Mono, and fits a 4-column card only from a grid about 1,292px wide, so it is cut at 1440x900 beside the open sidebar and on every phone. Behind `release_card_comparison`, so no creator meets it until the flag is on; Nick's own check at 1440x900 and 375px does.

**Evidence** — the line has no `percent`, so `changeTextAt` returns it whole at every width, and the stylesheet cuts it:

```ts
  if (before === 'history_not_held') {
    const text = `No stored history for ${previous}`
    return { text, spoken: text }
  }
```

```css
.card .card-change {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
```

**Failure mode** — the repro's output on the head:

```
FAIL 1440x900 impressions: "No stored history for the previous 28 days" needs 378px of its line's 326px, so the stylesheet cuts 52px of it short
FAIL 1440x900 ctr: "No stored history for the previous 28 days" needs 378px of its line's 326px, so the stylesheet cuts 52px of it short
FAIL 375x812 impressions: "No stored history for the previous 28 days" needs 378px of its line's 293px, so the stylesheet cuts 85px of it short
FAIL 375x812 ctr: "No stored history for the previous 28 days" needs 378px of its line's 293px, so the stylesheet cuts 85px of it short
```

At 9px a character the card shows 36 characters at 1440x900 and 32 at 375px, then an ellipsis. A screen reader still reads the whole sentence. The browser walk's own step, "the change line is one line at each comparing card's narrowest width", fails a line wider than its card, and it never sees this one: the stub's `earlierOf` answers no `history`, which the API never does for a summary that carries its own, so in the walk these two cards read "Unavailable".

**Recommended fix** — the base's rule for a sentence: a short form that fits the narrowest card, 11 characters at 3 columns, with the whole sentence read to a screen reader, as "Too new" stands for "Channel is newer than the previous 28 days". The short form's words are copy, which only Nick approves; "No history" below is a proposal, and the remediator asks Nick before committing it.

```diff
   if (before === 'history_not_held') {
-    const text = `No stored history for ${previous}`
-    return { text, spoken: text }
+    return { text: 'No history', spoken: `No stored history for ${previous}` }
   }
```

In `apps/site/test/screenshot/stub-api.ts`, `earlierOf` answers the history as the API does, so the walk's step reads these lines:

```diff
       averageViewDuration: figures.averageViewDuration,
       revenue: { estimatedRevenue: figures.estimatedRevenue, currency: 'USD' },
+      ...(history && { history: earlierHistoryOf({ from, to }, format) }),
     },
```

where `history` is the tier `summaryOf` already takes and `earlierHistoryOf` returns `{ refusal: 'history_not_held' }` when `from < historyStartDay`, else the impressions and CTR that `withHistory` sums, over the earlier days.

**Remediation brief**

- **Design intent:** the change line holds one line on every card at every width (stillstats#277), and the placeholder reserves that one line. A sentence therefore shows as a short form of at most 11 characters and is read whole to a screen reader. The stylesheet's cut is the backstop for a figure nobody can shorten, never the way a required sentence is shown.
- **Full surface:** `apps/web/src/card-change.ts:165-168` (the line), `:17-20` (the approval comment gains the short form and its date), `:104-112` and `:140-150` (the two doc comments that say the sentence has no short form and is cut); `apps/web/src/app.css:876-882` (the comment goes back to naming the long percent alone); `apps/web/src/card-change.test.ts:480-481` (the two `same(...)` expectations become the short form shown and the sentence spoken), and its one-day case if it asserts the sentence; `CONTEXT.md`, the **Change** entry, if it names the sentence as shown; `apps/site/test/screenshot/stub-api.ts:294-312` (`earlierOf`) and its caller in `summaryOf`, which passes the tier.
- **Must preserve:** the screen reader text, "No stored history for the previous 28 days" with the range's own day count and "the previous day" for one day, word for word; "Too new", "Unavailable", the lone en dash and every number line as they are, pinned by `apps/web/src/card-change.test.ts`; the walk's states on Last 365 days and the channel's first 28 days, which must stay green once the stub answers the history.
- **Intended:** the card no longer shows the whole sentence. The ticket's line "History that does not hold the earlier range, on impressions and CTR: 'No stored history for the previous 28 days'" is then met by the screen reader text, which is why the short form needs Nick's word.
- **The fix's own failure:** a short form longer than 11 characters is cut on a 3-column card as the sentence is now; the walk's step at 3 columns catches it once the stub answers the history.
- **Do not touch:** the stylesheet's three declarations, which still guard a percent from 1,000,000% up.
- **Proof:** `node docs/reviews/stillstats-278/repro/stored-history-sentence-cut-short.ts` exits 1 now with the four FAIL lines above, and 0 once the line fits. It needs Google Chrome, at `CHROME_PATH` or in `/Applications`, and builds the web app itself.

### 2. A comparison over the history's lag shows no day count on the card, though the decision it rests on says the card carries one — MEDIUM

- **Location:** `apps/web/src/channel-summary.ts:279-303`
- **Attribution:** introduced. The lag comparison is this branch's: `git log --oneline --reverse -S'earlierHistoryDaysOf' dfa3ccc0..HEAD` names `2e1891c6` (stillstats#278 Compare impressions and CTR over the same days while the history lags the range's end). The base's `historyPartialOf` (`apps/web/src/history.ts`, untouched) gives no "N of M days" for days the history has not delivered yet, which harmed nothing while no card compared.
- **Real-world trigger:** any paid channel on a day when the stored history's newest day is behind the last day Google has processed, which is the state the lag rule was written for. The cards then compare, say, 25 days with the first 25 days of the earlier range. MEDIUM, capped: a display that lacks its context, not a wrong figure, since both sides count the same days.

**Evidence** — the decision on stillstats#278 (2026-12-09): "compare the days the history holds with the same days of the earlier range, day 1 to day 1. The card already carries 'N of M days'." The cards take their smaller line from `partial` alone, which is null in the lag state:

```ts
    const partial = history ? historyPartialOf(body.daily, history) : null
    const held = history && daysCarryHistory(body.daily)
    const [impressionsCard, ctrCard] = held
      ? [impressionsCardOf(history, partial, locale), ctrCardOf(history, partial, locale)]
      : unheldHistoryCardsOf()
```

**Failure mode** — a range of 28 days whose first 25 the history holds, with no later day held:

```
FAIL impressions: figure "2,500", change "+500 (+25.0%)", read as "Up 25.0%, 500 more than the previous 28 days", smaller line none
FAIL ctr: figure "5.0%", change "+1.0 pt", read as "Up 1.0 point on the previous 28 days", smaller line none
The note on the stored history, behind the cards' info button: "In this range, impressions and click-through rate run to October 25, 2026."
```

Nothing on either card says that 25 of the 28 days are counted, and the screen reader text sets the figure against "the previous 28 days", of which it counts 25. The only word of it is the note behind the info button.

**Recommended fix** — make the decision's sentence true: while the cards compare over the lag, both carry the count, in the label every partial span uses (`heldDaysLabelOf`). In `apps/web/src/channel-summary.ts`, with `heldDaysLabelOf` imported from `./processing.ts`:

```diff
     const partial = history ? historyPartialOf(body.daily, history) : null
     const held = history && daysCarryHistory(body.daily)
-    const [impressionsCard, ctrCard] = held
-      ? [impressionsCardOf(history, partial, locale), ctrCardOf(history, partial, locale)]
-      : unheldHistoryCardsOf()
```

and, after `endNotLag`:

```diff
       (history.newestDay > newestHeld || history.purgeDate !== undefined)
+    const heldDays = body.daily.filter((day) => impressionsOf(day) !== null).length
+    const lagCompared =
+      earlierHeld && partial === null && !endNotLag && heldDays < body.daily.length
+    const counted = lagCompared ? heldDaysLabelOf(heldDays, body.daily.length) : partial
+    const [impressionsCard, ctrCard] = held
+      ? [impressionsCardOf(history, counted, locale), ctrCardOf(history, counted, locale)]
+      : unheldHistoryCardsOf()
     const historyChangeOf = (card: Card, figure: ChangeFigure | null) =>
```

**Remediation brief**

- **Design intent:** no change is worked out from part of a range (stillstats#245), with one exception Nick decided on 2026-12-09: while the history lags the range's end, impressions and CTR compare the days it holds with the same days of the earlier range, and the card says how many days that is. `partial` is the signal of a gap, which keeps the line empty against a held earlier range; the lag is told from it by `endNotLag`. The API counts the earlier range's matching days (`earlierHistoryDaysOf`), and the web app must show the count for exactly the states the API shortens.
- **Full surface:** `apps/web/src/channel-summary.ts:279-303` and its imports. Both cards already keep the place of one smaller line (`apps/web/src/app.css`, `--card-lines-place` for impressions and CTR), so no card grows. The API side needs no change.
- **Must preserve:** `historyChangeOf` still reads `partial`, never `counted`: read `counted` there and the lag comparison goes empty. With the comparison off, or the earlier history not held, the cards' smaller line is exactly today's `partial`. The lag test at `apps/web/src/card-change.test.ts:552` ('+1,204 (+10.8%)' and '+1.0 pt') stays green, as do the gap, later-day and ended-channel tests after it. The two card constructions only move below `endNotLag`; nothing they did is dropped.
- **Intended:** the count shows only while a lag comparison shows. With the comparison off the card is as the base leaves it, so a summary with both flags off does not change.
- **The fix's own failure:** if `lagCompared` is true in a state the API did not shorten, the card would claim a count the earlier figure does not match. Attack 7's property covers it: whenever an impressions change shows, the held days are the range's first days and as many as the API's earlier days.
- **Do not touch:** the screen reader text's "the previous 28 days", which is approved copy. If Nick wants it to name the counted days, that is new copy and his to word.
- **Proof:** `node docs/reviews/stillstats-278/repro/lag-change-carries-no-day-count.ts` exits 1 now with the two FAIL lines above, and 0 once both cards carry "25 of 28 days".

### 3. A range with no views shows a fall in an average view duration it does not have — LOW

- **Location:** `apps/web/src/channel-summary.ts:267-273`, `apps/web/src/card-change.ts:320-323`
- **Attribution:** introduced: `git log --oneline --reverse -S'averageViewDurationChangeOf' dfa3ccc0..HEAD -- apps/web/src` names `3c114498` (stillstats#278 Show the change on the impressions, CTR and average view duration cards). On the base the card carries no change: `git show dfa3ccc0:apps/web/src/channel-summary.ts | grep -n -A3 "type: 'averageViewDuration'"`.
- **Real-world trigger:** a small channel on a one-day custom range with no views, or one format, such as Live, with no views in the range and some in the earlier one. Google omits the rows of a range with no data, and the API reads that as a zero of each metric (`packages/youtube-gateway/src/reads/channel-metrics.ts:78`).

**Evidence** — only the earlier range's views are asked:

```ts
    earlierOf: ({ views, averageViewDuration }) => (views === 0 ? null : averageViewDuration),
```

**Failure mode** —

```
mirror, views in the range and none in the earlier one: figure "3:20", change "–", read as "No figure for the previous day"
FAIL no views in the range, views in the earlier one: figure "0:00", change "−3:20", read as "200 seconds shorter than the previous day"
```

The ticket's rule is "no views, so no average view duration". The earlier range with no views gets the en dash. The range with no views is set against the earlier figure as if its zero were a duration, and reads as a fall of the whole earlier average.

**Recommended fix** — a card with no figure of its own keeps its change line empty, as the revenue card and the CTR card with no impressions do. In `apps/web/src/channel-summary.ts`:

```diff
   if (metrics.has('averageViewDuration') && typeof body.averageViewDuration === 'number') {
+    const change =
+      body.views === 0
+        ? earlier && { change: null }
+        : changeOf(averageViewDurationChangeOf(body.averageViewDuration))
     cards.push({
       type: 'averageViewDuration',
       ...averageViewDurationCardOf(body.averageViewDuration, locale),
-      ...changeOf(averageViewDurationChangeOf(body.averageViewDuration)),
+      ...change,
     })
   }
```

**Remediation brief**

- **Design intent:** average view duration is YouTube's own ratio, and a range with no views has none (stillstats#278, ADR 0013). A change is the difference of two figures that both exist. With no earlier figure the line is an en dash; with no figure of the range's own the line is empty and keeps its place, the rule the revenue card (`apps/web/src/channel-summary.ts:246-249`) and the CTR card with no impressions already follow.
- **Full surface:** `apps/web/src/channel-summary.ts:267-273` alone. `body.views` is the format's own total when a format is chosen, as the average view duration is.
- **Must preserve:** every line of a range with views, pinned by the stillstats#278 cases of `apps/web/src/card-change.test.ts` (rise, fall, no change, the en dash with no earlier views, "Too new", "Unavailable"). The card's own "0:00" stays as the base shows it.
- **Intended:** a range with no views shows an empty line in place of "Too new" or "Unavailable" too, as the revenue card with no figure does.
- **Proof:** `node docs/reviews/stillstats-278/repro/no-views-average-view-duration-change.ts` exits 1 now with the FAIL line above, and 0 once the range with no views shows no difference.

## Reviewed and Dismissed

- held: the CTR line over 72,036 pairs of rates, steps of 0.05 of a point against nine earlier rates, in en-US, de-DE, ar-EG and hi-IN: no signed "0.0 pt", the sign and "Up" or "Down" always agree with the rates, "1.0 point" alone is singular, no percent, and no line over 11 characters (attack 4).
- held: the average view duration line over 96 pairs, with half seconds on either side of a rounding and differences up to 100 hours: "0:00" exactly when the two times the cards write are equal, the sign and "longer" or "shorter" agree, and the longest, "+100:00:00", is 10 characters (attack 5).
- held: the impressions and CTR lines in 16 states: a held earlier range, one not held, too new, refused, totals with no `history`, a range that starts before the history start, a gap in the first days, a gap inside, a lag, a gap and a lag, one held day, no held day, a free channel, a held range with no impressions and an earlier range with none. Each showed what the ticket names, and no number came from part of a range but the lag's (attack 6).
- held: the API's earlier days against the web app's choice to compare, over 40,000 random histories of 1 to 12 days with gaps, later days and purge dates: whenever an impressions change shows, the held days are the range's first days and as many as the earlier days `earlierHistoryDaysOf` gives; its days never start off the earlier range's first day or end past its last (attack 7).
- held: no line the branch adds under `apps/` or `packages/` holds an em-dash (attack 8).
- held: the cold read's Analytics query count with the earlier history, by the branch's own test in `apps/api/src/channel-summary.test.ts`, green in the setup run.
- held: the five sum cards' lines after the move into `sumLineOf`, by the stillstats#248 cases of `apps/web/src/card-change.test.ts`, green in the setup run.
- cleared: `apps/api/src/channel-history.ts:35-68`, `withHistoryOf` after `reachOver` was split out of it: the same two queries and the same loop, and its tests are green.
- cleared: `apps/api/src/channel-history.ts:151`, a duplicated held day cannot pass a short earlier range as whole: the held days are the keys of a map, counted once each.
- cleared: `apps/api/src/channel-summary.ts:317-330`, a database failure in the earlier history read fails the summary: it runs in the transaction of the summary's own history read, on the same two tables, which already failed the summary on the base.
- cleared: `apps/api/src/channel-summary.ts:319`, a too-new or refused earlier part reads no history: the guard returns before `earlierHistoryOf`, and a free channel's undefined history does too.
- cleared: `apps/api/src/channel-history.ts:144-153`, access to another channel's history: the read runs in the user's scope beside the summary's own history read, behind the same `historyReadable` gate.
- cleared: `apps/web/src/card-change.ts:48-52`, the changed `ChangeFigure` shape: `git grep ChangeFigure` finds its builders in `card-change.ts` and one reader, `apps/web/src/channel-summary.ts`, and `pnpm typecheck` is green.
- cleared: `packages/api-types/src/channel-summary.ts:237`, `EarlierTotals.history` is optional and additive, so an older web app ignores it and a newer one against an older API reads "Unavailable" (attack 6's fifth state).
- cleared: `apps/web/src/card-change.ts:89-101`, the CTR and duration lines and the lone en dash on the narrowest card: 11 characters at 3 columns, and attacks 4 and 5 found none longer than 10.
- cleared: `apps/web/src/channel-summary.ts`, a double submit or an out-of-order answer: `summaryViewOf` and the builders are pure functions of one answer, with no state between calls.
- cleared: `apps/api/test/start-api.ts:93-96`, `productionWithFlags` is a test helper with no caller outside the tests.
- cleared: `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md`, the list names the CTR difference in percentage points and the average view duration difference in time, "each a difference alone and neither divided".
- not run: a history write or purge landing between the two statements of `reachOver` for the earlier range. It needs a second connection timed between two statements of one transaction; the plain script cannot reach the database, and the narrowed runner config gives no hook between the statements. The summary's own history read has the same two-statement shape on the base.

## Verdict

Three proven breaks: two MEDIUM, one LOW. All three are behind `release_card_comparison`.

- **Merge blockers:** finding 1 (the stored-history sentence is cut short at both approval sizes; its short form needs Nick's word) and finding 2 (a lag comparison with no day count on the card, against the decision's own premise).
- **Follow-up:** finding 3 (a range with no views shows a fall in average view duration).

## Remediation, 2026-12-09

| Finding    | Commit                                                                                                                            | Proof                                                                                                                                              | Comments added | Verify verdict                                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM) | not fixed                                                                                                                         | not run                                                                                                                                            | 0              | blocked: the short form is copy, which waits on Nick's word on stillstats#278, and the lane is told to invent no copy |
| 2 (MEDIUM) | `fa05e098` stillstats#278 pre-PR review 1 finding 2: Say how many days the impressions and CTR cards count while the history lags | red→green: `pnpm exec vitest run apps/web/src/card-change.test.ts` and `node docs/reviews/stillstats-278/repro/lag-change-carries-no-day-count.ts` | 0              | proved by execution                                                                                                   |
| 3 (LOW)    | not fixed                                                                                                                         | not run                                                                                                                                            | 0              | deferred by design: a LOW                                                                                             |

## Approach decisions

- The count on a card compared over the history's lag: the "N of M days" label every partial span uses (`heldDaysLabelOf`), in the smaller line the impressions and CTR cards already keep for `partial`. `historyChangeOf` still reads `partial`, never the count.
- Finding 1's mechanism, once Nick words the short form: the base's rule for a change sentence, a short form shown with the whole sentence spoken, as "Too new" and "Unavailable" (stillstats#277); and the walk's stub API answers the earlier history as the API does.

## Remediation, 2026-12-10

Nick approved the short form "No history" on 2026-12-10 (stillstats#278), which unblocked finding 1, and asked for finding 3 as well. Both land after the merge of origin/main at `4d3c62b6`.

| Finding    | Commit                                                                                                                          | Proof                                                                                                                                                                                                                  | Comments added                                                                                | Verify verdict      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `28466ff8` stillstats#278 pre-PR review 1 finding 1: Show "No history" where the stored history does not hold the earlier range | red→green: `pnpm exec vitest run apps/web/src/card-change.test.ts`, and `pnpm build && pnpm run test:browser`, whose one-line step now reaches the line on Last 365 days and measures Everything at 1440x900 and 375px | 2: the walk's reason Last 365 days must read "No history"; the rest update stale doc comments | proved by execution |
| 3 (LOW)    | `b6c079ba` stillstats#278 pre-PR review 1 finding 3: Keep the average view duration change empty for a range with no views      | red→green: `pnpm exec vitest run apps/web/src/channel-summary.test.ts` and `node docs/reviews/stillstats-278/repro/no-views-average-view-duration-change.ts`                                                           | 1: why a range with no data reads as zero views                                               | proved by execution |

## Approach decisions, 2026-12-10

- A card with no figure of its own keeps its change line empty and its place (`earlier && { change: null }`), the revenue card's shape in `summaryViewOf`; average view duration with no views now takes it.
