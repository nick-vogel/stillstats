# Pre-PR review: stillstats#882 Start both containers with Node so a deploy lets a running job finish

**Branch:** `stillstats-882-start-with-node` vs `origin/main` (merge-base `eca1fc7f2883d9abad421acdd6db9d8f3aa328ad`, "Merge pull request #867 from nick-vogel/release-2026.12.28")
**Reviewed at:** HEAD `5d1a0f1565fc9244775b0a5d09fc1f3a788a70aa` ("stillstats#882 Start both containers with Node so a deploy lets a running job finish") + 0 files with uncommitted changes, 8 files total, +183 / −11
**Reviewed against:** `nick-vogel/stillstats#882`, `AGENTS.md`, `.claude/rules/{public-repository,testing,row-level-security-tests,youtube-test-limits}.md`, `~/.claude/rules/{measured-claims,tests-can-go-red}.md`, `~/.claude/docs/review/rules/*.md`, `docs/deploy.md`, `README.md`, and `.github/workflows/{ci,release,rollback}.yml`. Fresh whole-branch review (`--fresh`, first pre-PR review on this branch).
**Date:** 2026-12-28
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                                            | Method                                                                                                                                               | Result                                                                                                                                                                |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and tree hygiene                                                           | `git diff --stat`, `git diff --name-status`, `git status --porcelain`, `git log` against local `origin/main` (`eca1fc7f`)                            | Clean working tree; 1 commit (`5d1a0f15`), 8 files (+183 / −11)                                                                                                       |
| Lint and test-limits                                                             | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and `pnpm exec biome check docs/reviews/stillstats-882/repro/`                            | Exit 0; 0 diagnostics on all 8 touched files and all 3 repro files (pre-existing warnings only in unrelated untouched files)                                          |
| Typecheck                                                                        | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                               | Passed across all 19 workspace projects                                                                                                                               |
| Tooling suite (including new Dockerfile guard)                                   | `pnpm test:tooling`                                                                                                                                  | Passed: 13 files, 286 tests (`scripts/images-start-with-node.test.mjs` included)                                                                                      |
| Worker suite (including new stop tests)                                          | `pnpm vitest run apps/worker`                                                                                                                        | Passed: 8 files, 105 tests (`apps/worker/test/stop.test.ts`: 3/3)                                                                                                     |
| Private terms                                                                    | `pnpm check:private --range origin/main..HEAD`                                                                                                       | Exit 0                                                                                                                                                                |
| Real `worker.ts` clean SIGTERM exit                                              | Spawned `apps/worker/src/worker.ts` against Postgres with `GLITCHTIP_DSN` set, waited for `"Job worker started"`, sent `SIGTERM`                     | Passed: exited with code `0`, `signal: null` in 22 ms                                                                                                                 |
| API `SIGTERM` exit code 143 claim                                                | Imported `initErrorTracking` and `@hono/node-server`, checked `process.listeners('SIGTERM')`, sent `SIGTERM`                                         | Verified: 0 `SIGTERM` listeners, process exited with status `143`                                                                                                     |
| `pnpm --filter @creator-analytics/database` from new `WORKDIR`                   | Ran `(cd apps/api && pnpm --filter @creator-analytics/database exec node -e ...)`                                                                    | Passed: resolved workspace root and ran in `packages/database`                                                                                                        |
| Finding 1 repro (`waitRanOut` false positive)                                    | `pnpm exec vitest run --config docs/reviews/stillstats-882/repro/vitest.config.ts docs/reviews/stillstats-882/repro/stop-near-deadline.test.ts`      | **Red on HEAD** (`state === 'completed'`, yet `exits: [1]`, warn logged, `poolEnded: false`); proposed fix verified **green** in scratch run                          |
| Finding 2 repro (duplicate stop signals)                                         | `pnpm exec vitest run --config docs/reviews/stillstats-882/repro/vitest.config.ts docs/reviews/stillstats-882/repro/worker-duplicate-signal.test.ts` | **Red on HEAD** (exit code `1`, `Error: Called end on pool more than once`)                                                                                           |
| Phase 4.5 base-checkout test execution                                           | Not run (`git worktree add` stays out of non-Claude review runs)                                                                                     | Verified against `$BASE` via `git show eca1fc7f:...` for both Dockerfiles and `apps/worker/src/worker.ts`                                                             |
| Full repo Vitest suite (`pnpm test`)                                             | Not run (8 touched files affect only `apps/worker`, Dockerfiles, docs, and `scripts/`)                                                               | Targeted `apps/worker` (105 tests) and `pnpm test:tooling` (286 tests) passed; full 10-shard suite left to CI                                                         |
| Docker image build, real-container `docker stop` run, and Dokploy override check | Not run locally                                                                                                                                      | Covered partly by CI `images` job; real-container stop measurement and Dokploy start-command check remain to confirm before merge (see Needs Further Investigation A) |

