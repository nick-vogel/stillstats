# Pre-PR review: compute-wins-ci-docs-only Recheck of CI after retargeting (adversarial)

**Branch:** `compute-wins-ci-docs-only` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, Merge pull request #923 from nick-vogel/release-2026.12.30)
**Reviewed at:** HEAD `67b6e945dba9ba13314129049c124f8a0113a218` (stillstats-ci-docs-only pre-PR review 3 finding 1: reuse only the checks of a run against main) + 0 files with uncommitted changes, 12 files total, +1032 / −12
**Delta under review:** Only the HEAD fix above, 4 files, +45 / −19, since `a61a524b52502483add8004d154915d05ab7c348` (stillstats-ci-docs-only adversarial review 1), which added [review 3](pre-pr-review-3.md).
**Reviewed against:** Review 3 finding 1 and [the brief](../stillstats-ci-docs-only/brief.md).
**Date:** 2026-12-31
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                | Method                                                                                                                                                                                              | Result                                                                                                                                                                               |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Scope                | Checked the remote, repository instructions, clean status, commit objects and subjects after review 3.                                                                                              | Review 3 has no closure table. Only the fix for finding 1 matched the commit search.                                                                                                 |
| 1. Retarget          | Ran `node docs/reviews/compute-wins-ci-docs-only/repro/ci-retarget.mjs` on the parent in a temporary folder and on HEAD. Repeated the decision with an explicit feature plan.                       | Held. Both cases skipped work on main before the fix and ran it on HEAD.                                                                                                             |
| 2. Reuse and refusal | Passed the same five sets of prior results through both versions of `docsOnly` on a docs push to a code PR.                                                                                         | Held. Both reused successful main checks with successful or skipped images. Both ran everything for a failed duplicate suite, an unfinished duplicate image check or missing images. |
| Regression tests     | Ran the HEAD planner tests against the parent planner and workflow, then ran `pnpm exec vitest run --config vitest.tooling.config.ts scripts/ci-plan.test.mjs` on HEAD.                             | The four new target refusals and workflow name assertion failed on the parent. All 33 tests passed on HEAD.                                                                          |
| Workflow             | Ran `actionlint .github/workflows/ci.yml`, `pnpm test packages/releases/test/staging-migration-check.test.ts` and `node --test docs/reviews/compute-wins-ci-docs-only/repro/ci-plan-gaps.test.mjs`. | Lint passed, 19 staging tests and 4 prior regression cases passed.                                                                                                                   |
| Tooling              | Ran `pnpm test:tooling` again with the default settings on Node 24.22.1.                                                                                                                            | All 323 tests passed across 15 files. Earlier attempts hit five-second timeouts in different private-term and lint fixture tests, including one timeout with a single worker.        |

**Overall:** The planner now runs the full suite and images after the reported change of target. The fix checks the branch recorded in plan names. The runs used local fixtures and establish the reported case only. They do not establish a match by PR number, base SHA or check suite on hosted runs.

## Prior-review closure

One fixed, none partially fixed and one untouched. Finding 1 (MEDIUM) is closed for the reported trigger. Finding 2 (LOW), the rewritten docs branch, has no matching fix commit and remains a follow-up outside this recheck.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: 1. The preserved retarget case and the same change with a feature plan both required a full run.
- held: 2. The five control cases kept their previous decisions.

## Verdict

No proven break in the fix. 0 CRITICAL, 0 HIGH, 0 MEDIUM and 0 LOW in scope.
