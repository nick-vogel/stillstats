# Pre-PR review: stillstats#636 re-check of pre-PR review 1

**Branch:** `stillstats-636-average-viewed-columns` vs `origin/main` (merge-base `cd69c4a65fa498492ac1f9806beb7607593112f5`, Merge pull request #641 from nick-vogel/stillstats-635-average-viewed-chart)
**Reviewed at:** HEAD `28291f615cb04857b621b777e9ab2296670f0b33` (stillstats#636 Drop the repeated Approach decisions section from pre-PR review 1), 0 uncommitted files, 0 untracked files at the start.
**Delta under review:** a re-check (`--recheck docs/reviews/stillstats-636/pre-pr-review-1.md`). Scope: the fix commits after `5c3645db` (stillstats#636 pre-PR review 1) whose subject has "pre-PR review 1 finding": one commit, `53bbd35b` (stillstats#636 pre-PR review 1 finding 2: drop the video half of the column-order test). It matches the doc's closure table. `2b1bb30e` and `28291f61` change only the review doc.
**Reviewed against:** finding 2 of `docs/reviews/stillstats-636/pre-pr-review-1.md` and its brief.
**Date:** 2026-12-22
**Reviewer:** verify pass only, no agents (Claude Opus 5.5, re-check)

## What was verified and how

| Check                           | Method                                                                                                                                              | Result                                                                                                                                                                                                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fix surface                     | `git log --reverse "5c3645db"..HEAD --grep "pre-PR review 1 finding"`, `git show 53bbd35b`, `git diff 53bbd35b^ HEAD --stat`                        | One fix commit. It changes only `apps/web/src/average-columns.test.ts` (-5 lines and the test name); no production file changes.                                                                                                                                                      |
| Finding 2 closed                | Read the fix against the finding                                                                                                                    | Closed. The two absence-only assertions on `videos/video-1` and their `render` are gone, and the test is renamed "the columns follow their cards' order", so no test now claims coverage of "One video's table is unchanged either way".                                              |
| Must preserve: the layout half  | Read `average-columns.test.ts:149-168` at HEAD                                                                                                      | Unchanged: the `toEqual` of `['Date', viewed, 'Engaged views', 'Watch hours', 'Views', duration]` stays, the half pre-PR review 1's base oracle found red at `cd69c4a6`. The `afterEach` at `:22-27` unmounts `rendered`, so dropping the inline `rendered?.unmount()` leaks nothing. |
| The commit message's proof      | Re-ran `git grep -n "averages" -- apps/web/src \| grep -v test \| grep -v numbers-table.ts` and read `packages/api-types/src/video-detail.ts:24-40` | Matches the message: `ChannelSummaryFigures.tsx:264` is the only caller that passes `averages`; the other hits are `MetricCharts.tsx` and `NumbersTable.tsx` plumbing, the doc comment, and the unrelated `traffic-sources.ts`. `VideoDay` carries no average field.                  |
| Suite touching the changed file | `pnpm exec vitest run apps/web/src/average-columns.test.ts`                                                                                         | 9 passed, the same count the closure table records.                                                                                                                                                                                                                                   |
| Lint and types                  | `pnpm exec biome check apps/web/src/average-columns.test.ts`, `pnpm --dir apps/web typecheck`                                                       | Both clean: no unused binding left behind (`viewed`, `headingsIn` and `render` are still used elsewhere in the file).                                                                                                                                                                 |
| Regression                      | Compared the fix's changed lines with their parent                                                                                                  | No regression possible outside the test: the commit removes assertions and renames one test, and touches no code a test or the app runs. Not run at the parent, since the parent's suite is the same file with five more lines.                                                       |
| Repo state after the runs       | `git status --porcelain`, `git rev-parse HEAD`                                                                                                      | Only this doc added; HEAD unchanged.                                                                                                                                                                                                                                                  |

**Overall:** Finding 2 is closed, and the fix broke nothing. Findings 1, 3, 4 and 5 (all LOW) were left unworked by design, so they stay open for the end report, and finding 1 still waits on Nick's decision.

## Confirmed Issues

None.

## Prior-review closure

- Fully fixed: 1 of 5. Finding 2 (MEDIUM), by `53bbd35b`, in the test itself and not only in a comment.
- Partially fixed: none.
- Untouched, by design: findings 1 (LOW, a decision for Nick between option A and B), 3, 4 and 5 (LOW). Their briefs in `pre-pr-review-1.md` stand unchanged, and `repro/average-only-layout.test.ts` stays red until finding 1 is decided.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- cleared: removing `rendered?.unmount()` with the video half; `afterEach` already unmounts the one render the test still makes.

## Minor / nits

None.

## Test quality

The fix removes one absence-only half and adds no test. The remaining half of the test is the one pre-PR review 1 found red at base, so the tautology count for this branch drops from 1 to 0.

## Before opening the PR

- **CI readiness:** the changed suite, Biome on the file and the web type check pass on HEAD. The full suite was not re-run here, since the fix touches one test file.
- **Commit hygiene:** commit this doc with the subject `stillstats#636 pre-PR review 2`.
- **Likely reviewer asks:** the finding 1 decision, the numbered string list for both column headings, and a PR body that names #636 and #591.

## Verdict

Ready with follow-ups. The one MEDIUM gate from pre-PR review 1 is closed with no regression. Before the PR opens, Nick decides finding 1 (option A or B); findings 3, 4 and 5 are LOW and can go in a round of their own or as follow-ups.
