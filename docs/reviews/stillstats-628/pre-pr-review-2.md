# Pre-PR review: stillstats#628 Save every old single chart card as a chart choice, and stop using it

**Branch:** `stillstats-628-chart-choice-backfill` vs `origin/main` (merge-base `2d70187de5488b456f88f322ca46740fbad1a919`, Merge pull request #843 from nick-vogel/stillstats-837-split-payment-refund)
**Reviewed at:** HEAD `cd792933f08bab4336350cbb5075625d003beab3` (stillstats#628 pre-PR review 1 remediation), 0 uncommitted files, 0 untracked files, 16 files total against the merge-base, +4429 / -110 (the review docs included).
**Delta under review:** re-check (`--recheck docs/reviews/stillstats-628/pre-pr-review-1.md`). Scope: the fix commits after `04552681` (the commit that added review 1) whose subject names `pre-PR review 1 finding`, which is one commit, `6391bd0b` (stillstats#628 pre-PR review 1 finding 1: a migration test only checked that the schema no longer names the old column). It matches review 1's closure table. `cd792933` only appends that table to review 1.
**Reviewed against:** `docs/reviews/stillstats-628/pre-pr-review-1.md`, finding 1 and its brief; [stillstats#628](https://github.com/nick-vogel/stillstats/issues/628) as review 1 read it.
**Date:** 2026-12-28
**Reviewer:** Claude (Opus 5.5), re-check, one reader, no agents

## What was verified and how

| Check                                          | Method                                                                                                                                    | Result                                                                                                                                                                                         |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fix surface                                    | `git log --reverse "0455268..HEAD" --grep "pre-PR review 1 finding"`, `git show 6391bd0b`                                                 | One commit. It deletes lines 69 to 88 of `packages/database/test/chart-choice-migration.test.ts`: the second case and its two comment lines, and nothing else.                                 |
| Finding 1 closed                               | Read the file at HEAD against the brief                                                                                                   | The removal test is gone. Case 1 (`:46`), its seed rows and the header comment are intact. The imports `openWebDatabase`, `preferences`, `noJobs` and `clock` are all still used by case 1.    |
| Proof in the commit message                    | Ran the brief's `git grep -n -P "\b(chart_card\|chartCard)\b" -- ':(glob)apps/*/src/**' ':(glob)packages/*/src/**' ':!*.test.ts'` at HEAD | Prints only `apps/api/src/preferences.ts:67` and `:77`, the same output the commit message records.                                                                                            |
| Regression: existing tests on the changed file | `pnpm exec vitest run packages/database/test/chart-choice-migration.test.ts packages/database/test/migrations.test.ts`                    | 2 files, 6 tests passed. The deleted case ran after case 1 and was the only one to drop the column, so case 1 never depended on it.                                                            |
| Typecheck                                      | `pnpm typecheck`                                                                                                                          | Exit 0.                                                                                                                                                                                        |
| Lint                                           | `pnpm exec biome check` on the changed file; `node lint/test-limits.mjs`                                                                  | No findings.                                                                                                                                                                                   |
| Public repository                              | `node scripts/check-private-terms.mjs --range origin/main..HEAD`, with the maintainer's list                                              | Exit 0.                                                                                                                                                                                        |
| Full suite                                     | Not rerun here                                                                                                                            | Review 1's closure table records it green on `6391bd0b` (8,338 tests, 2 expected failures). A test-only deletion cannot break other files, so the two suites above are the ones that touch it. |
| Test audit (Phase 4.5)                         | Not applicable                                                                                                                            | The fix adds no test. It removes the one review 1 called a removal test.                                                                                                                       |

**Overall:** Finding 1 is closed. The removal test is gone, its proof command sits in the commit message and still prints what it says, and the remaining migration test and the schema-snapshot test pass. The fix broke nothing. Finding 2 (comment hygiene, LOW) was left as it was by choice and is carried below.

## Approach decisions

Unchanged from review 1:

- The expand release removes `chart_card` from the Drizzle schema and from 0067's snapshot while the column and check stay in the database, so the later remove release can drop them while this release's images run. `packages/database/test/migrations.test.ts:54` keeps the schema and the snapshot in step.
- A data fill under forced row-level security lifts it around the statement, as 0051 did.
- The API leaves a `chartCard` key out of a save instead of refusing the save.
- The proof that no product code reads or writes `chart_card` is the `git grep` recorded in `6391bd0b`'s message, run once, not a test on every build.

## Confirmed Issues

### 1. Comment hygiene, carried from review 1 finding 2 — LOW [outside re-check]

Review 1's closure table left this unfixed ("Finding 2 (LOW) stays as it is"). Unchanged at HEAD:

- `apps/api/src/preferences.test.ts:393-394`: "The old chart card takes only the six charts the previous release and the database's check know; each later chart is a chart choice's alone (stillstats#293, #294, #295, #635)." → delete: the test below it no longer says anything about the chart card.
- `apps/web/src/preferences.test.ts:376-377`: "Two arrays of one chart, as the change and the address hold their own, and a choice of no chart saved after RPM, which left the old chart card at RPM." → "Two arrays of one chart, as the change and the address hold their own, and a saved choice of no chart."
- `packages/database/drizzle/0067_preferences_chart_choice_backfill.sql:5`: "From this release on, no code names chart_card" → "From this release on, no product code reads or writes chart_card" (`packages/database/test/preferences.test.ts:97` still tests the check). The migration has not run on staging or production yet, so its comment can still change.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Unused imports after the deletion: `openWebDatabase`, `preferences`, `noJobs` and `clock` are each used by case 1, and `biome check` reports nothing.
- The deleted case's `alter table preferences drop column chart_card` leaving the shared migration database without the column: it ran last, and the file's `afterAll` drops the database, so nothing else read it. With the case gone, nothing drops the column.

Review 1's dismissals stand, unchanged.

## Minor / nits

Review 1's two nits stand, unchanged.

## Test quality

The fix adds no tests and deletes one, the removal test review 1 found. The rule it seemed to hold (this release's queries name no dropped column) is covered by `packages/database/test/migrations.test.ts:54` and by the one-time `git grep` in `6391bd0b`'s message.

## Before opening the PR

- **CI readiness:** typecheck, lint, the private-terms check and the migration suites pass at `cd792933`. Review 1's closure table records the full suite green on `6391bd0b`.
- **Commit hygiene:** commit this doc. The tree had no other changes.
- **The issue:** as review 1 said, do not close #628 with this PR (step 3, the column drop, is still to do), and record on #628 that the drop migration repeats 0067's fill first.
- **Likely reviewer asks:** unchanged from review 1.

## Verdict

Ready to open the PR. Review 1's one MEDIUM finding is closed by a real change, not a comment edit, and the fix broke nothing. 1 of 1 fixed finding closed; the LOW comment hygiene was left open by choice and can ride along or wait.
