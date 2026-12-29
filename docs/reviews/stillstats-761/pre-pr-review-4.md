# Pre-PR review of stillstats#761, signed-in playlist rows

**Branch:** `stillstats-761-signed-in-playlist` vs `origin/main`, merge base `afb1cc357588513daf8fa9f476debaf354737f6b` (Merge pull request #911 from nick-vogel/stillstats-760-staging-flags)

**Reviewed at:** HEAD `217168f93450fdede4eb74329882a44ba9263668` (stillstats#761 show the engaged views pill on my videos on a playlist page in YouTube's signed-in layout, behind the flag). Seven files, +301 / -24, zero uncommitted changes and zero untracked files at intake. Includes `9f5bf8d43139bef0e360cd5b8eb3419a9e60299f` (stillstats#760 pre-PR review 5, the review of #904 that finished after its merge).

**Reviewed against:** [#761 and its reopening comment](https://github.com/nick-vogel/stillstats/issues/761#issuecomment-8197033584), CONTEXT.md, ADRs 0008 and 0016, repository rules, reviews 1 through 3 and the #760 review carried here. Fresh review.

**Date:** 2026-12-29

**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check                        | Method                                                                                                                                                                               | Result                                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extension                    | `pnpm test apps/extension` on Node 24.22.1                                                                                                                                           | 1,226 tests passed in 38 files.                                                                                                                                 |
| Types and lint               | `pnpm --filter @creator-analytics/extension typecheck`, `pnpm lint`, Biome on the four changed TypeScript files                                                                      | Passed. Whole-tree lint reported 135 warnings and three informational diagnostics. The four files were clean.                                                   |
| Public repository            | `pnpm check:private --range origin/main..HEAD`, `pnpm check:private`, inspection of the new save's text, links, images and attribute names                                           | Passed. Five numbered sample videos, one sample handle, no script, form, iframe, object or embed. See finding 3 for the replacement table.                      |
| Test audit                   | In a temporary copy of the extension, replaced just the two production feed modules with their merge-base versions via `git show`. Ran the branch's feed suite with the new fixture. | 20 of 169 failed on assertions, all in the new layout. The remaining 149 passed. No full base checkout was made under the review rules.                         |
| Both layouts in one document | Switched between the two saved playlist containers in both directions with the inactive page hidden. Swapped two owned row links with different figures.                             | Only visible tiles had pills. The two figures changed from 12K and 334K to 334K and 12K.                                                                        |
| Navigation and refresh       | Ran the two cases in `repro/playlist-detour.test.ts`, then repeated on base modules with the old lockup save. Repeated with a page mutation on return.                               | Both layouts reproduced finding 1. Both controls passed when the watcher saw the return.                                                                        |
| Figure identity              | `sh docs/reviews/stillstats-761/repro/reused-figures.sh`                                                                                                                             | Both reuse cases passed with the wrong lookup. The probe exited 1 as intended.                                                                                  |
| Previous proofs              | Ran `adversarial-return-missing.test.ts` and `return.test.ts` with `repro/review.config.ts`.                                                                                         | The first passed twice. The second failed twice on the intermediate subscriptions page on both versions. Both cases passed with an off-route intermediate page. |
| Whitespace                   | `git diff --check origin/main...HEAD` equivalent against the merge base                                                                                                              | Trailing spaces on ten blank lines in the save and four Markdown line breaks in the earlier review. TypeScript clean.                                           |
| Limits                       | No infrastructure or live signed-in browser session started                                                                                                                          | No full monorepo integration run. The saves do not verify clipping, wrapping, browser navigation timing or which layout YouTube serves live.                    |

**Overall:** Ready to open a PR with three low follow-ups. Both playlist layouts put the pill after the view count for matching uploads and respect the existing release flag. A previously reported quick-return problem now reaches signed-in rows. The branch changes no release settings.

## Approach decisions

- Keep both tile kinds on the playlist route. Match uploads locally, using links and the page structure without reading a figure from the page.
- Keep the visit number and URL checks from reviews 1 and 2. Follow #760 review 5's recommendation to schedule a pass on page visibility changes. Keep the watcher responsible for judging a missing surface.
- Use the distinct figures from the home feed repointing test as the precedent for row reuse.

## Confirmed Issues

### 1. A quick return can leave pills from a previous playlist visit during refresh — LOW

- **Location:** `apps/extension/src/surfaces/page-watcher.ts:627-638` and `apps/extension/src/surfaces/feed.ts:244-263,278-284`.
- **Attribution:** Pre-existing, exposed. The base already has the observer filter at line 637 and the visit checks at feed lines 230, 246 and 265-267. The same two failures occurred on the old playlist layout. `git log -S'playlistRows'` identifies the HEAD change that brings rows into this path.
- **Real-world trigger:** After subscriptions settles, a creator opens a cached playlist and returns before either move is reported. Only visibility changes on return. A later visit to that playlist coincides with an expired flag answer. The timing was simulated. Its frequency in a browser is unknown.

**Evidence**

```ts
attributeFilter: ['href', 'aria-selected'],
```

```ts
if (drawnAhead?.url !== url) drawnAhead = undefined
```

**Failure mode.** No pass sees the return. The next visit inherits the earlier URL and navigation number. With a 750 ms detour, two pills remained during refresh until the off answer arrived. With the list absent, the watcher sent one missing event before that answer. A child mutation on return cleared both failures.

**Recommended fix.** Have the watcher schedule its existing throttled pass when a cached page root changes visibility. Filter visibility changes to the relevant page roots so unrelated hidden controls do not start passes.

**Remediation brief**

- **Design intent:** A pass can draw before a location report. That drawing belongs to the upcoming visit only while the creator stays there. A fresh visit waits for the release answer.
- **Full surface:** `apps/extension/src/surfaces/page-watcher.ts:544-560,627-650` for scheduling, observation and teardown. Exercise the feed's visit handling at `apps/extension/src/surfaces/feed.ts:244-284` through `apps/extension/src/surfaces/feed.test.ts:1082-1134` and the saved-page repro. Cover observer filtering in `apps/extension/src/surfaces/page-watcher.test.ts`.
- **Must preserve:** Child changes, link changes, selected state, opt-in text observation, stop, coalescing, valid early placements and the original reported page's record. A return with no observed change still depends on a location report. Keep the existing timer and release failure behavior.
- **Do not touch:** The upload matcher, playlist selectors or cache lifetime. See the layout and ownership checks below.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-761/repro/review.config.ts docs/reviews/stillstats-761/repro/playlist-detour.test.ts`. Both cases must pass, with two pills on the initial detour, none on the later visit during refresh and no missing event.

### 2. Row reuse tests cannot distinguish one owned video's figure from another — LOW

- **Location:** `apps/extension/src/surfaces/feed.test.ts:1227-1248`.
- **Attribution:** Introduced. `git log -S'rows YouTube reuses for a new order'` finds the HEAD change. The base already supplied the common default at `apps/extension/src/surfaces/testing.ts:322`.
- **Real-world trigger:** Reordering a playlist can replace one owned video with another in the same row. This is a gap in the test. The production code displayed the correct distinct figures in the separate check.

**Evidence**

```ts
await showPage({ uploads: mine(ids), morePagePills: true })
```

```ts
expect(pilled().map(tileId)).toEqual(['ownplayl005', 'ownplayl003', 'ownplayl001'])
for (const row of pilled()) expect(pillBeside(row)).toEqual(thePill)
```

**Failure mode.** The first assertion reads the links the test just changed on rows with pills. Every upload gets the same 334,212 figure. Returning the first upload's figure on all matching playlist rows still passed both variants, and all 25 signed-in playlist cases. The tests do catch a missing or extra pill.

**Recommended fix.** Give the three uploads distinct figures and check each rendered figure against the expected order, including the last row that changes directly from one owned video to another.

**Remediation brief**

- **Design intent:** The row can survive a change of video. The figure and accessible name must follow the current upload even if the info line survives too.
- **Full surface:** Change both variants together at `apps/extension/src/surfaces/feed.test.ts:1227-1248`. Use the existing answer option at lines 226-241 as in lines 1409-1423, and read the real pill through `pillBeside` at lines 160-176.
- **Must preserve:** The kept and redrawn variants, host count, ownership, position, icon, role, title, accessible name and no video IDs sent. Keep the shared default for other tests.
- **Do not touch:** Production lookup at `apps/extension/src/surfaces/feed.ts:319` or the shared renderer. The distinct-figure control passed.
- **Proof:** `sh docs/reviews/stillstats-761/repro/reused-figures.sh`. The script runs the two cases unchanged and with a deliberately wrong lookup in a temporary copy. It should exit zero only when the original passes and both altered cases fail on assertions.

### 3. Comment hygiene — LOW (aggregated)

Pre-existing, exposed. The base table at lines 36-37 already omitted these sample formats. The new save repeats them. The HEAD change found by `git log -S'ownplayl001'` adds the video prefix to the table.

- `apps/extension/test/fixtures/youtube/README.md:39` lists `@samplechannel01`. Include `@sample_channel_1`, the handle in all five rows.
- `apps/extension/test/fixtures/youtube/README.md:40` lists `PLsamplePlaylist…`. Include the numbered `PLsample00000000000000000000000001` form used in the page URL and watch links.

## Needs Further Investigation

Check the live signed-in playlist in Chrome and Firefox before enabling production. Confirm the count, pill, dot and date fit together. No evidence here establishes what makes YouTube choose a layout.

## Reviewed and Dismissed

- A retained hidden playlist did not capture the visible page's pills in either direction. The signed-in save has a `ytd-section-list-renderer` ancestor, distinct from the signed-out `yt-section-list-renderer`.
- Upload membership decides ownership. A channel handle alone never admits a row, and the tests check outbound video IDs. The inserted host leaves the three spans intact.
- The old `return.test.ts:60-64` assumes subscriptions is outside the feed and supplies no subscriptions grid. The missing event occurs before the return on base and HEAD. Using `/feed/you` for that intermediate move cleared both cases. Keep the current subscriptions route.
- The earlier review document records a different branch and its post-merge check. Its home Shorts finding does not apply to a fully gated playlist.

## Minor / nits

The blank lines flagged in `playlist-signed-in.html` are inside tooltip whitespace. The review document's flagged line endings are Markdown breaks.

## Test quality

The 25 new cases comprise 19 shared cases and six specific to the row layout. Five pass against the old modules. The missing-container control removes the list, three controls never get an on answer, and the early detour ends with no pills even on an unsupported layout. The positive cases fail on the old modules. Keep the paired controls. No removal-only tests or self-computed expectations found. Finding 2 covers the partial check of figure identity.

## Before opening the PR

The extension suite, extension typecheck, lint and privacy checks passed. The two preserved probes reproduce low follow-ups outside the regular suite. Keep the earlier review identified separately from the playlist implementation. No release change is requested.

## Verdict

Ready to open a PR with follow-ups. Zero critical, high or medium findings. Three low findings. No PR blocker identified. The live layout check remains a release step.
