# Pre-PR review: Stillstats history eval shutdown (adversarial)

**Branch:** `compute-wins-evals-looks` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, Merge pull request #923 from nick-vogel/release-2026.12.30)
**Reviewed at:** HEAD `c46e1c8779af247be813eb6bb060ca89bae95f8b` (stillstats-evals-looks pre-PR review 2), clean start, 6 files total, +396 / −7
**Reviewed against:** `docs/reviews/stillstats-evals-looks/brief.md`, `AGENTS.md`, repository and review rules
**Date:** 2026-12-31
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                    | Method                                                                                                           | Result                                                                                                                                                                                                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                       | Checked origin, instructions, review source, merge base, commits and status                                      | Stillstats, brief only. The branch folder had no numbered reviews.                                                                                                                                                                                      |
| Diff                                     | Counted changes by file                                                                                          | `evals/history/lib/run.mjs` +15 / −7, `evals/history.test.mjs` +43. Under `docs/reviews/stillstats-evals-looks/`, brief +21, review 1 +135, review 2 +77, slow-look repro +105. Prior review prose excluded.                                            |
| Callers                                  | Searched for session start, stop, end and group discovery                                                        | All shutdown paths share the same loop.                                                                                                                                                                                                                 |
| Suite                                    | `pnpm test:evals` on macOS, Node 24.22.1                                                                         | 195 tests passed across four files.                                                                                                                                                                                                                     |
| Earlier runs                             | Checked timeouts separately from failed assertions                                                               | A first Node 24 base run timed out in the stop test. Exploratory Node 26 runs timed out in the duplicate-task and unrelated grader tests. The grader also reported a nonempty directory during cleanup. These timings are excluded from the comparison. |
| 1. Short-lived parent                    | Spawned a detached system worker outside the tree during termination                                             | Broke. The worker survived on HEAD only.                                                                                                                                                                                                                |
| 2. Folder match                          | Same setup with the worker in the session tree                                                                   | Held. Worker gone.                                                                                                                                                                                                                                      |
| 3. Environment match                     | Detached Node worker outside the tree ignored termination                                                        | Held. Worker gone after escalation.                                                                                                                                                                                                                     |
| 4. Duplicate stop                        | Called stop twice concurrently, observed real signals                                                            | Held. One termination request, no worker left.                                                                                                                                                                                                          |
| 5. Session deadline                      | Used a short timeout with a stubborn process                                                                     | Held. Timeout reported, first forced kill 5.56 s after the readiness check including the initial timer.                                                                                                                                                 |
| 6. Immediate exit                        | Ran an empty agent on both revisions and inspected the loop                                                      | Held. No added half-second wait.                                                                                                                                                                                                                        |
| 7. Listing failure                       | Failed the first process table read on a timeout                                                                 | Held. The known session group still received both signals.                                                                                                                                                                                              |
| 8. Concurrent workers and processor time | Timed the history file with `/usr/bin/time -p` and the tooling config, once successfully per revision on Node 24 | Held. Base 68/68, 12.87 user + 28.56 system = 41.43 CPU seconds. HEAD 69/69, 10.25 + 21.07 = 31.32 CPU seconds. One pair on a shared Mac gives direction only.                                                                                          |
| 9. Regression sensitivity                | Ran the new timing test with the base runner in a temporary copy                                                 | Held. Its minimum gap assertion failed at 842 ms on the base.                                                                                                                                                                                           |
| 10. Slow scans                           | Ran `node docs/reviews/stillstats-evals-looks/repro/look-throttle-under-slow-groupsof.mjs`                       | Held. Three end-to-start intervals measured 525, 539 and 533 ms.                                                                                                                                                                                        |
| 11. Test failure cleanup                 | Delayed the folder listing past the test timeout                                                                 | Broke. The test left its agent alive.                                                                                                                                                                                                                   |
| 12. Persistent group                     | Simulated successful signal calls for a group that never disappears                                              | Held. Last attempt at 9.93 s, returned at 10.34 s including the last synchronous scan.                                                                                                                                                                  |

**Overall:** The successful history runs support the processor-time goal. Shutdown can miss a late worker when its parent is the only way to identify it. Fix finding 1 before merge.

## Confirmed Issues

### 1. A worker started during shutdown outlives the session (MEDIUM)

