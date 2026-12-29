# Pre-PR review: stillstats#882 Recheck worker stop and duplicate signal fixes

**Branch:** `stillstats-882-start-with-node` vs `origin/main` (merge-base `eca1fc7f2883d9abad421acdd6db9d8f3aa328ad`, "Merge pull request #867 from nick-vogel/release-2026.12.28")
**Reviewed at:** HEAD `38746e6c208ffdbf901b589345c44b918285d4b9` ("stillstats#882 Format the review doc") + 0 files with uncommitted changes, 13 files total vs merge-base (+655 / −13; 9 files, +299 / −13 excluding `docs/reviews/`)
**Delta under review:** Recheck of [pre-pr-review-1.md](pre-pr-review-1.md) (added at `9cc3ddd9a8c7ae6acc6b4092c9aff39b71bc52fe`, "stillstats#882 pre-PR review 1"). The commit search matches the closure table: `3660695ead7ca70622b23aab0b2bc424f5032bfd` ("stillstats#882 pre-PR review 1 finding 1: a stop counted finished jobs as cut off when pg-boss was slow") and `3214144ca1bb363dbc29a0823df1426fc9ce8448` ("stillstats#882 pre-PR review 1 finding 2: a second stop signal cut off the running job or crashed the stop"), 4 files total (+131 / −17).
**Reviewed against:** `docs/reviews/stillstats-882/pre-pr-review-1.md` (findings 1 and 2, closure table, and approach decisions), `nick-vogel/stillstats#882`, `AGENTS.md`, `.claude/rules/{public-repository,testing}.md`, `~/.claude/rules/tests-can-go-red.md`, and `~/.claude/docs/review/recheck.md`.
**Date:** 2026-12-28
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                        | Method                                                                                                                                                                                                                 | Result                                                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Recheck surface                              | `git log --reverse --format='%H %s' "$DOC_AT"..HEAD --grep "pre-PR review 1 finding"` after `9cc3ddd9`, compared against `pre-pr-review-1.md` closure table, and `git status --porcelain`                              | Exact match (`3660695e`, `3214144c`); clean working tree; 4 files (+131 / −17)                                 |
| Preserved repros (Findings 1 & 2)            | `pnpm exec vitest run --config docs/reviews/stillstats-882/repro/vitest.config.ts docs/reviews/stillstats-882/repro/stop-near-deadline.test.ts docs/reviews/stillstats-882/repro/worker-duplicate-signal.test.ts`      | Passed: 2 files, 2 tests (`stop-near-deadline.test.ts` 1/1, `worker-duplicate-signal.test.ts` 1/1)             |
| Regression & existing worker suites          | `pnpm exec vitest run apps/worker` and targeted `pnpm exec vitest run apps/worker/test/stop.test.ts apps/worker/test/worker.test.ts`                                                                                   | Passed: 8 files, 108 tests (`stop.test.ts` 5/5, `worker.test.ts` 4/4)                                          |
| Parent-vs-HEAD idle slow-stop comparison     | Loaded `git show 3660695e^:apps/worker/src/stop.ts` into a temporary directory via `mktemp -d` and ran zero-running-job stop with slow `registrar.stop()` (`400 ms` > `waitMs: 250`) against both parent and HEAD      | Parent falsely exited `[1]` with `poolEnded: false`; HEAD returned `{ lines: [], exits: [], poolEnded: true }` |
| Single `SIGTERM` preservation                | Spawned `apps/worker/src/worker.ts` against Postgres in a temporary Vitest harness, waited for `"Job worker started"`, sent one `SIGTERM`                                                                              | Passed: `{ code: 0, signal: null, err: '' }`                                                                   |
| Failed stop rejection propagation            | Verified in Node v26.3.0 that returning a rejected `.finally(...)` promise from a `process.on('SIGTERM', fn)` listener still terminates with unhandled rejection (`exit=1`)                                            | Confirmed: returning `stopping` does not swallow a failed stop                                                 |
| Lint, typecheck, and private terms           | `pnpm lint`, `pnpm exec biome check apps/worker/src/stop.ts apps/worker/test/stop.test.ts apps/worker/src/worker.ts apps/worker/test/worker.test.ts`, `pnpm typecheck`, `pnpm check:private --range origin/main..HEAD` | All exited 0; 0 diagnostics on the 4 touched files; 19/19 workspace projects typechecked cleanly               |
| Full repo test suite & Docker/Dokploy checks | Not rerun in this recheck of 2 worker fixes (`apps/worker` full suite of 108 tests passed)                                                                                                                             | Left to CI and pre-merge check (see Needs Further Investigation A)                                             |

**Overall:** Both MEDIUM blockers from `pre-pr-review-1.md` are closed and verified by execution against real Postgres, `pg-boss`, and the real `apps/worker/src/worker.ts` process. Neither fix introduced a regression on the worker's stop path or existing worker suites. Finding 3 (LOW comment hygiene in `docs/deploy.md`) remains deferred out of this remediation round, and review 1's pre-merge container/Dokploy checks remain to confirm before merging.

## Prior-review closure

Two fully fixed, zero partial, one untouched (deferred), zero closed through documentation alone.

