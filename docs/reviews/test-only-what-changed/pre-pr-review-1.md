# Pre-PR review: test-only-what-changed Test selection before a commit (adversarial)

**Branch:** `test-only-what-changed` vs `origin/main` (merge-base `eb302e07`, "Merge pull request #932 from nick-vogel/compute-wins-flag-suite-in-ci")
**Reviewed at:** HEAD `bd74a853d3d9eb4d44d21555c6ffa8e6a3d277bf` ("stillstats-test-only-what-changed pre-PR review 1"), clean checkout, 3 files, +180 / −2.
**Files:** `.claude/rules/testing.md` (+3 / −2), `docs/reviews/stillstats-test-only-what-changed/brief.md` (+22) and the review record beside it, `pre-pr-review-1.md` (+155). Only the testing rule changes working instructions.
**Reviewed against:** [Branch brief](../stillstats-test-only-what-changed/brief.md), `AGENTS.md`, the repository rules and `docs/merge-rules.md`.
**Date:** 2026-12-31
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                  | Method                                                                                                                                                                 | Result                                                                                             |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Checkout and scope                     | Verified origin, loaded instructions, review source, commit objects, branch diff and starting status.                                                                  | Stillstats, brief only, clean at HEAD.                                                             |
| Targeted control                       | Ran `pnpm exec vitest run --config vitest.tooling.config.ts scripts/ci-plan.test.mjs` on Node v24.22.1.                                                                | All 33 passed, including the failed lookup and truncated comparison cases.                         |
| Required check                         | Ran the workflow's check shell body with Bash failure handling for all combinations of success, failure, cancellation and skip across the three inputs for both plans. | Held. Of 128 cases, only all green and both matrices skipped as planned with tooling green passed. |
| Overlapping pushes                     | Called the planner with a docs push over code and a second suite result queued, in progress or red beside a green result.                                              | Held. Only the green control skipped the matrices.                                                 |
| New pull request                       | Passed the actual branch paths, mixed docs and app code, release content, an empty file list, and pure docs to the planner. Ran the check with skipped matrices.       | Broke the universal CI claim for pure docs (2). This branch requested the full run.                |
| One command across both configurations | Passed one web file and one script file to the command in the new rule. Repeated with each runner separately.                                                          | Broke (1). Green with 3 tests together, 3 and 33 separately.                                       |
| Tooling alone                          | Passed just the script file to the default runner.                                                                                                                     | Held as a failure signal. It exited 1 with no files found.                                         |
| Duplicate selection                    | Passed the bar height file twice with the calendar file once.                                                                                                          | Held. Both distinct files ran once, 6 tests passed.                                                |
| Conflicting instructions               | Searched tracked working instructions, scripts, hooks and workflow calls for pre-commit directives and full runs.                                                      | Held. No second instruction required the full suite before a commit.                               |
| Changes to checks                      | Compared the workflow, scripts, configurations, merge rules and all other working files with the base.                                                                 | Cleared. Only the opening paragraph changed outside review records.                                |

**Overall:** A mixed selection can come back green with one requested file missing. The planner also has a docs-only exception that the new wording omits. The local gate probes found no path for a failed shard to pass, and this review did not run the full suite or submit a live pull request.

## Confirmed Issues

### 1. A green pre-commit run can omit a requested tooling file — MEDIUM

- **Location:** `.claude/rules/testing.md:3`, first sentence.
- **Attribution:** Introduced. `git show eb302e07:.claude/rules/testing.md` had only the speed goal here. The path-limited `git log -S'Before a commit, run only the test files'` first finds `48764c48` ("Test only what changed before a commit, and leave the whole suite to CI"). The two runner configurations already existed.
- **Real-world trigger:** An agent changes an app and a repository script together and passes both affected test paths to the one command in the opening instruction. It can commit with a successful exit even though the script tests never ran. CI still checks the script on the PR.

**Evidence**

> Before a commit, run only the test files for what you changed (`pnpm test <files>`).

**Failure mode**

With `apps/web/src/bar-height.test.ts` and `scripts/ci-plan.test.mjs` together, the command exited 0 after running only the three web tests. The same script path alone exited 1. The tooling configuration ran all 33 tests in that file. Rule 5 mentions the split, but its two package scripts already supply whole directories as filters.

**Recommended fix**

Replace only the first sentence with the following guidance.

