# Pre-PR review: stillstats#794 Trim the saved pages and use sample values (adversarial)

**Branch:** `stillstats-794-sample-pages` vs `origin/main` (merge-base `21bd815b126e6c5276568cdcf562598ade215129`, Merge pull request #792 from nick-vogel/stillstats-671-pick-insert-owner)  
**Reviewed at:** HEAD `cc9c3bc4cbfe63be4bf92b6cff098166c6f523c2` (stillstats#794 pre-PR review 2) + 0 files with uncommitted changes, 91 files total, +2046 / −9764  
**Reviewed against:** [stillstats#794](https://github.com/nick-vogel/stillstats/issues/794), [PR #809](https://github.com/nick-vogel/stillstats/pull/809), AGENTS.md, public-repository, testing, youtube-test-limits, tests-can-go-red, whole-surface-of-a-change, ADRs 0008 and 0016  
**Date:** 2026-12-27  
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                                  | Method                                                                                                                                                                                                                                      | Result                                                                                                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Checkout and attribution               | Checked origin, instructions, merge base, commit objects, status, file changes and callers.                                                                                                                                                 | Clean start. All three changes trace to `eb823694` (stillstats#794 trim the saved pages and use sample values throughout).                                                                       |
| Unmodified suite                       | Ran `pnpm test` on Node 24.16.0, below the declared minimum. Used Node 24.22.1 for the preserved probes and lint.                                                                                                                           | 353 files passed, 8,901 tests passed and 2 expected failures. Lint passed with warnings.                                                                                                         |
| CI                                     | Read the checks for the reviewed head.                                                                                                                                                                                                      | 25 passed, including types, tooling, evals, build and both sets of test shards. Two staging steps skipped.                                                                                       |
| 1. Video ID boundaries                 | Required a letter first in both URL modules in scratch copies, then ran the same 16 test files with each revision's data.                                                                                                                   | Broke. The base caught it in 104 tests across seven files. All 810 passed on the branch.                                                                                                         |
| 2. Country order                       | Replaced just the country comparator with descending views in a scratch copy. Ran the Audience API suite with its database setup.                                                                                                           | Broke. One failure on the base, all 33 passed on the branch.                                                                                                                                     |
| 3. Sidebar selection                   | Ran the saved test body at its current insertion point with each revision's script and fake channel.                                                                                                                                        | Broke. The base reached the address assertion and passed. The branch could not find the option.                                                                                                  |
| 4. Private material                    | Ran `pnpm check:private` on the tree, with `--range 21bd815b..HEAD`, and with `--stdin` on the PR title and body.                                                                                                                           | Held on all three inputs.                                                                                                                                                                        |
| 5. Repeated IDs                        | Compared video-link sequences by page, using first occurrences for the watch page whose closed panels lost duplicate links. Checked both directions across the two fixture folders.                                                         | Held. 248 distinct link IDs on each side, with no split or collision.                                                                                                                            |
| 6. Trimmed markup                      | Ran the extension selectors over base and head DOMs for all 13 saves. Compared container ancestry, tile order, link parseability and view anchors. Read all three Studio saves with the screenshot loader and inserted an empty stylesheet. | Held. The compared structures matched and all three Studio inputs loaded. This covers the saved DOM only.                                                                                        |
| 7. PR size and exclusions              | Compared the PR with the diff and its list of retained material.                                                                                                                                                                            | Held for the work itself. The change removes 7,903 net lines excluding this ticket's review records, 7,718 including them at the reviewed head. The PR's raw counts describe the initial commit. |
| 8. Stand-in limits and protected files | Checked the header changes, test declarations, migration and release paths, and the lint result.                                                                                                                                            | Held. Two API headers generalize figures while retaining their limits and human checks. No test declaration, migration or release image was removed.                                             |
| 9. Runtime failure or race             | Checked the non-test source diff for changed control flow, writes, async work and retries.                                                                                                                                                  | Cleared. The only executable changes there are web test data literals. The other edits are comments.                                                                                             |

**Overall:** The saved pages retain the selector structure tested here. Two sample substitutions remove cases that caught real classes of regression on the base. Restore those distinctions before merge. The sidebar mismatch affects an archived check only.

## Confirmed Issues

### 1. The saved pages let a parser reject every video ID starting with a digit - MEDIUM

- **Location:** `apps/extension/src/surfaces/youtube-url.test.ts:28-34,145-148` and the video links under `apps/extension/test/fixtures/{youtube,studio}`.
- **Attribution:** Introduced. `git show 21bd815b:apps/extension/src/surfaces/youtube-url.test.ts` contains a positive watch case starting with a digit. The base Content list and Shorts tab also contain such links. `git log --reverse -S'ownvideo001' 21bd815b..HEAD -- apps/extension/src/surfaces/youtube-url.test.ts` and the equivalent searches for `ownvideo008` and `ownshort002` in their saves point to `eb823694`.
- **Real-world trigger:** A creator opens a video, Short or Studio row with a digit first in its ID. The base saves contain these inputs. The regression is in test coverage. The shipped parser still accepts them.

**Evidence**  
The production patterns in `youtube-url.ts:7-8` and `studio-url.ts:10,18` allow digits in any position. Zero of the 248 distinct IDs extracted from the saved video links at HEAD start with a digit.

**Failure mode**  
Requiring a leading letter silently drops valid IDs. The base caught the mutation in Content list, feed, Shorts, channel page, watch page, YouTube surfaces and URL tests. The same mutation survives all seven on this branch.

**Recommended fix**  
Restore digit-leading, mixed-case samples in each input family. For example, replace `ownvideo031` with `7wnVideo031`, `ownshort002` with `8wnShort002` and `ownvideo008` with `9wnVideo008` consistently. Keep separate positive watch and Shorts URL examples. Document the leading-digit case alongside the punctuation cases.

**Remediation brief**

- **Design intent:** A sample preserves the ID alphabet and length a parser has to accept. Public pages match uploads locally. Studio reads a video's ID from a link or the URL.
- **Full surface:** Under `apps/extension/test/fixtures/`, the first replacement spans `youtube/channel-home.html:178`, `youtube/channel-streams.html:153` and `apps/extension/src/surfaces/youtube-url.test.ts:29,148`. The second spans `youtube/channel-shorts.html:140` and a positive case at `youtube-url.test.ts:33-34,189-191`. The third spans `youtube/channel-videos.html:208`, `studio/content-list.html:1827,1835,1862,1903` and `studio/dashboard.html:587`. Update every occurrence on each line, including classes and thumbnails. Record the swaps in `youtube/README.md:30,40` and `studio/README.md:15-17`.
- **Must preserve:** Keep 11 characters, unique IDs, repeated references, hyphens and underscores. Keep the 30-row assertion at `content-list.test.ts:570-584`, the Shorts ownership checks and the malformed-link cases. A change that only updates the URL table still leaves both saved-page checks exposed. Run the unmodified suite as well as the probe.
- **Do not touch:** Leave the selectors and URL parsers intact. The consumers in `apps/extension/src/surfaces/` are `channel-page.ts:17`, `feed.ts:145`, `shorts.ts:33,224-242`, `watch-page.ts:46-61`, `card.ts:12`, `content-list.ts:64` and `analytics.ts:62,90`. The markup comparison held in check 6.
- **Proof:** Run `sh docs/reviews/stillstats-794/repro/digit.sh`. It fails when the broken parsers pass. It requires failed tests in the URL, Shorts and Content list suites. The control `sh docs/reviews/stillstats-794/repro/digit.sh 21bd815b` passed.

### 2. The country test accepts sorting by total views alone - MEDIUM

- **Location:** `apps/api/src/audience.test.ts:27-34,96-120`.
- **Attribution:** Introduced. `git show 21bd815b:apps/api/src/audience.test.ts` places ZZ ahead of two countries with more total views. `git log --reverse -S'3150' 21bd815b..HEAD -- apps/api/src/audience.test.ts` identifies `eb823694` as the substitution.
- **Real-world trigger:** A creator's countries rank differently on engaged views and views. The test promises engaged views take priority. The endpoint currently orders them correctly.

**Evidence**

```ts
ZZ: { engagedViews: 900, views: 950 },
DE: { engagedViews: 640, views: 910 },
FR: { engagedViews: 640, views: 820 },
```

**Failure mode**  
The expected order US, IN, ZZ, DE, FR is now also the descending order of total views. Sorting only countries by total views passed all 33 API tests. The base failed the country order assertion.

**Recommended fix**  
Give DE 1,060 total views in the fixture and expected row, keeping its engaged views at 640. ZZ must still precede DE, and DE must still beat FR on the tie.

**Remediation brief**

- **Design intent:** The Audience route at `apps/api/src/routes/audience.ts:40` uses `audienceOf`. Its country rows at `apps/api/src/audience.ts:89-91` use the comparator at lines 117-119. The fixture must distinguish the primary key from the tiebreaker.
- **Full surface:** Change only the input at `apps/api/src/audience.test.ts:28` and its independently stated expected row at line 118. Keep the order at lines 114-120.
- **Must preserve:** Keep the DE/FR engaged tie, different total views, ZZ in the middle, the unsorted input and the query and format assertions. If the totals are changed again, the mutation must still fail in the country test.
- **Do not touch:** Leave the comparator, other dimensions and independent web samples alone. Check 9 found no production ordering change.
- **Proof:** Run `sh docs/reviews/stillstats-794/repro/country.sh`. It fails while the views-only sort passes. The control `sh docs/reviews/stillstats-794/repro/country.sh 21bd815b` passed.

### 3. The archived sidebar check looks for the wrong sample channel - LOW

- **Location:** `docs/reviews/creator-analytics-268/repro/repick-current-channel.sh:28` and `apps/web/src/fake-api.ts:90`.
- **Attribution:** Introduced label mismatch. The two base values matched under `git show 21bd815b`. Searches with `git log --reverse -S'Sample Creator'` on the script and `-S'Example Creator'` on the fake over `21bd815b..HEAD` both identify `eb823694`. The outdated test filename at lines 36-38 predates this branch.
- **Real-world trigger:** A maintainer replays the saved case in the current navigation suite. LOW because this only affects the archived check.

**Evidence**  
The script calls `pickInSidebar(shown.container, 'Sample Creator')`. The web fixture sets `title: 'Example Creator'`. Running the saved body produced `No picker option holding Sample Creator`.

**Failure mode**  
The option lookup throws before checking that selecting the current channel preserves page two. The same body and data from the base passed at the current insertion point.

**Recommended fix**  
Use the web fixture's title in the saved case and point the wrapper at the navigation suite that now holds the insertion point.

**Remediation brief**

- **Design intent:** The saved case exercises the current-channel guard at `apps/web/src/SidebarChannelPicker.tsx:42`. It must click a real option and reach the address comparison.
- **Full surface:** In `docs/reviews/creator-analytics-268/repro/repick-current-channel.sh:28` use `Example Creator`. At lines 36-38 target `apps/web/src/app-navigation.test.ts`, where line 1436 holds the insertion marker. The helper at `apps/web/src/app-test-kit.ts:300-304` searches the option text.
- **Must preserve:** Keep both channels, the page-two start, the address assertion and the guard-removal control. A missing insertion point or missing option must never count as evidence that the guard works.
- **Do not touch:** Keep the shared fake and picker implementation unchanged. Check 9 found only sample data changes.
- **Proof:** Run `sh docs/reviews/stillstats-794/repro/picker.sh`. It executes the case in a temporary copy of the current suite, bypassing the obsolete wrapper path. The control `sh docs/reviews/stillstats-794/repro/picker.sh 21bd815b` passed.

## Reviewed and Dismissed

- held: The tree, commit range and PR text passed the private checks. This verifies the configured checks, not the provenance of every number.
- held: Across the saved link sets, no source ID split into two samples or collided with another ID.
- held: The selected DOM paths, tile anchors, watch sidebar and Studio screenshot inputs survived trimming. Live layout remains outside this check.
- held: The net reduction in the work matches the PR when this ticket's review records are excluded. The PR also identifies what it left in place.
- held: The stand-in headers still describe their limits and human checks. The changes to two API headers remove precise measurements. Test declarations and protected paths remain intact.
- cleared: `apps/web/src/fake-api.ts:90-91,1427-1451` changes only fixture literals. No changed writer, asynchronous operation or fallback introduces a new race, partial write or retry path.

<!--
BEGIN FINDINGS
### 1 The saved pages let a parser reject every video ID starting with a digit
severity: MEDIUM
verified: confirmed
where: apps/extension/src/surfaces/youtube-url.test.ts:28-34,145-148 and apps/extension/test/fixtures/{youtube,studio}
evidence: All 810 tests passed a letter-first mutation that failed 104 on the base. Restore digit-leading samples for watch, Shorts and Studio together per finding 1 of docs/reviews/stillstats-794/pre-pr-review-3.md. Run sh docs/reviews/stillstats-794/repro/digit.sh.
### 2 The country test accepts sorting by total views alone
severity: MEDIUM
verified: confirmed
where: apps/api/src/audience.test.ts:28,118
evidence: All 33 tests passed a views-only country sort that failed on the base. Set DE views to 1060 in the fixture and expected row, retaining the tie on engaged views per finding 2 of docs/reviews/stillstats-794/pre-pr-review-3.md. Run sh docs/reviews/stillstats-794/repro/country.sh.
### 3 The archived sidebar check looks for the wrong sample channel
severity: LOW
verified: confirmed
where: docs/reviews/creator-analytics-268/repro/repick-current-channel.sh:28,36-38
evidence: The saved case cannot find Sample Creator when the web fixture supplies Example Creator. The base pair passed. See finding 3 of docs/reviews/stillstats-794/pre-pr-review-3.md and run sh docs/reviews/stillstats-794/repro/picker.sh.
END FINDINGS
-->

## Verdict

0 CRITICAL, 0 HIGH, 2 MEDIUM and 1 LOW. Findings 1 and 2 block merge under #794's requirement to retain regression coverage. Finding 3 is a follow-up.

## Remediation — 2026-12-27

| Finding    | Commit                                                        | Proof                                                                                                                    | Comments added | Verify verdict      |
| ---------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------------- |
| 1 (MEDIUM) | `b1b8b7f6` no saved video ID started with a digit             | red→green: `sh docs/reviews/stillstats-794/repro/digit.sh`. The broken parsers passed 810 of 810, and now fail 63 of 812 | 0              | proved by execution |
| 2 (MEDIUM) | `42b3884b` the country test passed on an order by total views | red→green: `sh docs/reviews/stillstats-794/repro/country.sh`. The broken sort passed 33 of 33, and now fails 1 of 33     | 0              | proved by execution |
| 3 (LOW)    | not worked                                                    |                                                                                                                          |                | deferred            |

With both fixes in the tree and before either commit, on Node 24.22.1: `pnpm test` in two shards (8,903 passed and 2 expected failures), `pnpm lint`, `pnpm typecheck`, `pnpm test:tooling` (300) and `pnpm test:evals` (133) pass. Apart from the three ID swaps, each saved page is byte for byte what it was before the fix. `pnpm check:private` passes on the tree and on the range. The browser walk was not run.

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Leading digit in a sample ID: one mixed-case sample in each of the watch, Shorts and Studio families, the same ID on every page that repeats it, as the README does for the hyphen and the underscore (`apps/extension/test/fixtures/youtube/README.md`).
- Sort order in a fixture: the row that ranks lower on the primary key has the higher secondary value, as the Mumbai row does for cities in `apps/api/src/audience.test.ts`.
