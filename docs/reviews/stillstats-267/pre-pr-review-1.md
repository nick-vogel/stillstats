# Pre-PR review: stillstats#267 CONTEXT.md keeps only what the code does not say (adversarial)

**Branch:** `stillstats-267-context-md-trim` vs `origin/main` (merge-base `1f745f1b` Merge pull request #423 from nick-vogel/stillstats-265-lint-mocked-database-limits)
**Reviewed at:** HEAD `b90d1b22` (Merge remote-tracking branch 'origin/main' into stillstats-267-context-md-trim), clean working tree, 1 file total (`CONTEXT.md`), +55 / −55
**Reviewed against:** `nick-vogel/stillstats#267`, `nick-vogel/stillstats#251`, PR #424 removal record, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-12
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                      | Method                                                                                                                                                                                                                                                                                                          | Result  |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Public repository private-terms check (commits and PR #424)                                                                | `pnpm check:private --range 1f745f1b..HEAD` and `gh pr view 424 --json title,body \| pnpm check:private --stdin`                                                                                                                                                                                                | passed  |
| Biome format/lint on `CONTEXT.md`                                                                                          | `pnpm exec biome check CONTEXT.md`                                                                                                                                                                                                                                                                              | passed  |
| Attack 1: Video list partial-history ordering in CTR sorts (`CONTEXT.md:277`)                                              | Vite transform mutation of `apps/api/src/video-list.ts:377` against `apps/api/src/video-history.test.ts` (`docs/reviews/stillstats-267/repro/video-list-ctr-partial.mjs`)                                                                                                                                       | broke   |
| Attack 2: Feedback message 1-year-after-handled deletion (`CONTEXT.md:82`)                                                 | Live Postgres migration mutation of `0026_feedback_retention.sql` (`done_at` → `created_at`, verified via `pg_policies`) against `packages/retention-engine/src/retention-engine.test.ts` and `packages/database/test/feedback.test.ts` (`docs/reviews/stillstats-267/repro/feedback-retention-handled-at.mjs`) | broke   |
| Attack 3: Refusal `not_monetized` 6-hour caching on video detail (`CONTEXT.md:281`)                                        | Vite transform mutation adding `refusalWindowMs: 0` to `oneVideoRead` (`packages/youtube-gateway/src/reads/one-video.ts:44`) against `apps/api/src/video-revenue.test.ts` (`docs/reviews/stillstats-267/repro/refusal-video-detail-not-monetized-ttl.mjs`)                                                      | broke   |
| Attack 4: Incomplete `CONTEXT.md` pointers on Edit mode, Earlier range, and Video player (`CONTEXT.md:70`, `:187`, `:249`) | Vite transform mutations on `SummaryGrid.tsx:222`, `metric-plot.ts:53`, and `youtube-player.ts:167` against the named pointer suites (`docs/reviews/stillstats-267/repro/incomplete-pointers.mjs`)                                                                                                              | broke   |
| Attack 5: Change "never a signed zero" on negative sub-unit differences (`CONTEXT.md:191`)                                 | Vite transform mutation of `apps/web/src/card-change.ts:218` against `apps/web/src/card-change.test.ts` (`docs/reviews/stillstats-267/repro/change-negative-signed-zero.mjs`)                                                                                                                                   | broke   |
| Attack 6: Preference address-over-saved precedence (`CONTEXT.md:46`)                                                       | Vite transform mutations swapping `route` and `saved` in `pageSizeOf` and `chartGroupingOf` (`apps/web/src/preferences.ts`) against `preferences.test.ts`, `video-list.test.ts`, `chart-grouping.test.ts`, `app.test.ts`                                                                                        | held    |
| Attack 7: RPM preference across NumbersTable, MetricCharts, VideoDetail, and VideoList (`CONTEXT.md:148`)                  | Vite transform mutations forcing `adsAndPremiumOnly = false` in all four web surfaces against `app.test.ts`, `numbers-table.test.ts`, `metric-charts.test.ts`, `video-detail.test.ts`, `video-list.test.ts`                                                                                                     | held    |
| Attack 8: Change sub-unit zero handling on CTR card (`CONTEXT.md:191`)                                                     | Vite transform mutation of `ctrChangeOf` (`apps/web/src/card-change.ts:336`) against `apps/web/src/card-change.test.ts`                                                                                                                                                                                         | held    |
| Attack 9: Release page newest-first index order (`CONTEXT.md:397`)                                                         | Vite transform mutation reversing `newestFirst` (`packages/releases/src/read-release-content.ts:213`) against `apps/site/test/site.test.ts`                                                                                                                                                                     | held    |
| Attack 10: PR #424 removal-record completeness, headings, `_Avoid_:` lines, cross-references, and callers                  | Node audit script comparing `$BASE:CONTEXT.md`, `HEAD:CONTEXT.md`, PR #424's 146 removal rows, all 201 cited file paths, all bold term references, and `git grep CONTEXT.md` callers                                                                                                                            | held    |
| Attack 11: Upload markers under Grouping other than Day (`CONTEXT.md:237`)                                                 | Code read of `apps/web/src/MetricCharts.tsx:639,718,731` and `apps/web/src/chart-grouping.test.ts` (Week and Month rendered tests)                                                                                                                                                                              | cleared |
| Attack 12: Card narrow-card wrapping and height independence (`CONTEXT.md:62`)                                             | Code read of `apps/site/test/screenshot/browser-walk.ts:8981-9033` and `apps/web/src/app.css:1235-1297` (concurrency and runtime I/O failure paths do not apply to static markdown)                                                                                                                             | cleared |

**Overall:** The trim preserves all 10 section headings, 100 term headings, 89 `_Avoid_:` lines, external callers, and word-for-word PR #424 coverage of every deleted span. However, mutation testing proved 4 MEDIUM breaks and 1 LOW break against `stillstats#267` AC 2 ("No line is deleted without an enforcer") and the branch's own pointer-completeness standard (`53fef92b`): three deleted rules lack an enforcer on an independent path (CTR partial-history sorting, `done_at` vs `created_at` feedback retention, and video-detail `not_monetized` 6-hour caching), three added `CONTEXT.md` pointers omit the files that hold part of their removed rules, and negative sub-unit zero changes have no test enforcer. Fix the four MEDIUM breaks before merging.

## Confirmed Issues

### 1. Video list deleted the partial-history rule for CTR sorts without a test enforcer — MEDIUM

- **Location:** `CONTEXT.md:277` (PR #424 removal record, `### Video list`); enforcer gap in `apps/api/src/video-history.test.ts:719-749` covering `apps/api/src/video-list.ts:377`
- **Attribution:** introduced by `7ccfdced` (`stillstats#267 CONTEXT.md keeps only what the code does not say`) — `git show 1f745f1b:CONTEXT.md` held the clause on line 263 and `7ccfdced` deleted it.
- **Real-world trigger:** A future refactor of `apps/api/src/video-list.ts:377` narrows `historyPartial` sort placement to `impressions` (or breaks `ctr` handling), and `pnpm test` passes while `CONTEXT.md` no longer documents that incomplete-history videos follow complete ones in CTR sorts.

**Evidence** — `apps/api/src/video-list.ts:376-378` and `apps/api/src/video-history.test.ts:719-749`:

```ts
function isPartial(video: Video, key: VideoSortKey): boolean {
  return !!video.partial || (isOneOf(historySortKeys, key) && !!video.historyPartial)
}
```

```ts
const ascending = await idsAcrossPages(browser, channelId, { window: 'first7', sort: 'impressions' })
const descending = await idsAcrossPages(browser, channelId, { window: 'first7', sort: '-impressions' })
```

**Failure mode** — The deleted **Video list** sentence promised that in both impressions and CTR sorts (`"It also sorts by impressions or CTR ... in them a video whose counted days the history does not hold whole follows every complete one"`), partial-history videos follow complete ones. PR #424 cites `apps/api/src/video-history.test.ts:719`, which runs `impressions` and `-impressions` only. Mutating `apps/api/src/video-list.ts:377` from `(isOneOf(historySortKeys, key) && !!video.historyPartial)` to `(key === 'impressions' && !!video.historyPartial)` causes partial-history videos to sort ahead of complete videos under `ctr` and `-ctr`, yet `docs/reviews/stillstats-267/repro/video-list-ctr-partial.mjs` runs `apps/api/src/video-history.test.ts` and all 39 tests pass (`Test Files 1 passed (1), Tests 39 passed (39)`). `git grep historyPartial apps/api/src/` confirms no other test file exercises `historyPartial` sorting.

**Recommended fix** — Restore the original sentence verbatim to `CONTEXT.md:277` (matching `bca1dee6` for `Currency`) and move its row to `### Kept` (`### No enforcer found`) in PR #424's body, reverting the `Reworded` lead-in `"For a channel whose stored history is readable it also counts"` back to `"For the same channels it also counts"`:

```diff
 **Video list**:
-The product API's list of one channel's uploads, `GET /api/channels/:channelId/videos`, each with its format and its numbers over a calendar window, lifetime or a window after publish. Videos that tie on the sort run newest first, then by id: the tie order the comparison row reuses. For a channel whose stored history is readable it also counts one traffic source alone in each video's impressions and CTR, which the CTR and impressions sorts then follow. The web app's screen that shows it is also the video list. The Studio extension reads every figure it shows from the video list.
+The product API's list of one channel's uploads, `GET /api/channels/:channelId/videos`, each with its format and its numbers over a calendar window, lifetime or a window after publish. Videos that tie on the sort run newest first, then by id: the tie order the comparison row reuses. It also sorts by impressions or CTR for a channel whose stored history is readable (paid, or ended before its purge date), and refuses those sorts with the error code `sort_without_history` for any other; in them a video whose counted days the history does not hold whole follows every complete one, and a video with no impressions, which has no CTR, follows the others in a CTR sort in either direction. For the same channels it also counts one traffic source alone in each video's impressions and CTR, which the CTR and impressions sorts then follow. The web app's screen that shows it is also the video list. The Studio extension reads every figure it shows from the video list.
```

**Remediation brief**

- **Design intent:** `stillstats#267` AC 2 requires every deleted line to have an enforcer that goes red if any part of its stated behavior changes, and keeps any sentence whose enforcer is incomplete (the precedent established by `bca1dee6` `stillstats#267 review pass 2 finding 1` and `84c1fb6a` `stillstats#267 review pass 1 finding 1`). Because `"in them"` reads through the opening clause and `"For the same channels"` reads through it, restoring the full original sentence from `$BASE` (`1f745f1b`) keeps the wording coherent and verbatim.
- **Full surface:** `CONTEXT.md:277` and PR #424's body (`### Video list`, `### Reworded`, `### Kept` / `### No enforcer found`, and the word-count totals in the PR header).
- **Must preserve:** All 10 section headings, 100 term headings, 89 `_Avoid_:` lines, Biome formatting (`pnpm exec biome check CONTEXT.md`), private-terms check (`pnpm check:private`), and accurate PR #424 removal record word counts and tables.
- **Do not touch:** `apps/api/src/video-list.ts` and `apps/api/src/video-history.test.ts` (this ticket trims `CONTEXT.md` only and adds no code/tests), and the other verified **Video list** removals (`ids`, RPM zero-engaged-views, `filter_without_history`, minimum impressions paging).
- **Proof:** `node docs/reviews/stillstats-267/repro/video-list-ctr-partial.mjs` (currently exits 1 with `Test Files 1 passed (1), Tests 39 passed (39)` under the CTR partial-history mutation; exits 0 once the rule is restored to `CONTEXT.md:277`).

### 2. Feedback message deleted "one year after it is handled" without a test distinguishing `done_at` from `created_at` — MEDIUM

- **Location:** `CONTEXT.md:82` (PR #424 removal record, `### Feedback message`); enforcer gap in `packages/retention-engine/src/retention-engine.test.ts:387-424` covering `packages/database/src/feedback.ts:69` and `packages/database/drizzle/0026_feedback_retention.sql:1`
- **Attribution:** introduced by `7ccfdced` (`stillstats#267 CONTEXT.md keeps only what the code does not say`) — `git show 1f745f1b:CONTEXT.md` held the sentence on line 69 and `7ccfdced` deleted it.
- **Real-world trigger:** A policy edit or migration change checks `created_at` instead of `done_at`, causing the daily retention job to delete open unhandled feedback messages older than one year and recently handled messages created over a year ago while all retention and database tests still pass.

**Evidence** — `packages/retention-engine/src/retention-engine.test.ts:410-417`:

```ts
const yearAndADayAgo = new Date('2025-11-14T12:00:00.000Z')
const daysAgo364 = new Date(now.getTime() - 364 * 24 * hourMs)
await send('A year and a day', yearAndADayAgo, yearAndADayAgo)
await send('364 days', daysAgo364, daysAgo364)
await send('Never done', null, now)

const deleted = await worker.asSystem(retention.feedbackRetention)
```

**Failure mode** — Every handled fixture sets `doneAt === createdAt`, and `'Never done'` sets `createdAt = now` (0 days old rather than > 1 year old). Neither `packages/retention-engine/src/retention-engine.test.ts` nor `packages/database/test/feedback.test.ts` seeds an unhandled message older than one year or an old message handled less than a year ago. Replacing `"done_at"` with `"created_at"` in `0026_feedback_retention.sql` inside a temp migrations copy (verified live in Postgres via `pg_policies.qual` showing `created_at < ... - '1 year'::interval`) lets `docs/reviews/stillstats-267/repro/feedback-retention-handled-at.mjs` run both `packages/retention-engine/src/retention-engine.test.ts` and `packages/database/test/feedback.test.ts` with all 33 tests passing (`Test Files 2 passed (2), Tests 33 passed (33)`).

**Recommended fix** — Restore the original sentence verbatim to `CONTEXT.md:82` and move its row to `### Kept` (`### No enforcer found`) in PR #424's body:

```diff
 **Feedback message**:
-A message a signed-in creator sends to Nick from the web app's "Send feedback" item, which sits beside "Support Stillstats" in the sidebar, or from the popup's "Send feedback" link, which opens the same form: its type (something wrong, an idea, or other), its text, the name of the screen it was sent from (the video list, a video's detail, Audience, Settings, "What's new" or the extension, for a message from the popup's link, never a path, a channel or a video), the app version, a reply address only when the creator chooses to give one, and the time it was handled. Nick reads every message on the admin feedback screen and marks each one "Done", which sets the time it was handled.
+A message a signed-in creator sends to Nick from the web app's "Send feedback" item, which sits beside "Support Stillstats" in the sidebar, or from the popup's "Send feedback" link, which opens the same form: its type (something wrong, an idea, or other), its text, the name of the screen it was sent from (the video list, a video's detail, Audience, Settings, "What's new" or the extension, for a message from the popup's link, never a path, a channel or a video), the app version, a reply address only when the creator chooses to give one, and the time it was handled. Nick reads every message on the admin feedback screen and marks each one "Done", which sets the time it was handled. It cascades from its user, so "Delete me" removes it, and it is deleted one year after it is handled.
```

**Remediation brief**

- **Design intent:** The retention policy (`packages/database/src/feedback.ts:69`) is implementation code, not an automated check; per PR #424's rule and `bca1dee6`, a sentence is removed only when an enforcer goes red if the behavior changes. Because `"and it is deleted one year after it is handled"` does not split cleanly from `"It cascades from its user..."`, keeping the full original sentence from `$BASE` (`1f745f1b`) preserves verbatim wording and matches `History start` (`84c1fb6a`) and `Pro grant` in PR #424's `Kept` list.
- **Full surface:** `CONTEXT.md:82` and PR #424's body (`### Feedback message`, `### Kept` / `### No enforcer found`, and PR header word counts).
- **Must preserve:** The other verified **Feedback message** removals (creator scope, admin scope/allowlist, 10-in-24h limit, email notification fields), Biome formatting, and `pnpm check:private`.
- **Do not touch:** `packages/database/src/feedback.ts`, `packages/database/drizzle/0026_feedback_retention.sql`, `packages/retention-engine/src/retention-engine.test.ts` (keep this PR docs-only per `stillstats#267`).
- **Proof:** `node docs/reviews/stillstats-267/repro/feedback-retention-handled-at.mjs` (currently exits 1 after confirming live Postgres `pg_policies` uses `created_at` and all 33 tests pass; exits 0 once the sentence is restored to `CONTEXT.md:82`).

### 3. Refusal deleted `not_monetized` 6-hour caching across summary, list, and detail without a video-detail cache test — MEDIUM

- **Location:** `CONTEXT.md:281` (PR #424 removal record, `### Refusal`); enforcer gap in `apps/api/src/video-revenue.test.ts:1107-1126` covering `packages/youtube-gateway/src/reads/one-video.ts:44`
- **Attribution:** introduced by `7ccfdced` (`stillstats#267 CONTEXT.md keeps only what the code does not say`) — `git show 1f745f1b:CONTEXT.md` held the sentence on line 267 and `7ccfdced` deleted it.
- **Real-world trigger:** A change to `oneVideoRead` (`packages/youtube-gateway/src/reads/one-video.ts:44`) or `videoWindowRevenue` / `videoDailyRevenue` alters or drops the 6-hour `not_monetized` refusal cache window on video detail, causing repeated uncached Google API calls for non-YPP channels while all API and gateway tests pass.

**Evidence** — `packages/youtube-gateway/src/reads/one-video.ts:42-46` and `apps/api/src/video-revenue.test.ts:1107-1125`:

```ts
    cacheWindowMs: 6 * hourMs,
```

```ts
  test('a channel outside the YouTube Partner Program gets its other numbers and not_monetized for its revenue, after one revenue call', async ({
    web,
    clock,
  }) => {
    ...
    const detail = await videoDetail(browser, channelId, 'video-1', { window: 'lifetime' })
    expect(revenueQueriesOf(api)).toHaveLength(1)
  })
```

**Failure mode** — The deleted **Refusal** sentence stated that `not_monetized` is `"cached for 6 hours like an answer; the channel summary, the video list and a video's detail carry it in place of revenue"`. Channel summary (`channel-summary.test.ts:1734,1753`) and video list (`video-revenue.test.ts:747`) test 6-hour caching on `channelRevenue` and `listedVideosRead`, but video detail reads revenue via `oneVideoRead` (`packages/youtube-gateway/src/reads/one-video.ts:44`), an independent factory whose `not_monetized` cache TTL is never tested in `apps/api` or `packages/youtube-gateway`. Setting `refusalWindowMs: 0` in `one-video.ts:44` disables `not_monetized` caching for video detail, yet `docs/reviews/stillstats-267/repro/refusal-video-detail-not-monetized-ttl.mjs` runs `apps/api/src/video-revenue.test.ts` and all 43 tests pass (`Test Files 1 passed (1), Tests 43 passed (43)`).

**Recommended fix** — Restore the original sentence verbatim to `CONTEXT.md:281` (matching `bca1dee6` for `Currency`) and move its row to `### Kept` (`### No enforcer found`) in PR #424's body:

```diff
 **Refusal**:
-An answer that says why the API cannot answer a valid request for this channel: the channel's connection, its consent, the quota, a Google failure, a video the channel does not hold, or a channel outside the YouTube Partner Program. Kept distinct from an error code, which names a request the API turns away by its own rules, malformed or not allowed (such as `invalid_window`, `invalid_range`, `window_after_publish`, `sort_after_publish`, `invalid_visibility` or `invalid_preference`), or a failure of the API itself (`unauthenticated`, `not_found`, `internal`).
+An answer that says why the API cannot answer a valid request for this channel: the channel's connection, its consent, the quota, a Google failure, a video the channel does not hold, or a channel outside the YouTube Partner Program. `not_monetized` is Google's 403 to a revenue read for a channel outside the program, cached for 6 hours like an answer; the channel summary, the video list and a video's detail carry it in place of revenue, and carry `consent_missing` the same way for a channel without revenue consent. Kept distinct from an error code, which names a request the API turns away by its own rules, malformed or not allowed (such as `invalid_window`, `invalid_range`, `window_after_publish`, `sort_after_publish`, `invalid_visibility` or `invalid_preference`), or a failure of the API itself (`unauthenticated`, `not_found`, `internal`).
```

**Remediation brief**

- **Design intent:** Every revenue read factory (`channel-revenue.ts`, `video-metrics.ts`, `one-video.ts`) sets its own `cacheWindowMs` / `refusalWindowMs`. Just as `bca1dee6` restored `Currency`'s `"Every revenue read"` sentence because one independent read path lacked a test, `Refusal`'s `not_monetized` caching sentence stays in `CONTEXT.md` while `oneVideoRead`'s 6-hour refusal cache is untested.
- **Full surface:** `CONTEXT.md:281` and PR #424's body (`### Refusal`, `### Kept` / `### No enforcer found`, and PR header word counts).
- **Must preserve:** The other verified **Refusal** removals (`Refusal` type / `refusalStatus` map, and whole-list `consent_missing` refusal on revenue/RPM sort), Biome formatting, and `pnpm check:private`.
- **Do not touch:** `packages/youtube-gateway/src/reads/one-video.ts` and `apps/api/src/video-revenue.test.ts`.
- **Proof:** `node docs/reviews/stillstats-267/repro/refusal-video-detail-not-monetized-ttl.mjs` (currently exits 1 with `Test Files 1 passed (1), Tests 43 passed (43)` under `refusalWindowMs: 0`; exits 0 once the sentence is restored to `CONTEXT.md:281`).

### 4. Three new `CONTEXT.md` pointers (`Edit mode`, `Earlier range`, `Video player`) omit files that hold removed behaviors — MEDIUM

- **Location:** `CONTEXT.md:70` (**Edit mode**), `CONTEXT.md:187` (**Earlier range**), `CONTEXT.md:249` (**Video player**)
- **Attribution:** introduced by `7ccfdced` (`stillstats#267 CONTEXT.md keeps only what the code does not say`) — `git show 1f745f1b:CONTEXT.md` had no pointers on these entries; `7ccfdced` replaced the deleted rules with incomplete pointers.
- **Real-world trigger:** An agent or maintainer reading `CONTEXT.md` follows the pointer to check edit-mode drag/48rem rules, earlier-line visual order/opacity, or pre-ready video player seeks, and finds none of those rules in the named test files (the exact class of defect fixed for `Revenue consent` in `53fef92b`).

**Evidence** — `CONTEXT.md:70`, `CONTEXT.md:187`, `CONTEXT.md:249`:

```markdown
`apps/web/src/app.test.ts` holds how it starts, moves and resizes cards, and ends.
```

```markdown
`apps/api/src/channel-summary.test.ts`, `apps/api/src/channel-history.test.ts` and `apps/web/src/earlier-line.test.ts` hold when it has numbers and how the charts draw it.
```

```markdown
`apps/web/src/video-player.test.ts` holds how it loads and moves.
```

**Failure mode** — Executing `docs/reviews/stillstats-267/repro/incomplete-pointers.mjs` proves each named file misses removed behavior that lives in another file:

1. **Edit mode (`CONTEXT.md:70`):** Disabling `data-edit-drag="move"` `onPointerDown` in `apps/web/src/SummaryGrid.tsx:222` leaves all 784 tests in `apps/web/src/app.test.ts` and `apps/web/src/summary-grid.test.ts` passing (`app.test.ts:9264` explicitly hands drag move/resize/snap to `apps/site/test/screenshot/browser-walk.ts:11760,11811`, and only `apps/web/src/layout-edit.ts:75` holds `editOfferedQuery = '(min-width: 48rem)'`).
2. **Earlier range (`CONTEXT.md:187`):** Mutating `earlierLook.strokeOpacity` (`apps/web/src/metric-plot.ts:53`) from `0.4` to `1` leaves all 10 tests in `apps/web/src/earlier-line.test.ts` passing (`earlier-line.test.ts:7-8` explicitly states `apps/web/src/metric-plot.test.ts` holds the quieter stroke and draw order; `metric-plot.test.ts:366` fails under the same mutation).
3. **Video player (`CONTEXT.md:249`):** `apps/web/src/video-player.test.ts:34` mocks `./youtube-player.ts` (`vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))`), so dropping pre-ready seeks in `apps/web/src/youtube-player.ts:167` leaves all 69 tests in `video-player.test.ts` passing; only `apps/web/src/youtube-player.test.ts:285` holds `"A move before the player is ready waits, and the player takes it once ready."`

**Recommended fix** — Name the missing files in all three pointers in `CONTEXT.md` and update the matching `"Added in its place:"` lines in PR #424's body:

```diff
 **Edit mode**:
-The state of the channel summary in which the creator adds, removes, moves and resizes the **Layout**'s **Cards** on the **Grid**, and sets the Audience and Retention switches. `apps/web/src/app.test.ts` holds how it starts, moves and resizes cards, and ends.
+The state of the channel summary in which the creator adds, removes, moves and resizes the **Layout**'s **Cards** on the **Grid**, and sets the Audience and Retention switches. `apps/web/src/app.test.ts`, `apps/web/src/layout-edit.ts` and `apps/site/test/screenshot/browser-walk.ts` hold how it starts, moves and resizes cards, and ends.
```

```diff
 **Earlier range**:
-The days a calendar window or a custom range is set against: the same number of days, ending the day before the range starts, in Pacific reporting days. `apps/api/src/channel-summary.test.ts`, `apps/api/src/channel-history.test.ts` and `apps/web/src/earlier-line.test.ts` hold when it has numbers and how the charts draw it.
+The days a calendar window or a custom range is set against: the same number of days, ending the day before the range starts, in Pacific reporting days. `apps/api/src/channel-summary.test.ts`, `apps/api/src/channel-history.test.ts`, `apps/web/src/earlier-line.test.ts` and `apps/web/src/metric-plot.test.ts` hold when it has numbers and how the charts draw it.
```

```diff
 **Video player**:
-YouTube's player on the video detail screen, loaded from YouTube as the screen opens, when the video has a duration and a retention curve and Google has processed it (ADR 0020). `apps/web/src/video-player.test.ts` holds how it loads and moves.
+YouTube's player on the video detail screen, loaded from YouTube as the screen opens, when the video has a duration and a retention curve and Google has processed it (ADR 0020). `apps/web/src/video-player.test.ts` and `apps/web/src/youtube-player.test.ts` hold how it loads and moves.
```

**Remediation brief**

- **Design intent:** Every pointer added by `stillstats#267` replaces deleted prose by directing readers to the exact files that enforce the removed behavior (`53fef92b` `stillstats#267 review pass 1 finding 5`). Omitting a file that uniquely enforces part of the removed behavior turns the pointer into a dead end for agents investigating that rule.
- **Full surface:** `CONTEXT.md:70`, `CONTEXT.md:187`, `CONTEXT.md:249`, and the corresponding `"Added in its place:"` notes (plus word-count totals) in PR #424's body.
- **Must preserve:** All other 12 pointers added to `CONTEXT.md`, all headings and `_Avoid_:` lines, Biome formatting, and `pnpm check:private`.
- **Do not touch:** `CONTEXT.md:38` (`Revenue consent`), `CONTEXT.md:393` (`Release note`), and `CONTEXT.md:397` (`Release page`, verified in Attack 9).
- **Proof:** `node docs/reviews/stillstats-267/repro/incomplete-pointers.mjs` (currently exits 1 with all three failures; exits 0 once all three pointers name their missing files).

### 5. Change deleted "never a signed zero" without a test for negative sub-unit differences — LOW

- **Location:** `CONTEXT.md:191` (PR #424 removal record, `### Change`); enforcer gap in `apps/web/src/card-change.test.ts:215-218` covering `apps/web/src/card-change.ts:218`
- **Attribution:** introduced by `7ccfdced` (`stillstats#267 CONTEXT.md keeps only what the code does not say`) — `git show 1f745f1b:CONTEXT.md` held the sentence on line 161 and `7ccfdced` deleted it.
- **Real-world trigger:** Low attainability — `sumLineOf` (`apps/web/src/card-change.ts:216-218`) computes `textOf(Math.abs(difference), locale)` symmetrically before comparing against `textOf(0, locale)`, so a regression affecting only negative sub-unit zeros (e.g., `-$0.004` rendering as `−$0.00`) would require introducing a sign-asymmetric branch; capped at LOW (upgrade to MEDIUM if `sumLineOf` ever branches by sign before rounding).

**Evidence** — `apps/web/src/card-change.test.ts:213-218` and `apps/web/src/card-change.ts:216-220`:

```ts
      // stillstats#336: 736 minutes against 738 is 0.03 hours, and $5.476 against $5.48 under a
      // cent, so neither card can write the difference.
      case: 'a difference below the card’s unit, which reads as no change, never a signed zero',
      totals: totalsOf(1200, 1500, 736, 46, 5.476),
      lines: noChange,
```

```ts
    const size = textOf(Math.abs(difference), locale)
    const sign = signOf(difference)
    if (size === textOf(0, locale)) {
```

**Failure mode** — `apps/web/src/card-change.test.ts:216` exercises positive sub-unit differences only (`+0.03h` and `+$0.004`), never a negative sub-unit difference (such as `740` vs `738` or `$5.484` vs `$5.48`). Mutating `apps/web/src/card-change.ts:218` to `if (size === textOf(0, locale) && difference >= 0)` makes negative sub-cent differences render as `−$0.00 (−0.1%)`, yet `docs/reviews/stillstats-267/repro/change-negative-signed-zero.mjs` runs `apps/web/src/card-change.test.ts` and all 433 tests pass (`Test Files 1 passed (1), Tests 433 passed (433)`).

**Recommended fix** — Restore the original sentence verbatim to `CONTEXT.md:191` and move its row to `### Kept` (`### No enforcer found`) in PR #424's body (or add a negative sub-unit case in a follow-up ticket):

```diff
 **Change**:
-A metric card's line under its figure that sets the figure against the **Earlier range**'s: the difference in the card's own unit, then that difference as a percent of the earlier figure, such as "+1,204 (+10.8%)"; on the CTR card the difference in percentage points, "+1.0 pt", and on the average view duration card the difference in minutes and seconds, "+0:12", each with no percent; in plain text with no colour, arrow or grade (ADR 0011). It is one of the lines each metric card type declares, so a card holds its place whenever the window has an **Earlier range** and the **Preference** is on, whatever the earlier figures turn out to be, and the summary's placeholder holds the same place. It never wraps.
+A metric card's line under its figure that sets the figure against the **Earlier range**'s: the difference in the card's own unit, then that difference as a percent of the earlier figure, such as "+1,204 (+10.8%)"; on the CTR card the difference in percentage points, "+1.0 pt", and on the average view duration card the difference in minutes and seconds, "+0:12", each with no percent; in plain text with no colour, arrow or grade (ADR 0011). A difference the card's unit writes as zero, such as a revenue change under a cent, is no change, a zero in the card's own unit such as "$0.00 (0.0%)", never a signed zero. It is one of the lines each metric card type declares, so a card holds its place whenever the window has an **Earlier range** and the **Preference** is on, whatever the earlier figures turn out to be, and the summary's placeholder holds the same place. It never wraps.
```

**Remediation brief**

- **Design intent:** Keep `CONTEXT.md` aligned with `stillstats#267` AC 2 so every deleted clause has a red-going test covering both signs of the rounding boundary.
- **Full surface:** `CONTEXT.md:191` and PR #424's body (`### Change`, `### Kept`, and PR header word counts).
- **Must preserve:** The other verified **Change** removals (default on / preference off / never on lifetime, Subscribers and Get more views exclusions, 3-column percent-only narrowing), Biome formatting, and `pnpm check:private`.
- **Do not touch:** `apps/web/src/card-change.ts` and `apps/web/src/card-change.test.ts` (note CTR sub-unit zero handling held in Attack 8).
- **Proof:** `node docs/reviews/stillstats-267/repro/change-negative-signed-zero.mjs` (currently exits 1 with `Test Files 1 passed (1), Tests 433 passed (433)`; exits 0 once the sentence is restored to `CONTEXT.md:191`).

## Reviewed and Dismissed

- held: Attack 6 (Preference address-over-saved precedence) — swapping `route` and `saved` in `pageSizeOf` (`apps/web/src/preferences.ts:126`) failed 3 tests across `preferences.test.ts` and `video-list.test.ts`, and swapping them in `chartGroupingOf` (`:81`) failed 8 tests in `chart-grouping.test.ts`.
- held: Attack 7 (RPM preference across all four web surfaces) — forcing `adsAndPremiumOnly = false` in `NumbersTable.tsx:91` (2 failures), `MetricCharts.tsx:583` (4 failures), `VideoDetail.tsx:265` (2 failures), and `VideoList.tsx:705` (1 failure) all failed `apps/web/src/app.test.ts`.
- held: Attack 8 (Change sub-unit zero handling on CTR card) — mutating `ctrChangeOf` (`apps/web/src/card-change.ts:336`) from `size === points.format(0)` to `difference === 0` failed `apps/web/src/card-change.test.ts` (`1 failed | 432 passed`).
- held: Attack 9 (Release page newest-first index order) — reversing `newestFirst` (`packages/releases/src/read-release-content.ts:213`) failed `apps/site/test/site.test.ts:2524` (`the index links every release page, newest first, app and extension together`).
- held: Attack 10 (PR #424 removal-record completeness, headings, `_Avoid_:` lines, cross-references, and callers) — automated diff audit confirmed 9,632 → 6,526 words, 10 section headings, 100 term headings, and 89 `_Avoid_:` lines preserved word for word, all 146 removed spans accounted for in PR #424, all 201 cited enforcer file paths present, zero unknown bold `**Term**` references, and all external callers (`packages/entitlements/src/entitlements.ts:21`, `apps/api/src/video-history.ts:95`, ADRs) intact.
- cleared: Attack 11 (Upload markers under Grouping other than Day) — `apps/web/src/MetricCharts.tsx:639,718,731` wires `periods` to `useUploadDayPlaces` and `<UploadMarkers>`, and `apps/web/src/chart-grouping.test.ts` tests rendered Week and Month grouped markers and upload day lines end to end.
- cleared: Attack 12 (Card narrow-card wrapping and height independence) — `apps/site/test/screenshot/browser-walk.ts:8981-9033` exercises narrow-card wrapping and placeholder parity across both paid and free sample channels at 1100px/740px and 3-wide layouts at 1280px–960px (consistent with this repo's use of the browser walk for real-layout assertions, though it does not run in CI); concurrency and runtime I/O failure paths do not apply to static markdown.

## Verdict

Not ready to merge: **4 MEDIUM** breaks (merge blockers) and **1 LOW** break (follow-up). Fix Findings 1–4 before merging PR #424; Finding 5 can be fixed alongside them or tracked as a follow-up.

## Remediation, 2026-12-12

| Finding    | Commit                                                                                                                                               | Proof                                                                                                                                                    | Comments added | Verify verdict                                     |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------- |
| 1 (MEDIUM) | `80c373ec` stillstats#267 pre-PR review 1 finding 1: Video list's partial-history rule for CTR sorts went with no test for the CTR sort              | red→green: `node docs/reviews/stillstats-267/repro/video-list-ctr-partial.mjs` (exit 1, 39 of 39 green under the mutation; then exit 0)                  | 0              | proved by execution                                |
| 2 (MEDIUM) | `d2a68a7f` stillstats#267 pre-PR review 1 finding 2: Feedback message's one year after it is handled went with no test that tells handled from sent  | red→green: `node docs/reviews/stillstats-267/repro/feedback-retention-handled-at.mjs` (exit 1, live policy on `created_at`, 33 of 33 green; then exit 0) | 0              | proved by execution                                |
| 3 (MEDIUM) | `a1c6e849` stillstats#267 pre-PR review 1 finding 3: Refusal's not_monetized 6-hour cache went with no test on a video's detail                      | red→green: `node docs/reviews/stillstats-267/repro/refusal-video-detail-not-monetized-ttl.mjs` (exit 1, 43 of 43 green under the mutation; then exit 0)  | 0              | proved by execution                                |
| 4 (MEDIUM) | `a7b14e59` stillstats#267 pre-PR review 1 finding 4: Edit mode, Earlier range and Video player pointers left out files that hold their removed rules | red→green: `node docs/reviews/stillstats-267/repro/incomplete-pointers.mjs` (exit 1 on all three pointers; then exit 0)                                  | 0              | proved by execution                                |
| 5 (LOW)    | n/a, deferred                                                                                                                                        | n/a                                                                                                                                                      | n/a            | deferred: LOW tail left for Nick (eng-pipeline#34) |

Preserve checks after the round: `pnpm exec biome check CONTEXT.md` and `pnpm lint` pass, `pnpm typecheck` passes, `pnpm check:private` and `pnpm check:private --range origin/main..HEAD` pass. `CONTEXT.md` keeps its 10 section headings, 100 term headings and 89 `_Avoid_:` lines, and goes from 6,526 to 6,668 words. Every restored sentence matches `1f745f1b:CONTEXT.md` word for word. The removal record outside the repository (the pull request body) moves the rows of findings 1 to 3 to `Kept`, `No enforcer found`, drops the Video list line under `Reworded`, names the added files in the three `Added in its place` lines of finding 4, and gives the new total.

### Known regressions, deferred

- None. No fix was reworked, and no verify agent ran: every fix is a `CONTEXT.md` line whose proof was executed red before and green after.

### Rework briefs

- None.

## Approach decisions

- A removed sentence whose enforcer misses one of its read paths or one of its cases goes back word for word, and its row moves from its entry's table to `Kept`, `No enforcer found`, in the removal record (findings 1 to 3, mirroring `bca1dee6` for Currency and `84c1fb6a` for History start). A kept sentence that read through a cut one returns to its original wording (Video list's "For the same channels").
- A pointer added in place of removed text names every file that holds part of what it replaced, a source constant included when it alone states a value, and the record's `Added in its place` line names the same files (finding 4, mirroring `53fef92b` for Revenue consent).
