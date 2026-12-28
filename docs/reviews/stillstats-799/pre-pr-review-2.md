# Pre-PR review: stillstats#799 Site and browser walk fixes

**Branch:** `stillstats-799-site-walk-lines` vs `origin/main` (merge-base `1cf468d6`, “Merge pull request #816 from nick-vogel/stillstats-671-rollback-rule-and-relay-alert”)

**Reviewed at:** HEAD `773613630f3084e66a5a44fbd4c5489a1bc88b1e` (“stillstats#799 record the remediation of pre-PR review 1”). Clean tree with 0 uncommitted and 0 untracked files. The branch had 26 changed files, +2,199 / −3,887, including review material.

**Delta under review:** Recheck of [pre-pr-review-1.md](pre-pr-review-1.md), added in `fd337a4d` (“stillstats#799 pre-PR review 1”). The four matching commits below agree with its closure table. Together they changed 5 files, +448 / −302.

**Reviewed against:** [stillstats#799](https://github.com/nick-vogel/stillstats/issues/799), the four MEDIUM remediation briefs, their preserved probes and the approach decisions in review 1.

**Date:** 2026-12-27

**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## Fix commits in order

- `596bc503` stillstats#799 pre-PR review 1 finding 4: the site build could carry an environment's OpenPanel client ID with no test failing
- `c11a06e1` stillstats#799 pre-PR review 1 finding 1: several phone checks drew the desktop list and controls
- `b838ea71` stillstats#799 pre-PR review 1 finding 3: a keyboard press on Save as PDF could break with the walk green
- `fa777e95` stillstats#799 pre-PR review 1 finding 2: correct impressions and CTR in another locale failed the walk

## What was verified and how

Each comparison used the file from the fix's parent via `git show` in a temporary directory and the same input at HEAD. The browser probes ran against the walk's sample builds.

| Check                | Method                                                                                                                                                                                                                | Result                                                                                                                                                                                                                                                             |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Scope                | Read each fix diff, checked the commit objects and compared the list with review 1                                                                                                                                    | All four match. HEAD and the clean intake state held through verification.                                                                                                                                                                                         |
| 1. Phone layout      | `node docs/reviews/stillstats-799/repro/phone.mjs`                                                                                                                                                                    | Before the fix, impressions, Change and both Revenue only themes showed a table, zero phone rows and no phone bar at 375px. At HEAD each showed ten phone rows, the phone bar and no table, matching the production reloads. All nine steps passed.                |
| 1. Other named steps | Extended the probe in scratch to observe the summary card heights, Revenue only landing and video chart landing at 375px                                                                                              | All three showed the phone bar. The 12-step run passed. Checked the held save, reread, preference restoration and theme boundaries in the diff.                                                                                                                    |
| 2. Locale            | `node docs/reviews/stillstats-799/repro/reach.mjs`                                                                                                                                                                    | The parent passed in en-US and rejected valid de-DE and fr-FR rows. HEAD passed all three. Independently blanking the first phone row's count and CTR each failed the row assertion with the other value intact.                                                   |
| 3. Print             | `node docs/reviews/stillstats-799/repro/walk-check.mjs`                                                                                                                                                               | Failure counts for base and candidate normally, then with keyboard activation blocked, changed from `[0,0,1,0]` to `[0,0,1,1]`. Ordinary runs checked one print each by mouse, Enter and Space at 1280px and 390px. Blocking the keys failed at Enter as expected. |
| 4. Build             | `pnpm exec vitest run --config docs/reviews/stillstats-799/repro/build-id.mjs apps/site/test/site.test.ts --disableConsoleIntercept --no-fsModuleCache`, also with `PROBE_BASE=1` and with the fix parent's test file | The injected ID reached the emitted script in all three runs. The parent passed 49 tests despite the ID. HEAD and the merge-base test each failed only the ID assertion. All 50 unmodified database-independent tests in this file passed.                         |
| Site suite           | Ran the site tests with the probe's two-worker configuration and database exclusions, with injection disabled                                                                                                         | 142 passed in 12 files. Skipped 12 database cases. The full workspace suite starts Postgres or recreates configured test databases, so it was outside this review run.                                                                                             |
| Browser              | `pnpm test:browser`                                                                                                                                                                                                   | Built the site and web app. All 332 steps passed with zero content security policy violations. Console messages came from the signed-out, subscription and blocked-player scenarios.                                                                               |
| Workspace            | `pnpm typecheck`, `pnpm lint`, `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                | Passed. Lint reported 125 warnings and 3 informational diagnostics. Local Node v26.3.0 is outside the declared Node 24 range.                                                                                                                                      |
| Whitespace           | `git diff --check fd337a4d fa777e95` and `git diff --check origin/main...HEAD`                                                                                                                                        | The fix range passed. The branch comparison flagged Markdown line breaks on lines 3 to 6 of review 1, outside the fix range.                                                                                                                                       |

**Overall:** All four MEDIUM findings are closed. No regression was confirmed in the fixes or their direct callers. The prior LOW comment cleanup remains deferred.

## Approach decisions

- Set production flags before navigation, as the chart stack does. Keep the explicit narrow table comparison with flags off. For Live, compare downstream cards relative to the shared shift from the upload marker row.
- Scope the numeric locale to the impressions step and clear it in `finally`, following the date picker.
- Count the mouse and both keyboard activations in the existing print step. Check the shared site build for the API host and the canary ID, following the web build test.

## Prior-review closure

Four fully fixed, zero partial, one untouched and zero closed by documentation alone. Findings 1 through 4 passed their proofs. Finding 5 (LOW, comment hygiene) was explicitly deferred.

## Confirmed Issues

None in the recheck. Zero CRITICAL, HIGH, MEDIUM or LOW findings added.

## Needs Further Investigation

No unresolved question about the four fixes. Review 1's remediation note lists additional phone scenarios with flags off. Its count includes intentional controls and reads before navigation. Those scenarios were outside the named fixes and were not classified here.

## Reviewed and Dismissed

- The changed phone probe separates its own production reloads from the last dark Revenue only visit. The same probe still fails the parent on all four observations.
- The locale and print probes follow the moved helper. Both still reproduce the respective parent failures.
- The narrow table remains an explicit fallback comparison. The production phone assertions run separately. The Revenue only loop keeps each theme through its assertions.

## Minor / nits

No new nit in the fixes.

## Test quality

One site build test restored and existing browser steps revised. The parent comparisons and deliberate failures above verify that the checks can fail on the regressions they cover. A fresh branch-wide test audit was outside this recheck.

## Before opening the PR

- **CI readiness:** The scoped checks passed. Review 1 records the remediator's full suite result. This pass did not repeat the database setup or the full workspace build.
- **Commit hygiene:** This review is the only new file. No source or prior review edits.
- **PR description:** Excluding review artifacts, the branch removed a net 2,141 lines across 21 files (+1,746 / −3,887). Include the retained audit items and reasons required by #799.

## Verdict

**Ready to open a PR with follow-ups from this review.** No blocking finding remains from review 1. Its LOW comment cleanup can follow separately.
