# Pre-PR review: stillstats#794 Trim the saved YouTube pages and use sample values throughout

**Branch:** `stillstats-794-sample-pages` vs `origin/main` (merge-base `21bd815b`)
**Reviewed at:** HEAD `eb823694`, 88 files, +1,845 / −9,748
**Reviewed against:** stillstats#794, `AGENTS.md`, the repository's rules and the two fixture READMEs
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon, high) + verify pass

This is a shortened copy. It names files and lines and quotes no value, by `.claude/rules/public-repository.md`.

## What was verified and how

| Check                                                                                                                        | Result                                  |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `pnpm check:private` on the tree and the range, `pnpm lint`, `pnpm typecheck`, `pnpm build`                                  | Pass                                    |
| The extension, web, worker and changed package suites, the four changed API test files, and `pnpm test:tooling`              | Pass (6,704 tests)                      |
| Each of the eight selector modules on the pages before and after the trim, and the screenshot swap on the three Studio pages | The same elements each time (12 of 12)  |
| Sample video IDs across the 13 pages                                                                                         | Each stands for one video on every page |
| The API, site and database suites with no changed file, the evals and the browser walk                                       | Not run                                 |

## Confirmed Issues

### 1. One test keeps a title that is not a sample, beside an ID that is — MEDIUM

- **Location:** `apps/extension/src/product-api.test.ts:352`
- **Fix:** use the title the other extension tests give that sample ID.

### 2. A kept review script holds a video ID that is not a sample — MEDIUM

- **Location:** `docs/reviews/stillstats-429/repro/04-multi-block-and-multistar-directives.mjs:40`
- **Fix:** use the sample ID that the review doc beside it already uses.

### 3. The YouTube fixture README names a company in a page's description link — MEDIUM

- **Location:** `apps/extension/test/fixtures/youtube/README.md:22`
- **Fix:** write it as the Studio fixture README does, with no name.

### 4. One page keeps its collapsed side menu — LOW

- **Location:** `apps/extension/test/fixtures/youtube/channel-videos.html:12-69`
- **Fix:** empty the menu's item list, as on the other seven pages. No parser reads it.

### 5. An older review doc and its script use a different sample name from the web tests — LOW

- **Location:** `docs/reviews/creator-analytics-268/pre-pr-review-9.md:52,63,85,95` and `repro/repick-current-channel.sh:28` in that folder
- **Fix:** use the sample name that `apps/web/src/fake-api.ts` uses.

### 6. A title and two IDs outside the sample format are left in files this branch edited — MEDIUM

- **Location:** `docs/reviews/creator-analytics-942/pre-pr-review-2.md:476` and `apps/web/src/youtube-player.test.ts`
- **Note:** the reviewer rated the title LOW and left the two IDs as a question. Both were raised to MEDIUM before the fix, since the ticket asks for samples everywhere.
- **Fix:** the neutral wording that review 1 in that folder uses, and two sample IDs.

## Needs Further Investigation

None left. The one question is part of finding 6.

## Reviewed and Dismissed

- The selectors find the same elements on the trimmed pages.
- One sample ID stands for one video across the pages, and the `content-id-*` classes match their links.
- The text, labels, links and rankings left in the pages are samples and agree with each other.
- The remaining lines in `search.html` are inside its results, so they stay.
- The names in the URL tests are test input.
- The performance baseline's numbers are timings of Stillstats itself.
- The two folders' sample subscriber counts differ, and nothing compares them.

## Test quality

No test was added or removed. Each test edit swaps a sample value, and no assertion is weaker.

## Verdict

Not ready. Four MEDIUM findings to fix, and two LOW.

## Approach decisions

- A value outside the sample format takes the sample the nearest file already uses for the same thing: `ownvideo002` goes with `Sample video 2`, and `ownvideo001` is the watch page's video.
- `youtube-player.test.ts` numbers its videos on from the `samplevid01` it already had.
- Prose that names a value describes it instead, as `apps/extension/test/fixtures/studio/README.md` does.

## Remediation — 2026-12-27

Each proof is a search of every tracked file for the replaced text: it matched before the fix and finds nothing after. The searched text is not quoted here. These are removals, so no test was added.

| Finding    | Commit                                                           | Proof                                                                                        | Comments added | Verify verdict      |
| ---------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| 1 (MEDIUM) | `607bf0f8` a test title was not a sample                         | Search, and `pnpm exec vitest run apps/extension/src/product-api.test.ts`                    | 0              | proved by execution |
| 2 (MEDIUM) | `d13206e0` a kept review script held an ID that was not a sample | Search. The script reports the same four open cases before and after                         | 0              | proved by execution |
| 3 (MEDIUM) | `76e76271` the YouTube fixture README named a company            | Search                                                                                       | 0              | proved by execution |
| 6 (MEDIUM) | `30a962ec` a title and two IDs were outside the sample format    | Search for each of the three, and `pnpm exec vitest run apps/web/src/youtube-player.test.ts` | 0              | proved by execution |
| 4 (LOW)    | not worked                                                       |                                                                                              |                | deferred            |
| 5 (LOW)    | not worked                                                       |                                                                                              |                | deferred            |

After the fixes, `pnpm lint`, `pnpm typecheck`, `pnpm check:private` on the tree and the range, the extension suite (1,204 tests), the web suite (4,600) and `pnpm test:tooling` (300) pass. The API, database and site suites were not run in this round, which changed no file of theirs.

### Known regressions, deferred

None.

### Rework briefs

None.
