# Pre-PR review: stillstats#858 Repeated uploads page tokens (adversarial)

**Branch:** `stillstats-858-uploads-repeated-page-token` vs `origin/main` (merge-base `27f14e617df7258bee8e399cec4b9506d9eb74bf`, Merge pull request #856 from nick-vogel/t3/clean-up-prs-issues-stillstats)
**Reviewed at:** HEAD `b9f955e4a5af0b7f5bb01c710b5749627f46ca08` (stillstats#858 the test's stand-in names the two calls it passes on, so no request picks the address), clean tree at start, 4 files total, +491 / -8
**Reviewed against:** [stillstats#858](https://github.com/nick-vogel/stillstats/issues/858), ADRs 0003, 0006 and 0025, repository and review rules
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The diff covers `packages/youtube-gateway/src/reads/uploads.ts` (+72 / -4), `packages/youtube-gateway/src/reads/uploads.test.ts` (+225), `apps/api/src/kept-uploads.test.ts` (+132 / -4) and the earlier review record (+62). The record at `docs/reviews/stillstats-858/pre-pr-review-1.md` is outside the executable scope.

## What was verified and how

| Check                                        | Method                                                                                                                                                              | Result                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Checkout                                     | Checked origin, AGENTS.md, issue, merge base, commit objects, status and diff                                                                                       | Stillstats #858, clean starting state                                     |
| Project suite                                | `pnpm test` on Node 24.22.1                                                                                                                                         | 364 files passed, 8,359 tests passed, 2 expected failures                 |
| Changed suites                               | `pnpm test apps/api/src/kept-uploads.test.ts packages/youtube-gateway/src/reads/uploads.test.ts`                                                                    | 27 passed                                                                 |
| Repro setup                                  | Narrowed the project config to [pagination.test.ts](repro/pagination.test.ts), keeping Postgres, the API vault and the gateway. Only Google responses are scripted. | All four assertions failed on HEAD                                        |
| 1. Overlapping pages on a miss and a refresh | Three pages covering positions 0 to 49, 10 to 59 and 20 to 69, then an empty self-loop. Retried cold and after aging a full list seven hours.                       | Broke. Both paths cached 70 of 152.                                       |
| 2. Five pages without progress at the end    | After one useful page, sent four duplicates then either a duplicate with no token or an empty page repeating its token. Read twice.                                 | Broke. Both paths cached 50.                                              |
| 3. Earlier token and concurrent reads        | Ran two direct fetches together, one cycling from token 2 to 1 early and one completing with an empty loop                                                          | Held. Only the early cycle failed.                                        |
| 4. Video batch fails during a cycle          | Rejected outstanding video calls on the next event loop turn while the early cycle failed                                                                           | Held. Batches settled before rejection and the playlist failure survived. |
| 5. Counter reset                             | Placed two stretches of four pages with no new uploads on either side of a useful page                                                                              | Held. 152 uploads in 12 pages.                                            |
| 6. Complete empty loop                       | Ran the 152-upload miss and seven-hour refresh through the branch's HTTP stand-in and Postgres                                                                      | Held. Ordered list, 10 units each and a fresh cache hit.                  |
| 7. Early nonempty repeat                     | Checked the gateway refusal, log, quota and cache via the API suite                                                                                                 | Held. Two pages, four units, one log, no cache entry.                     |
| 8. Fifth page with a fresh token             | Repeated 50 uploads under successive tokens                                                                                                                         | Held. Failed on page six including the initial useful page.               |
| 9. Totals and cost                           | Ran the normal 152, 4,000 and 20,000 cases plus missing, low and falling totals and the two-row boundary                                                            | Held. Normal costs were 9, 161 and 801 units. No size ceiling.            |
| 10. Duplicate video in distinct rows         | Ran the branch's 60-row test with five duplicate videos                                                                                                             | Held. 55 videos in order, first title kept.                               |
| 11. Shared refresh and failure               | Ran concurrent stale reads, dropped playlist request and failing database scope in the kept-list suite                                                              | Held. One refresh for concurrent reads, kept list retained on failure.    |

**Overall:** Two cases let a partial list reach the cache. The overlap case also replaced a known complete list during background refresh. These results measure the gateway against scripted responses. They do not establish how often Google returns those pages on an uploads playlist.

## Confirmed Issues

### 1. Replayed playlist items on a partly new page can make 70 of 152 uploads look complete — MEDIUM

- **Location:** `packages/youtube-gateway/src/reads/uploads.ts:126-142`
- **Attribution:** Introduced. The merge base at `uploads.ts:172` followed the repeated token until the direct probe's safety stop on request 13. HEAD returned success after four pages. `git log -S'rows += somethingNew'` identifies `1430ccbb` (stillstats#858 End the uploads read when Google repeats a page token).
- **Real-world trigger:** A creator opens the video list while playlist pages overlap and the next empty page points back to itself. A read can also encounter this during refresh. MEDIUM, capped for uncertain frequency. A live uploads read showing repeated item positions on partly new pages, an empty loop and a short cached result would warrant HIGH. Check counts and overlap on a signed-in channel without recording creator data in the repository.

**Evidence**

```ts
const somethingNew = seen.size > seenBefore
rows += somethingNew ? (items?.length ?? 0) : 0
```

**Failure mode**

The same playlist items appear again with the same IDs and positions. Each later nonempty page introduces ten videos but adds 50 rows to the count. The walk counts 150 against 152 and accepts the empty loop within the two-row allowance. The returned map holds only 70. The next read hits that cache after just four playlist calls in total. On refresh, the first read served 152 and the next served 70 from cache.

**Recommended fix**

Count distinct playlist rows separately from progress by video. Use the [playlist item's position](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems) already requested in the snippet, including position zero. Credit a position once across pages. For a video with missing positions, fall back to the number of occurrences on its first page, so a second occurrence on that page still counts and a later replay cannot add credit. Do not add the fallback count to the known positions of the same video. Never credit a row without a usable video ID. Keep the existing exclusion for pages with no new uploads. Compare this count with the largest [reported result count](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/list) only at an empty repeated token.

**Remediation brief**

- **Design intent:** An upload may have multiple playlist entries. Only the first supplies its displayed metadata. Distinct positions for a single video can contribute to completeness, while the same position replayed cannot. If coverage cannot be established, the repeat must fail inside the charged call. Keep a previously cached list on failure.
- **Full surface:** Update `packages/youtube-gateway/src/reads/uploads.ts:108-142` and cover both overlapping rows and genuine repeats in `packages/youtube-gateway/src/reads/uploads.test.ts:69-74,136-147,165-173`. Exercise both cache paths in `apps/api/src/kept-uploads.test.ts:276-301,335-390`. Give fixtures explicit positions for the distinction and retain a missing-position case. The shared caller map below applies.
- **Must preserve:** Keep first-item order, the two-row tolerance, the empty-zero exception, the largest reported total and the no-total refusal on a repeat. Normal reads with low or missing totals must still finish. Keep the request parts pinned by `apps/api/src/video-detail.test.ts:437` and the cross-page deduplication in `apps/api/src/video-list.test.ts:668-685`. If neither position nor usable video information establishes completion, keep the refusal and retry on the next read.
- **Do not touch:** Quota accounting, cache lifetime, batch scheduling or the result map. Checks 4, 6, 7 and 10 held.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-858/repro/vitest.config.ts --root . -t overlap` runs both failing cases. Expect two refusals on a cold read and retry, and 152 retained through refresh with a second refresh attempt.

### 2. A fifth page without a new upload bypasses the failure rule when pagination ends — MEDIUM

- **Location:** `packages/youtube-gateway/src/reads/uploads.ts:133-147`
- **Attribution:** Introduced for the empty repeated token. The no-token success pre-existed and remains uncovered by the new rule. The merge base at `uploads.ts:172-173` stopped without a token and kept looping with one. The direct probe on that version returned 50 for the former and hit the request guard for the latter. `git log -S'if (!nextPageToken) return undefined'` identifies `1430ccbb` (stillstats#858 End the uploads read when Google repeats a page token).
- **Real-world trigger:** A creator loads a channel whose uploads pages stop adding videos for five pages. The fifth drops the token or repeats it on an empty page. MEDIUM, capped because the provider sequence is unconfirmed. Upgrade to HIGH if a live uploads read shows five such pages followed by a short list served from cache. Check the consecutive no-progress count, final token state and returned count on a signed-in channel.

**Evidence**

```ts
if (!nextPageToken) return undefined
if (asked.has(nextPageToken)) {
  const whole =
    total !== undefined && rows >= total - rowsMissingAtMost && (rows > 0 || total === 0)
  if (!items?.length && whole) return undefined
```

**Failure mode**

Both success exits precede the five-page check. With a reported total of 152, the terminal duplicate left only the first 50 uploads in cache. With a total of 50, an empty self-loop on the fifth page without progress also succeeded despite the explicit five-page rule. In each case the retry hit cache and made no further playlist request.

**Recommended fix**

Move the existing five-page check immediately after updating the consecutive count, before either success exit. The fifth page without progress must fail even if it has no successor or would qualify for the empty-loop exception. A page adding an upload still resets the count first.

**Remediation brief**

- **Design intent:** The progress limit applies independently of the token and the estimated total. It protects callers from accepting a partial result without imposing a limit on channel size or duration.
- **Full surface:** Reorder the check in `packages/youtube-gateway/src/reads/uploads.ts:133-147`. Extend `packages/youtube-gateway/src/reads/uploads.test.ts:175-199` for both terminal shapes. Allow a missing next token in `apps/api/src/kept-uploads.test.ts:279,299` to pin the cache outcome alongside the existing refusal test at line 368. The shared caller map below applies.
- **Must preserve:** Four pages may lead to further progress. An ordinary final page and a complete empty loop below the threshold still succeed. Retain the existing error type, charge for the last page, drain pending batches even if they reject and leave failed refreshes retryable. At the threshold, the no-progress failure takes precedence over any repeat diagnosis.
- **Do not touch:** The completion tolerance, total tracking, quota ledger or refresh scheduling. Checks 5 through 9 and 11 held.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-858/repro/vitest.config.ts --root . -t fifth` runs both failures. Expect two refusals and 12 playlist calls per case.

**Shared caller map for both findings**

The sole playlist request in `packages/youtube-gateway/src/reads/uploads.ts:216-249` calls the walk inside the charged call. `packages/youtube-gateway/src/catalogue.ts:117` supplies that definition to `packages/youtube-gateway/src/youtube-gateway.ts:831-855,1479-1555`. Its error handling at lines 673-703 keeps the charge and returns `google_failed`. The scoped path starts refresh at lines 1727-1728. Success can replace the kept row. A refusal leaves it available for retry.

Keep the behavior centralized there. The consumers are `apps/api/src/video-list.ts:535`, `apps/api/src/channel-summary.ts:412`, `apps/api/src/video-detail.ts:192`, `apps/api/src/retention-curves.ts:44`, `apps/api/src/sponsor-report.ts:125`, `apps/api/src/upgrade-preview.ts:109` and the transaction read in `apps/worker/src/retention-curves.ts:167`. None needs its own pagination check.

## Reviewed and Dismissed

- held: Concurrent reads using the same tokens stayed independent. The early cycle failed on page three while the full list succeeded in 10 units.
- held: A late video rejection settled before the playlist error escaped. It did not replace the original error.
- held: Two separate runs of four pages without progress still allowed all 152 uploads through.
- held: The ordinary complete empty loop cost 10 units on both the miss and refresh, and the fresh read hit cache.
- held: A nonempty early repeat logged once, charged four units, returned `google_failed` and wrote no uploads row.
- held: With a fresh token the fifth consecutive duplicate page failed immediately.
- held: Normal costs and the low, absent, falling and boundary total cases matched the branch tests.
- held: Distinct entries for one video on its first page preserved its first title and order.
- held: Concurrent stale reads shared one refresh. The kept value survived upstream and database failures.

## Verdict

Two MEDIUM merge blockers. Zero CRITICAL, HIGH or LOW findings. Both require the preserved repro to pass before merge.

## Remediation — 2026-12-28

| Finding    | Commit                                                                                                                                | Proof                                                                                                                                                                                                                                            | Comments added                                                                          | Verify verdict      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `a7251421` rows answered again beside new ones no longer make a short list look whole                                                 | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-858/repro/vitest.config.ts --root . -t overlap` (2 cases), and 8 new cases in `packages/youtube-gateway/src/reads/uploads.test.ts` and `apps/api/src/kept-uploads.test.ts`      | 0 in the code, whose doc comment was reworded. 5 in the tests, for fixtures and totals. | proved by execution |
| 2 (MEDIUM) | `f2d5824f` the fifth page with no new upload fails the read even when it would end the list                                           | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-858/repro/vitest.config.ts --root . -t fifth` (2 cases), and 6 new cases in the same two test files. 2 more, green before and after, hold a fourth such page to a normal end. | 0 in the code, whose doc comment was reworded. 1 in the tests, for a fixture.           | proved by execution |

After both commits: the full suite in three shards (364 files, 8,377 passed, 2 expected failures), `pnpm typecheck` and `pnpm check:private` with its range check passed.

No regressions are deferred, and neither fix was reworked.

## Approach decisions

- **Rows at a repeated token:** a row counts by its `snippet.position`, once across pages. A video with a missing position counts its rows on the first page that has it. The larger of a video's two counts stands, so they never add up. This is the count finding 1 recommends, kept inside the walk, with no pagination check in any caller.
- **Five pages with no new upload:** the check runs as soon as the page is counted, before the token or the total is read, so it takes precedence over both ways a list ends and over the repeated-token error.
