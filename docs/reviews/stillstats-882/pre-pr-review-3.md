# Pre-PR review: stillstats#882 Start both containers with Node (adversarial)

**Branch:** `stillstats-882-start-with-node` vs `origin/main` (merge-base `eca1fc7f`)
**Reviewed at:** HEAD `e322166c` (stillstats#882 pre-PR review 2), 14 files total, +730 / −13 (working tree clean)
**Reviewed against:** `nick-vogel/stillstats#882`, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-28
**Reviewer:** Gemini through Antigravity (gemini-4-neon, high reasoning effort), adversarial pass

## What was verified and how

| Check                                                                                         | Method                                                                                                                                                                                                                    | Result                                                                                                                                                    |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing branch tests, lint, private terms                                                    | `pnpm exec vitest run --config vitest.tooling.config.ts scripts/images-start-with-node.test.mjs`, `pnpm exec vitest run apps/worker/test/stop.test.ts apps/worker/test/worker.test.ts`, `pnpm lint`, `pnpm check:private` | Passed (2/2 tooling tests, 9/9 worker tests, lint clean, private terms clean)                                                                             |
| Attack 1: 10 active jobs saturating worker `pg.Pool` on `SIGTERM`                             | Spawned real `apps/worker/src/worker.ts` against migrated Postgres with 10 system-scope queues locked in active transactions, sent `SIGTERM`                                                                              | **Broke** — hung past 10s Docker limit with all 10 jobs still `active` (Finding 1)                                                                        |
| Attack 2: In-flight `fetch()` landing a job between `unfinished` check and `failWip()`        | Ran real `pg-boss` (`supervise: true, schedule: true`) and `stopWorker` with `FOR UPDATE OF j SKIP LOCKED` resolving during `supervise` teardown                                                                          | **Broke** — job moved to `retry` while `stopWorker` skipped `exit(1)`, blocked in `pool.end()` beside the retry, and exited 0 with no warning (Finding 2) |
| Attack 3: Clean `SIGTERM` stop with `GLITCHTIP_DSN` and `GLITCHTIP_TRACES_SAMPLE_RATE=1.0`    | Spawned real `apps/worker/src/worker.ts` against fake GlitchTip and migrated Postgres, released job lock after `SIGTERM`                                                                                                  | **Held** — job `completed`, process exited naturally with code `0` in 1.67s                                                                               |
| Attack 4: Overdue job finishing after `waitMs` during `supervise` teardown before `failWip()` | Ran real `pg-boss` (`supervise: true, schedule: true`) and `stopWorker` with job completing at `250ms` after `waitMs: 150` while `supervise` finished                                                                     | **Held** — job completed cleanly (`completed`), no work lost or duplicated, conservative exit `1` on deadline overrun                                     |
| Attack 5: Database error during `stopWorker` while a job is running                           | Ran real `pg-boss` and `stopWorker` with `pool.query` rejecting after job started                                                                                                                                         | **Held** — `pg-boss` `failWip()` swallowed the DB error and `stopWorker` logged the warning and called `exit(1)` without rejecting                        |
| Attack 6: Real `worker.ts` timeout path on piped stderr                                       | Spawned real `apps/worker/src/worker.ts` with a locked `feedbackRetention` job outlasting `stopWaitMs` (8s) and sent `SIGTERM`                                                                                            | **Held** — exited with code `1` at `8027ms` (<10s), flushed JSON warning to stderr, job moved to `retry`                                                  |
| Attack 7: Real `apps/api/src/server.ts` launched from `cwd = apps/api`                        | Spawned `node src/server.ts` with `cwd = apps/api` against migrated Postgres, fetched `/health` and `/api/client-settings`, sent `SIGTERM`                                                                                | **Held** — both routes answered `200`, terminated on `SIGTERM` in `11ms`                                                                                  |
| Attack 8: `docs/deploy.md` retry limits and queue retry delays                                | Ran real `pg-boss` and `stopWorker` against `feedbackRetention` (`retryLimit: 0`), `activeUserCount`, and `cancelSubscription`                                                                                            | **Held** — exhausted job stayed `failed`; `activeUserCount` delayed ~300s; `cancelSubscription` delayed ~3600s                                            |
| Attack 9: `docs/deploy.md` migration command from `apps/api` working directory                | Executed `pnpm --filter @creator-analytics/database migrate` with `cwd = apps/api` against a fresh Postgres database                                                                                                      | **Held** — succeeded and installed all 25 `pgboss.queue` rows                                                                                             |
| Attack 10: `SIGTERM` during `apps/worker/src/worker.ts` startup                               | Spawned real `apps/worker/src/worker.ts` and sent `SIGTERM` 100ms into startup before signal listeners registered                                                                                                         | **Held** — process terminated promptly on `SIGTERM`                                                                                                       |
| Attack 11: Synchronous throw from `boss.offWork`                                              | Inspected `apps/worker/node_modules/pg-boss/dist/manager.js:1447` (`async offWork`)                                                                                                                                       | **Cleared** — `Manager.offWork` is `async`, so real `PgBoss` returns a rejected Promise handled by `Promise.allSettled`                                   |
| Attack 12: `scripts/images-start-with-node.test.mjs` guarding `pnpm` regressions              | Inspected `scripts/images-start-with-node.test.mjs`, `apps/api/Dockerfile`, `apps/worker/Dockerfile`                                                                                                                      | **Cleared** — both JSON-form and shell-form `pnpm` `CMD` fail the test, and `ENTRYPOINT` stays `["/sbin/tini", "-g", "--"]`                               |

**Overall:** Eight executed attacks and two code-cleared checks held, including the API working-directory startup, migrations from `apps/api`, GlitchTip tracing exit, piped stderr flushing on timeout, and all retry-delay claims in `docs/deploy.md`. Two MEDIUM breaks were proved by execution on the worker's deploy-stop path: sharing one default 10-connection `pg.Pool` across all 25 queues and `pg-boss` deadlocks `stopWorker` past Docker's 10-second `SIGKILL` when 10 jobs are active, and checking `count > 0` instead of `length > 0` before `boss.stop({ graceful: false })` misses an in-flight `fetch()` that claims a job before `failWip()`, letting the abandoned handler run beside its `retry` while blocking `pool.end()`. Both are merge blockers and must be fixed before merge.

## Confirmed Issues

### 1. Ten active jobs saturate the shared `pg.Pool` and deadlock `stopWorker` past Docker's 10-second kill limit — MEDIUM

- **Location:** `apps/worker/src/worker.ts:43-46`, `apps/worker/src/stop.ts:41`
- **Attribution:** Pre-existing, exposed — `git show eca1fc7f:apps/worker/src/worker.ts | grep -n -A4 'new pg.Pool'` shows `worker.ts` already created one default 10-connection `pg.Pool` shared between `startJobRunner(pool, ...)` and `openWorkerDatabase(pool, ...)`. Before this branch, `apps/worker/Dockerfile` started through `pnpm`, so `boss.stop` never ran on a deploy signal. This branch switches to `node src/worker.ts` and adds `stopWorker` (`5d1a0f15`), promising that jobs outlasting 8 seconds are returned to `retry` before Docker's 10-second `SIGKILL`, which exposes the shared-pool deadlock whenever 10 queues are active on a deploy.
- **Real-world trigger:** During a deploy (`SIGTERM`), 10 of the worker's 25 registered queues are running concurrently (for example during the 03:00 UTC scheduled wave where 6 cron queues fire together alongside user-driven queues such as `deleteChannel`, `cancelSubscription`, `cancelAccountSubscription`, `ensureReportingJob`, `deletedVideoCheck`, `retentionCurveRefresh`, and `probeConnection`) and hold their transaction connections across slow DB locks or external Stripe/Google/OpenPanel HTTP calls past 8 seconds.

**Evidence** — `apps/worker/src/worker.ts:43-46`:

```ts
const pool = new pg.Pool({ connectionString: required('DATABASE_URL'), ...workerSession(version) })
// pg-boss's maintenance and its cron pass run here and in no other process.
const boss = await startJobRunner(pool, { supervise: true, schedule: true, reporter })
const worker = await openWorkerDatabase(pool, { jobs: jobQueue(boss) })
```

**Failure mode** — `pg.Pool` defaults to `max: 10` and `connectionTimeoutMillis: 0` (infinite wait). Each of the 25 queues runs with `localConcurrency: 1` (`apps/worker/src/jobs.ts:154`) and checks out one connection from `pool` inside `worker.forChannel` / `worker.asSystem` (`packages/database/src/scopes.ts:77`). When 10 handlers hold all 10 connections past `stopWaitMs` (8s), `stopWorker` calls `await boss.stop({ graceful: false })` (`apps/worker/src/stop.ts:41`). Inside `pg-boss`, `failWip()` executes `this.fail(...)` through `pool.query(...)` on that same exhausted pool and blocks indefinitely waiting for a connection that will never be released because `exit(1)` only runs after `boss.stop()` resolves. Two seconds later Docker sends `SIGKILL` (exit 137): no warning is logged, zero jobs are moved to `retry`, and all 10 jobs stay `active` for 15 minutes until expiry (plus queue retry delay on top: 1h 15m for subscription cancellations). Proved end-to-end on real `apps/worker/src/worker.ts` and Postgres in `docs/reviews/stillstats-882/repro/worker-pool-exhaustion-deadlock.test.ts`: after `SIGTERM`, the real worker process remained hung past 10 seconds (`{ hung: true, code: null, signal: null }`), stderr was empty, and all 10 jobs remained `active`.

**Recommended fix** — Separate `pg-boss`'s control pool (`bossPool`) from the handlers' transaction pool (`workerPool`) in `apps/worker/src/worker.ts`, keeping `workerSession(version)` on both (`min: 0` on `workerPool` so an idle worker keeps one persistent named connection) and closing both pools on clean shutdown:

```diff
--- a/apps/worker/src/worker.ts
+++ b/apps/worker/src/worker.ts
@@ -40,10 +40,15 @@ const { stripeSecretKey } = readWorkerRuntimeConfig(process.env)
 const logger = createLogger()
 const reporter = errorTrackingReporter(logger)
 
-const pool = new pg.Pool({ connectionString: required('DATABASE_URL'), ...workerSession(version) })
+const databaseUrl = required('DATABASE_URL')
+const session = workerSession(version)
+const bossPool = new pg.Pool({ connectionString: databaseUrl, ...session })
+const workerPool = new pg.Pool({ connectionString: databaseUrl, ...session, min: 0 })
 // pg-boss's maintenance and its cron pass run here and in no other process.
-const boss = await startJobRunner(pool, { supervise: true, schedule: true, reporter })
-const worker = await openWorkerDatabase(pool, { jobs: jobQueue(boss) })
+const boss = await startJobRunner(bossPool, { supervise: true, schedule: true, reporter })
+const worker = await openWorkerDatabase(workerPool, { jobs: jobQueue(boss) })
 const retention = createRetention({
   deletionLogKey: required('DELETION_LOG_KEY'),
   reporter,
@@ -78,10 +83,17 @@ await work(
 logger.info('Job worker started')
 
 const stopSignals = ['SIGTERM', 'SIGINT'] as const
+const pools = {
+  async end() {
+    const results = await Promise.allSettled([bossPool.end(), workerPool.end()])
+    const rejected = results.find((result) => result.status === 'rejected')
+    if (rejected) throw rejected.reason
+  },
+}
 let stopping: Promise<void> | undefined
 const onStopSignal = () => {
-  stopping ??= stopWorker(boss, pool, logger).finally(() => {
+  stopping ??= stopWorker(boss, pools, logger).finally(() => {
     for (const signal of stopSignals) process.off(signal, onStopSignal)
   })
   return stopping
```

**Remediation brief**

- **Design intent:** `pg-boss` control operations (`fetch`, `complete`, `fail`, `failWip`, `supervise`, `timekeeper`, `registrar`) run short, bounded queries and must never be starved by long-running job handler transactions. `openWorkerDatabase(workerPool, { jobs: jobQueue(boss) })` uses `transactionDb(tx)` when enqueuing inside handler scopes (`packages/database/src/jobs.ts:187`), so it does not require sharing `boss`'s pool instance. Both pools stamp `workerSession(version)` (`application_name: stillstats-worker/<version>`) so `readWorkerConnections` (`packages/database/src/running-worker-check.ts:35-44`) sees every worker connection as belonging to the deployed version, while `min: 0` on `workerPool` keeps idle connection count at 1. If `bossPool` itself cannot reach Postgres during `failWip()`, `pg-boss` catches query errors and `stopWorker` still logs and calls `exit(1)`; if Postgres stalls TCP completely, Docker's 10-second `SIGKILL` remains the outer backstop. If one pool's `end()` rejects on a clean stop, `Promise.allSettled` still closes the other pool before rethrowing.
- **Full surface:** `apps/worker/src/worker.ts:43-46` and `apps/worker/src/worker.ts:80-89` (sole production caller of `stopWorker`). `apps/worker/src/stop.ts:22-26` already accepts `pool: Pick<pg.Pool, 'end'>` and needs no signature change.
- **Must preserve:** Missing `DATABASE_URL` still throws `'DATABASE_URL is not set'` after `initErrorTracking` and `readWorkerRuntimeConfig` (`apps/worker/test/worker.test.ts` startup tests); an idle worker still keeps at least 1 named `stillstats-worker/<version>` connection and no unnamed `app_worker` connections (`packages/database/test/running-worker-check.test.ts`); single and repeated `SIGTERM`/`SIGINT` still finish a running job and exit naturally with code 0 (`apps/worker/test/worker.test.ts`, `apps/worker/test/stop.test.ts`).
- **Do not touch:** `packages/database/src/worker-session.ts` (`workerSession` keeps `min: 1` for `bossPool`), `packages/database/src/jobs.ts`, and `apps/worker/src/jobs.ts` (each job's own code, retries, and schedule must not change per issue #882).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-882/repro/vitest.config.ts --root . docs/reviews/stillstats-882/repro/worker-pool-exhaustion-deadlock.test.ts` (fails red on HEAD: `{ hung: true, code: null, signal: null }` with 10 `active` jobs; must pass green after the fix).

### 2. In-flight `fetch()` landing a job between `unfinished` check and `failWip()` skips `exit(1)` and hangs `pool.end()` beside the retry — MEDIUM

- **Location:** `apps/worker/src/stop.ts:40-47`
- **Attribution:** Introduced — `apps/worker/src/stop.ts` was added in `5d1a0f15` and `git log --oneline --reverse -S'const unfinished' eca1fc7f..HEAD` points to `3660695e` (`stillstats#882 pre-PR review 1 finding 1: a stop counted finished jobs as cut off when pg-boss was slow`).
- **Real-world trigger:** On a deploy (`SIGTERM`), any of the worker's 25 polling loops has an in-flight `fetch` SQL query (`FOR UPDATE OF j SKIP LOCKED`) that is still pending when the 8-second `stopWaitMs` expires (for example under Postgres lock contention or transient I/O stall), and that query returns a job while `boss.stop({ graceful: false })` awaits an active `supervise`, `timekeeper`, or `navigator` pass before calling `failWip()`.

**Evidence** — `apps/worker/src/stop.ts:40-47`:

```ts
  const unfinished = boss.getWipData().some(({ count }) => count > 0)
  await boss.stop({ graceful: false })
  if (unfinished) {
    logger.warn('Job worker stopped before every running job finished')
    exit(1)
    return
  }
  await pool.end()
```

**Failure mode** — When `waitMs` expires while a worker's `fetch()` is still in flight, `worker.jobs` is empty so `boss.getWipData()` returns `{ name, state: 'stopping', count: 0 }`. Line 40 evaluates `unfinished` to `false`. Line 41 then calls `await boss.stop({ graceful: false })`, which awaits `notifier.stop()`, `manager.stop()`, `timekeeper.stop()`, `boss.stop()` (`while (this.#maintaining)`), `navigator.stop()` (`while (this.#working)`), and `bam.stop()` before `failWip()` (`pg-boss/dist/index.js:311-326`). If the in-flight `fetch()` returns a job during those awaits, `pg-boss` starts the job handler (which checks out a DB connection and begins work), and then `failWip()` moves the job to `retry` in Postgres and aborts pg-boss's wait so `boss.stop()` resolves. Because `unfinished` was already frozen at `false`, `stopWorker` logs no warning, skips `exit(1)`, and executes `await pool.end()`. `pool.end()` blocks until the abandoned handler releases its connection, letting the abandoned handler execute and commit side-by-side with its `retry` job (violating the invariant in `apps/worker/src/stop.ts:16-20`), and then exits with code `0` (or hits Docker's 10-second `SIGKILL` if it holds the connection past the 2-second margin). Proved on real `pg-boss` + Postgres in `docs/reviews/stillstats-882/repro/stop-inflight-fetch-race.test.ts`: `state` became `'retry'`, `settledBeforeHandlerRelease` was `false` (blocked in `pool.end()`), `exits` was `[]`, and `lines` was `[]`.

**Recommended fix** — Treat any worker still present in `boss.getWipData()` after the drain race as unfinished (every cleanly drained worker is stopped and removed by `Manager.offWork`, leaving `getWipData()` empty):

```diff
--- a/apps/worker/src/stop.ts
+++ b/apps/worker/src/stop.ts
@@ -37,7 +37,7 @@ export async function stopWorker(
   } finally {
     clearTimeout(timer)
   }
-  const unfinished = boss.getWipData().some(({ count }) => count > 0)
+  const unfinished = boss.getWipData().length > 0
   await boss.stop({ graceful: false })
   if (unfinished) {
     logger.warn('Job worker stopped before every running job finished')
```

**Remediation brief**

- **Design intent:** `Manager.offWork(name, { wait: true })` (`pg-boss/dist/manager.js:1464-1467`) awaits `worker.stop()` and calls `this.removeWorker(worker)` once a worker's `runPromise` finishes. Therefore, `boss.getWipData()` is empty if and only if every worker stopped cleanly within `waitMs` with no running job and no in-flight `fetch()`. Any worker still listed in `boss.getWipData()` after `Promise.race` is either running a job (`count > 0`), still awaiting an in-flight `fetch()` (`state: 'stopping', count: 0`), or unstopped because `offWork` rejected — all cases where `boss.stop({ graceful: false })` may fail and abandon a handler in `failWip()`, so `stopWorker` must warn and call `exit(1)` rather than waiting on `pool.end()`. If an in-flight `fetch()` on an idle queue stalls past 8 seconds and returns 0 jobs, this path conservatively warns and exits with code 1 during shutdown, which is safe and prevents any abandoned handler from running beside a retry.
- **Full surface:** `apps/worker/src/stop.ts:40` (single check site). Add a regression test in `apps/worker/test/stop.test.ts` covering an in-flight fetch that resolves during `boss.stop()` teardown.
- **Must preserve:** All 5 existing tests in `apps/worker/test/stop.test.ts` (clean drain exits without `exit(1)` and closes `pool`; slow `registrar.stop()` `.instance SET stopped_on` after clean drain still counts as finished and closes `pool`; overdue job moves to `retry`, logs one warning, and calls `exit(1)`; rejected `offWork` moves active job to `retry`, logs one warning, and calls `exit(1)`) and all 4 tests in `apps/worker/test/worker.test.ts`.
- **Do not touch:** Do not replace `offWork` + `boss.stop({ graceful: false })` with a wall-clock timeout around `boss.stop({ graceful: true })`, which re-introduces false positives when `registrar.stop()` is slow (`apps/worker/test/stop.test.ts:74-93`). Do not try to inspect pg-boss internals to reclassify overdue jobs that finish after `waitMs` during `supervise` teardown (see Dismissed item 2).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-882/repro/vitest.config.ts --root . docs/reviews/stillstats-882/repro/stop-inflight-fetch-race.test.ts` (fails red on HEAD: `settledBeforeHandlerRelease` is `false`, `exits` is `[]`, `lines` is `[]`; must pass green after the fix).

## Reviewed and Dismissed

- held: spawning real `apps/worker/src/worker.ts` with `GLITCHTIP_DSN` (fake GlitchTip server) and `GLITCHTIP_TRACES_SAMPLE_RATE=1.0`, sending `SIGTERM` while a job ran, and releasing the lock exited naturally with code `0` in `1671ms` and marked the job `completed` (Sentry/OTel did not keep the event loop alive).
- held: running real `pg-boss` (`supervise: true, schedule: true`) and `stopWorker` where an overdue job ran past `waitMs` (`250ms > 150ms`) and finished while `supervise` wound down left the job `completed` with no lost or duplicated work and exited `1` conservatively on the deadline overrun (`PgBoss.stop()` returns `void` and does not report whether `failWip()` was beaten by an overdue job).
- held: failing `pool.query` during `stopWorker` while a job was active caused `pg-boss`'s `failWip()` to catch the DB error internally, and `stopWorker` still logged the warning and called `exit(1)` without an unhandled rejection.
- held: spawning real `apps/worker/src/worker.ts` with a locked `feedbackRetention` job outlasting `stopWaitMs` (8s) and sending `SIGTERM` flushed `{"level":"warn","message":"Job worker stopped before every running job finished"}` to piped stderr, exited with code `1` in `8027ms` (<10s Docker limit), and moved the job to `retry`.
- held: spawning `node src/server.ts` from `cwd = apps/api` against migrated Postgres answered `200` on `/health` and `/api/client-settings` and terminated on `SIGTERM` in `11ms`.
- held: running `stopWorker` against `feedbackRetention` (`retryLimit: 0`), `activeUserCount`, and `cancelSubscription` confirmed `docs/deploy.md`: the exhausted job stayed `failed`, `activeUserCount` scheduled its retry ~300s out (5 minutes), and `cancelSubscription` scheduled its retry ~3600s out (1 hour).
- held: running `pnpm --filter @creator-analytics/database migrate` from `cwd = apps/api` against a fresh Postgres database succeeded and created all 25 `pgboss.queue` rows.
- held: sending `SIGTERM` to `apps/worker/src/worker.ts` 100ms into startup (before signal listeners register) terminated the process cleanly with signal `SIGTERM`.
- cleared: `apps/worker/node_modules/pg-boss/dist/manager.js:1447`, `Manager.offWork` is an `async` method, so a real `PgBoss` instance cannot throw synchronously before `Promise.allSettled` in `apps/worker/src/stop.ts:29`.
- cleared: `scripts/images-start-with-node.test.mjs:15-34`, both JSON-form and shell-form `pnpm` regressions in `CMD` fail `JSON.parse` or `expect(command[0]).toBe('node')`, and `ENTRYPOINT` stays `["/sbin/tini", "-g", "--"]` in both Dockerfiles.

## Verdict

**Not ready to merge:** 2 MEDIUM breaks proved by execution (0 CRITICAL, 0 HIGH, 2 MEDIUM, 0 LOW). Both MEDIUM breaks are merge blockers and must be fixed before opening/merging the PR.

## Remediation: 2026-12-29

| Finding    | Commit                                                                                | Proof                                                                                                                  | Comments added                                                                | Verify verdict      |
| ---------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `11271f14` finding 1: ten running jobs kept a stop from putting any of them back      | red→green: `pnpm exec vitest run apps/worker/test/worker.test.ts`, and `repro/worker-pool-exhaustion-deadlock.test.ts` | 1 in the code (why there are two pools), 2 in the tests, limits header edited | proved by execution |
| 2 (MEDIUM) | `e73441d2` finding 2: a job fetched as the wait ran out kept working beside its retry | red→green: `pnpm exec vitest run apps/worker/test/stop.test.ts`, and `repro/stop-inflight-fetch-race.test.ts`          | 0 (a test helper's comment edited)                                            | proved by execution |

Finding 1's fix differs from the recommended diff in one place: the function that closes both pools is `allPools` in `apps/worker/src/stop.ts`, so a test can make one pool fail to close.

Finding 1's test in the suite holds ten jobs open in the real worker and checks that pg-boss still claims and settles an eleventh. It does not send a stop signal, which would add the 8 second wait to every run. The stop itself, with all ten jobs back in `retry` and exit code 1, is proved in `repro/worker-pool-exhaustion-deadlock.test.ts`.

Two results of the fixes to expect:

- pg-boss can claim an eleventh job while ten hold their connections. That job is `active` while it waits for one, where before it stayed in its queue.
- The worker can open up to 20 connections, 10 for each pool, where before it opened up to 10.

Checks at `e73441d2`: type check, lint, `pnpm test:tooling` and all four repros passed. The full suite, run as two shards at once, passed 8,347 tests and failed 1: `apps/web/src/earlier-line.test.ts`, "a short February", timed out at 5 seconds. This branch changes nothing in `apps/web`. The file passed when run alone, 29 of 29. The runs used Node v26.3.0, and the repository asks for Node 24.

## Approach decisions

- pg-boss and the job handlers each have a pool in `apps/worker/src/worker.ts`, both named by `workerSession(version)`. Only pg-boss's keeps an idle connection, for the running-worker check.
- `stopWorker` counts any worker that `boss.getWipData()` still lists after the wait as unfinished. This replaces the `count > 0` check in review 1's approach decisions. The rest of that decision stands: drain with `offWork`, then `boss.stop({ graceful: false })`.
