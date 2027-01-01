# Pre-PR review: compute-wins-incremental-typecheck Keep type checks warm (adversarial)

**Branch:** `compute-wins-incremental-typecheck` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, "Merge pull request #923 from nick-vogel/release-2026.12.30")  
**Reviewed at:** HEAD `e4a4ad8988a015e892bcdd47682123a78808db8f` (stillstats-incremental-typecheck pre-PR review 2) + 0 uncommitted or untracked files, 7 files total, +491 / −90  
**Reviewed against:** `docs/reviews/stillstats-incremental-typecheck/brief.md` (no issue), `AGENTS.md`, ADR 0010, the repository and global rules, and `docs/merge-rules.md`  
**Date:** 2026-12-31  
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                    | Method                                                                                                                                                                                                               | Result                                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout                 | Confirmed origin, loaded instructions, branch, merge base, commit objects and starting status.                                                                                                                       | Clean Stillstats checkout. The branch and brief directory have different names.                                                                             |
| Setup                    | Used temporary archives of both commits with Node 24.22.1 and pnpm 10.13.1. Ran `pnpm install --offline --frozen-lockfile` in each.                                                                                  | Both passed. Base selected TypeScript 7.0.2 and HEAD selected 7.1.2.                                                                                        |
| Tooling                  | `pnpm test:tooling --no-cache`                                                                                                                                                                                       | 290 passed.                                                                                                                                                 |
| Graders                  | `pnpm test:evals --no-cache`                                                                                                                                                                                         | 194 passed.                                                                                                                                                 |
| App consumers            | `pnpm test --no-cache apps/web/src/client-settings.test.ts apps/web/src/account-menu.test.ts apps/site/src/analytics-request.test.ts`                                                                                | 12 passed. The full application suite was outside this pass.                                                                                                |
| Global declarations      | Ran `node docs/reviews/stillstats-incremental-typecheck/repro/global-scope-stale-cache.mjs`. As a negative control, used the base archive with HEAD's compiler options and pointed the same probe at that archive.   | Held. All five cases failed with 7.0.2 and passed with 7.1.2.                                                                                               |
| Shared type              | Changed the shared client settings version from string to number. Compared sorted diagnostics twice warm and once cold per consumer, then restored it.                                                               | Held. Web, site and API each exited 2 on all three runs with matching diagnostics per app. Each passed warm after repair.                                   |
| Export map               | Redirected the API types package's root export to its client settings module without editing consumers.                                                                                                              | Held. Site failed identically twice warm and once cold, then passed after restoration.                                                                      |
| Independent test project | Added a Unicode-named file with a bad assignment under the web test directory. Checked both configs and deleted the file.                                                                                            | Held. Only the test config failed with TS2322 on both warm runs and cold. Deletion cleared it.                                                              |
| Changed options          | Primed a clean API types project with an unused local, then enabled the inherited unused-local check.                                                                                                                | Held. TS6133 twice warm and once cold. Restoring the option cleared it.                                                                                     |
| Simultaneous writers     | Started two compilers on the same changed API types project, then ran a third after both finished.                                                                                                                   | Held. All three reported TS2322.                                                                                                                            |
| Interrupted write        | Truncated an error-bearing cache halfway through, repeated the check, deleted the cache and checked cold.                                                                                                            | Held. All three reported the same assignment error. Removing the faulty file cleared it.                                                                    |
| Caller coverage          | Traced the recursive script and all package scripts. Compared `tsc -p` file sets using `--listFilesOnly` after extension preparation on each revision. Normalized compiler versions and the WXT peer directory hash. | Held. All 22 configurations across 19 workspaces matched.                                                                                                   |
| Cold start and CPU       | Timed consecutive `pnpm typecheck` calls with `/usr/bin/time -p` after a fresh install without project caches. Checked the tooling workflow at lines 171 to 180.                                                     | Held. Both passed. One local pair took 20.56 then 12.34 CPU seconds (user plus system). Each config had its own file. CI has no step restoring those files. |
| Firefox sources          | Ran `pnpm --filter @creator-analytics/extension exec wxt zip -b firefox --mv3` with empty stand-ins for the missing private font files and licence in the temporary archive. Inspected both ZIP directories.         | Held. No cache or node_modules entry among 129 source entries or 21 extension entries. This checked inclusion only.                                         |
| Git and lint inputs      | Ran `git check-ignore` on the 22 paths, checked the file list used by the Limits script and inspected the verbose Biome file list.                                                                                   | Held. Git ignored all 22. Neither lint input list contained build information. The Limits script passed separately.                                         |
| Required lint gate       | Ran `pnpm lint`, isolated the single error with Biome, then checked a formatted copy in scratch.                                                                                                                     | Broke. The new review table fails formatting. The isolated check and whole-tree Biome check both passed in scratch after formatting.                        |
| Image contents           | Inspected both Dockerfiles and the build context exclusions.                                                                                                                                                         | Cleared. Neither image runs the type check and both exclude the files before copying. No image build.                                                       |

