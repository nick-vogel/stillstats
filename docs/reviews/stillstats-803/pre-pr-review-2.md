# Pre-PR review: stillstats#803 Fix the small confirmed bugs the audit found (adversarial)

**Branch:** `stillstats-803-small-bugs` vs `origin/main` (merge-base `128748e1`, Merge pull request #833 from nick-vogel/stillstats-801-web-code-lines)
**Reviewed at:** HEAD `1eca8074` (stillstats#803 pre-PR review 1), clean checkout, no uncommitted or untracked files at start, 62 files total, +1,331 / −168
**Reviewed against:** stillstats#803 (its eleven items, "How will we know it works?" and "What must stay true?"), `AGENTS.md`, `.claude/rules/` (public-repository, testing). Prior review docs skipped, as the adversarial pass attacks the code only.
**Date:** 2026-12-28
**Reviewer:** Claude Opus 5.5 (low effort), adversarial pass

## What was verified and how

| Check                                                                          | Method                                                                                                                                                                                                                                                           | Result                                                                                                                                                             |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Setup: full suite, type check, lint, build                                     | Not run here: the gate starts this pass on a branch whose CI is green                                                                                                                                                                                            | not run                                                                                                                                                            |
| 1. CTR change rounds a half tenth up (item 1)                                  | Node script over `ctrChangeOf(...).lineOf` from `apps/web/src/card-change.ts`: every CTR from 0.00% to 25.00% in hundredths against earlier CTRs 0.05 to 0.95 points away, 49,520 pairs, checked against exact integer half-up rounding                          | held: 0 wrong                                                                                                                                                      |
| 2. Average viewed change rounds a half tenth up                                | Same script over `averageViewedChangeOf(...).lineOf`, 0.00% to 150.00% in hundredths, 299,520 pairs                                                                                                                                                              | held: 0 wrong                                                                                                                                                      |
| 3. One average viewed text on every screen (items 1 and AC 2)                  | Same script: `averageViewedTextOf`, `sponsorFigureTextOf('averageViewPercentage')`, `averageViewedColumn.textOf` and `averageViewedCardOf` for every value 0.000 to 150.000 in thousandths, 150,001 values, plus exact half-up rounding                          | held: 0 values where the four differ, 0 wrong roundings                                                                                                            |
| 4. Landing refusal codes named like `Object` members (item 2)                  | `readLanding` on `connect_error`, `revenue_error` and `error` set to `constructor`, `toString`, `__proto__`, `hasOwnProperty`, `valueOf`                                                                                                                         | held: each answers the "failed: <code>" message with refusal `unknown`, none throws                                                                                |
| 5. Whole-number parsing for the minimum and the page (items 3, 6)              | `minImpressionsChangeOf`, `wholeNumberOfText` and `listRouteOf` on `1`, `0`, `007`, 2^53−1, 2^53, 400 nines, `12`, `1e3`, Arabic-Indic digits, `+5`, `12abc`                                                                                                     | held: only safe whole numbers from 1 pass; the field trims, the address does not, as on the base                                                                   |
| 6. Activity day recorded on a rejection that passes the error handler by       | Node script: Hono app with `recordActivityDay` over a fake database that settles in 30 ms; route throws with a rethrowing `onError`, the same with the write failing, an answering `onError`, a passing route with a failing write, a passing route              | held: in all five the write settles before the request answers or rejects; a failed write alone surfaces, and a route error outranks a write error                 |
| 7. Renames across creators (item 5)                                            | Vitest over Postgres (`globalSetup`): A renames to a name only B holds; A renames under the id in capitals to a name A holds on another layout; A renames B's layout to that layout's own name                                                                   | held: 200 with the new name; 409 `layout_name_taken`; 404 `not_found`                                                                                              |
| 8. Every impressions sum answers past a 32-bit integer (item 7, whole surface) | `grep -rn "sum(" apps/api/src packages/database/src`, then a Vitest repro over Postgres on the channel summary                                                                                                                                                   | **broke**: finding 1                                                                                                                                               |
| 9. A split page of three requests where the refusal moves (item 8)             | Vitest in jsdom with the Content list's own harness: 101 rows (three requests), the middle refused, then after 30 seconds and a Studio change the first refused and the other two answered                                                                       | held: six reads, every row shows its figure, one `shown` event                                                                                                     |
| 10. Layout name cut to 50, an emoji as one (item 4)                            | Vitest in happy-dom rendering `LayoutNameDialog`: 20 characters dropped between a run of 30 and a run of 10 with the drop selected; 10 emoji pasted at a caret inside a field of 50 emoji; an input method composing 3 characters onto 49, then `compositionend` | held: `a×30 b×10 c×10` with the caret at 40; 5 of the pasted emoji kept and the text after intact; the composed text cut to one character at `compositionend` only |
| 11. The entry HTML's preload matches the web app's list read (items 3, 6)      | Node script: `preloadUrlsFor` against `listRouteOf` for 9 page values × 5 minimum values                                                                                                                                                                         | held: 0 mismatches in `page` or `minImpressions`                                                                                                                   |
| 12. A thumbnail file never goes to a loading slot (item 9)                     | Node script over `planAssignment`, `firstEmptySlot` and `overflowMessage` with slot A loading: two files, three files, two files aimed at C, a paste, one file with all three loading                                                                            | held: B and C take the files, the third overflows, a paste goes to B, and nothing goes to a loading slot unless the drop is aimed at it                            |

**Overall:** Eleven of twelve executed attacks held. The one break is the channel summary's own impressions sum, which still casts to a 32-bit integer and answers 500 past it; it is pre-existing and needs a figure no real channel reaches, so it is LOW. It is the same defect as finding 1 of `pre-pr-review-1.md`, still open at HEAD, now with a preserved repro.

## Confirmed Issues

### 1. The channel summary answers 500 when one video's impressions on one day add past a 32-bit integer — LOW

- **Location:** `apps/api/src/channel-history.ts:42`
- **Attribution:** pre-existing, untouched. `git show 128748e1:apps/api/src/channel-history.ts | grep -n '::integer'` prints line 42 unchanged, and `git log --oneline -S'::integer' 128748e1..HEAD -- apps/api/src` lists only `c2a0c642` (stillstats#803 Fix five small faults in the API's reads, layouts and activity days), which changed the twin cast in `video-history.ts` and left this one. Item 7 of the ticket names "the impressions total"; this is the other total of the same column.
- **Real-world trigger:** none known. The sum is per video per day across its traffic sources (`groupBy(reachHistory.videoId, reachHistory.day)`), so it passes 2,147,483,647 only when one video takes more than 2.1 billion impressions in a single day, a figure no channel reaches. The worker does write these rows from YouTube's reach reports, so the input is real in kind, not manufactured. LOW, capped: upgrade to MEDIUM if the grouping ever widens to a range, check via `grep -n "groupBy" apps/api/src/channel-history.ts`.

**Evidence**

```ts
  const rows = await tx.sql
    .select({
      videoId: reachHistory.videoId,
      day: reachHistory.day,
      impressions: sql<number>`sum(${reachHistory.impressions})::integer`,
      clicks: sql<number>`sum(${reachHistory.impressions} * ${reachHistory.ctr})::float8`,
    })
    .from(reachHistory)
    .where(and(eq(reachHistory.channelId, channelId), between(reachHistory.day, firstDay, lastDay)))
    .groupBy(reachHistory.videoId, reachHistory.day)
```

**Failure mode** — a paid channel whose video `v1` holds two reach rows on 2026-10-02, 1,500,000,000 impressions from traffic source 5 and 1,500,000,000 from source 8: `sum(...)` is 3,000,000,000 as `bigint`, `::integer` raises Postgres's `integer out of range`, and `GET /api/channels/:id/summary` answers 500 instead of the summary with `history.impressions` 3,000,000,000. The repro ran and failed with `expected 500 to be 200`. The earlier range's read (`earlierHistoryOf`, line 158) goes through the same `reachOver`, so the comparison read fails the same way.

**Recommended fix**

```diff
-      impressions: sql<number>`sum(${reachHistory.impressions})::integer`,
+      impressions: sql<number>`sum(${reachHistory.impressions})::float8`,
```

**Remediation brief**

- **Design intent:** `reachOver` reads a paid channel's stored reach history per video and day, and the summary adds those rows in JavaScript into each held day and the range total. Every impressions sum the API reads comes back as a JavaScript number: `float8`, as `video-history.ts:245` reads it, since `postgres` returns `bigint` as text and a `float8` holds every whole number to 2^53 exactly. The answer's shape stays a number, so older extension versions keep working.
- **Full surface:** `apps/api/src/channel-history.ts:42`, the one remaining cast. `reachOver` serves both `withHistoryOf` (`channel-history.ts:100`) and `earlierHistoryOf` (`channel-history.ts:158`), so the one line covers both. `apps/api/src/video-history.ts:245` is the symmetric pair, already `float8`. `grep -rn "sum(" apps/api/src packages/database/src` shows no other sum.
- **Must preserve:** each held day with no impressions answering 0, the format filter through `countsVideo`, the channel CTR from summed clicks over summed impressions, and the summary's `history` shape; `apps/api/src/channel-history.test.ts` and `apps/api/src/channel-summary.test.ts` pin them.
- **Do not touch:** the `clicks` sum on line 43, already `float8`. The per-row `impressions` column stays `integer` (`packages/database/src/reach-history.ts:29`): a schema change is out of this ticket.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-803/repro/vitest.config.ts --root .` runs `docs/reviews/stillstats-803/repro/summary-impressions-past-int32.test.ts`, red now with `expected 500 to be 200`, green after the fix. Fold its case into `apps/api/src/channel-history.test.ts` beside "a paid channel's summary answers the range's impressions", as the branch folded the video list's into `video-history.test.ts`.

## Reviewed and Dismissed

- held: CTR change at a half tenth of a point, 49,520 pairs through `ctrChangeOf`, 0 wrong.
- held: average viewed change at a half tenth, 299,520 pairs through `averageViewedChangeOf`, 0 wrong.
- held: average viewed text on the card, sponsor report, video list column and `averageViewedTextOf` itself, 150,001 values, identical and correctly rounded.
- held: landing refusal codes `constructor`, `toString`, `__proto__`, `hasOwnProperty` and `valueOf` on all three landing parameters, none throws or reads an inherited member.
- held: whole-number parsing of the minimum and the page across 11 edge inputs, only safe whole numbers from 1 pass.
- held: activity day middleware in five route and database outcomes, the write always settles first.
- held: renames across two creators, under a capitalised id, and of another creator's layout, over Postgres.
- held: a Content list page of three requests whose refusal moves from the middle to the first request, every figure shown after the retry.
- held: layout name cut on a drop between two runs, emoji pasted at a caret in a full field, and input method composition.
- held: entry HTML preload against the web app's route, 45 page and minimum pairs, 0 mismatches.
- held: thumbnail files with slot A loading, never assigned to it unless the drop aims there.
- cleared: `apps/api/src/video-list.ts:706`, a page of 2^53−1 slices the rows in memory, so no SQL offset overflows and the answer echoes a safe integer.
- cleared: `apps/api/src/video-list.ts:699-701`, the minimum is compared in JavaScript, so a minimum up to 2^53−1 never meets an `integer` parameter.
- cleared: `apps/api/src/routes/saved-layouts.ts:60-61`, `idOf` refuses an id that is no UUID before the new `id = $1` select can raise on it.
- cleared: `apps/api/src/routes/saved-layouts.ts:66-69`, two renames racing to one name still break the unique index and answer `layout_name_taken`, a path the branch leaves as it was.
- cleared: `apps/api/src/activity-days.ts:30-35`, a database error swallowed when the route also throws was swallowed on the base too, and the route's error is the one the request owes.
- cleared: `apps/web/src/VideoSheets.tsx:21-24`, `history` is a boolean (`PhoneVideoControls.tsx:22`), so the reset on its change cannot loop on a new identity each render.
- cleared: `apps/extension/src/surfaces/content-list.ts:381-384`, a re-ask that finds the creator signed out keeps the page's earlier figures by design, and the ticket leaves the cache after a refused sign-in alone.
- cleared: `apps/extension/src/surfaces/page-watcher.ts:622`, a partial page is asked again on the first Studio change past 30 seconds and not on a timer, as every kept line is, and the branch's own test names that rule.
- cleared: `apps/extension/src/surfaces/content-list.ts:314`, the key holds the page's sorted ids, so the earlier reads line up with the new requests by index.
- cleared: `apps/web/src/youtube-player.ts:206-211`, a `cue`, `seekTo` or second `destroy` after an early destroy finds `player` and `created` undefined and touches no YouTube player.
- cleared: `packages/thumbnail-preview/src/styles.css:719`, `.t-focus` sets `--line` to `--yt-border`, so dropping the chip's own `border-color` leaves its colour unchanged in focus mode.
- cleared: `apps/web/src/Switch.tsx:50-53`, every `.switch-hint` sits inside `.hinted-switch`, so the narrower selector reaches each one.
- cleared: `apps/web/src/SignedOut.tsx:22`, the only `.notice` in the app, and `packages/visual-system/src/styles.css:290` gives it the same margin.
- cleared: `apps/api/src/channel-history.ts:42` as a 32-bit truncation: Postgres raises rather than wraps, so no wrong figure is delivered silently; the failure is finding 1.
- not run: two drops or pastes before React commits the first one's `decode-started`, which needs real browser event timing; `stateRef` is assigned in a passive effect (`packages/thumbnail-preview/src/thumbnail-tool.tsx:91-93`).
- not run: `holdToNameLimit` against real input methods in Chrome, Safari and Firefox, whose `input` and `compositionend` order differ; happy-dom shows only the order the test fires.
- not run: test and eval tooling (`apps/site/test/screenshot/browser-walk.ts`, `apps/extension/test/screenshot/tested-selector.ts`, `evals/`, `scripts/benchmark-first-data.ts`), outside the product's runtime and covered by `pnpm test:tooling` and `pnpm test:evals`; the attack budget went to the user paths.

## Verdict

One proven break, LOW: the channel summary's impressions sum (finding 1), pre-existing and unattainable in practice. It is a follow-up, not a merge blocker, and nothing at MEDIUM or higher was proved. It duplicates finding 1 of `pre-pr-review-1.md`, so one remediation closes both.
