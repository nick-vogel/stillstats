# Pre-PR review: stillstats#868 History for requested videos (adversarial)

**Branch:** `stillstats-868-history-for-asked-videos` vs `origin/main` (merge-base `eca1fc7f2883d9abad421acdd6db9d8f3aa328ad`, Merge pull request #867 from nick-vogel/release-2026.12.28)
**Reviewed at:** HEAD `f7ddb87caeb11e38f68a3819d32dc85749012b8b` (stillstats#868 pre-PR review 1), clean tree at start, 5 files total, +490 / -4
**Reviewed against:** [stillstats#868](https://github.com/nick-vogel/stillstats/issues/868), CONTEXT.md, ADRs 0001, 0002, 0005, 0006, 0013 and 0025, repository rules
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The implementation in `888e95cf` (stillstats#868 Read history only for the videos a list or page asks for) changes `apps/api/src/video-history.ts` (+10 / -1), `apps/api/src/video-list.ts` (+3 / -1) and `apps/api/src/video-history.test.ts` (+121 / -2). The remaining files are review records under `docs/reviews/stillstats-868/`, `pre-pr-review-1.md` (+70) and `repro/history-for-asked-videos.test.ts` (+286). I excluded those records from the attack.

## What was verified and how

| Check                      | Method                                                                                                                                                           | Result                                                                                                                        |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Checkout                   | Compared the loaded instructions, origin, branch, merge base, clean status and commit objects                                                                    | Stillstats, issue 868, no separate brief or migration                                                                         |
| Full suite                 | `pnpm test` on Node 24.22.1 and again on the machine's default Node 26.3.0                                                                                       | Both passed 363 files, 8,340 tests with 2 additional expected failures each. Node 24 is the supported run                     |
| Reference                  | Loaded both production modules from the merge base via a temporary Vitest loader with the module cache disabled. Ran the branch's new test against both versions | The list read 1,406 rows twice on base and 24 twice on HEAD. The new assertion failed on base                                 |
| 1. Skewed lifetime history | Measured the list and detail route on 350 uploads over 180 days with one active video                                                                            | Broke. Both read 3,716 rows for 1,620 required on both revisions                                                              |
| 2. No IDs                  | Observed the live driver call and the HTTP answer on six uploads with no ID filter                                                                               | Broke. Three scalar parameters on base became nine on HEAD                                                                    |
| 3. Channel boundary        | Seeded a second owner's history under the same video ID and read through the authenticated API                                                                   | Held. Both routes returned 162,000 lifetime impressions and 0.1 CTR for the first owner                                       |
| 4. Answer parity           | Compared 36 pairs of synthetic responses, excluding fetchedAt, with absolute fractional differences below 0.00000000005 accepted                                 | Held across dense, sparse and small channels, including duplicate IDs, source filter, minimum, sorting and a gap in held days |
| 5. Empty ranges            | Requested an absent ID, an upload without reach and a future upload separately                                                                                   | Held. Zero reach rows fetched for each on HEAD, with the same answers as base                                                 |
| 6. Request boundary        | Sent 50 IDs, 51 IDs, an empty string and a trailing comma. Also omitted the filter with 81 counted videos                                                        | Held. 50 worked, invalid requests returned invalid_ids before history, 81 counted videos kept the old query                   |
| 7. Calendar and lifetime   | Counted reads on 80 uploads with three sources each over 32 days, plus two uploads without reach                                                                 | Held. List and detail each fetched 96 lifetime, 84 last28 and 21 last7. The one-day custom list fetched three                 |
| 8. Window after publish    | Requested one upload for first7 and observed the history input and newest average                                                                                | Held. All 82 windows were supplied. The average counted 10 and matched base                                                   |
| 9. Overlapping requests    | Issued four simultaneous lifetime requests, repeating one video and including one with no reach                                                                  | Held. Impressions in request order were 10,432, 10,528, 10,432 and 0. The harness serializes database scopes                  |
| 10. Background failure     | Ran the list and detail database rejection tests with Google reads in flight                                                                                     | Held. Both surfaced the database error without an unhandled rejection                                                         |
| 11. Sponsor report         | Ran the paid report tests covering empty history selection and three ranges                                                                                      | Held. History bounds remained available and each range retained its own totals                                                |
| 12. Measurement setup      | Checked the test login's MAINTAIN privilege after analysis in each scratch fixture and checked worker isolation                                                  | Held. The grant was gone before the reads. Each worker has its own database                                                   |

**Overall:** The optimization works on the evenly populated fixture and preserves the answers I compared. Two low-impact cases miss the literal query requirements. Neither proves a slower request in production or an incorrect analytics result.

## Confirmed Issues

### 1. A lifetime read can still fetch every row when one upload accounts for much of the history — LOW

- **Location:** `apps/api/src/video-history.ts:200-206,249-274`
- **Attribution:** Pre-existing, untouched for this distribution. `git show eca1fc7f:apps/api/src/video-history.ts` at lines 251-259 shows the channel, day and per-video window predicates. `git log --oneline --reverse -S'maxVideosByIndex' eca1fc7f..HEAD -- apps/api/src/video-history.ts` places the additional predicate in `888e95cf`. Both versions fetched 3,716 rows for each lifetime request.
- **Real-world trigger:** A paid creator opens the lifetime view of a video receiving traffic from many sources every day while older uploads receive occasional traffic. This is a remaining limit of the optimization. I saw no increase over base in the lifetime count and measured no latency regression.

**Evidence**

```ts
eq(reachHistory.channelId, channelId),
videoIds.length <= maxVideosByIndex ? inArray(reachHistory.videoId, videoIds) : undefined,
between(reachHistory.day, spanStart, spanEnd),
```

**Failure mode**

The requested upload has nine sources per day for 180 days. The 349 others have one row every 30 days. Two more rows belong to another channel. After ANALYZE, the transaction's scan counters advance by 3,716 for each lifetime request. Only 1,620 rows contribute to each answer. For last28 the branch fetches exactly 252, down from 577 on base. The [PostgreSQL planner](https://www.postgresql.org/docs/18/using-explain.html) can choose a sequential scan even with an indexable predicate. The counts measure tuples fetched, with no claim about physical disk reads or visibility of another owner's data.

**Recommended fix**

For the single-video path, evaluate a parameterized aggregate driven by the one counted window, with the channel, video and day bounds inside a [lateral aggregate](https://www.postgresql.org/docs/18/queries-table-expressions.html#QUERIES-LATERAL). Compare both distributions before adopting it. Avoid forcing a scan method across the connection. If neither plan improves the skewed case, bring the physical-read criterion back to the issue owner and qualify the unconditional index claim at lines 201-204.

**Remediation brief**

- **Design intent:** Keep the one-video aggregation bounded by its own window. The channel-wide history bounds and held days still determine partial coverage. The database chooses the access path.
- **Full surface:** Keep selection in `apps/api/src/video-list.ts:553-562` and `apps/api/src/video-detail.ts:223-235`. Implement any alternate aggregate once in `apps/api/src/video-history.ts:244-274`. Check `apps/api/src/sponsor-report.ts:168-172` for its empty and single-window calls and `packages/database/src/reach-history.ts:38-39` for the existing indexes. Extend the distribution coverage beside `apps/api/src/video-history.test.ts:1199`.
- **Must preserve:** Keep the entitlement and channel checks, empty and reversed ranges, source grouping, float sums, weighted CTR, per-video bounds, after-publish averages and background error handling. Run the video-history, video-list, video-detail and sponsor-report suites. A failed read must still reject through the existing background handler. Do not retry with an unrestricted query.
- **Do not touch:** The shared indexes, policies, Google reads or the averaging rule. See checks 3, 7, 8 and 10.
- **Proof:** [history-reads.test.ts](repro/history-reads.test.ts), `pnpm exec vitest run --config docs/reviews/stillstats-868/repro/vitest.reads.config.ts --root . -t 'one active upload'`. Both lifetime counts must reach 1,620 while both last28 counts stay at 252.

### 2. Omitting the ID filter changes the query on a small channel — LOW

- **Location:** `apps/api/src/video-list.ts:553-562` and `apps/api/src/video-history.ts:228-244,260`
- **Attribution:** Introduced. `git show eca1fc7f:apps/api/src/video-list.ts` at lines 552-560 passes all windows and the base reader at lines 251-259 binds no individual IDs. `git log --oneline --reverse -S'maxVideosByIndex' eca1fc7f..HEAD -- apps/api/src/video-history.ts` identifies `888e95cf`. The no-filter repro passes on base.
- **Real-world trigger:** A creator opens the ordinary video list without selecting individual videos and between one and 50 uploads have valid windows. The extra bindings change the query promised unchanged by issue 868. The six-upload example returned the correct data.

**Evidence**

```ts
if (ids && !isAfterPublish && !ids.has(videoId)) return []
```

```ts
videoIds.length <= maxVideosByIndex ? inArray(reachHistory.videoId, videoIds) : undefined,
```

**Failure mode**

The route represents omitted IDs as null. The list supplies every upload, then the reader decides whether to add the predicate by counting valid windows alone. On six uploads the real statement has three array parameters and nine scalar parameters. Base had the same arrays with three scalars, the channel and two dates. An empty window map already exits early and is a different case.

**Recommended fix**

Pass the caller's choice to the shared reader explicitly. Use the additional ID predicate for a list with explicit IDs outside a window after publish and for a video detail outside a window after publish. Leave the original query for a full list, the all-upload average, more than 50 windows and the sponsor report's existing reads. Keep the no-window return ahead of aggregation.

**Remediation brief**

- **Design intent:** The request determines whether the caller is asking for specific uploads. The count of usable date ranges only limits the size of that optimization.
- **Full surface:** The route at `apps/api/src/routes/videos.ts:92-93,153-158` already distinguishes omitted IDs. Carry that choice from `apps/api/src/video-list.ts:553-562` and the detail window mode from `apps/api/src/video-detail.ts:223-235` to `apps/api/src/video-history.ts:214-218,260`. Keep both `apps/api/src/sponsor-report.ts:168-172` calls on the prior query. Check the small channel beside `apps/api/src/video-history.test.ts:1199`.
- **Must preserve:** Keep the 50-ID validation, deduplication, existing per-window SQL condition and bindings, channel scope, unknown-ID metadata, explicit one-video reads, and every upload for the newest average. Preserve the same four suites as finding 1. An omitted optimization choice should use the original query. Database failures must still surface.
- **Do not touch:** The route's maximum, pagination or post-query sort and filters. See checks 4, 6 and 8.
- **Proof:** [history-reads.test.ts](repro/history-reads.test.ts), `pnpm exec vitest run --config docs/reviews/stillstats-868/repro/vitest.reads.config.ts --root . -t 'omitting ids'`. The six returned rows must each retain 100 impressions and the scalar parameter count must stay at three.

## Reviewed and Dismissed

- held: 3. The second owner's same-ID row did not contribute to either answer under the real web scope.
- held: 4. All 36 response pairs agreed to ten decimal places after excluding the fetch timestamp.
- held: 5. Missing, future and no-history cases retained their own answers and avoided unnecessary reach reads.
- held: 6. The public route rejected invalid ID counts and syntax. A large unfiltered list kept the old query.
- held: 7. Dense calendar and lifetime requests fetched only the requested video's rows.
- held: 8. A single ID did not narrow the after-publish average.
- held: 9. Concurrent requests for different IDs and a retry returned independent totals.
- held: 10. The list and detail paths still surface background database failures during Google reads.
- held: 11. Sponsor report history and all three sets of figures survived the shared reader change.
- held: 12. Setup revoked MAINTAIN before the requests and the worker databases isolated the grants.

## Verdict

Two LOW follow-ups. Zero CRITICAL, HIGH or MEDIUM findings. No merge blocker from this pass.
