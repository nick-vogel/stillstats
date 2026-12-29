# Pre-PR review: stillstats#635 Chart Average viewed by day, week, month and quarter (re-check of review 1)

**Branch:** `stillstats-635-average-viewed-chart` vs `origin/main` (merge-base `8b449e071713f5ef10648944030bbda59fca24b1`, Merge pull request #640 from nick-vogel/stillstats-634-average-viewed-card)

**Reviewed at:** HEAD `c27949be36906bafc0f453cb81529d6442edccd0` (stillstats#635 Record the fixes and proofs for review 1). 0 uncommitted files, 0 untracked files. The branch diff covers 21 files, +713 / -48.

**Reviewed against:** [Pre-PR review 1](pre-pr-review-1.md), findings 1 to 3, their briefs and its remediation table. Re-check only (`--recheck`).

**Delta under review:** The commits after `69986bf7` (stillstats#635 pre-PR review 1) whose subject holds "pre-PR review 1 finding". They agree with the remediation table:

- `42e76c8f` stillstats#635 pre-PR review 1 finding 1: restore the rule for Average viewed (2 files, +6 / -4)
- `57997c6f` stillstats#635 pre-PR review 1 finding 2: test Average viewed with complete and missing daily data (1 file, +19 / -14)
- `03f2aef9` stillstats#635 pre-PR review 1 finding 3: check the phone saves the hidden chart (1 file, +7)

**Date:** 2026-12-22

**Reviewer:** Claude (Opus 5.5), single reader, no fan-out + verify pass

## What was verified and how

| Check                            | Method                                                                                                                                                                                                                    | Result                                                                                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                            | `git log --reverse "$(git log --diff-filter=A --format=%H -1 -- docs/reviews/stillstats-635/pre-pr-review-1.md)"..HEAD --grep "pre-PR review 1 finding"`; `git show` of each commit; `git cat-file -t` of every SHA cited | Three commits, matching the remediation table. None touches production code: one doc commit, two test commits.                                                                                                                                |
| Finding 1 closure                | Read `git show 42e76c8f` against the four gaps and the recommended text in review 1 finding 1                                                                                                                             | Closed. All four gaps filled (below).                                                                                                                                                                                                         |
| Finding 2 closure: HEAD          | `pnpm exec vitest run apps/web/src/app.test.ts -t 'each day must carry the figure'`                                                                                                                                       | 2 passed.                                                                                                                                                                                                                                     |
| Finding 2 closure: can go red    | Scratch worktree at HEAD. M1: `daysCarryAverageViewPercentage` in `apps/web/src/views-chart.ts` returns `false`. M2: the same function with `days.some(...)` in place of `days.every(...)`                                | M1 fails the "every day carries the figure" case (`expected [ 'Watch hours', 'Views' ] to deeply equal [ 'Watch hours', 'Views', …(1) ]`). M2 fails the "a day lacks the figure" case (the reverse). Each case goes red on the rule it names. |
| Finding 2 base oracle            | Scratch worktree at `8b449e07` with the branch `app.test.ts` and `fake-api.ts` copied in, its own `packages/api-types` linked                                                                                             | The "every day carries the figure" case is red at base. It was green at base before the fix.                                                                                                                                                  |
| Finding 3 closure: HEAD          | `pnpm exec vitest run apps/web/src/phone-chart-options.test.ts -t 'Average viewed on a phone'`                                                                                                                            | 2 passed.                                                                                                                                                                                                                                     |
| Finding 3 base oracle            | Scratch worktree at `8b449e07` with the branch `phone-chart-options.test.ts` and `fake-api.ts` copied in, its own `packages/api-types` linked; then the same with the test file from `03f2aef9^`                          | With the fix, the `false` case is red at base: `expected { chartChoice: [ 'views' ] } to deeply equal { chartChoice: [ 'views', …(1) ] }`. With the test before the fix, the `false` case passes at base. The finding's complaint is gone.    |
| Finding 3, the brief's mutation  | Scratch worktree at HEAD, the save in `apps/web/src/chart-choice.ts:66` reduced to `save(chartChoiceSaveOf(next))`                                                                                                        | Still green. Review 1's Proof line named this mutation, but it cannot turn this test red: with no address override, `next` already holds the hidden chart (see Minor). The base oracle above is the real proof.                               |
| Regression: touched suites       | `pnpm exec vitest run apps/web/src/phone-chart-options.test.ts apps/web/src/app.test.ts`                                                                                                                                  | 2 files, 769 passed. Happy DOM logged disabled iframe loads, as on earlier runs.                                                                                                                                                              |
| Regression: replaced test        | Read the old `a missing daily field leaves the other chosen charts drawn` against its replacement                                                                                                                         | Every assertion kept. `querySelector('[aria-pressed]')` to be null became `querySelectorAll('[aria-pressed]')` to have length 0, which also fails when the card is missing, so it is stronger.                                                |
| Regression: doc edits            | Read the ADR and glossary diff line by line                                                                                                                                                                               | Nothing dropped. The removed closing sentence about relative retention is carried by the restored rule paragraph ("average view percentage or relative retention ... shown only as YouTube returns them").                                    |
| Public repository                | `pnpm -s check:private --range origin/main..HEAD` with the private list; grep of the added lines since `69986bf7` for em-dashes                                                                                           | Exit 0. No em-dash added.                                                                                                                                                                                                                     |
| Full default suite, browser walk | Not run                                                                                                                                                                                                                   | A re-check runs the suites that touch the changed files only. The remediation table records both as run before each commit (see Before opening the PR).                                                                                       |

**Overall:** All three MEDIUM findings from review 1 are closed, and none of the fixes broke anything. The ADR again states the rule next to its one exception, and the glossary names the exception. Both rewritten tests now fail at base and fail under a mutation of the rule they name. Findings 4 to 8 (LOW) were not part of the remediation pass and stay open as review 1 left them.

## Prior-review closure

Three fully fixed (1, 2, 3), none partially fixed. Five untouched: 4, 5, 6, 7 and 8, all LOW, which the remediation table puts outside its pass. None of the three was "fixed" by editing a comment alone. Finding 1's fix is doc-only, which matches what that finding asked for.

- **Finding 1.** Gap 1: the rule paragraph is back before the Average viewed paragraphs, with "with the one exception below" (`docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md:11`). Gap 2: "so it is not Google's own figure" (`:15`). Gap 3: the closing paragraph lists "a period's Average viewed weighted by its days' engaged views" (`:28`). Gap 4: the Grouping entry reads "never an average of daily figures, with one exception for Average viewed", and adds the 2026-12-21 approval, "not Google's own figure", and that relative retention and every other use stay as YouTube returns them (`CONTEXT.md:207`).
- **Finding 2.** The test is now a pair that varies only the daily field. Each case is proved red by a mutation of `daysCarryAverageViewPercentage`, and the complete case is red at base.
- **Finding 3.** The `false` case now presses Views and Done in the phone sheet and asserts that the save keeps `averageViewPercentage`. That is red at base, where the chart choice filters through a `chartCards` without it.

## Confirmed Issues

None.

## Reviewed and Dismissed

- The phone `false` case passes when the `keepViewed` append in `chart-choice.ts` is removed. This is not a gap in the fix. The case has no address override, so the saved choice is `chosen` and `chartChoiceToggledOf` keeps the hidden chart through `chartCards`. The address-override path, the one `keepViewed` exists for, is pinned by `app.test.ts` "a flag-off save keeps the hidden chart even with an address override ?card=watchTime". Finding 3 asked for a case that is red at base, and this one is.
- ADR: the restored rule says "never adds, averages or divides", while the card's change subtracts in percentage points. The base ADR already drew the line that way, and the fix did not change it.

## Minor / nits

- Review 1 finding 3's Proof line ("temporarily remove `'averageViewPercentage'` from the save in `chart-choice.ts:65`") describes a mutation that leaves the fixed test green. The fix commit's message says "Dropping it from the save failed the flag-off case", which holds only for a mutation that filters the chart out of the saved set, not for dropping the `keepViewed` append. The base run in the table is the proof to cite.

## Test quality

The fixes rework two tests. Both are now red at base on a real assertion, and the finding 2 pair goes red on each half of its rule under a one-line mutation. No tautology shapes. No removal-only assertion stands alone.

## Before opening the PR

- **CI readiness:** The two touched web suites and `check:private` pass. The remediation table says that "the default suite had one expected failure on each run" and does not name the test. No failed check can authorize a merge, so name that failure and show it pre-exists at `8b449e07`, or get the full suite green, before the PR opens. This re-check did not run the full suite.
- **Commit hygiene:** Clean tree. Commit this doc with the subject `stillstats#635 pre-PR review 2`.
- **Likely reviewer asks:** As review 1 said, the PR body lists the new strings as numbered drafts with a recommendation, and shows the weighting test red for a plain average and for a weighting by views.

## Verdict

Ready to open the PR once the default-suite failure noted above is named and shown to be pre-existing, or fixed. Review 1's three MEDIUM findings are closed, and no CRITICAL, HIGH or MEDIUM finding remains. Findings 4, 5, 7 and 8 (LOW) are still open and cheap. They can go in before the PR or ship as follow-ups. Finding 6 stays follow-up ticket material.

## Lane verification after the re-check

The expected failure is the existing consent revocation case at `packages/token-vault/src/token-vault.test.ts:657`. It already uses `test.fails` on `8b449e07`. The file has the same Git blob at that commit and at the reviewed head, and neither the token vault nor its Google test double changed. Running the file with `-t 'a consent whose code exchange Google answers with no refresh token'` reproduced one expected failure and exited successfully. The full default suite also exited successfully.
