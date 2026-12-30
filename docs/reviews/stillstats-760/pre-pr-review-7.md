# Pre-PR review: stillstats#760 YouTube page pills and #866 Studio chart rollout (adversarial)

**Branch:** `stillstats-760-866-flags-on` vs `origin/main` (merge-base `ad607043241790074ea55e59d19c3dd0d4efc1b8`, Merge pull request #918 from nick-vogel/stillstats-917-hover-card)
**Reviewed at:** HEAD `7f3bed2c7d7d2ca72eba14a5e4c6ad6e609ed2af` (stillstats#760 pre-PR review 6), clean checkout, 3 files total, +72 / −3
**Reviewed against:** [stillstats#760](https://github.com/nick-vogel/stillstats/issues/760), [stillstats#866](https://github.com/nick-vogel/stillstats/issues/866) including the approved scale and date reads, ADRs 0008, 0016 and 0017, `docs/deploy.md`, `AGENTS.md` and `.claude/rules/`
**Date:** 2026-12-30
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                        | Method                                                                                                                                                                                        | Result                                                                                                                                                                                            |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                                        | Compared the merge base with HEAD and traced both flag names from the registry to the extension.                                                                                              | `apps/api/flags/production.json` +2 / −2, `apps/api/flags/staging.json` +1 / −1. Counted and skipped `docs/reviews/stillstats-760/pre-pr-review-6.md` +69 / −0.                                   |
| Setup                                        | `pnpm flags check` and `git diff --check ad607043..HEAD`                                                                                                                                      | Both passed.                                                                                                                                                                                      |
| Focused tests                                | `pnpm test apps/extension/src apps/extension/test packages/api-types/test/suite-flags.test.ts apps/api/src/flags.test.ts apps/api/src/flag-values.test.ts apps/api/src/flags-command.test.ts` | 1,381 passed in 44 files on Node 24.16.0, below the declared minimum. The full run and repro used Node 24.22.1.                                                                                   |
| Production values                            | `STILLSTATS_SUITE_FLAGS="$(cat apps/api/flags/production.json)" pnpm test`                                                                                                                    | 381 files passed, 8,744 tests passed and 2 expected failures. The separate repro below is outside the default suite.                                                                              |
| Return to a period after processing advances | Ran the saved 7 days, First 24 hours and 7 days sections in one navigation with a new day available on return.                                                                                | Broke. The total advanced and the chart did not. See 1.                                                                                                                                           |
| Return via another charted period            | Repeated the round trip through the saved 28 days section with the same clock and data changes.                                                                                               | Held. The refreshed week included Dec 26.                                                                                                                                                         |
| Wrong channel or stale tile                  | Ran the saved subscriptions, history, playlist, hashtag, search and home Shorts cases in `feed.test.ts`, including rows moved and tiles repointed while reads were pending.                   | Held. Only matching uploads retained pills.                                                                                                                                                       |
| Chart alignment and cutoff                   | Passed `everyDayOf` output through `lastDayOn`, `linePoints`, `pointAt` and `runningPoints` for 7, 28, 90 and 365 days, with the final two days unprocessed and a 2.1K scale.                 | Held. The four series had 5, 26, 88 and 363 points respectively. Each processed day matched, the final two had none, and cumulative totals agreed.                                                |
| Wrong environment or flag                    | Passed base and HEAD values through `flagsOfEnvironment`, `clientSettingsOf` and the extension's `readFlag` with a local response.                                                            | Held. Only production pills and both chart settings changed. The subscription flag stayed on.                                                                                                     |
| Simultaneous tabs and rollback               | Three concurrent callers per flag, before expiry, at one hour, and after returning to base settings.                                                                                          | Held. One settings read per flag per refresh. At expiry the new value reached all three callers in each environment.                                                                              |
| Failed settings refresh                      | Returned HTTP 503 at expiry after both flags were on, then recovered after 30 seconds. Ran malformed file and missing key cases in `flag-values.test.ts`.                                     | Held. Both features went off, recovered on retry, and invalid files failed validation.                                                                                                            |
| Read boundaries and off state                | Ran `page-boundary.test.ts`, `background-answer.test.ts`, `chart-line.test.ts` and the disabled feed cases.                                                                                   | Held. No chart labels or daily read with the flag off. Ordinary results kept their pills. Withheld access prevented the relevant reads.                                                           |
| Unavailable chart or failed daily request    | Ran unsupported period, uncertain scale, delayed response, retry, period change and redraw cases in `chart-line.test.ts`.                                                                     | Held. The figure remained independent, the line disappeared when required, and a new scale reused the current days.                                                                               |
| Live Studio rendering                        | Checked the saved-page tests, the approved label and colour, and the scope of the two value files.                                                                                            | Not run on a signed-in live page. The fixtures supply geometry and cannot verify live theme contrast, hover placement, the performance band, actual screen reader output or a real window resize. |

**Overall:** Both settings reach the extension correctly. Enabling the chart exposes an old daily series after a creator returns from a period without a line. Fix the lifetime of that series before merging the rollout.

## Confirmed Issues

### 1. Returning to 7 days can pair a refreshed total with a chart that ends a day early — MEDIUM

- **Location:** `apps/api/flags/production.json:3`, `apps/api/flags/staging.json:3`, `apps/extension/src/surfaces/chart-line.ts:68-84` and `apps/extension/src/surfaces/analytics.ts:239-251`.
- **Attribution:** Pre-existing, exposed. `git show ad607043:apps/extension/src/surfaces/chart-line.ts` has the same teardown and successful read reuse. `git log --oneline --reverse -S'if (read?.key === key && !stale)' ad607043..HEAD -- apps/extension/src/surfaces/chart-line.ts` is empty. Both base values were false. `6186832c` (stillstats#866 Turn release_studio_chart_line on in staging) and `c220c837` (stillstats#866 Turn release_studio_chart_line on in production) make this path reachable.
- **Real-world trigger:** A creator checks 7 days, switches to First 24 hours, leaves Studio open and returns to 7 days after another day has processed. Studio changes the section without changing the URL. The test advances ten hours, beyond the six-hour windows in `packages/youtube-gateway/src/reads/last-processed-day.ts:15` and `packages/youtube-gateway/src/reads/one-video.ts:55`. The effect is a missing point and inconsistent coverage between views.

**Evidence**

```ts
const key = JSON.stringify(query)
const stale = read?.answer?.state === 'failed' && Date.now() - read.at >= signedInReadKeptMs
if (read?.key === key && !stale) return read.answer
```

**Failure mode**

First 24 hours has no daily series. Removing the line leaves the previous successful answer in memory. When the creator returns, the channel, video, window and navigation again match the old key. The figure refreshes to 20 through Dec 26, but the line still shows the five days totalling 15 through Dec 25. In the 600 by 150 plot the path ends at `L400.00,50.00` instead of including Dec 26's five views at `L500.00,25.00`. This breaks #866's last processed day requirement.

**Recommended fix**

Give the chart a separate operation for leaving a period. Invalidate the daily read and derived points, even if no line has been drawn yet, and remove the visible line. Call it when the selected period has no chartable window, before awaiting the figure. Keep the existing visual teardown for ordinary redraws and pending reads.

**Remediation brief**

- **Design intent:** The total and the line read independently so a slow detail response never delays the total. A successful daily answer can serve redraws while the creator stays on that period. Returning after a period with no series must start a fresh read. A late answer from the abandoned period must stay detached.
- **Full surface:** In `apps/extension/src/surfaces/analytics.ts:114-125,196-205,239-251`, use the existing chart eligibility decision at the sole caller. In `apps/extension/src/surfaces/chart-line.ts:52-55,68-96,125-133`, separate discarding the read and computed line from removing the overlay. Keep the read identity check at line 94. Cover the round trip and a pending first read in `apps/extension/src/surfaces/chart-line.test.ts:328-371` using the saved section swap in `apps/extension/src/surfaces/analytics-hub.test.ts:76-77`.
- **Must preserve:** Keep the figure and link usable if the replacement request fails. Show no stale line, key or hover row on failure. Retain the timed retry in `chart-line.test.ts:430`, the single read on a scale redraw at line 365, the off-state read guard, the running total and hover cleanup. Clearing the cache on every internal teardown at `chart-line.ts:160-169,182` would discard pending reads or cause repeated requests.
- **Do not touch:** Keep the two flag names, their independent caches, the API day calculations and the public feed matching unchanged. The checks below passed for those paths.
- **Proof:** Run `pnpm exec vitest run --config docs/reviews/stillstats-760/repro/vitest.config.ts --root . docs/reviews/stillstats-760/repro/return-to-week.test.ts` from the repository root. The saved repro fails at the final path assertion after checking the refreshed date and total. It must pass with the chart enabled.

## Reviewed and Dismissed

- held: A 28 days detour replaced the old series. Returning to 7 days fetched the sixth point.
- held: Saved public pages restricted pills to matching uploads, including mixed playlists, scrolling and repointed tiles.
- held: Fresh daily data aligned on all four windows, with no zero tail. The running totals included each processed day once.
- held: Base and HEAD settings reached the intended extension readers independently in each environment.
- held: Simultaneous callers shared each refresh and picked up the base values on rollback after expiry.
- held: Expired settings failed closed on a 503, recovered after the retry interval, and malformed values failed validation.
- held: Disabled features and withheld access respected the page and host read boundaries.
- held: Unsupported periods, failed reads and scale changes in isolation kept the total usable and removed or redrew the line.
- not run: Live Studio appearance, interaction and assistive technology require a signed-in browser on a real video. The saved pages cannot establish those results.

## Verdict

0 CRITICAL, 0 HIGH, 1 MEDIUM, 0 LOW. Finding 1 blocks the merge. The page pills had no proven break.

## Remediation — 2026-12-30

| Finding    | Commit                                                                     | Proof                                                                                                                                                                                                                 | Comments added | Verify verdict                       |
| ---------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------ |
| 1 (MEDIUM) | `ad6d1ed8` back on 7 days, the chart line could end a day before the total | red→green: the brief's `return-to-week.test.ts` command, and three new tests in `apps/extension/src/surfaces/chart-line.test.ts` (a day processed meanwhile, an answer still out on leaving, a failed read on return) | 0              | proved by execution, no verify agent |

On Node 24.22.1, the full suite passed before the commit (381 files, 8,747 tests and 2 expected failures), with lint and the type check. After it, a comment in the test file was deleted and its helper renamed, and the extension's surface tests and the repro passed again at `ad6d1ed8`.

## Approach decisions

- The chart line has two ways down. `takeDown` removes what is drawn and keeps the days read, for a redraw or a pending read. `leavePeriod` also forgets the days and the line worked out from them, and `place` in `analytics.ts` calls it on each pass whose period has no line, before it waits on the figure. It uses the eligibility `hubMetricsIn` already works out (`charted`) and the read identity check `daysOf` already has.
