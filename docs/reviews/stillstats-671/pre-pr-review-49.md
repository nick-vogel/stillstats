# Pre-PR review: stillstats#671 running worker check (adversarial)

**Branch:** `stillstats-671-running-worker-check` vs `origin/main` (merge-base `cdcd52f6`, Merge pull request #818 from nick-vogel/stillstats-817-revenue-placeholder-change-line)  
**Reviewed at:** HEAD `854b8d006ef498d1e3ecdba36794271cc8104951` (stillstats#671 record the fix of pre-PR review 48), clean start, 21 branch files, +1197 / −14  
**Delta under review:** `pre-pr-review-48.md` at `ed3cc605` (stillstats#671 pre-PR review 48). The subject search and closure table identify one fix, `3ee14d60` (stillstats#671 pre-PR review 48 finding 1: ask for a check by hand after every rollback to an unnamed worker), 6 files, +107 / −65.  
**Reviewed against:** Review 48 finding 1 and its preservation requirements for stillstats#671  
**Date:** 2026-12-27  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                      | Method                                                                                                                                                                                                                                                                                                                                                                                                          | Result                                                                                                                                                                                                                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                      | Verified commit objects and read the fix, the rollback workflow and the worker check's callers. Compared parsed workflow steps with the fix's parent.                                                                                                                                                                                                                                                           | All steps before the selector and all rollback steps through the API check are unchanged. Release, rollback and CI all request a specific version.                                                                                                                               |
| Preserved proof as written | `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/legacy-rollback.config.ts --root . --no-cache --reporter=verbose`                                                                                                                                                                                                                                                                              | Stopped at `repro/legacy-rollback.test.ts:98` before the verdict. The proof reads `worker-check`, which the workflow no longer emits. This is not evidence for or against closure.                                                                                               |
| R1 Wrong legacy worker     | Replayed the same proof with an in-memory transform: read `^names-worker=` instead of `^worker-check=`, require `false` instead of any nonempty value and pass `NAMES_WORKER` instead of `WORKER_CHECK`. Kept the original tags, worker process, test Postgres, API responses and final assertions.                                                                                                             | Held. The rule accepted `2026.12.26`. The API fixture went from `2026.12.27` to the target and its matching commit. With the worker from v2026.12.26.1 still alive, the last step exited 1 and instructed the operator to check the new container and target version in Dokploy. |
| Regression suites          | `pnpm exec vitest run packages/releases/test/rollback-worker-check.test.ts packages/releases/test/rollback-check.test.ts packages/releases/test/rollback-check-cli.test.ts --no-cache --reporter=verbose` and `pnpm exec vitest run --no-cache packages/database/test/running-worker-check.test.ts packages/database/test/feedback.test.ts packages/database/test/open.test.ts apps/worker/test/worker.test.ts` | 24/24 and 48/48 passed, including the four new workflow tests.                                                                                                                                                                                                                   |
| R2 Workflow regression     | Ran the parent and HEAD selector and final shell steps with the same inputs. Followed each output through the job and environment mappings and evaluated the tailnet condition locally. Used local tag contents, HEAD as the named tag, and stand-ins for fetch, HTTP and Docker.                                                                                                                               | Held. Both selected the tailnet and the identical `--version 2026.12.27` command for a named target. With a legacy API and legacy target both skipped the tailnet and Docker and exited 1. A failed target fetch stopped both selectors at 128 with no output.                   |
| R3 Named check regression  | Loaded the parent's poller and session module from a temporary directory and ran both pollers with the same connections and clock.                                                                                                                                                                                                                                                                              | Held. Both accepted the named worker alone at 30 s. At 60 s both rejected an empty set and a named worker alongside an unnamed one, with the same reasons.                                                                                                                       |

**Overall:** The previous API version no longer decides whether an unnamed worker can pass. The rollback now ends with a manual check after API success whenever the target cannot identify its worker. The replay exercised local processes and workflow scripts, not a production deployment.

## Prior-review closure

One fully closed (finding 1, MEDIUM), none partially closed, none untouched. No regression proved.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: R1 — a successful API rollback cannot certify the surviving worker of a different unnamed release.
- held: R2 — named verification, the existing manual path and the pre-deploy fetch failure retained their outcomes.
- held: R3 — the named check still requires a steady target connection and rejects absence or a competing unnamed worker.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings. No merge blocker from this re-check.