> Before a commit, run only the test files for what changed. Use `pnpm test <files>` for apps and packages. For scripts, lint fixtures and evals, run `pnpm exec vitest run --config vitest.tooling.config.ts <files>` separately. If both groups changed, run both commands with their own files and check that every selected file ran.

**Remediation brief**

- **Design intent:** Every selected file runs before committing. A path narrows the files its configuration includes. The local command should stay narrow even for a single script.
- **Full surface:** Edit only `.claude/rules/testing.md:3`. The split is defined at `vitest.config.ts:17-22` and `vitest.tooling.config.ts:7-11`, with directory filters in `package.json:14-16`. `AGENTS.md:7` already scopes the default command to apps and packages. Rule 5 at `.claude/rules/testing.md:28-32` describes the separate CI job.
- **Must preserve:** Keep the speed and regression goal, file selection, separate tooling setup, local worker limit and the CI backstop. A failed or incomplete selection still needs correction before committing. Never retry with an empty filter list.
- **Do not touch:** Keep the configurations and the required check intact. See the duplicate selection and required check dismissals.
- **Proof:** Run `sh docs/reviews/test-only-what-changed/repro/selection.sh` from the root. The first invocation is the old instruction's negative control. After the edit the instructions should lead to the last two invocations, with one named file passing in each and 36 tests in total.

### 2. A new docs-only pull request can pass without running the suite — LOW

- **Location:** `.claude/rules/testing.md:3-4`, second sentence.
- **Attribution:** Introduced. `git show eb302e07:.claude/rules/testing.md` did not claim CI ran on every merge. The path-limited `git log -S'CI runs the whole suite on the pull'` first finds `48764c48` ("Test only what changed before a commit, and leave the whole suite to CI"). The planner already had this exception.
- **Real-world trigger:** A reviewer opens a PR to main changing only the root README and expects a fresh suite result. The required check can pass without one. No app code changed, so this is a documentation follow-up.

**Evidence**

> CI runs the whole suite on the pull request before every merge (`docs/merge-rules.md`).

**Failure mode**

For a new PR changing only `README.md` or only `docs/merge-rules.md`, the planner returned `docs_only=true`. The check exited 0 with both matrices skipped and tooling green. For `.claude/rules/testing.md` alone the planner returned false and the same check exited 1. No earlier run on the docs PR was needed.

**Recommended fix**

Replace only the second sentence with the following qualification.

> CI runs the full suite on pull requests before merge. It can skip the suite for docs-only changes that leave tested code unchanged. The tooling checks still run (`docs/deploy.md`, `docs/merge-rules.md`).

**Remediation brief**

- **Design intent:** CI checks the code before it merges. On a PR to main, the planner can reuse coverage for unchanged code on a fresh docs-only PR or a docs-only push over a green commit.
- **Full surface:** Edit only `.claude/rules/testing.md:3-4`. `docs/deploy.md:17` describes both cases. `scripts/ci-plan.mjs:24-35,62-73` decides them, and `.github/workflows/ci.yml:60,142,193,217-237` gates the jobs and their results. `docs/merge-rules.md:14-23` records the up-to-date requirement.
- **Must preserve:** Keep the full run for code changes, the planned skip for unchanged code, tooling on PRs, and the existing local speed guidance. When the comparison cannot be read the planner still requests the full run, covered by `scripts/ci-plan.test.mjs`.
- **Do not touch:** Leave the planner, workflow and merge rules alone. See the overlapping pushes and check scope dismissals.
- **Proof:** Run `sh docs/reviews/test-only-what-changed/repro/docs-only.sh`. Compare the revised explanation with the two true/0 rows and the false/1 control. The probe prints the planner decision and exit code of the workflow's shell check with skipped matrices. Those results should stay unchanged.

## Reviewed and Dismissed

- held: The required check rejected every failure and cancellation in the 128 local combinations.
- held: A concurrent queued, running or failed suite prevented a docs push from relying on another green result.
- held: A tooling file alone under the default configuration failed visibly. The silent omission requires another matching file, addressed in finding 1.
- held: Repeating the same app path introduced no extra test file or duplicate run.
- held: The repository search found no competing pre-commit instruction. The browser walk in `README.md:56` applies before a pull request.
- cleared: `.claude/rules/testing.md:3-5` is the only change outside review records. No check, workflow job or merge rule changed.

## Verdict

0 CRITICAL, 0 HIGH, 1 MEDIUM, 1 LOW. Finding 1 blocks merge. Finding 2 is a follow-up.
