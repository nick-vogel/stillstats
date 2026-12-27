# Pre-PR review: stillstats#797 Recheck the timing writer tests

**Branch:** `stillstats-797-api-worker-lines` vs `origin/main` (merge-base `21bd815b`, Merge pull request #792 from nick-vogel/stillstats-671-pick-insert-owner)  
**Reviewed at:** HEAD `40269829` (stillstats#797 record the pre-PR review 1 remediation), 0 uncommitted files, 0 untracked files. Branch total 109 files, +1,480 / −3,435.  
**Delta under review:** Recheck of [pre-pr-review-1.md](pre-pr-review-1.md). The commit search after `9bb98c4f` (stillstats#797 pre-PR review 1) matches the closure table. The only fix is `aeb1aa0b` (stillstats#797 pre-PR review 1 finding 1: restore the tests for the timing writer's close and settled), one test file, +83 / −0.  
**Reviewed against:** [stillstats#797](https://github.com/nick-vogel/stillstats/issues/797), review 1 finding 1 and its approach decision, `AGENTS.md`, `testing`, `public-repository`, `tests-can-go-red` and `tests-state-a-rule`.  
**Date:** 2026-12-27  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check                  | Method                                                                                                                                                                                                            | Result                                                                                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fix scope              | Read the fix diff and compared the parent writer with HEAD byte for byte. Compared the restored cases with the merge-base tests.                                                                                  | Both tests retain their inputs, flush counts, stored rows and cleanup. The writer and existing 28 tests are unchanged.                                          |
| Normal execution       | `pnpm test apps/api/src/request-timing.test.ts`                                                                                                                                                                   | 30/30 passed against Postgres on Node v24.22.1 and v26.3.0.                                                                                                     |
| Preserved proof        | `node docs/reviews/stillstats-797/repro/request-timing-coverage.mjs`                                                                                                                                              | Exited 0. Exposing the child output showed the same shutdown failure twice. See finding 1 below.                                                                |
| Independent comparison | Loaded the parent test from `git show aeb1aa0b^:apps/api/src/request-timing.test.ts` in a temporary directory. Ran each mutation before source transformation with the file cache disabled on both sides.         | Parent passed 28/28 twice. HEAD failed only the intended test each time, 29/30 passing. Discarded an initial cached comparison that ran 28 tests on both sides. |
| Static checks          | `pnpm --filter @creator-analytics/api typecheck`, `pnpm lint`, `pnpm exec biome check apps/api/src/request-timing.test.ts`, `git diff --check aeb1aa0b^ aeb1aa0b`, `pnpm check:private --range origin/main..HEAD` | All exited 0. Repository lint reported warnings. The changed file passed cleanly.                                                                               |
| Wider checks           | Full workspace suite, build, tooling, evals and browser checks                                                                                                                                                    | Not rerun in this recheck of two tests in one file.                                                                                                             |

**Overall:** Both restored tests detect their respective regressions. The fix closed the only blocker and introduced no regression. The saved proof can give false confidence, so closure rests on the two independently observed assertion failures.

## Prior-review closure

One fully fixed, zero partial, two untouched, zero closed through documentation alone.

- **1 (MEDIUM), closed.** Without shutdown guards, the test at `apps/api/src/request-timing.test.ts:1189` saw three flushes instead of one. With a single drain pass, line 1144 saw one flush instead of two. With the unmodified writer the tests also read back the expected routes from Postgres.
- **2 and 3 (LOW), deferred.** The three incomplete type fixtures and the comment cleanup remain in review 1. Neither had a fix commit to recheck.

## Approach decisions

- Keep the two original scenarios and use `Promise.withResolvers` to hold the first flush, as the adjacent batching tests do. Both release it and close the writer in cleanup.

## Confirmed Issues

### 1. The saved proof can report two catches after only one distinct test fails (LOW [outside re-check])

- **Location:** `docs/reviews/stillstats-797/repro/request-timing-coverage.mjs:15-45,53-77`.
- **Attribution:** Introduced by `9bb98c4f` (stillstats#797 pre-PR review 1). The file is absent at the merge-base. The history search for `const mode = process.env.MUTATE_MODE` identifies that review commit alone. The fix left it untouched.
- **Real-world trigger:** A reviewer runs the saved command to check both restored tests. The impact is confined to review evidence.

**Evidence**

```js
          env: { ...process.env, MUTATE_MODE: mode },
          stdio: 'pipe',
        },
      )
      passed = true
    } catch {
      passed = false
    }
```

**Failure mode**

The two processes share a transform whose output depends on the mode. With normal caching both reported the shutdown assertion at line 1189. With caching disabled the second process reported `settled mutation did not apply` and ran zero tests. Both runs printed `PASS` because the script accepts any child failure. Running the replacement on the original source before transformation with caching disabled produced the distinct drain failure at line 1144.

**Recommended fix**

Run the mutation plugin [before Vite's core transforms](https://vite.dev/guide/api-plugin.html#plugin-ordering) with `enforce: 'pre'` and [disable the module cache](https://vitest.dev/config/fsmodulecache) for these subprocesses only. Check the test results for exactly the intended failed assertion in each mode. Fail the proof and show diagnostics on any other outcome.

**Remediation brief**

- **Design intent:** Each run must demonstrate that the test for one writer rule catches a deliberate violation of that rule. A runner error supplies no evidence.
- **Full surface:** In the saved proof, lines 15-45 select and apply the two edits. Lines 53-77 launch each run and classify the result. Lines 83-87 report the combined verdict.
- **Must preserve:** Both edits, real database setup, temporary config cleanup and the nonzero exit for any surviving mutation. An absent result, transform error, unrelated failure or failed setup must also exit nonzero.
- **Do not touch:** The writer, restored tests, shared runner configuration and deferred findings from review 1.
- **Proof:** From the repository root, expose the child output in a temporary copy of the preserved repro. The first run repeated line 1189 and the second accepted a failed transform. After correction both modes must identify their own failed assertion, and a transform failure must fail the proof.

```sh
scratch=$(mktemp -d)
sed "s/stdio: 'pipe'/stdio: 'inherit'/" docs/reviews/stillstats-797/repro/request-timing-coverage.mjs > "$scratch/visible.mjs"
node "$scratch/visible.mjs"
VITEST_FS_MODULE_CACHE=false node "$scratch/visible.mjs"
```

## Needs Further Investigation

None.

## Reviewed and Dismissed

- A false positive from the saved proof could have hidden missing coverage. The separate runs with the original source and an uncached transform produced the expected two different failures. The preceding timer test restores real timers before both cases.

## Minor / nits

None in the fix.

## Test quality

Two tests restored. Both pass against the unchanged writer by design. Each asserts persisted rows as well as the flush count, and each failed under its own mutation. Zero tautologies or removal-only assertions.

## Before opening the PR

- **CI readiness:** The affected suite, API typecheck and lint passed. The full release checks remain separate.
- **Commit hygiene:** Only this review document was added during the recheck.
- **Likely reviewer asks:** Update the PR's line count and list retained audit items with reasons. Excluding review artifacts, the branch removes 2,419 lines net across 106 files (`git diff --shortstat origin/main...HEAD -- . ':(exclude)docs/reviews'`).

## Verdict

**Ready with follow-ups.** Zero CRITICAL, HIGH or MEDIUM findings. No regression from the fix. The LOW proof issue is outside the recheck and does not require another fix round. Review 1 findings 2 and 3 remain deferred.
