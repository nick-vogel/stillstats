# Pre-PR review: stillstats#671 running worker check (adversarial)

**Branch:** `stillstats-671-running-worker-check` vs `origin/main` (merge-base `cdcd52f6`, Merge pull request #818 from nick-vogel/stillstats-817-revenue-placeholder-change-line)  
**Reviewed at:** HEAD `565b40d4371c59538e8d6798203fce509bf08ac6` (Merge remote-tracking branch 'origin/main' into stillstats-671-running-worker-check), clean start, 20 files, +4872 / −14  
**Reviewed against:** stillstats#671 (both running images; fail if the old worker remains), AGENTS.md and `.claude/rules/`  
**Date:** 2026-12-27  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                    | Method                                                                                                                                                                                                                                             | Result                                                                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Base and scope                           | No merged `origin/project/*`; compared against `origin/main`. Checked commit objects and subjects.                                                                                                                                                 | Clean index and tree. The 20 files include the prior review, counted but not used as evidence. |
| Deployment surface                       | `.github/workflows/{ci,release,rollback}.yml` (+8, +23/−3, +37/−2), `docs/deploy.md` (+10/−5), prior review (+69). Parsed all three workflows with Ruby YAML aliases enabled.                                                                      | Parsed. No production run, registry operation or webhook.                                      |
| Worker and schema surface                | `apps/worker/src/{record-start,worker}.ts` (+20, +2), `test/record-start.test.ts` (+62); `packages/database/drizzle/0065_worker_start.sql` (+12), `meta/{0065_snapshot,_journal}.json` (+4234, +7). Compared snapshots to 0064.                    | Only the new table and snapshot linkage changed in the snapshot.                               |
| Database surface                         | `packages/database/package.json` (+2/−1), `src/{access,index,schema,worker-start-check-cli,worker-start-check,worker-start}.ts` (+4/−3, +1, +1, +56, +76, +39), `test/{feedback,worker-start}.test.ts` (+2, +207). Traced callers with `git grep`. | Both production paths use the same CLI. CI exercises it with a shorter wait.                   |
| Baseline                                 | `pnpm exec vitest run apps/worker/test/record-start.test.ts packages/database/test/worker-start.test.ts packages/database/test/feedback.test.ts --no-cache`                                                                                        | 33/33 passed with the repository Postgres setup.                                               |
| A1 Target exits during replacement       | Two real worker entry processes, real pg-boss smoke job, CLI against the same migrated test database                                                                                                                                               | Broke, 1: previous process did the work, target reported running.                              |
| A2 Rollback to a non-recording image     | Local release tag, actual rollback rule, capability decision, API poll and step conditions                                                                                                                                                         | Broke, 2: no step left to check the worker.                                                    |
| A3 Reordered writers                     | Two simultaneous non-owner system transactions, earlier scope writes last                                                                                                                                                                          | Broke, 3: both version and timestamp went backwards.                                           |
| A4 Late successful poll                  | Real polling loop, injected monotonic clock and 300 ms reads                                                                                                                                                                                       | Broke, 4: first observed a start at 309.3 s that occurred at 305 s.                            |
| A5 Stale or wrong worker                 | Alternated a matching start 1 ms too early and a wrong version after deployment in both version directions                                                                                                                                         | Held: both rejected at 300 s on the injected clock.                                            |
| A6 Temporary database outage             | Repeated `ECONNRESET` until 290 s in both directions                                                                                                                                                                                               | Held: recovered on the first matching answer.                                                  |
| A7 Missing migration connection          | Ran the workflow's pnpm command with the variable unset                                                                                                                                                                                            | Held: exit 1 before polling.                                                                   |
| A8 Unavailable database and CI timestamp | CLI with nine fractional digits, refused loopback connection and zero wait                                                                                                                                                                         | Held: exit 1 with `::error::` and `ECONNREFUSED`.                                              |
| A9 Recording failure                     | Worker suite, rejected system write                                                                                                                                                                                                                | Held: reported once and returned.                                                              |
| A10 No release content                   | Worker suite, null after a recorded start                                                                                                                                                                                                          | Held: prior row intact.                                                                        |
| A11 Scope and migration contracts        | Database suites, including seeded feedback scope inventory, replacement, refusal in other scopes and CLI read                                                                                                                                      | Held on real Postgres.                                                                         |
| A12 Invalid caller inputs                | CLI suite, absent version/time, invalid time and nonnumeric wait                                                                                                                                                                                   | Held: unsuccessful exit with usage.                                                            |

**Overall:** The check rejects a stale start when it is the only evidence. It does not show which workers are running, and it skips some supported rollbacks entirely. The tests below exercise local processes, Postgres and workflow decisions, not the frequency of any event on Dokploy.

## Confirmed Issues

### 1. A dead target passes while the previous worker still processes jobs — MEDIUM

- **Location:** `apps/worker/src/worker.ts:68-81`, `packages/database/src/worker-start-check.ts:24-43,61-64`, `packages/database/src/worker-start-check-cli.ts:50`
- **Attribution:** Introduced as a false success of the new check. `git show cdcd52f6:packages/database/src/worker-start-check.ts` has no such file; the base workflows checked only the API. `git log -S'if (start && !shortfall)'` identifies `52afa826` (stillstats#671 check that a release's and a rollback's worker started). The underlying possibility of an old container remaining is not new.
- **Real-world trigger:** A replacement starts while the previous task is still available, then crashes or is withdrawn before the API poll and worker check finish. The operator gets a successful release or rollback even if only the previous worker is left. No production incident or creator data loss is inferred.

**Evidence**

```ts
const start = await read()
shortfall = shortfallOf(start, version, since)
if (start && !shortfall) return start
```
**Failure mode** — The target committed its start and was killed. Only the previous worker (fixture content v2026.11.9.1) remained. The smoke run then committed a new deletion and observed it completed. The workflow command exited **0**, reporting the stopped target v2026.12.26.1 as running. Both processes used the real entry point with different release content, not different binaries. This proves the decision error, not a particular orchestrator's update strategy. The limitation already noted in `docs/deploy.md:217` contradicts the ticket's success condition.

**Recommended fix** — Treat startup as readiness evidence only. Require a current observation of the running worker set before success: at least one ready target and no old task. Use the active tasks' resolved image digests against the promoted worker digest, not `latest`, a desired service specification or a historical start. If that observation is unavailable, retry within the budget and fail as unverified. Do not announce that a worker runs from the start record alone.

**Remediation brief**

- **Design intent:** Both production jobs must check what is running after the API answers. A successful write survives process death; a shutdown hook cannot handle a crash. Keep startup diagnostics separate from runtime identity. Use the same read-only runtime check for the legacy path in 2.
- **Full surface:** Wire the target from `.github/workflows/release.yml:153-166,186-202` and `.github/workflows/rollback.yml:131-144,164-182` into the final verification. Separate startup and runtime results in `packages/database/src/worker-start-check.ts:24-43,58-75`, `packages/database/src/worker-start-check-cli.ts:42-55` and the command at `packages/database/package.json:14`. Producer: `apps/worker/src/worker.ts:68-81`, `apps/worker/src/record-start.ts:9-20`, `packages/database/src/worker-start.ts:33-39`. Exercise both observations in `.github/workflows/ci.yml:297-333`; update `docs/deploy.md:43,56,88,102,127,167,217` for the actual runtime dependency, absence and recovery.
- **Must preserve:** Register jobs before recording; a failed record must not stop job processing. Keep API version and commit checks, migration ordering, production approval, rollback without migrations, bounded retries, public-safe errors and non-owner scopes. Keep `record-start.test.ts:19-49` and `worker-start.test.ts:27-65,88-141`; separate the CLI's start-only assertions at `:174-190` from live verification. Test both mixed and empty task sets, a failing runtime read and a matching live target. If runtime inspection is outside the CLI, the CLI must report startup only; run the same stopped-target case through the combined final gate.
- **Do not touch:** The other-scope policies or reporting fallback (A9, A11). Do not infer a stopped process from a failed read.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/running-worker.config.ts --root . --no-cache -t 'a stopped target'` (Docker for the repo's Postgres harness). Expected unsuccessful verification; received 0.

### 2. A permitted rollback to a pre-recording release finishes without worker verification — MEDIUM

- **Location:** `.github/workflows/rollback.yml:42,94-105,168-182`
- **Attribution:** Pre-existing, exposed. `git show cdcd52f6:.github/workflows/rollback.yml` ends at the API check. `git log -S'records-start'` identifies `52afa826` (stillstats#671 check that a release's and a rollback's worker started) as adding an explicit warning and skip for this subset. Not a regression in old images, but an unclosed part of the rollback requirement.
- **Real-world trigger:** Roll back from the first recording release to a previously published, compatible release. The actual rule accepted `2026.12.26` at `5916beb9` (Merge pull request #709 from nick-vogel/stillstats-681-flip). It has no recording module.

**Evidence**

```yaml
- name: Check that the worker runs the version's image
  if: needs.check.outputs.records-start == 'true'
```
**Failure mode** — The capability step emitted `records-start=false` and a warning. With a matching API response, the API step succeeded and the enabled steps remaining were `[]`. A worker left on the newer image cannot fail this path. The probe substitutes only an already available tag for network fetch and a matching response for HTTP; it does not run a deploy or claim that a hosted job ran.

**Recommended fix** — Gate only the optional start read on recording support. Always verify the running task set as in 1 after the rollback, including old images. If runtime verification cannot be performed, fail the final check with manual verification instructions rather than marking an unchecked rollback successful. Do not block the rollback itself or wait for a row the old image cannot write.

**Remediation brief**

- **Design intent:** Old releases cannot be retrofitted. The source tag describes what evidence is possible, not whether rollback succeeded. A compatible rollback still needs to move the images without migrating.
- **Full surface:** `.github/workflows/rollback.yml:39-42,65-105,131-144,148-182`, `apps/worker/test/record-start.test.ts:51-62` (capability marker), `docs/deploy.md:88,102,217`. Use the same final verification as `.github/workflows/release.yml:196-202`. Exercise both values of the capability flag and a failing runtime lookup.
- **Must preserve:** The newest-tag rule, remove boundary, registry checks, separate failure of a tag fetch, API commit check, production environment and no schema change. Keep the legacy warning useful; a failed fallback must leave a failed result. The marker test covers the path, not the job outcome.
- **Do not touch:** Null-version startup handling (A10) or the release content rollback boundary. No migration credentials are needed for a skipped startup read.
- **Proof:** `ruby docs/reviews/stillstats-671/repro/legacy-worker.rb` with the local `2026.12.26` tag, Ruby with Psych, Bash, jq and pnpm. Exits 1 because no verification or failure command remains. This checks step reachability; also test the resulting command with the wrong running digest.

### 3. The last writer can move the recorded start backwards — MEDIUM

- **Location:** `packages/database/src/worker-start.ts:33-39`
- **Attribution:** Introduced. `git show cdcd52f6:packages/database/src/worker-start.ts` has no such file; `git log -S'workerStart.onlyRow'` identifies `52afa826` (stillstats#671 check that a release's and a rollback's worker started).
- **Real-world trigger:** An old task restarts while its replacement boots. A delay after the first scope takes its timestamp lets the second finish first. Workflow serialization does not serialize worker processes.

**Evidence**

```ts
const start = { version, startedAt: scope.now }
await scope.sql
  .insert(workerStart)
  .values(start)
  .onConflictDoUpdate({ target: workerStart.onlyRow, set: start })
```
**Failure mode** — With two real connections, a rollback target recorded at `01:04:53.079Z` committed first. The earlier scope then replaced it with the previous version at `01:04:53.073Z`. The row lost 6 ms and the latest version. No direct table edits or fake timestamps were needed. Polls can now reject a start that actually happened or name the wrong last starter.

**Recommended fix** — Add `setWhere: sql\`${workerStart.startedAt} <= excluded.started_at\``to the conflict update, using the conditional upsert pattern in`packages/youtube-gateway/src/youtube-gateway.ts:945`. Compare timestamps atomically, never version order. Equal timestamps retain the existing last-write tie behavior.

**Remediation brief**

- **Design intent:** `packages/database/src/scopes.ts:77-83` pins time before the asynchronous scope setup. Store the greatest observed start time, not the transaction that happened to reach the row last. This is diagnostic history, not a substitute for 1.
- **Full surface:** Writer `packages/database/src/worker-start.ts:33-39` via `apps/worker/src/record-start.ts:16`; reader `packages/database/src/worker-start-check.ts:24-43`. Add the overlapping write case beside `packages/database/test/worker-start.test.ts:27-36` using independent connections. The serialized harness scopes alone cannot create this interleaving.
- **Must preserve:** First insert, later rollback to a lower version, one row, equal-time replacement, and the existing system and migrator policies. An ignored older write is a successful no-op; actual write errors must still reach the reporter. Run both worker suites and `feedback.test.ts`.
- **Do not touch:** The migration or policy helper (A11), or transient-read retries (A6).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/running-worker.config.ts --root . --no-cache -t 'a delayed earlier start'`. The actual row must retain the second scope's timestamp and version.

### 4. A poll begun after the deadline can turn a timeout into success — MEDIUM

- **Location:** `packages/database/src/worker-start-check.ts:58-74`, `packages/database/src/worker-start-check-cli.ts:42-48`
- **Attribution:** Introduced. No checker at `cdcd52f6`; `git log -S'await pause()'` on the checker identifies `52afa826` (stillstats#671 check that a release's and a rollback's worker started).
- **Real-world trigger:** Database round trips consume part of the five-minute wait. A slow replacement first starts during the final ten-second sleep, after five minutes. This is a bounded deployment timing error, not an unbounded hang.

**Evidence**

```ts
if (start && !shortfall) return start
```
**Failure mode** — The deadline is checked only after an unsuccessful read. With 300 ms per read and the CLI's ten-second interval, a start at 305 s was accepted by a read sent at 309 s and completed at 309.3 s. These are simulated elapsed times, not production measurements.

**Recommended fix** — Track the last shortfall across iterations, cap each pause to the remaining budget and refuse retries begun past the deadline. Do not accept a retry result that completes past the budget. Keep a single immediate observation for zero timeout and the existing exact-boundary behavior. Bound in-flight waits by the remaining positive budget and ensure any abandoned read is cleaned up.

**Remediation brief**

- **Design intent:** `since` filters earlier deployments by wall time; the monotonic deadline bounds how long this check waits. Never mix the two clocks. Timeout should describe the last failure or that the deadline elapsed, not claim a late success.
- **Full surface:** `packages/database/src/worker-start-check.ts:8-18,50-76` (pause/read contract and loop), `packages/database/src/worker-start-check-cli.ts:31-55` (per-read limits, sleep and cleanup), `packages/database/test/worker-start.test.ts:67-141,177-190` (fake clock and single-read callers). Consumers: `.github/workflows/ci.yml:327-333` (60 s), `release.yml:196-202` and `rollback.yml:175-182` (300 s); `docs/deploy.md:43,88,217`.
- **Must preserve:** The immediate zero-wait CLI sample, seven instantaneous reads in the 60 s fixture including equality, recovery before expiry, error-code-only diagnostics, exit status and pool cleanup. If the final read times out or cleanup fails, exit unsuccessfully without printing connection details. Add cases for a shortened last pause, a late successful response and a late rejected read.
- **Do not touch:** Version and freshness comparisons (A5), the API polling loop or the legacy decision in 2.
- **Proof:** `node docs/reviews/stillstats-671/repro/worker-deadline.mjs` fails with `Missing expected rejection`.

## Reviewed and Dismissed

- held: A5 — wrong-version restarts alternating with a matching but pre-deploy record never passed in either direction.
- held: A6 — the real poller accepted recovery after 29 failed reads in each direction.
- held: A7 — missing migration configuration exited 1 without starting the wait.
- held: A8 — the Docker timestamp parsed and the refused connection produced a nonzero, code-only failure annotation.
- held: A9 — a rejected recording operation reported once without rejecting worker startup.
- held: A10 — a versionless build did not overwrite the existing start.
- held: A11 — system replacement, non-system refusals, admin inventory and migration-role reads passed on the migrated test databases.
- held: A12 — the four invalid argument cases exited 1 with usage.

## Verdict

Four MEDIUM deployment findings block merge. Zero CRITICAL, HIGH or LOW. Require current worker verification on both paths, including legacy rollback, ordered startup history and a bounded poll. The preserved failures are local; actual runtime integration still needs a release and rollback walk.

## Remediation — 2026-12-27

All four findings came from one choice: the check read that a worker had started, not that it runs. The worker now names its version on its database connections, and the check reads Postgres's list of open connections. The `worker_start` table and migration 0065 are gone. The recommended fix for finding 1 reads the running images from Dokploy, which needs a Dokploy token in GitHub, and that was ruled out for this change. The connections show the same thing, which worker runs now, with the access the release already has.

| Finding | Commit   | Proof                                                                                                                                                                                                 | Comments added       | Verify verdict                                |
| ------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | --------------------------------------------- |
| 1       | ee799c95 | Red first: 16 of 23 tests failed on stubs. By hand, real worker processes: the check refused the old worker left alone after the new one was killed, and passed 30 seconds after the old one stopped. | 8, each a constraint | Proved by execution                           |
| 2       | 5ccc0305 | The choosing step over eight cases, and the check with the worker `main` has today: it passes alone and fails beside a newer one.                                                                     | 6                    | Proved by execution, short of a real rollback |
| 3       | ee799c95 | The write is gone, and no row is left to turn back.                                                                                                                                                   | 0                    | Closed by removal                             |
| 4       | ee799c95 | `takes no answer that comes after the wait is over` fails when the deadline is not asked.                                                                                                             | 0                    | Proved by execution                           |

Each rule of the query and the loop was broken on purpose, six in all, and a test failed for each.

### Approach decisions

- A worker is told by its connections, never by a row it writes: a row outlives its worker.
- One connection has to stay for 30 seconds, by its process ID, so a worker that starts and dies again does not pass.
- A login of the worker's role that names no version counts as an older worker, so the check can refuse a good release and never passes a bad one for it.
- A rollback that nothing can check ends in an error after it is done, never in a warning.
- The proofs under `repro/` for findings 1 and 3 import the removed table and no longer run. They stay as the record of the attack.