**Overall:** The core change is clean and direct: both Dockerfiles start Node from each package's folder with the exact `scripts.start` command, the new Dockerfile test guards against drift and pnpm regressions, `apps/worker/src/worker.ts` exits cleanly with code 0 on a single `SIGTERM`, and the queue retry/expiry numbers in `docs/deploy.md` match the database config and `pg-boss@12.40.0`. Two real MEDIUM defects on the worker's deploy-stop path were proved by execution and should be fixed before opening the PR: `stopWorker` guesses timeouts with a parallel wall-clock timer that falsely logs a warning and exits 1 when every job finished cleanly inside `waitMs`, and `worker.ts` registers independent `process.once` listeners that crash on `SIGTERM` + `SIGINT` and kill the worker mid-drain on a second `SIGTERM`. One LOW doc-hygiene entry cleans up a minor misstatement in `docs/deploy.md`.

## Approach decisions

- Measure unfinished jobs in `stopWorker` by draining registered queues with `boss.offWork(name, { wait: true })` raced against `waitMs`, checking `boss.getWipData().some(({ count }) => count > 0)` right after the race, and then finishing shutdown with `boss.stop({ graceful: false })`, rather than guessing from a parallel `setTimeout` around `boss.stop({ graceful: true })`. This keeps `stopWorker`'s caller contract and `apps/worker/src/jobs.ts` untouched while eliminating false positives from `pg-boss` pre-stop and `registrar.stop()` overhead.
- Share one idempotent `stopping` promise across `SIGTERM` and `SIGINT` in `apps/worker/src/worker.ts` via `process.on` (removing both listeners in `.finally(...)`), so duplicate stop signals neither abort an active drain nor call `pool.end()` twice.
- A running worker's stop is tested on the real entry script, against a `migrationDatabase` of its own, with a table lock holding its job open. Precedent for the database: `apps/api/src/delete-user-races.test.ts`. A Vitest worker's shared database would let the script run jobs other tests left there.

## Confirmed Issues

### 1. `stopWorker` misclassifies completed jobs as timed out when `boss.stop()` overhead pushes total stop time past `waitMs` — MEDIUM

- **Location:** `apps/worker/src/stop.ts:28-39`
- **Attribution:** introduced (`apps/worker/src/stop.ts` is added in `5d1a0f15`; `git show eca1fc7f:apps/worker/src/stop.ts` does not exist)
- **Real-world trigger:** During a deploy stop (`SIGTERM`), a running job finishes near the end of the 8-second wait (within the time `pg-boss` spends awaiting `notifier.stop()`, `manager.stop()`, `timekeeper.stop()`, `boss.stop()` supervision, `navigator.stop()`, and `bam.stop()` before starting its own timer, plus `registrar.stop()` SQL after jobs finish; `apps/worker/src/worker.ts:45` enables both `supervise: true` and `schedule: true`). Even with zero running jobs, slow `boss.stop()` maintenance or database latency crossing 8 seconds triggers the same path. Every running job is recorded as `completed` in Postgres, yet the worker logs `"Job worker stopped before every running job finished"`, skips `pool.end()`, and exits with code 1 instead of 0.

**Evidence** — `apps/worker/src/stop.ts:28-40`:

```ts
  // stop() resolves the same way whether or not the jobs finished. This timer is set before
  // pg-boss's own of the same length, so it has always fired by the time that one ends the wait.
  let waitRanOut = false
  const wait = setTimeout(() => {
    waitRanOut = true
  }, waitMs)
  await boss.stop({ graceful: true, timeout: waitMs })
  clearTimeout(wait)
  if (waitRanOut) {
    logger.warn('Job worker stopped before every running job finished')
    exit(1)
    return
  }
  await pool.end()
```