- **Location:** `evals/history/lib/run.mjs:303-311`
- **Attribution:** Pre-existing, exposed. At the merge base, `git show origin/main:evals/history/lib/run.mjs` lines 299-305 checked ancestry on every pass. A parent that vanished before the first repeat could already hide a worker. `git log --reverse -S'lookEveryMs' origin/main..HEAD -- evals/history/lib/run.mjs` names `eefdf5a8` (Look at the machine's processes less often while a session ends). The change widens that window from the 100 ms poll to at least 500 ms. The same worker died on the base.
- **Real-world trigger:** On macOS, interrupt a history eval while a command is shutting down. Its shutdown handler starts a system program in another directory and process group, then finishes a few hundred milliseconds later. This leaves a local process running after the runner reports cleanup complete. The probe used a finite sleep. It did not measure how often real sessions do this.

**Evidence**

```js
const left = [...asked].filter((group) => signal(group, waited < 5000 ? 0 : 'SIGKILL'))
if (left.length === 0 || waited - looked >= lookEveryMs) {
  const found = [...groupsOf(child, tree)].filter(
    (group) => !asked.has(group) && signal(group, 'SIGTERM'),
  )
```

**Failure mode**

The initial signal starts a detached `/bin/sleep` outside the tree with the session environment intact. For 350 ms its parent still identifies it. The new loop only checks known groups during this interval. When the parent exits, the immediate scan cannot recover that relationship. macOS does not expose the inherited mark for that system program to this lookup. On three paired Node 24 runs, both calls to stop and await the session completed with the worker alive on HEAD and gone on the base. Keeping its working directory in the tree also let HEAD find it.

**Recommended fix**

Separate discovery of new children of known session processes from the expensive folder and environment search. Retain the live session PIDs from the first scan and check their descendants on the short poll using a query limited to those processes. Put newly discovered groups through the same termination and escalation path. Keep the half-second wait for full scans. Add a regression beside the late-start case that leaves the parent alive for 350 ms and runs a system worker outside the tree.

**Remediation brief**

- **Design intent:** A process can be identified by ancestry only while the parent is alive. After that, only the folder or the mark may remain. Keep independent discovery paths and maintain one shutdown per session.
- **Full surface:** `evals/history/lib/run.mjs:223-244` (marks), `:251-273` (ancestry, group selection and exclusion of the runner), `:290-320` (single cleanup and polling). Exercise `evals/history.test.mjs:515-571` and `:573-613`. Callers share the fix through `evals/history/lib/run.mjs:328-331,364-365,373-381` (stop, exit, close, timeout and billing), reached from `evals/history/run.mjs:178-190,203-209,259`.
- **Must preserve:** Immediate first and empty-group scans, no duplicate termination request, escalation from five seconds, ten-second loop limit, bounded stream drain, and exclusion of unrelated groups. If a targeted lookup fails or a parent disappears, continue checking known groups and run the full searches on schedule and at empty. An empty partial lookup cannot prove the session is gone. Recheck the processor cost with the history suite.
- **Do not touch:** The visibility checks for marked workers and workers still in the tree passed (attacks 2 and 3). Keep both.
- **Proof:** On macOS from the repository root run `node docs/reviews/compute-wins-evals-looks/repro/late-worker.mjs`. It reports `alive: true`, fails and removes the worker. Expect `alive: false`. To compare, run `d=$(mktemp -d) && git show origin/main:evals/history/lib/run.mjs > "$d/base.mjs" && node docs/reviews/compute-wins-evals-looks/repro/late-worker.mjs "$d/base.mjs"`.

### 2. A timed-out timing test leaves its stubborn agent running (LOW)

- **Location:** `evals/history.test.mjs:579-583,599`
- **Attribution:** Introduced. The base has no such test. Its adjacent case at `git show origin/main:evals/history.test.mjs` lines 558-560 also kills the recorded fixture PIDs. `git log --reverse -S'waits half a second' origin/main..HEAD -- evals/history.test.mjs` names `a19550dd` (stillstats-evals-looks pre-PR review 1 finding 1: count the half second between two looks from the end of the first).
- **Real-world trigger:** A process listing stalls on a developer's Mac during the new test. The test exceeds 25 seconds. This is limited to failed tooling runs, and the delay was injected.

**Evidence**

```js
process.on('SIGTERM', () => {})
writeFileSync('${join(seen, 'ready')}', '')
setInterval(() => {}, 1000)
```

```js
whenDone(() => void runnerProcess.kill('SIGKILL'))
```

**Failure mode**

The agent runs in a separate process group. Killing the runner leaves the agent's interval running. Delaying the first folder listing by 27 seconds triggered the actual test timeout. After the test command exited, the fixture process was still running. The probe identified it by parent and temporary path and removed it.

**Recommended fix**

Record the agent's PID before publishing readiness. Use the adjacent test's cleanup hook to stop the runner and any surviving fixture before removing the scratch directory. Keep the timing markers separate from the PID.

**Remediation brief**

- **Design intent:** This test owns a real process that deliberately ignores the first signal. Its cleanup has to work even if the runner never finishes the first scan.
- **Full surface:** `evals/history.test.mjs:25-28` registers directory removal, `:390-394` supplies PID helpers, `:558-562` shows cleanup, `:576-584,597-605` owns this fixture and `:605-612` reads its timing markers. The detached launch is at `evals/history/lib/run.mjs:355-360`.
- **Must preserve:** Keep the per-test cleanup hook, ready check, 400 ms delay, gap assertions, and exclusion of the final scan. If startup fails before a PID is written, still stop the runner. Tolerate a worker that already exited, keep the original test failure visible and report other cleanup errors. Give the fixture a finite lifetime as a backstop if the hook itself cannot run.
- **Do not touch:** The existing seven worker cases already clean up their recorded processes. Keep the slow-scan assertion that went red on the base (attack 9).
- **Proof:** On macOS from the repository root run `sh docs/reviews/compute-wins-evals-looks/repro/timeout.sh`. The inner test intentionally times out. The script exits 1 when the worker survives, 2 if the fixture could not be verified, and should exit 0 after cleanup is fixed.

## Reviewed and Dismissed

- held: 2. The detached system worker in the session tree was gone after shutdown.
- held: 3. A marked Node worker in another directory survived the first signal but was gone on return.
- held: 4. Concurrent stops shared one termination request.
- held: 5. The timeout path escalated after five seconds and reported the timeout.
- held: 6. An empty session completed without waiting for the scan interval on both revisions.
- held: 7. Loss of the first process list did not prevent escalation for the known child.
- held: 8. Both complete history runs passed, with lower processor time on HEAD in that pair.
- held: 9. The new test failed an assertion with the base runner and passed with HEAD.
- held: 10. All three measured waits following slow scans exceeded half a second.
- held: 12. A simulated persistent group did not start another poll after ten seconds. A scan already in progress can finish later, as on the base.

## Verdict

0 CRITICAL, 0 HIGH, 1 MEDIUM, 1 LOW. Finding 1 blocks merge. Finding 2 is a follow-up.
