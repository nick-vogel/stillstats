# Pre-PR review: stillstats#671 staging migration gate

**Branch:** `stillstats-671-staging-migration-gate` vs `origin/main` (merge-base `1cf468d6b5be04cdb84217ee61366577e33fb73b`, Merge pull request [#816](https://github.com/nick-vogel/stillstats/pull/816) from nick-vogel/stillstats-671-rollback-rule-and-relay-alert)
**Reviewed at:** HEAD `f767ddca908b85133ae2a4d5f8bcd336a44c50e9` (Merge remote-tracking branch 'origin/main' into stillstats-671-staging-migration-gate), 0 uncommitted files, 0 untracked files, 8 files total, +495 / −15
**Reviewed against:** [stillstats#647](https://github.com/nick-vogel/stillstats/issues/647) in [stillstats#671](https://github.com/nick-vogel/stillstats/issues/671), `AGENTS.md`, the public repository and testing rules, `CONTEXT.md` (Releases), ADR 0018, `docs/release-notes.md` and `docs/deploy.md`. Fresh review of the full diff. No separate plan or spec found.
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra (Grok Build) + verify pass

## What was verified and how

| Check                         | Method                                                                                                                                                                                                          | Result                                                                                                                                                                                                            |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Original failure and ordering | Compared `git show 1cf468d6:.github/workflows/release.yml` with `release.yml:28-101,130-134` and `ci.yml:341-385`.                                                                                              | The base went straight from image availability to the release body. Images can exist before staging runs. The new check is in `prepare` before the body edit, and production migration needs that job to succeed. |
| Request and permissions       | Checked the [GitHub check-runs API](https://docs.github.com/en/rest/checks/runs#list-check-runs-for-a-git-reference), the CI job name, the tag and image checks, and the two production job conditions.         | The GET uses the same commit SHA as the images, `checks: read`, the CI name, the default `latest` filter and a page size of 100. The code rejects a reported partial page.                                        |
| Workflow shell                | Parsed the real step from YAML and ran it with `bash -e`, a local `gh` function checking the request arguments, and the actual pnpm command and CLI.                                                            | Success and success plus skipped exited 0. Failure, skipped alone, no runs, in progress, success plus failure, invalid JSON and an API error all exited 1 with a reason in an `::error::` annotation.             |
| Decision matrix               | Compared the exported decision with an independent rule across three ordered slots, each empty or one of 18 fixtures covering conclusions, pending states, another app and another job.                         | All 6,859 combinations agreed: 91 allowed and 6,768 refused. These are generated cases, not live GitHub runs.                                                                                                     |
| Release package               | Node 24.22.1, pnpm 10.13.1, `pnpm --filter @creator-analytics/releases typecheck` and Vitest with a temporary config selecting `packages/releases/test/**/*.test.ts`, two workers, no database setup.           | Typecheck passed. 139 tests passed in 9 files, including all 22 new cases. The package exports TypeScript directly and required no build.                                                                         |
| Test audit                    | Supplied the base release YAML and substituted a permissive decision returning a null URL and an exit-0 CLI in a temporary Vitest transform. Separately substituted an exit-1 CLI.                              | 21 assertions went red with the first control, including the workflow check. The remaining CLI success case went red with the second. No import failure counted as red.                                           |
| Runbook                       | Piped `{"total_count":0,"check_runs":[]}` into `pnpm --silent --filter @creator-analytics/releases staging-migration-check --check-name 'Migrate the staging database'`. Also tried a failed job without a URL. | Both exited 1 and explained why, without a link. Finding 1 concerns the wording only.                                                                                                                             |
| Static and publication checks | `actionlint .github/workflows/release.yml`, Biome on the seven other changed files, `node lint/test-limits.mjs`, `git diff --check 1cf468d6` and `pnpm check:private --range 1cf468d6..HEAD`.                   | All passed.                                                                                                                                                                                                       |
| Limits                        | No second checkout, root database-backed suite, hosted Actions run, release publication or migration.                                                                                                           | The base lacks the command and exports, so no full base suite was run. The local step exercises the pipeline, not GitHub's live token or how it groups historical attempts on a rerun.                            |

**Overall:** Ready to open a PR. The gate requires a successful staging migration for the tagged commit and refuses failed, unfinished or absent results before production. The only correction is to make the runbook's reference to a job link conditional.

## Prior-review closure

The earlier reviews in this epic cover other tickets. This branch claims no fixes to their findings, and none of their recorded approach decisions governs this check.

## Confirmed Issues

### 1. Comment hygiene — LOW (aggregated)

- `docs/deploy.md:52` — “Read the link in the error.” → “If the error links to a job, read its log. Otherwise, look up the tagged commit in Actions.” Introduced: the base has no staging-check bullet, and `git log -S'Read the link in the error' 1cf468d6..HEAD` identifies `6e406e3a` (stillstats#647 a release stops when the staging migration did not pass). Keep the retry and new-release instructions. This is a wording correction only; no change to the deployment decision or recovery sequence.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- A skipped pull-request job is not proof of migration. Only the push to `main` runs the staging job. A skipped entry alone refuses, and one beside a genuine success does not mask it.
- Job-name collisions: the repository has one job named `Migrate the staging database`. The decision checks both the name and the `github-actions` app. An unrelated app or job cannot supply a pass.
- A success cannot override a failure or unfinished run in the returned set. Reading every historical attempt instead of the latest results would also count superseded failures against a successful retry.
- A failed API call or a nonzero CLI exit cannot silently continue through the shell pipeline. Both failures stopped the extracted step. The existing pre-release and extension guards remain in place; neither path acquires a new production dependency.
- A missing job URL is legitimate. The command supplies a reason and recovery instructions even when there is no job. Do not require a URL or change the CLI to fix the runbook.

## Minor / nits

None beyond finding 1.

## Test quality

22 new cases: 18 decision and input cases, 3 CLI cases and 1 workflow wiring case. The wiring assertion failed on the base YAML. The other 21 have no callable base implementation; all failed an assertion under at least one control. No removal-only, self-fulfilling, call-only or copy tests found. The YAML test checks the name and dependency, not shell execution; the separate shell check above exercised the actual command.

## Before opening the PR

- **CI readiness:** Release tests, package typecheck, targeted lint and the branch publication check passed. Hosted CI remains the check for the wider workspace.
- **Commit hygiene:** Only this report was added during review. No implementation edits, staging or commits.
- **Likely reviewer ask:** A staging job that never ran has no job page to link to. The release still fails closed and explains what to do.

## Verdict

Ready to open a PR with one optional documentation follow-up. Zero CRITICAL, HIGH or MEDIUM findings; one LOW. No blocking changes.

## Remediation — 2026-12-27

| Finding | Commit                          | Proof                                                                        | Comments added | Verify verdict |
| ------- | ------------------------------- | ---------------------------------------------------------------------------- | -------------- | -------------- |
| 1       | the commit that adds this table | read against the check's messages: only the ones that name a job hold a link | 0              | wording only   |
