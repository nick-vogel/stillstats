# Pre-PR review: stillstats#795 Remove the unneeded lines in the packages

**Branch:** `stillstats-795-package-lines` vs `origin/main` (merge-base `6c75b0d8`, Merge pull request #815 from nick-vogel/stillstats-671-staging-migration-gate)  
**Reviewed at:** HEAD `8ba44854a6fc4bd9294b98b5f6f642a795c4ea25` (stillstats#795 put two policy test files back as they are on main). Clean start, 0 uncommitted changes and 0 untracked files. The branch had 104 files changed, +1,098 / −2,200 including the first review and its repro.  
**Delta under review:** Recheck of [pre-pr-review-1.md](pre-pr-review-1.md), added in `04a7373f` (stillstats#795 pre-PR review 1). Both fix commits match its closure table, 6 files, +32 / −22 across the two commits.  
**Reviewed against:** [stillstats#795](https://github.com/nick-vogel/stillstats/issues/795), the two remediation briefs and their proofs.  
**Date:** 2026-12-27  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

The two commits in scope are

1. `72082425` stillstats#795 pre-PR review 1 finding 1: five rollback tests no longer checked the accepted version
2. `6d71aba1` stillstats#795 pre-PR review 1 finding 2: the role comments left out the migration login and a billing function

## What was verified and how

| Check                     | Method                                                                                                                                                                                                                       | Result                                                                                                                                                                                                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rollback regression tests | Ran the parent rollback suites from a temporary folder, then replaced just the unit test with the current one. Ran all of `packages/releases/test` at HEAD with a temporary two-worker Vitest config without database setup. | All 18 original cases passed on the parent. Exactly five assertions failed on its missing return value with the revised test. At HEAD all 132 tests in 9 files passed.                                                                                                      |
| Wrong target              | `sh docs/reviews/stillstats-795/repro/rollback-target.sh`                                                                                                                                                                    | Exit 0. All 15 cases passed with the base validator. Four caught the substitution of the newest app release. The fifth success case requests that release.                                                                                                                  |
| Workflow output           | Compared the parent of fix 1 with HEAD on the same eight command inputs. Included two versions on one day, a missing note, invalid and omitted targets, and versions before, at and after a removal.                         | Exit status, stdout and stderr matched byte for byte. Four successes printed the requested version and four refusals left stdout empty.                                                                                                                                     |
| Role descriptions         | Repeated both greps from finding 2 on its parent, the fix and HEAD. Checked `docs/deploy.md:172-176`, the test logins in `packages/database/test/global-setup.ts` and migration 0061.                                        | All three revisions had eight grants to the migrator and the transfer of the pending cancellation function to the billing role. The conflicting descriptions went from six to zero at the fix. At HEAD the two optional test comments are back. None remain in `access.ts`. |
| Database regression       | Compared all three files from fix 2 with its parent after excluding blank and full-line comment lines, both at the fix and at HEAD. Compared the two policy test files and migrations with `origin/main` in full.            | Executable lines identical. Both policy tests and the migrations match main byte for byte.                                                                                                                                                                                  |
| Workspace                 | `pnpm typecheck`, `pnpm lint` and `git diff --check 04a7373f..6d71aba1`                                                                                                                                                      | Passed. Lint reported 125 warnings and 3 informational diagnostics.                                                                                                                                                                                                         |
| Integration and build     | No existing test database was configured. The normal setup starts Postgres.                                                                                                                                                  | Did not start infrastructure or rerun the database suites, full suite or build in this recheck. The first review's closure records a full suite pass before the policy comments were restored.                                                                              |

**Overall:** Both medium findings are closed. The workflow still receives the same output, and the tests now check the actual version the validator approved. The database summary agrees with the grants. Neither fix introduced a regression in the checks above.

## Approach decisions

- Keep the approved version in the result from the validator through the content reader to the command. The command prints that result as it did on main.
- Keep the shared login rule above the eight function owners in `packages/database/src/access.ts` and describe pending cancellations under billing. Leave the policy tests as on main, as #795 requires.

## Prior-review closure

- **1 (MEDIUM), fixed.** All five success cases compare the returned version with an explicit expected target. Refusal checks and the workflow output are preserved.
- **2 (MEDIUM), fixed in prose as requested.** The summary distinguishes migration membership from the restrictions on the API and worker logins. It names `pend_account_cancellation` and explains why it is needed after deletion. No grant or policy changed.

Two fully fixed, zero partial, zero untouched. One finding concerned documentation alone.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- The two matches in `pro-grant-policies.test.ts:11` and `pro-pick-policies.test.ts:11` at HEAD are the original test comments. The first brief for the role summary made those edits optional. Restoring the files satisfies the issue's explicit requirement to leave row-level security tests unchanged. The corrected production summary remains in place.

## Minor / nits

None.

## Test quality

Five existing assertions strengthened, no new cases. Each failed on the pre-fix implementation and passed at HEAD. The wrong-version repro also distinguishes accepting an older target from silently substituting the newest one.

## Before opening the PR

- **CI readiness:** Retain the full suite and build checks required by #795. This recheck independently covered release tests, typecheck and lint.
- **Commit hygiene:** Only this report was added by the recheck. It is uncommitted.
- **PR description:** Excluding `docs/reviews/`, the diff from the merge-base at the reviewed HEAD was +933 / −2,200 across 102 files, a net reduction of 1,267 lines. Include the audit items retained and their reasons.

## Verdict

Ready to open a PR from this recheck. Zero critical, zero high, zero medium and zero low findings. No further remediation required for either finding.