**Failure mode** — In `pg-boss@12.40.0` (`apps/worker/node_modules/pg-boss/dist/index.js:318-378`), `#doStop` awaits six subsystem stops before arming its own `deadlineTimer = setTimeout(resolve, timeout)`, and after every running job completes it awaits `shutdown()` -> `registrar.stop()` (which executes `UPDATE pgboss.instance ...` against Postgres) before resolving `boss.stop()`. Because `stopWorker`'s `wait` timer ticks across all of that work, any stop where `preStop + jobDuration + registrarStop >= waitMs` while `jobDuration < pg-boss's deadline` flips `waitRanOut = true` even though every job completed cleanly (`failWip()` failed zero jobs). Proved on real `pg-boss` + Postgres in `docs/reviews/stillstats-882/repro/stop-near-deadline.test.ts`: a job finishing at 900 ms (`waitMs = 1_000`) with 150 ms latency on the `pgboss.instance` stop update ends with `state === 'completed'`, yet `stopWorker` produces `exits: [1]`, `lines: ['{"level":"warn","message":"Job worker stopped before every running job finished"}']`, and `poolEnded: false`. Additionally, if `boss.stop()` rejects, `clearTimeout(wait)` is skipped and the timer stays armed until `waitMs`.

**Recommended fix** — Drain registered workers directly with `boss.offWork(name, { wait: true })` raced against `waitMs`, read whether any worker still holds active jobs via `boss.getWipData()`, and finish shutdown with `boss.stop({ graceful: false })`:

```diff
--- a/apps/worker/src/stop.ts
+++ b/apps/worker/src/stop.ts
@@ -20,23 +20,28 @@ export const stopWaitMs = 8_000
  * transaction the exit cuts off.
  */
 export async function stopWorker(
-  boss: Pick<PgBoss, 'stop'>,
+  boss: Pick<PgBoss, 'getWipData' | 'offWork' | 'stop'>,
   pool: Pick<pg.Pool, 'end'>,
   logger: Pick<Logger, 'warn'>,
   { waitMs = stopWaitMs, exit = process.exit }: { waitMs?: number; exit?(code: number): void } = {},
 ): Promise<void> {
-  // stop() resolves the same way whether or not the jobs finished. This timer is set before
-  // pg-boss's own of the same length, so it has always fired by the time that one ends the wait.
-  let waitRanOut = false
-  const wait = setTimeout(() => {
-    waitRanOut = true
-  }, waitMs)
-  await boss.stop({ graceful: true, timeout: waitMs })
-  clearTimeout(wait)
-  if (waitRanOut) {
+  const queues = new Set(boss.getWipData().map(({ name }) => name))
+  const drained = Promise.allSettled([...queues].map((name) => boss.offWork(name, { wait: true })))
+  let timer: ReturnType<typeof setTimeout> | undefined
+  try {
+    await Promise.race([
+      drained,
+      new Promise<void>((resolve) => {
+        timer = setTimeout(resolve, waitMs)
+      }),
+    ])
+  } finally {
+    clearTimeout(timer)
+  }
+  const unfinished = boss.getWipData().some(({ count }) => count > 0)
+  await boss.stop({ graceful: false })
+  if (unfinished) {
     logger.warn('Job worker stopped before every running job finished')
     exit(1)
     return
   }
   await pool.end()
 }
```

**Remediation brief**

- **Design intent:** `stopWorker` stops fetching new jobs, waits up to `waitMs` for running handlers to finish, then shuts down `pg-boss`. Using `boss.getWipData()` + `boss.offWork(name, { wait: true })` bounds the wait strictly to in-flight job handlers, excluding `pg-boss` maintenance/cron teardown and `registrar.stop()` SQL. When `offWork` finishes in time, `pg-boss` removes every stopped worker so `boss.getWipData()` reports `count === 0` (`unfinished === false`), `boss.stop({ graceful: false })` shuts down timers/registrar cleanly, and `pool.end()` closes DB connections so Node exits 0. When `waitMs` expires first with a job still running, `unfinished` is `true`, `boss.stop({ graceful: false })` runs `failWip()` (moving active jobs to `retry` and aborting their workers; `Worker.stop()` is idempotent on already-stopping workers in `pg-boss/dist/manager.js:1463`), and `stopWorker` logs the warning and calls `exit(1)` without awaiting `pool.end()`. `Promise.allSettled` prevents an `offWork` error from rejecting outside the race, `finally` always clears `timer`, and any error thrown by `boss.stop({ graceful: false })` or `pool.end()` still propagates so the process does not silently exit 0 on a failed stop.
- **Full surface:** `apps/worker/src/stop.ts:22-41` (implementation and narrowed `Pick<PgBoss, 'getWipData' | 'offWork' | 'stop'>` type) and `apps/worker/test/stop.test.ts` (add a test mirroring `docs/reviews/stillstats-882/repro/stop-near-deadline.test.ts` so the regression stays pinned in the main suite). Verified callers of `stopWorker`: `apps/worker/src/worker.ts:82` and `apps/worker/test/stop.test.ts:52` both already pass a full `PgBoss` instance, so neither call site needs signature changes.
- **Must preserve:** All 3 tests in `apps/worker/test/stop.test.ts` (waits for an active job to complete and closes the pool with empty `lines`/`exits`; puts a job that outlasts `waitMs` into `retry`, logs 1 warning line, calls `exit(1)`, and skips `pool.end()`; `stopWaitMs < 10_000`) and all 8 suites (105 tests) in `apps/worker/test/`.
- **Do not touch:** `apps/worker/src/jobs.ts` and `packages/database/src/jobs.ts` (issue #882 forbids changing job handlers, retries, or schedules).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-882/repro/vitest.config.ts docs/reviews/stillstats-882/repro/stop-near-deadline.test.ts` (red now: `state === 'completed'` with `exits: [1]`, warn logged, `poolEnded: false`; must pass after), followed by `pnpm exec vitest run apps/worker/test/stop.test.ts`.

### 2. Duplicate stop signals on `apps/worker/src/worker.ts` abort an active drain or crash with `Called end on pool more than once` — MEDIUM

- **Location:** `apps/worker/src/worker.ts:81-83`
- **Attribution:** pre-existing, exposed — `git show eca1fc7f:apps/worker/src/worker.ts` already had `for (const signal of ['SIGTERM', 'SIGINT'] as const) { process.once(signal, async () => { await boss.stop({ graceful: true }); await pool.end() }) }`, but at `$BASE` the worker container started through `pnpm` and terminated in ~150 ms without running the handler. Removing `pnpm` in `5d1a0f15` keeps the worker alive for up to 8 seconds after the first signal, opening the window where a second signal arrives.
- **Real-world trigger:** Overlapping stop signals during a deploy or operator intervention (for example, a second `docker stop` / deploy webhook sending a second `SIGTERM` while the worker is inside its 8-second drain, or `SIGTERM` followed by `SIGINT`).

**Evidence** — `apps/worker/src/worker.ts:81-83`:

```ts
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => stopWorker(boss, pool, logger))
}
```

**Failure mode** — Two distinct failures occur because each signal registers an independent `process.once` listener:

1. A second `SIGTERM` during the 8-second wait hits Node's default signal disposition (the `once` listener was already removed), killing the process immediately with exit code 143 and leaving any running job `active` until its 15-minute expiry.
2. `SIGTERM` followed by `SIGINT` (or vice versa) invokes `stopWorker` twice concurrently. Both calls await `pg-boss`'s shared `#stoppingPromise`; when it resolves cleanly, both calls invoke `await pool.end()`, and the second rejects in `pg-pool/index.js:491` with `Error: Called end on pool more than once`, exiting with code 1 instead of 0. Proved on the real `apps/worker/src/worker.ts` process in `docs/reviews/stillstats-882/repro/worker-duplicate-signal.test.ts`: exit code `1` with `Error: Called end on pool more than once`.

**Recommended fix** — Guard both signals with one shared `stopping` promise registered via `process.on`, removing both listeners in `.finally(...)` once `stopWorker` settles:

```diff
--- a/apps/worker/src/worker.ts
+++ b/apps/worker/src/worker.ts
@@ -78,6 +78,12 @@ await work(
 )
 logger.info('Job worker started')
 
-for (const signal of ['SIGTERM', 'SIGINT'] as const) {
-  process.once(signal, () => stopWorker(boss, pool, logger))
+const stopSignals = ['SIGTERM', 'SIGINT'] as const
+let stopping: Promise<void> | undefined
+const onStopSignal = () => {
+  stopping ??= stopWorker(boss, pool, logger).finally(() => {
+    for (const signal of stopSignals) process.off(signal, onStopSignal)
+  })
+}
+for (const signal of stopSignals) {
+  process.on(signal, onStopSignal)
 }
```

**Remediation brief**

- **Design intent:** Once a stop signal starts draining the worker, any subsequent `SIGTERM` or `SIGINT` during the 8-second wait joins the single in-flight stop rather than invoking `stopWorker` a second time or falling back to default termination. Removing both listeners in `.finally(...)` guarantees clean natural exit with code 0 when `pool.end()` completes, while still propagating any rejection from `stopWorker` unchanged so a failed stop exits non-zero and reports to GlitchTip.
- **Full surface:** `apps/worker/src/worker.ts:81-83` and a regression test in `apps/worker/test/worker.test.ts` (or `apps/worker/test/stop.test.ts`) verifying duplicate signals exit 0 with empty stderr. Checked `apps/api/src/server.ts` via `git grep SIGTERM`: the API registers no signal handler by design (`docs/deploy.md:123`), so `worker.ts` is the sole surface.
- **Must preserve:** Single `SIGTERM` on `apps/worker/src/worker.ts` still exits naturally with code 0 after `stopWorker` finishes; all tests in `apps/worker/test/worker.test.ts` (3/3) and `apps/worker/test/stop.test.ts` (3/3).
- **Do not touch:** `apps/api/src/server.ts` (see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-882/repro/vitest.config.ts docs/reviews/stillstats-882/repro/worker-duplicate-signal.test.ts` (red now: exits `1` with `Error: Called end on pool more than once`; must pass after with `code: 0, signal: null, err: ''`), followed by `pnpm exec vitest run apps/worker/test/worker.test.ts apps/worker/test/stop.test.ts`.

### 3. Comment hygiene — LOW (aggregated)

- `docs/deploy.md:125` — `pnpm stays in both images, because the migrations run through it.` → `pnpm stays in the API image because the migrations and the running-worker check run through it, and in the worker image because its single build stage installs production dependencies with it.` (Migrations and `running-worker-check` run only from `ghcr.io/nick-vogel/stillstats-api`, per `docs/deploy.md:14, 36, 136, 147`, `.github/workflows/ci.yml:298`, and `.github/workflows/release.yml:128`.)

## Needs Further Investigation

### A. Real-container stop verification and Dokploy start-command check — confirm before merge

Issue `nick-vogel/stillstats#882` requires:

1. Measuring a real pg-boss job completing inside the worker Docker image on `docker stop` (before vs. after, exiting with code 0 and recording the job as `completed`).
2. Verifying the API Docker image starts, answers `/health`, stops on the signal, and still runs `pnpm --filter @creator-analytics/database migrate` from the new `WORKDIR /repo/apps/api`.
3. Checking in Dokploy that neither staging nor production overrides the API or worker image's start command.

CI's `images` job covers building both images, running `migrate` and `running-worker-check` from the API image, `/health`, and `smoke-run.ts`, but it does not run the worker container `docker stop` mid-job measurement or inspect Dokploy. Confirm both before merging the PR.

## Reviewed and Dismissed

- API signal handling and exit code 143 claim (`apps/api/Dockerfile:11`, `docs/deploy.md:123`) — verified by execution importing `initErrorTracking` and `@hono/node-server`: zero `SIGTERM` listeners are registered and sending `SIGTERM` exits with status `143`.
- Real `apps/worker/src/worker.ts` hanging after `pool.end()` due to `@sentry/node` (`initErrorTracking`) or the unregistered `SIGINT` listener — disproved by execution: spawning `apps/worker/src/worker.ts` against Postgres with `GLITCHTIP_DSN` set and sending `SIGTERM` exited cleanly with code `0` and `signal: null` in 22 ms.
- Changing `WORKDIR` to `/repo/apps/api` and `/repo/apps/worker` breaking `pnpm --filter @creator-analytics/database migrate`, `running-worker-check`, or runtime relative file reads — disproved: `pnpm --filter @creator-analytics/database` walks up to `pnpm-workspace.yaml` from `apps/api` (verified locally), and `apps/api/src/server.ts`, `packages/database/src/migrate.ts`, and `apps/api/src/flag-values.ts` all resolve files via `import.meta.url` rather than `process.cwd()`.
- `apps/worker/test/stop.test.ts` colliding on the `feedbackRetention` queue with other test files running in parallel Vitest workers — disproved: `packages/database/test/global-setup.ts` gives each Vitest worker its own `creator_analytics_test_worker_<n>` database, and all 8 `apps/worker/test/` files (105 tests) passed together.
- Queue retry delays and 15-minute expiry statements in `docs/deploy.md:121-122` — verified against `packages/database/src/jobs.ts:65-69` (`activeUserCount`: 300 s, `cancelSubscription` / `cancelAccountSubscription`: 3600 s) and `pg-boss/dist/plans.js:95-104` (`expire_seconds: FIFTEEN_MINUTES`, `retry_limit: 2`, `retry_delay: 0`).
- `scripts/images-start-with-node.test.mjs` failing open on shell-form `CMD`, missing `CMD`, or lowercase `cmd` — disproved: `lastInstruction` returns either a non-JSON string or `undefined`, both of which make `JSON.parse` throw and fail the test.
- `README.md:77` still naming `pnpm --filter @creator-analytics/worker start` — disproved: that paragraph documents local development; deployed image startup is documented and updated at `README.md:224`.

## Minor / nits

- `apps/worker/test/stop.test.ts:57` sleeps 200 ms inside a 1,000 ms wait to verify the job is still active before finishing; 800 ms of headroom is comfortable, though an explicit barrier (starting `stop` and checking `state === 'active'` on the next tick or after a shorter settle) would remove even small runner-load sensitivity.

## Test quality

Tests added: 5 across 2 files (`scripts/images-start-with-node.test.mjs`: 2; `apps/worker/test/stop.test.ts`: 3) · green against `$BASE`: 0 expected for `images-start-with-node.test.mjs` and timeout/constant tests in `stop.test.ts` (full `$BASE` worktree execution not run per non-Claude review rules; verified against `git show eca1fc7f:...` for both Dockerfiles, which had `CMD ["pnpm", ...]` and `WORKDIR /repo`, and `apps/worker/src/worker.ts`, which had no `stop.ts`, no 8 s timeout, and no `exit(1)` on timeout) · removal tests found: 0 (`images-start-with-node.test.mjs` asserts positive invariants tying `CMD` to `package.json` `scripts.start` and `WORKDIR` to `/repo/apps/<app>`) · tautology shapes found: 0.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm test:tooling` (286/286), `pnpm vitest run apps/worker` (105/105), and `pnpm check:private --range origin/main..HEAD` are all green on HEAD.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review start; commit remediation fixes (one commit per finding) and the review doc/repros before pushing.
- **Likely reviewer asks:** Proof that the real worker container completes an in-flight pg-boss job and exits 0 on `docker stop`, confirmation that Dokploy does not override the start command on staging or production, and regression tests for Findings 1 and 2.

## Verdict

**Not ready** to open a PR as-is. Fix **Findings 1 and 2** (both MEDIUM, on the worker's deploy-stop path) before opening the PR, and complete **Needs Further Investigation A** (real-container stop measurement and Dokploy start-command check) before merge. **Finding 3** (LOW comment hygiene) can land in the same pass or as a follow-up.

## Remediation — 2026-12-28

| Finding    | Commit                                                                                                                  | Proof                                                                                                                             | Comments added               | Verify verdict                                    |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------- |
| 1 (MEDIUM) | `3660695e` finding 1: a stop counted finished jobs as cut off when pg-boss was slow                                     | red→green: `pnpm exec vitest run apps/worker/test/stop.test.ts`, and `repro/stop-near-deadline.test.ts`                           | 0 (test limits header edited) | proved by execution                               |
| 2 (MEDIUM) | `3214144c` finding 2: a second stop signal cut off the running job or crashed the stop                                  | red→green: `pnpm exec vitest run apps/worker/test/worker.test.ts`, and `repro/worker-duplicate-signal.test.ts`                    | 1 (why the test locks a table) | proved by execution                               |
| 3 (LOW)    | not worked                                                                                                              | none                                                                                                                              | none                         | deferred: the round's scope was findings 1 and 2 |

Finding 2's handler also returns the shared promise, which the recommended diff did not: Biome reported the variable as unused.

The graceful stop's two other behaviours are dropped on purpose. pg-boss gives its background migrations the wait too, but `startJobRunner` sets `migrate: false`, so none runs. Its cron pass now goes on during the wait, and a job it sends then stays queued for the next worker.
