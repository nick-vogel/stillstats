# Pre-PR review: compute-wins-ci-docs-only Skip unchanged CI work (adversarial)

**Branch:** `compute-wins-ci-docs-only` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, Merge pull request #923 from nick-vogel/release-2026.12.30)
**Reviewed at:** HEAD `0d2ea410c3999156b0e307dc4416fd73efc3cd06` (stillstats-ci-docs-only pre-PR review 2) + 0 files with uncommitted changes, 9 files total, +828 / −12
**Reviewed against:** `docs/reviews/stillstats-ci-docs-only/brief.md` (no issue), AGENTS.md, repository and global review rules, ADRs 0010 and 0018
**Date:** 2026-12-31
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                  | Method                                                                                                                                                                          | Result                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Checkout               | Verified origin, instructions, commit objects, merge base and clean status.                                                                                                     | CI workflow, planner, tests, deploy and merge docs, brief and three review artifacts.                                                      |
| Callers                | Searched for the planner, its exports, check names and job outputs.                                                                                                             | One workflow calls the script. Tooling tests import it. The two descriptive documents have no execution or concurrency paths of their own. |
| Tooling                | Ran `pnpm test:tooling`, then the planner file separately on Node 24.                                                                                                           | 318 passed across 15 files, including all 28 planner tests. All 28 also passed separately.                                                 |
| Workflow               | Ran `actionlint .github/workflows/ci.yml`. Evaluated the relevant string and boolean expressions locally and ran the check step with Bash.                                      | Lint passed. No hosted Actions run, registry push or staging deployment. API replies below are fixtures.                                   |
| 1. Retarget            | Ran the planner before and after changing the target of a code PR, then checked the resulting skip through the workflow.                                                        | Broke. The new target skips all three jobs and the check exits 0 with green tooling.                                                       |
| 2. Required check      | Ran the actual check shell for 192 combinations of plan output and three job results, including missing output.                                                                 | Held. Only the intended pair of results with successful tooling passed for each output.                                                    |
| 3. Staging             | Passed a main push to the planner. Exercised 48 local migration and deployment conditions across refs, cancellation and upstream outcomes with a failed plan and absent output. | Held. Main still selects images. Each staging step requires its own predecessor to succeed.                                                |
| 4. Concurrent results  | Mixed completed successes with failures, cancellations, queued and running duplicates in both orders and supplied an incomplete page.                                           | Held. No reuse.                                                                                                                            |
| 5. File boundaries     | Ran the classifier on mixed files, renames, release content, Unicode, newlines and lists of 0, 1, 299, 300, 301 and 500 files.                                                  | Held. Only nonempty lists of fewer than 300 docs passed.                                                                                   |
| 6. Unavailable answers | Injected a timeout error, 403 and truncated JSON at each of the three requests in separate CLI processes.                                                                       | Held. All nine warned and wrote `docs_only=false`.                                                                                         |
| 7. Normal decisions    | Exercised a new docs PR, consecutive docs pushes including skipped images, and a divergent push on a code PR.                                                                   | Held. The first three skipped expensive work. The divergent push ran it.                                                                   |
| 8. Rewritten docs      | Supplied a divergent push whose cumulative diff is still docs alone.                                                                                                            | Broke. The planner never requested the push comparison.                                                                                    |

**Overall:** A change of target can let a code PR reuse checks from a different merge. A separate shortcut misses a force push when the cumulative diff contains only docs. Fix the target check before merging.

## Confirmed Issues

### 1. A docs push can reuse a green merge against another base — MEDIUM

- **Location:** `scripts/ci-plan.mjs:39-50,54-65`
- **Attribution:** Introduced. The base has no planner. Its workflow at lines 32-34, 113-115 and 217-220 ran the matrices and images on every PR. The history search for `export function passedBefore` finds `2c9850a1` (Leave the suite and the images out of CI when only docs changed).
- **Real-world trigger:** A topic branch starts at current main. A PR into a feature branch passes because that branch supplies a change the topic's test requires. The author changes the target to main and pushes a review document. Main is already an ancestor of the topic. The up-to-date rule cannot detect the missing feature change.

**Evidence**

```js
if (base.ref !== 'main') return false
```

```js
const named = runs.filter((run) => run.name === name && run.app?.slug === 'github-actions')
```

**Failure mode**

