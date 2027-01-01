# Pre-PR review: Stillstats production flag suite in CI (adversarial)

**Branch:** `compute-wins-flag-suite-in-ci` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, Merge pull request #923 from nick-vogel/release-2026.12.30)  
**Reviewed at:** HEAD `88e9a6d6adeb5de2f5dfe5aecd643104d9bcd922` (stillstats-flag-suite-in-ci pre-PR review 1), clean start, 3 files, +86 / −0  
**Files:** `AGENTS.md` (+2), `docs/reviews/stillstats-flag-suite-in-ci/brief.md` (+22), `docs/reviews/compute-wins-flag-suite-in-ci/pre-pr-review-1.md` (+62, review record excluded from the attack)  
**Reviewed against:** `docs/reviews/stillstats-flag-suite-in-ci/brief.md`, repository rules and `docs/merge-rules.md`  
**Date:** 2026-12-31  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                        | Method                                                                                                                                                   | Result                                                                                                                                                                                                                    |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup                                        | Checked origin, branch, instructions, merge base, commit objects and starting status. Ran `pnpm --silent flags check`.                                   | Stillstats, clean tree, both files valid for all three flags.                                                                                                                                                             |
| Missing merge requirement                    | Read the effective rules for `main` and matched the required name to `.github/workflows/ci.yml:189-207`.                                                 | Held. Strict checks require “Lint, type check and test”, which needs the flag matrix.                                                                                                                                     |
| Failed or interrupted matrix                 | Ran the actual aggregate shell block under Bash with the other jobs green.                                                                               | Held. Failure, cancellation, skipped and empty results each failed. Success passed.                                                                                                                                       |
| A shard finishes late                        | Compared the last flag shard finish with the aggregate start in 20 successful PR runs using this workflow.                                               | Held. The aggregate started after all eight in every sample.                                                                                                                                                              |
| A consumer falls outside the second run      | Searched for environment readers and harness imports. Applied the real `shardsOf` to tracked API, web and site tests.                                    | Held. All 234 files appeared exactly once across eight groups.                                                                                                                                                            |
| Invalid flags or default drift               | Ran `pnpm test packages/api-types/test/suite-flags.test.ts apps/api/src/flags-command.test.ts` with the variable unset.                                  | Held. 26 passed. One Node 24 setup attempt lost its Postgres container before tests started. The unchanged retry passed.                                                                                                  |
| Every flag off                               | Ran the workflow's production step on copied files before and after switching all flags off with the real command implementation.                        | Broke the unconditional suite claim. Both configurations passed validation. Only the first selected the rerun.                                                                                                            |
| Single-file diagnosis                        | Ran `STILLSTATS_SUITE_FLAGS="$(jq -c . apps/api/flags/production.json)" pnpm test apps/web/src/app-screens.test.ts`.                                     | Held. One file, 160 passed.                                                                                                                                                                                               |
| Timing                                       | Measured first flag shard start to last finish for the 20 most recent successful PR runs in the sample with the same workflow file, Dec 30 to Jan 1 UTC. | Held as a rough estimate per shard. Median 67 s across 160 shards, 91.5 s across 20 full matrices (74 to 157 s). [This head](https://github.com/nick-vogel/stillstats/actions/runs/53066925819) took 82 s for the matrix. |
| Conflicting instructions or lost plain check | Searched active rules and docs for production test instructions and compared workflow, test configuration and merge rules with the base.                 | Held. No competing local command. The plain pre-commit requirement remains in force.                                                                                                                                      |

**Overall:** The merge still waits for the production check. With all flags off, the ordinary shards already exercise production's values. The new guidance promises an extra run in that case. The local tests were targeted to the changed instruction. No full local suite was run for this review.

## Confirmed Issues

### 1. The instructions promise a second test run when every flag is off — LOW

- **Location:** `AGENTS.md:9`
- **Attribution:** Introduced. The base's Tests section ends at line 7. Searching the branch history with `git log -S'job runs it on every pull request' origin/main..HEAD -- AGENTS.md` locates `14c563b2` (Tell agents that CI runs the suite under production's flag values).
- **Real-world trigger:** A maintainer switches off the last enabled flag as described in `docs/deploy.md:68`. An agent investigating that PR expects a separate suite result and sees a skipped step.

**Evidence**

`AGENTS.md:9` says “Its `flag-values` job runs it on every pull request”. The workflow sets `differs=true` only when at least one production flag is true. Lines 157 to 159 then apply that condition.

```yaml
- name: Run the flag-dependent suites with production's flag values
  if: steps.production.outputs.differs == 'true'
  run: pnpm test apps/api apps/web apps/site --shard=${{ matrix.shard }}/${{ strategy.job-total }}
```

**Failure mode**

The valid all-off file produced no `differs` output. The rerun was skipped. The repro also established that these values equal the ordinary harness defaults. The consequence is confusion when reading CI, with no lost coverage.

**Recommended fix**

Replace the new paragraph with the following wording.

> Leave the production flag suite (`STILLSTATS_SUITE_FLAGS`) to CI. Every pull request waits for the `flag-values` check before merge. When any production flag is on, the check reruns the API, web and site tests in roughly a minute and a half. Otherwise the plain suite already covers those values. Run a single file locally with production values to investigate a failure in that check.

**Remediation brief**

- **Design intent:** The job validates both files on every PR. The registry defaults are all false. The second run only adds coverage when a production flag is on. The required aggregate rejects unsuccessful results.
- **Full surface:** Change only `AGENTS.md:9`. The existing description in `docs/deploy.md:65` matches `.github/workflows/ci.yml:134-159` and `packages/api-types/test/testing.ts:27-55`.
- **Must preserve:** Leave the second suite to CI, allow one-file diagnosis, keep the plain local pre-commit suite, name the variable and job, give approximate elapsed time and explain the merge requirement. Keep registry validation unconditional even when every flag is off.
- **Do not touch:** CI, the merge rules, the registry or either values file. The aggregate and the default tests passed the checks below.
- **Proof:** From the root run `bash docs/reviews/compute-wins-flag-suite-in-ci/repro/flag-step.sh`. It uses temporary copies throughout. Compare “Production suite runs” for the current values and “Production suite skipped” for all-off against the revised paragraph. Both outcomes should stay the same.

## Reviewed and Dismissed

- held: The live strict checks on main require the aggregate that depends on the flag matrix.
- held: The aggregate shell block rejected every tested result except success.
- held: In all 20 matching runs the aggregate started after the last flag shard finished.
- held: All current production-value readers are in scope and the eight groups covered every targeted file exactly once.
- held: The plain parser and command tests passed with the environment override absent.
- held: The single-file command ran only the requested web file with production values.
- held: The rough minute estimate fits individual shards. The recommended wording gives the full matrix time because that is what an agent waits for.
- held: No other active rule directs a local second run. The workflow, merge rules and plain pre-commit obligation are unchanged.

## Verdict

One LOW follow-up. Zero CRITICAL, HIGH or MEDIUM findings. No merge blocker from this pass. Nick decides whether the shared instruction lands.
