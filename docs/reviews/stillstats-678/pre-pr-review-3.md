# Pre-PR review: stillstats#678 Store a channel's choice of Year report metrics (re-check of review 1)

**Branch:** `stillstats-678-year-report-choice` vs `origin/main` (merge-base `8bb5556aa8db46c43c1597bc3bfbbb866164d83d`, "Merge pull request #683 from nick-vogel/stillstats-676-year-report-flag")
**Reviewed at:** HEAD `a354edce7388245d89e95aa2e9ddfc86a9f2284e` (stillstats#678 pre-PR review 1 remediation closure) + 0 files with uncommitted changes, 22 files total, +5434 / −0
**Re-checked doc:** `docs/reviews/stillstats-678/pre-pr-review-1.md`, added in `93e3a8fe` (stillstats#678 pre-PR review 1)
**Scope:** one fix commit, `5a4a0985` (stillstats#678 pre-PR review 1 finding 1: two refused-first-write tests stayed green with the write check open), one file, +10 / −2. The doc's closure table names the same commit.
**Reviewed against:** finding 1 of that doc, its brief and its approach decision
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6, one reader, re-check only

This pass asks two questions: is each fixed finding closed, and did its fix break anything. It is not a new review of the branch. Local runs used Node 26.3.0, while `package.json` asks for Node 24.

## What was verified and how

| Check                                 | Method                                                                                                                                                  | Result                                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Finding 1, web policy                 | `bash docs/reviews/stillstats-678/repro/open-write-check.sh web`                                                                                        | Exit 0. Both tests that claim a refused first write go red                                   |
| Finding 1, worker policy              | `bash docs/reviews/stillstats-678/repro/open-write-check.sh worker`                                                                                     | Exit 0. The test that claims it goes red                                                     |
| The tests go red for the right reason | Read the assertion errors of the mutated runs                                                                                                           | See finding 1 under Prior-review closure                                                     |
| Regression check                      | The test file at `5a4a0985^` and at HEAD, each run in a scratch worktree with migration 0057 as written and with each half of each policy set to `true` | No mutation that turned a test red before the fix fails to turn it red after (table below)   |
| The changed file, unmutated           | `pnpm vitest run packages/database/test/year-report-metrics.test.ts`                                                                                    | 13 of 13 pass                                                                                |
| Types                                 | `pnpm typecheck` in `packages/database`                                                                                                                 | Clean                                                                                        |
| Lint                                  | `pnpm exec biome check` on the changed file and this review folder                                                                                      | Clean                                                                                        |
| Private terms                         | `node scripts/check-private-terms.mjs --range origin/main..HEAD`, before this doc was written                                                           | Exit 0                                                                                       |
| Not run: full suite                   | The fix changes one test file and no source file. The closure table of review 1 records a full run                                                      | Not run in this pass                                                                         |
| CI on PR #684 at this HEAD            | `gh pr view 684`                                                                                                                                        | Not finished when read: three test shards and "Production flag values" still ran. No failure |

Failed tests of 13, by which half of a policy in migration 0057 was opened:

| Policy half set to `true` | Before the fix | After the fix |
| ------------------------- | -------------- | ------------- |
| none                      | 0              | 0             |
| web, `WITH CHECK`         | 1              | 3             |
| worker, `WITH CHECK`      | 0              | 1             |
| web, `USING`              | 11             | 11            |
| worker, `USING`           | 3              | 3             |

In both `USING` rows the same tests fail before and after.

**Overall:** Finding 1 is closed, and its fix broke nothing. The fix is the recommended diff as written. It touches no source file, policy or migration.

## Prior-review closure

One of six findings was marked fixed, and it is fully fixed. The other five were not worked, so this pass did not judge them.

- **Finding 1 (MEDIUM): closed.** Both first writes now use `insertChoice`, a plain insert, which only `WITH CHECK` can refuse.
  - With the web check open, the outsider's insert succeeds, so the outsider test fails on the missing refusal (`packages/database/test/year-report-metrics.test.ts:120`). That is the failure the finding described.
  - In the anonymous and system test the channel already holds a row, so with the check open the insert fails on the primary key and not on the policy. The test expects the policy's message, so it goes red at `:174` for `web` and `:175` for `worker`. The brief said it would.
  - The outsider's attempt to replace a held choice keeps the upsert, and the reads after each refusal stay, as the brief required.
- **Finding 2 (MEDIUM): open, waiting on Nick.** stillstats#681 still has no line on the privacy policy. It gates the production flip, not this merge.
- **Findings 3 to 6 (LOW): open, deferred** by the closure table.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `insertChoice` beside `saveChoice` looks like a duplicate: it is not. Postgres also applies the read policy to an upsert's new row, so an upsert cannot show that `WITH CHECK` holds.

## Test quality

The fix adds no test and strengthens two. Both now go red when the write check they name is open, and did not before.

## Before opening the PR

PR #684 is open already.

- **CI readiness:** wait for the running checks on this HEAD.
- **Commit hygiene:** nothing was uncommitted. Commit this doc, and run `pnpm check:private` before the push.

## Verdict

**Ready to merge as far as review 1 goes, once CI is green.** Its merge gate was finding 1, and that is closed.

Before the production flip: finding 2, with Nick's approval, recorded on stillstats#681.
