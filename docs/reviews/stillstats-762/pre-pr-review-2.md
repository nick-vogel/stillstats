# Pre-PR review of stillstats#762, Shorts shelves in search

**Branch:** `stillstats-762-shorts-shelves` vs `origin/main` (merge-base `2b0db372`, Merge pull request #754 from nick-vogel/stillstats-722-date-range-bar)  
**Reviewed at:** HEAD `3b014c25ced80329ad44d589b4f108e73107c67b` (stillstats#762 pre-PR review 1: remediation closure), 0 uncommitted files, 0 untracked files. Branch total 29 files, +1,247 / −88.  
**Delta under review:** Re-check of [pre-pr-review-1.md](pre-pr-review-1.md). The three finding commits below match the closure table. Together they change 7 files, +169 / −25.  
**Reviewed against:** [stillstats#762 and its scope update](https://github.com/nick-vogel/stillstats/issues/762), the first review's remediation briefs, closure table and saved repros.  
**Date:** 2026-12-26  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

- `c425d5ad` stillstats#762 pre-PR review 1 finding 2: An expired on answer drew a new Shorts pill after the flag was turned off
- `57874a14` stillstats#762 pre-PR review 1 finding 3: New tests copied two Short IDs that the saved pages already hold
- `461221b8` stillstats#762 pre-PR review 1 finding 4: Six Shorts shelf tests passed with no shelf code at all

## What was verified and how

| Check              | Method                                                                                                                                                                                | Result                                                                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope              | Checked the remote, loaded instructions, clean tree, issue comment, commit subjects and all three diffs. Used temporary copies from each fix's parent with separate test transforms.  | Search is the agreed scope of PR #765. Finding 1 has no fix commit.                                                                                                                                      |
| Rollback           | `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/shelves.config.mjs -t 'review expired\|review idle' --silent=false` with the old production modules and at HEAD.     | After off, the old first pass drew one pill and raised the event count to two. HEAD drew zero and left the count at one. Both kept one pill through two quiet hours and removed it on the next mutation. |
| Refresh            | Ran the five new feed tests with the parent production modules and at HEAD. Ran the original 60 feed cases against both versions.                                                     | All five failed assertions before the fix and passed after it. The original 60 passed on both. A second on answer resumes placement without a page change. Off and rejection leave the new search bare.  |
| Fixture copies     | Ran `node docs/reviews/stillstats-762/repro/fixture-ids.mjs` with the diff ending at the fix's parent and again at HEAD. Checked the shelf tests on either side of both test changes. | Two shared IDs, three added lines before and zero now. All 17 shelf cases passed with each version of the tests. The single-match case still draws one pill. The check covers the resulting diff only.   |
| Six negative cases | Used `repro/base-feed.config.mjs` with the filter from finding 4, first with the parent tests, then with HEAD.                                                                        | All six passed with the old feed before the fix. All six now fail on zero flag requests instead of one with that feed, and pass with the current feed.                                                   |
| Retry              | Ran the failed-read case in `apps/extension/src/kept-flag.test.ts` and traced the two keep periods.                                                                                   | A failed read counts as off. The next read can succeed 30 seconds later.                                                                                                                                 |
| Extension suite    | Node v24.22.1, temporary Vitest config with the project's extension test paths, two workers and WXT inlining, without database setup.                                                 | All 1,159 tests in 36 files passed. The first broad path filter also picked up an unrelated evaluation fixture with an unresolved import. Restricting discovery to the project's test paths resolved it. |
| Static checks      | `pnpm --filter @creator-analytics/extension typecheck`, Biome on the five changed TypeScript files and `git diff --check` across the fixes.                                           | Passed. No full database suite, live browser checks or signed-in home capture in this re-check.                                                                                                          |

**Overall:** All three fixes close their reported failures. No regression reproduced. The request-frequency wording below can be corrected separately.

## Approach decisions

- Keep existing pills only for the same video and navigation while the flag refreshes. Ask for a new pass when the answer stays on. An idle tab waits for a page change.
- Read ownership examples from both saved pages independently of the feed selector. Pair negative outcomes with evidence of the flag request.

## Prior-review closure

Three fixed, zero partial, one deferred by the recorded scope decision. No finding was closed by a documentation change alone.

| Prior finding                    | Verdict                                                                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Home shelf                    | Deferred. The issue stays open for a signed-in home save and its implementation.                                                                  |
| 2. Stale placement and event     | Fixed. An expired on answer cannot authorize a new placement on the next search.                                                                  |
| 3. Copied IDs                    | Fixed in the resulting test source. Earlier commits still contain the copies, as recorded in round 1.                                             |
| 4. Tests passing without shelves | Fixed. The fake records the request and calls the supplied resolver setup synchronously. The no-shelf case adds a Short back and checks its pill. |

## Confirmed Issues

### 1. Comment hygiene — LOW (outside re-check)

- **Introduced** in this branch. `apps/extension/src/kept-flag.ts:6-8` says “an answer is asked of the API at most once an hour”. Use “The background shares a successful answer across tabs for an hour. After a failed read it can try again after 30 seconds.” The file is absent at the merge base and `git log -S'an answer is asked of the API'` identifies `c425d5ad` above. The prior wording had the same ambiguity. The retry behavior is unchanged.

## Needs Further Investigation

None for the three fixes.

## Reviewed and Dismissed

- A quiet tab retains its pill until a page change. This is the documented on-demand refresh behavior. A new search no longer inherits permission from an expired answer.
- The fixture intersection preserves search order and deduplicates links. The count assertions and rendered pills still distinguish the two owned Shorts from the other tiles.

## Minor / nits

None beyond the wording above.

## Test quality

Five new cases failed on the parent implementation. Six strengthened cases failed with the shelf implementation removed. The other two edited cases retain their ownership and placement assertions.

## Before opening the PR

- **CI readiness:** The extension suite, typecheck and changed-file checks passed. The full project gate remains separate.
- **Commit hygiene:** This review adds only this document. Preserve the distinction between the final diff and earlier commits when publishing.
- **Likely reviewer ask:** Keep the home shelf visible as remaining work on #762.

## Verdict

Ready with one nonblocking wording follow-up for the search-only PR. Zero CRITICAL, HIGH or MEDIUM findings, one LOW outside the re-check. No further fix round required for findings 2 through 4.
