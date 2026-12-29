# Pre-PR review: stillstats#872 Leave revenue out of named video lists (adversarial)

**Branch:** `stillstats-872-named-videos-no-revenue` vs `origin/main` (merge-base `eca1fc7f2883d9abad421acdd6db9d8f3aa328ad`, Merge pull request #867 from nick-vogel/release-2026.12.28)
**Reviewed at:** HEAD `bd258686685f0bec97bfb59750a6873e808e473c` (stillstats#872 pre-PR review 1), clean tree at start, 10 files total, +498 / -16
**Reviewed against:** [stillstats#872](https://github.com/nick-vogel/stillstats/issues/872), AGENTS.md, testing, youtube-test-limits, tests-can-go-red and the video list contract
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The change covers `README.md` (+1 / -1), `apps/api/src/video-list.ts` (+21 / -11), `apps/api/src/video-revenue.test.ts` (+85), `apps/api/test/answer-types.ts` (+5), `packages/api-types/src/index.ts` (+1) and `packages/api-types/src/videos.ts` (+16 / -4). The totals include the earlier review record and its three repro files (+369). They are outside the product checks.

## What was verified and how

| Check               | Method                                                                                                                                                             | Result                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Checkout            | Checked origin, instructions, issue, merge base, callers and status                                                                                                | Stillstats, #872, clean at the recorded head                                                                            |
| Project suite       | `pnpm test` on the shell's Node v26.3.0, outside the requested engine range                                                                                        | Passed, 363 files, 8,345 passed and 2 expected failures                                                                 |
| Revenue suite       | `pnpm exec vitest run --no-cache apps/api/src/video-revenue.test.ts` on the project's Node v24.22.1                                                                | All 46 passed                                                                                                           |
| Static checks       | `pnpm typecheck` and `pnpm lint` on Node v24.22.1                                                                                                                  | Passed, lint reported 134 warnings and 3 informational diagnostics                                                      |
| Concurrent failures | Overlapped two named reads with a full list and an RPM sort while only revenue failed, lifetime and first seven days                                               | Held. Both named reads returned 10 engaged views and 20 views. The other two returned 502                               |
| Batch boundary      | Asked for 50 of 501 uploads, then the full list outside the Partner Program, then the same names                                                                   | Held. The second batch supplied the leading video. Revenue calls across the three requests were 0, 1 and 0              |
| Consent             | Tried all five revenue keys both ways without consent, then default named and full reads                                                                           | Held. All ten sorts returned 403 before Analytics. Only the full list reported missing consent                          |
| Empty daily report  | Withheld revenue rows in the first 28 days and repeated the named read around an ad revenue sort                                                                   | Held. Only the sort asked for daily revenue and the totals probe. It reported no rows                                   |
| Required dependency | Failed content types alone on first day and lifetime                                                                                                               | Held. Both named reads returned 502 and neither asked for revenue                                                       |
| Warm cache          | Sorted the same three videos on every revenue key in both directions between two ordinary named reads                                                              | Held. All ten orders matched the amounts. One revenue query served the sorts and the last cached answer omitted revenue |
| Input limits        | Used one custom day, duplicate and unknown names, no matches, an empty value, Unicode and 51 entries                                                               | Held. Correct subsets for valid requests, 400 for invalid ones, no revenue traffic                                      |
| Clients             | Ran the product API readers from tags `extension-0.2.0` and `extension-0.3.0` against signed-in route responses and passed those answers to the web list functions | Held. Both windows gave the figures, no refusal, currency or no-revenue note                                            |
| No IDs              | Compared six cold and warm answers and sorted Analytics query strings with the base list implementation for last 28 days, lifetime and first seven days            | Held. Identical JSON and Analytics requests                                                                             |
| Answer contract     | Compiled the exported skipped state and three invalid list examples with the project's strict settings                                                             | Held. Missing revenue, a refusal alongside the marker and a false marker were rejected                                  |
| Sort mutation       | Loaded a scratch copy with the revenue-sort exception removed                                                                                                      | Held. The three sort cases failed on the skipped marker. The three outage cases passed                                  |
| Base comparison     | Loaded the merge-base list implementation under all six new runtime cases                                                                                          | Broke tests-can-go-red. Three sort cases already passed. The three outage cases failed on 502                           |

**Overall:** The named reads survived a revenue outage and returned the right figures. The one finding concerns how the tests distinguish the new behavior from the old one. The API checks used the real route, Postgres and fake Google. Only a signed-in read on the deployed product can establish live Google behavior and timing.

## Confirmed Issues

### 1. The three new sorting cases pass before the change — LOW

- **Location:** `apps/api/src/video-revenue.test.ts:787-814`
- **Attribution:** Introduced. `git show eca1fc7f:apps/api/src/video-revenue.test.ts` has the general source sorts at line 363 and no named sorting table. `git log --oneline --reverse -S'a list asked for named videos and sorted by' eca1fc7f..HEAD` identifies `58b83b1c` (stillstats#872 Leave revenue out of a list asked for named videos). It adds the cases with the feature.
- **Real-world trigger:** A maintainer running these cases alone gets a pass with the old implementation that always reads revenue. LOW cap because this affects test coverage only. No creator-facing failure was observed.

**Evidence**

```ts
const listed = await listVideos(browser, channelId, {
  window,
  sort,
  ids: 'video-1,video-2,video-3',
})
```

**Failure mode**

Each case asks only for the sort that already read revenue. With the base list loaded, lifetime by estimated revenue, last 28 days by other sources and first seven days by RPM all passed unchanged. This violates tests-can-go-red. The mutation check shows that deleting the cases would lose real protection against skipping revenue on those sorts.

**Recommended fix**

Keep the sorted request first. After its order assertion, request the same window and IDs with the default sort. Assert that it returns the same three videos with `revenue: { notRead: true }` and no amounts on the rows. That also tests a previously populated revenue cache.

**Remediation brief**

- **Design intent:** The request's sort decides whether a named list reads revenue, even when the cache already holds the amounts. The full list continues to read them. A skipped read makes no claim about consent or earnings.
- **Full surface:** Change only the parameterized test at `apps/api/src/video-revenue.test.ts:787-814`. Reuse its IDs at lines 804-808 for the second request. The table covers both branches of `apps/api/src/video-list.ts:539-647`. The HTTP route at `apps/api/src/routes/videos.ts:153` is the only production caller.
- **Must preserve:** The four-upload fixture with the highest earner excluded, each order and exact amount, currency and reporting assertions at lines 796-812, and the separate cold failure and full-list checks at lines 751-785. Keep the sort first so the second request encounters a warm cache.
- **Do not touch:** The production revenue decision, consent check, gateway or cache keys. The warm-cache and consent checks below passed. No fallback is needed. A failed second request must fail the test.
- **Proof:** Run from the repository root with [base-list.config.ts](repro/base-list.config.ts). The first run currently gives three failures and three passes. After strengthening the sort cases, all six must fail on the base implementation and all six must pass in the second run on HEAD.

```sh
scratch=$(mktemp -d)
git show eca1fc7f:apps/api/src/video-list.ts > "$scratch/video-list.ts"
BASE_DIR="$scratch" pnpm exec vitest run --config docs/reviews/stillstats-872/repro/base-list.config.ts --root . -t 'a list asked for named videos' --reporter=verbose
pnpm exec vitest run apps/api/src/video-revenue.test.ts -t 'a list asked for named videos'
```

## Reviewed and Dismissed

- held: Concurrent requests isolated the revenue failure from both ordinary named reads.
- held: The 501st upload kept its figures and only the full list triggered the refusal probe.
- held: All ten named revenue sorts checked consent before Analytics.
- held: An empty daily report triggered the totals fallback only on the sorted request.
- held: A failed content-type read still refused the list.
- held: The warm-cache run preserved all ten sort orders and omitted amounts on the next ordinary read.
- held: Duplicates collapsed, unknown names dropped out and invalid ID lists were refused.
- held: Both released extension readers and the web list reader accepted the answers.
- held: Cold and warm lists without IDs matched the base answers and Analytics queries.
- held: The exported answer type required revenue and rejected a skipped read with a refusal or false marker.
- held: Removing the sort exception in scratch turned all three sorting cases red.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW. No merge blocker from this pass. Finding 1 is a follow-up.