- **1 (MEDIUM), closed** (`3660695e`). `stopWorker` now drains registered queues via `boss.getWipData()` + `boss.offWork(name, { wait: true })` raced against `waitMs`, inspects `boss.getWipData().some(({ count }) => count > 0)` right after the race, and shuts `pg-boss` down with `boss.stop({ graceful: false })`. Both the preserved repro (`repro/stop-near-deadline.test.ts`) and the new unit tests in `apps/worker/test/stop.test.ts` pass, and the parent-vs-HEAD scratch test confirms an idle worker with slow `registrar.stop()` also closes cleanly instead of falsely exiting 1.
- **2 (MEDIUM), closed** (`3214144c`). `apps/worker/src/worker.ts` now shares one `stopping` promise across `SIGTERM` and `SIGINT` via `process.on`, removing both listeners in `.finally(...)`. Both the preserved repro (`repro/worker-duplicate-signal.test.ts`, covering `SIGTERM` + `SIGINT`) and the new regression test in `apps/worker/test/worker.test.ts` (covering `SIGTERM`, `SIGTERM`, `SIGINT` while a `feedbackRetention` job is held open by a table lock on an isolated `migrationDatabase`) pass with `{ code: 0, signal: null, stderr: '' }` and `state === 'completed'`.
- **3 (LOW), deferred.** Comment hygiene at `docs/deploy.md:125` was outside the remediation round's scope and had no fix commit to recheck.

## Approach decisions

- Measure unfinished jobs in `stopWorker` by draining registered queues with `boss.offWork(name, { wait: true })` raced against `waitMs`, checking `boss.getWipData().some(({ count }) => count > 0)` right after the race, and then finishing shutdown with `boss.stop({ graceful: false })`. Two graceful-stop behaviours are intentionally dropped: `bam` background migrations do not run because `startJobRunner` sets `migrate: false` (`packages/database/src/jobs.ts:165`), and any job enqueued by the cron pass during the drain stays queued for the next worker because every registered worker is already stopping.
- Share one idempotent `stopping` promise across `SIGTERM` and `SIGINT` in `apps/worker/src/worker.ts` via `process.on`, returning `stopping` (to satisfy Biome's unused-variable rule) and removing both listeners in `.finally(...)`.
- Test the running worker's stop on the real entry script against an isolated `migrationDatabase`, with a table lock holding the job open (mirroring `apps/api/src/delete-user-races.test.ts`).

## Confirmed Issues

None.

## Needs Further Investigation

### A. Real-container stop verification and Dokploy start-command check (carried from review 1) — confirm before merge

Unchanged since `pre-pr-review-1.md`: confirm the worker Docker image completes a real in-flight `pg-boss` job and exits 0 on `docker stop`, confirm the API Docker image starts, serves `/health`, stops on signal, and runs `pnpm --filter @creator-analytics/database migrate`, and confirm neither staging nor production in Dokploy overrides either image's start command.

## Reviewed and Dismissed

- Returning `stopping` from `onStopSignal` in `apps/worker/src/worker.ts:87` (differs from review 1's recommended diff to satisfy Biome) — verified in Node v26.3.0: `process` does not enable `captureRejections`, so a rejection from `stopWorker` still surfaces as an unhandled rejection and exits non-zero rather than being swallowed.
- Idle registered workers missing from `boss.getWipData()` in `apps/worker/src/stop.ts:28` — verified in `apps/worker/node_modules/pg-boss/dist/manager.js:1433-1438` and `worker.js:61`: every registered worker enters state `'active'` synchronously and stays in `getWipData()` even when `count === 0`, so `offWork` stops idle queues before the drain wait and prevents a cron tick during shutdown from starting a new job on the stopping worker.
- Dropping `pg-boss`'s `bam` background migration grace wait (`boss.stop({ graceful: false })`) — verified at `packages/database/src/jobs.ts:165`: `startJobRunner` passes `migrate: false`, so no background migration runs in the worker.
- `stopWorker` when `waitMs` expires while a job is still running (`apps/worker/src/stop.ts:39-46`) — verified against `pg-boss/dist/index.js:337-365` and `apps/worker/test/stop.test.ts:66-76`: `boss.stop({ graceful: false })` runs `failWip()` (moving active jobs to `retry` and aborting their workers) and `settleCleanups()`, then `stopWorker` logs one warning, calls `exit(1)`, and skips `pool.end()`.
- Single `SIGTERM` natural exit on `apps/worker/src/worker.ts` — verified by execution: exits with `{ code: 0, signal: null, err: '' }`.

## Minor / nits

None in the fixes.

## Test quality

Tests added by the fix commits: 3 across 2 files (`apps/worker/test/stop.test.ts`: 2; `apps/worker/test/worker.test.ts`: 1). All 3 run against real Postgres and `pg-boss` (and `worker.test.ts` runs the real `apps/worker/src/worker.ts` entry process on an isolated `migrationDatabase`). The slow-`registrar.stop()` test and the multi-signal running-job test directly pin the exact red failures of Findings 1 and 2, and the `offWork` rejection test verifies the fallback path puts the active job back into `retry` and exits 1. Zero tautologies or removal-only assertions.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm exec vitest run apps/worker` (108/108), both preserved repros (2/2), and `pnpm check:private --range origin/main..HEAD` are all green on HEAD.
- **Commit hygiene:** Only this review doc was added during the recheck; commit it before pushing if you want the review trail on the branch.
- **Likely reviewer asks:** Real-container `docker stop` mid-job measurement and Dokploy start-command check (Needs Further Investigation A).

## Verdict

**Ready with follow-ups.** Zero CRITICAL, HIGH, or MEDIUM findings remain open, both review 1 blockers (Findings 1 and 2) are closed with no regressions, and the branch is ready to open a PR. Review 1 Finding 3 (LOW comment hygiene in `docs/deploy.md:125`) remains deferred, and Needs Further Investigation A (real-container stop measurement and Dokploy start-command check) remains to confirm before merge.
