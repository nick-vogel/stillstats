# Pre-PR review: stillstats#883 Recheck unauthorized-user test fix

**Branch:** `stillstats-883-summary-numbers-first` vs `origin/main` (merge-base `2a9a682d113d9ccafdad8dc16db261a0cce55f98`, "Merge pull request #884 from nick-vogel/stillstats-881-cache-windows")
**Reviewed at:** HEAD `5caf016a64cbf2ef33c6048f7c7934e300fc19e1` ("stillstats#883 format review 1"), clean tree at start, 27 files total vs merge-base (+1570 / -119; 24 files, +1222 / -119 excluding `docs/reviews/`)
**Delta under review:** Recheck of [pre-pr-review-1.md](pre-pr-review-1.md) (added at `39ee639fb30758a37344a78a3e6f41f9d2129abf`, "stillstats#883 pre-PR review 1"). The commit search matches the closure table: `2dbdcbb934b68131ae37abefbc233f3a82714568` ("stillstats#883 pre-PR review 1 finding 1: the stranger test passed without a deferred read in flight"), 1 file (+4 / -1).
**Reviewed against:** `docs/reviews/stillstats-883/pre-pr-review-1.md` (finding 1, closure table, and approach decisions), [stillstats#883](https://github.com/nick-vogel/stillstats/issues/883), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), `~/.claude/rules/tests-can-go-red.md`, and `~/.claude/docs/review/recheck.md`
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                         | Method                                                                                                                                                                                    | Result                                                                                                                                                                                                                                                                           |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recheck surface                               | `git log --reverse --format='%H %s' "$DOC_AT"..HEAD --grep "pre-PR review 1 finding"` after `39ee639f`, compared against `pre-pr-review-1.md` closure table, and `git status --porcelain` | Exact match (`2dbdcbb9`); clean working tree; 1 file changed (`apps/api/src/summary-before-uploads.test.ts`, +4 / -1)                                                                                                                                                            |
| Finding 1 regression test and full file suite | `pnpm exec vitest run apps/api/src/summary-before-uploads.test.ts`                                                                                                                        | Passed: 1 file, 16/16 tests (the updated stranger test passed in 287 ms, well under `holdPlaylist`'s 1,000 ms timeout)                                                                                                                                                           |
| Parent-vs-HEAD diff inspection                | Extracted `git show 2dbdcbb9^:apps/api/src/summary-before-uploads.test.ts` into `mktemp -d` and diffed against HEAD; verified `holdPlaylist` (`L72-95`) and lines `327-365`               | Fix adds only `first` capture, `heldDuringStrangers = playlist.isHeld()` before `playlist.release()`, `expect(first.body.uploadsPending).toBe(true)`, and `expect(heldDuringStrangers).toBe(true)`; zero production files touched and no existing assertions removed or weakened |
| API typecheck                                 | `pnpm --filter @creator-analytics/api typecheck`                                                                                                                                          | Passed (0 errors)                                                                                                                                                                                                                                                                |
| Lint and test-limits                          | `pnpm exec biome check apps/api/src/summary-before-uploads.test.ts` and `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                        | Passed (0 errors; 0 diagnostics on `apps/api/src/summary-before-uploads.test.ts`; `test-limits.mjs` passed)                                                                                                                                                                      |
| Public repository hygiene                     | `pnpm check:private --range origin/main..HEAD`                                                                                                                                            | Passed (0 findings)                                                                                                                                                                                                                                                              |
| Full `pnpm test` and `pnpm test:browser`      | Not rerun in this recheck of one test-file fix (`2dbdcbb9` changed no production code; the remediation table records full `pnpm test` on Node 24 at 8456 passed, 2 expected fail)         | Left to pre-merge checks (run `pnpm test:browser` before merge for the new layout-stability walk)                                                                                                                                                                                |

**Overall:** The single MEDIUM blocker from `pre-pr-review-1.md` (Finding 1) is closed and verified by execution, with zero regressions. Commit `2dbdcbb9` touches only `apps/api/src/summary-before-uploads.test.ts` (+4 / -1), preserves every prior assertion in that file, and matches the review 1 recommended fix and approach decision. The three LOW findings from review 1 (Findings 2, 3, and 4) remain deferred out of this remediation pass, and the branch is ready to open a PR.

## Prior-review closure

One fully fixed, zero partial, three untouched (deferred), zero closed through documentation alone.

- **1 (MEDIUM), closed** (`2dbdcbb9`). `apps/api/src/summary-before-uploads.test.ts:341-358` now captures `first = await readSummary(browser, channelId, whenCached)`, records `heldDuringStrangers = playlist.isHeld()` after both `stranger` requests finish and before `playlist.release()`, and asserts `expect(first.body.uploadsPending).toBe(true)` and `expect(heldDuringStrangers).toBe(true)`. If `uploads=when-cached` regresses to blocking (as at `$BASE`) or stalls past `holdPlaylist`'s 1,000 ms auto-release timer, `playlist.isHeld()` returns `false` and `first.body.uploadsPending` is `undefined`, failing the test instead of passing green against an idle gateway. All 16 tests in `apps/api/src/summary-before-uploads.test.ts` pass on HEAD.
- **2 (LOW), deferred.** Compare-ON empty-uploads layout-collapse race (`apps/web/src/ChannelSummaryFigures.tsx:233-238`, `652-685`) was outside this remediation pass's scope and had no fix commit to recheck.
- **3 (LOW), deferred.** `repeatedSummaryRefusals` `satisfies` tightening (`apps/api/src/routes/channel-summary.ts:34-38`) was outside this remediation pass's scope and had no fix commit to recheck.
- **4 (LOW), deferred.** Comment hygiene (`packages/api-types/src/channel-summary.ts:50`, `apps/web/src/UploadMarkers.tsx:306`) was outside this remediation pass's scope and had no fix commit to recheck.

## Approach decisions

- Carried forward from `pre-pr-review-1.md`: a test that needs a deferred read in flight proves it by asserting `uploadsPending` on the first answer and `playlist.isHeld()` before `playlist.release()`, matching the first test in `apps/api/src/summary-before-uploads.test.ts`.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/api/src/summary-before-uploads.test.ts:341-364` (checking whether capturing `heldDuringStrangers` after `Promise.all` could race or weaken the existing `not_connected` / `connection_revoked` checks) - cleared: `heldDuringStrangers` is sampled strictly after both `stranger` requests resolve and before `playlist.release()`, proving the playlist remained held throughout both stranger queries; all existing assertions (`not_connected` for both stranger queries, `connection_revoked` after revoking the connection) and the four scope-preservation tests in the same file remain intact.

## Minor / nits

None in the fix commit.

## Test quality

Tests modified by the fix commit: 1 (`apps/api/src/summary-before-uploads.test.ts:327-364`). The two added assertions (`first.body.uploadsPending === true` and `heldDuringStrangers === true`) close Finding 1's `tests-can-go-red` gap so the test now fails when `deferMisses` is absent or the 1,000 ms playlist hold expires before the stranger queries finish. Zero tautologies or removal-only assertions introduced.

## Before opening the PR

- **CI readiness:** `pnpm exec vitest run apps/api/src/summary-before-uploads.test.ts` (16/16), `pnpm --filter @creator-analytics/api typecheck`, `pnpm lint`, and `pnpm check:private --range origin/main..HEAD` are all green on HEAD. Run `pnpm test:browser` before merge to cover the new `stillstats#883` headless Chrome walk in `apps/site/test/screenshot/browser-walk.ts`.
- **Commit hygiene:** Only this review doc was added during the recheck. Decide whether to drop `docs/reviews/stillstats-883/repro/` if Finding 2 (LOW) stays deferred to a follow-up ticket, and commit this doc before pushing if you want the recheck in the review trail.
- **Likely reviewer asks:** Confirm the third-family adversarial pass required for `stillstats#883` and whether Findings 2, 3, and 4 (all LOW) are tracked as follow-ups.

## Verdict

**Ready with follow-ups** (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW in this recheck).

- **Gate before PR:** Clear. Review 1 Finding 1 (MEDIUM) is closed and verified with no regressions.
- **Follow-ups:** Review 1 Findings 2, 3, and 4 (all LOW) remain deferred and non-blocking.