The guard checks the current target only. [GitHub runs a PR against its merge result](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#how-the-merge-branch-affects-your-workflow). [Changing the base](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/changing-the-base-branch-of-a-pull-request) leaves the topic commit available, and the default PR triggers omit edits. The fixture gives both completed checks the earlier feature base. The planner printed `featureRunSkipped: false, mainRunSkipped: true`. With that output, both matrices and images were omitted locally and the required shell exited 0. [GitHub accepts a skipped job as a required check](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions). This proves the planning decision with simulated replies. No live merge was attempted.

**Recommended fix**

Record the PR number, base ref and base SHA at run time in the non-required plan job's display name. [Job names can use the GitHub context](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#context-availability). For reuse, require a successful matching plan and both required results from the same [check suite on the prior commit](https://docs.github.com/en/rest/checks/runs#list-check-runs-for-a-git-reference). Require the current PR number and main base SHA to match. Run everything when that evidence is missing or ambiguous. Keep rejecting any conflicting required result.

**Remediation brief**

- **Design intent:** A docs push may carry forward evidence for unchanged code. Tie that evidence to the merge tested at the time. A current target alone cannot establish the old target.
- **Full surface:** Record the context at `.github/workflows/ci.yml:29-37`. Pass it through `scripts/ci-plan.mjs:54-65` to the check reader at lines 39-50. Extend fixtures and positive and negative cases at `scripts/ci-plan.test.mjs:13-22,53-127` for matching, mismatched, absent and split evidence. Update `docs/deploy.md:13,17` and `docs/merge-rules.md:18-21` to describe reuse.
- **Must preserve:** Keep the names at `.github/workflows/ci.yml:217,248`, the jobs at lines 59, 141, 190-192, 216-236 and 250, and the planner tests for red or unfinished duplicates, pagination, permitted skipped images, successive green docs pushes and API failure. A missing marker on an older run costs a full run. A failed read still warns and selects the full run.
- **Do not touch:** The staging chain and the check shell passed attacks 2 and 3. No write access or new deployment step is needed.
- **Proof:** From the root run `node docs/reviews/compute-wins-ci-docs-only/repro/ci-retarget.mjs`. It fails with `true !== false` on this head. After the fix it must exit 0. Keep a positive case with matching evidence in the tooling tests so disabling reuse cannot pass.

### 2. A rewritten docs branch skips the force-push check — LOW

- **Location:** `scripts/ci-plan.mjs:60-64`
- **Attribution:** Introduced. The base workflow ran every PR. The history search for `if (changesOnlyDocs(await get` in the planner finds `2c9850a1` (Leave the suite and the images out of CI when only docs changed).
- **Real-world trigger:** A contributor amends the only commit on a docs branch and replaces the old tip. Both tips change the same document relative to main. The new tip does not descend from the old one.

**Evidence**

```js
if (changesOnlyDocs(await get(`compare/${base.sha}...${head.sha}`))) return true
if (event.action !== 'synchronize' || !event.before) return false
```

**Failure mode**

The run requested only `compare/base...new` and returned true. The old-to-new comparison was divergent. The brief's line 13 explicitly requires full work after a force push, which the planner header also promises. I applied that exception to line 11's general docs rule. Only docs changed in this case, so the run demonstrates a contract mismatch without an untested code change.

**Recommended fix**

For a synchronization, validate the old tip and the forward docs comparison before taking any shortcut. Check the preceding results with finding 1's evidence. Reserve the cumulative docs shortcut for opening or reopening a PR. If an answer is absent, incomplete or unavailable, run everything.

**Remediation brief**

- **Design intent:** The cumulative PR diff describes what would merge. Only the push comparison can establish ancestry for a synchronization.
- **Full surface:** Reorder `scripts/ci-plan.mjs:54-65`. Add divergent and forward docs-only cases at `scripts/ci-plan.test.mjs:86-128`, including missing prior state and red prior results. Keep the distinction explicit at `docs/deploy.md:17` and `docs/merge-rules.md:18-21`.
- **Must preserve:** Keep the main target guard, normal opened and reopened docs decisions, green forward pushes, rename and size checks, and the CLI warning and full-run fallback at `scripts/ci-plan.mjs:79-91`. A failed push comparison must never fall through to the cumulative shortcut. Reuse each comparison at most once.
- **Do not touch:** The file classifier and ordinary code-PR decisions passed attacks 5 and 7. The workflow's concurrency settings need no change.
- **Proof:** From the root run `node docs/reviews/compute-wins-ci-docs-only/repro/ci-rewritten-docs.mjs`. It fails with `true !== false` and must exit 0 after the change.

## Reviewed and Dismissed

- held: 2. Executed the check shell for all 192 combinations. An unplanned skip or unsuccessful tooling never passed.
- held: 3. Evaluated main, PR and other-ref staging conditions with a failed plan. Only a successful predecessor on an uncancelled main push allowed each step.
- held: 4. A bad or unfinished duplicate in either order, or an incomplete page, prevented reuse.
- held: 5. Mixed lists, moved code, release files and oversized lists required full work. Ordinary docs passed.
- held: 6. Each of nine API failures emitted a warning and a full-run output.
- held: 7. A new docs PR and green docs pushes qualified. A divergent push on a code PR did not.

## Verdict

0 CRITICAL, 0 HIGH, 1 MEDIUM and 1 LOW. Finding 1 blocks merge. Finding 2 is a follow-up.