**Overall:** The warm check used less CPU in the measured pair and caught the same errors as cold checks in the probes. The branch still fails required lint before CI reaches the type check. Format the affected table and rerun the gate.

## Confirmed Issues

### 1. The required lint job stops at a review table — MEDIUM

- **Location:** `docs/reviews/stillstats-incremental-typecheck/pre-pr-review-2.md:14-22`
- **Attribution:** Introduced. The path is absent from the merge base. A history search for the verification heading on that path first finds the reviewed HEAD, `e4a4ad89` (stillstats-incremental-typecheck pre-PR review 2).
- **Real-world trigger:** Every local full lint run on this checkout hits the same formatting error. The pull request tooling job uses that command.

**Evidence**

```text
docs/reviews/stillstats-incremental-typecheck/pre-pr-review-2.md format
Formatter would have printed the following content:
Checked 1 file in 5ms. No fixes applied.
Found 1 error.
```

**Failure mode**

The table's column padding differs from the repository formatter's output. The root command exits 1 before running the Limits check. The required tooling job runs this command before type checking.

**Recommended fix**

Run `pnpm exec biome format --write docs/reviews/stillstats-incremental-typecheck/pre-pr-review-2.md` and keep only the table alignment change. In a temporary copy the formatter changed lines 14 to 22 only and preserved all cell text.

**Remediation brief**

- **Design intent:** The repository checks Markdown in the same lint step as source code. Keep the review record intact and let the existing formatter align the table.
- **Full surface:** Only `docs/reviews/stillstats-incremental-typecheck/pre-pr-review-2.md:14-22` needs editing. The callers are `package.json:11` and `.github/workflows/ci.yml:179-180`. The required job depends on tooling at `.github/workflows/ci.yml:191`.
- **Must preserve:** All headings, evidence, cell values and the ordering of the lint and Limits checks. Repeat the focused check and `pnpm lint`. If either still fails, keep the gate red and surface the diagnostic.
- **Do not touch:** The compiler configuration, dependency versions, CI steps and ignore rules. The coverage and lint input checks below ruled them out.
- **Proof:** Run `sh docs/reviews/compute-wins-incremental-typecheck/repro/lint-review.sh` from the root. It exits 1 at HEAD and 0 on the formatted copy.

## Reviewed and Dismissed

- held: The five global declaration cases reproduced the old failure and all passed on the locked compiler.
- held: The shared type change broke each tested consumer until repaired, including the second warm run.
- held: Redirecting a package export invalidated site diagnostics without a consumer edit.
- held: The web and test projects kept separate results through file creation and deletion.
- held: A change to inherited checking options invalidated cached success.
- held: Two concurrent writers and the following reader reported the same error.
- held: A half-written cache did not hide an error or leave it behind after repair.
- held: All 22 config file sets matched the base after normalizing dependency locations.
- held: A fresh install started cold and the second full run used less CPU in the measured pair.
- held: Neither Firefox archive contained build information with the caches present.
- held: Git and both lint inputs excluded the generated files.
- cleared: `.dockerignore:2,6` excludes dependency trees and build information for both root build contexts. Neither Dockerfile creates a new type-check cache.

## Verdict

One MEDIUM merge blocker, no CRITICAL, HIGH or LOW findings. Restore green lint before merge. No proven break in incremental type checking.
