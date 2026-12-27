# Pre-PR review of stillstats#761, playlist and hashtag pages

**Branch:** `stillstats-761-playlist-hashtag-pages` vs `origin/main` (merge-base `e122c7b7abbffdf3351c694379d41fc646c9fab5`, Merge pull request #765 from nick-vogel/stillstats-762-shorts-shelves)  
**Reviewed at:** HEAD `8ea643749bf591f8b4a11d5b6188ba9fbac4e0bd` (stillstats#761 show the engaged views pill on my videos on playlist pages and hashtag pages, behind the flag), 0 uncommitted files, 0 untracked files at start, 11 files total, +2181 / −108  
**Reviewed against:** [#761 and its scope clarification](https://github.com/nick-vogel/stillstats/issues/761#issuecomment-8111117695), epic #760, AGENTS.md, CONTEXT.md, ADRs 0008 and 0016, global review rules, public-repository, testing and youtube-test-limits. Fresh review. No earlier #761 review or separate plan found.  
**Date:** 2026-12-26  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check                  | Method                                                                                                                                        | Result                                                                                                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and attribution  | Local merge-base, working diff, status, both commit messages, git show and git log -S                                                         | The remote and loaded rules identify Stillstats. The current branch covers the playlist and hashtag Videos work in #761.                                                                                  |
| Toolchain              | Workspace binaries and extension dependencies resolved. Repeated checks on Node 24.22.1 after initial runs on 26.3.0 and 24.16.0.             | `pnpm --filter @creator-analytics/extension typecheck` passed.                                                                                                                                            |
| Extension              | `pnpm exec vitest run` filtered to `apps/extension` with the root test settings in a temporary config, excluding Postgres setup               | 1,202 passed across 36 files, including 108 feed cases.                                                                                                                                                   |
| Lint and publication   | `pnpm lint`, Biome on six changed TypeScript files, `pnpm check:private --range e122c7b7..HEAD`                                               | Passed. Lint reported 101 warnings and 3 informational diagnostics across the tree. The six files were clean.                                                                                             |
| Fixtures               | Inspected both HTML saves, links, text and accessible labels, checked for scripts, handlers and embedded resources against the fixture README | Sample video IDs, counts, titles and channel labels. The tests see 29 tiles per save. No script or inline handler found.                                                                                  |
| Test audit             | Loaded the five base source files from git show through a temporary Vitest loader, retaining the new tests and saves                          | All 40 added cases failed on the base implementation. All 68 existing cases passed. See Test quality.                                                                                                     |
| Navigation and refresh | Ran the two preserved return cases through the complete public surface list. Repeated with a distinct query on return.                        | Both same-URL cases sent an extra missing event. Both changed-URL controls passed.                                                                                                                        |
| Late initial answer    | Held the first on answer beyond five seconds with the grid absent on both pages                                                               | Neither sent a missing event at the deadline. See dismissal 3.                                                                                                                                            |
| Limits                 | No infrastructure started, no full base checkout, no live browser or signed-in YouTube walk                                                   | The repository-wide database suite was skipped because it starts Postgres. The extension tests cover saved DOM and simulated timing. Live markup, styling and actual network frequency remain unmeasured. |

**Overall:** The saved pages show the creator's pills and exclude other uploads. The disabled paths leave the page alone in the tested cases. A slow refresh can produce a false missing event on a return visit. Both findings can follow the PR.

## Approach decisions

- Use the navigation count the watcher already assigns to each visit together with the URL, as the feed does when it decides whether to keep a pill during refresh. Keep the watcher as the sole owner of the five-second missing judgment.

## Confirmed Issues

### 1. Returning to the same URL can report a missing feed while the release is undecided — LOW

- **Location:** `apps/extension/src/surfaces/feed.ts:187-193,207` and `apps/extension/src/surfaces/page-watcher.ts:587-598`.
- **Attribution:** Introduced. At the merge-base, `feed.ts:168` tested only the original three page types. `git log --reverse -S 'const opened = drawnOn' e122c7b7..HEAD` identifies the implementation commit in the header.
- **Real-world trigger:** A creator leaves a released playlist or hashtag for a page such as subscriptions, then returns to the same URL after the tab's 30-second keep expires. The grid is still absent or hidden at five seconds and a slow flag request is pending. This requires both delays. It affects diagnostics only.

**Evidence**

```ts
const opened = drawnOn?.url === url || drawnAhead?.url === url
return release === 'on' || (release === 'refreshing' && opened) ? page : undefined
```

**Failure mode**

The earlier visit still matches by URL. The watcher reports `extension_surface_missing` for the new visit before the refresh answers off. The saved-page repro received one shown event for the first visit and one extra missing event for the return on both pages. Changing only the return URL removed the extra event. The pill check itself compares both URL and navigation.

**Recommended fix**

Give the watcher's missing check the same visit identity as placement. Pass `nav.count` as an optional second argument to `surface.isOn` at the final judgment. Forward it through the feed's `isOn` to `pageOf`. When supplied, require the matching drawn record to have that count as well as the same URL during refresh. Keep URL-only lookups for callers without a count.

**Remediation brief**

- **Design intent:** The entire feed on these two pages needs a release answer. An existing visit can keep what it drew during refresh. A later visit must wait for its own answer before it can be judged missing. The watcher restores the previous visit's count after a dropped navigation.
- **Full surface:** In `apps/extension/src/surfaces/page-watcher.ts:86,591` extend the interface and pass the judged count. In `apps/extension/src/surfaces/feed.ts:187-193,207,239-241` share the match against both drawn records. Keep the count mandatory for the existing pill check. Extend the two-page cases around `apps/extension/src/surfaces/feed.test.ts:989-1000` with a return through an unrelated page and an off or rejected refresh.
- **Must preserve:** The other watcher calls at lines 356, 488, 503 and 550 retain their present one-argument behavior. Keep the first on answer, true missing reports on released pages, the ahead pass, handback after a dropped navigation, refresh rejection as off, and cleanup after stop. Run `feed.test.ts`, `page-watcher.test.ts` and `youtube-surfaces.test.ts`.
- **Do not touch:** The upload matcher, detector for a hashtag's Shorts tab, flag keep and give-up deadline. See dismissals 1 to 3.
- **Proof:** From the root run `pnpm exec vitest run --config docs/reviews/stillstats-761/repro/review.config.ts docs/reviews/stillstats-761/repro/return.test.ts`. Both tests fail at the final event assertion on the reviewed head and should pass after the change.

### 2. Comment hygiene — LOW (aggregated)

**Attribution:** Introduced mismatches. The base selector comment covered the original saves and the base release comment described search. The fixture commit `0cd2975c` (stillstats#761 save a playlist page and a hashtag page, signed out, with every ID, name and figure a sample) added the trimmed saves. The implementation commit extended both comments' scope. The strings `Only the page on screen was kept` and `if (name && isUnreleased(tilesOf[name]))` first appear in those respective commits by git log -S.

- `apps/extension/src/selectors/feed.ts:5-6` Replace “Every fixture keeps other pages in the document” with “YouTube can keep other pages in the document”. The two new saves deliberately omit them (`apps/extension/test/fixtures/youtube/README.md:24`).
- `apps/extension/src/surfaces/feed.ts:256` Limit “The release is asked only where the page has a tile it decides” to search. The sweep at line 216 asks on both new pages even when the container is missing.

## Needs Further Investigation

None.

## Reviewed and Dismissed

1. Subscriptions and history remain open under the issue's explicit split. The hashtag Shorts tab is excluded by agreement. The scope of this branch matches the clarification.
2. Matching by upload ID in the browser follows ADR 0016. The saved-page suite checks that page video IDs stay local. A visible playlist thumbnail excludes a hashtag tile whose link might play its first video.
3. A first answer arriving after the deadline finds the surface off at judgment time. The watcher judges once. No requirement calls for a second missing judgment after late activation.
4. A flag reply after stop cannot schedule a new pass. The stopped guard and the two new stop cases cover that path. The pending uploads cases also check for a transient draw after an off answer.

## Minor / nits

`git diff --check` reported trailing whitespace confined to the two captured HTML files. The non-HTML diff passed. Leave the saves intact.

## Test quality

40 added cases, zero green on the base implementation, zero removal or tautology shapes found. Of the 40, 36 failed assertions and four stopped at the held-refresh helper because the old feed never asked for a flag on either page. Those four check real events or pills once activated. The off cases also assert that the flag request occurred. The changed-URL case at line 989 misses the return to the original URL in finding 1.

## Before opening the PR

- **CI readiness:** Extension suite, extension typecheck, lint and private-term check passed. Full CI and the signed-in visual check remain separate.
- **Commit hygiene:** Only this review and its two proof files were added during review. The proof runs separately from the default suite.
- **Likely reviewer asks:** Keep #761 open for subscriptions and history. Confirm placement on signed-in pages during the live walk.

## Verdict

**Ready with follow-ups.** 0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW. Neither finding blocks this PR.
