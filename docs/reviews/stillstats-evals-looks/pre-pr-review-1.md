# Pre-PR review: stillstats-evals-looks Look at the machine's processes less often while an eval's session ends

**Branch:** `compute-wins-evals-looks` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, "Merge pull request #923 from nick-vogel/release-2026.12.30")
**Reviewed at:** HEAD `eefdf5a89792f25db45bd3018e6149b67f47c521` ("Look at the machine's processes less often while a session ends"), 0 files with uncommitted changes, 0 untracked files at start, 2 files total, +36 / -7
**Reviewed against:** `docs/reviews/stillstats-evals-looks/brief.md` (stands in for an issue), `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`), global review rules (`comments-must-be-load-bearing`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `test-every-fallback-path`, `leave-the-code-better`, `nearest-in-repo-precedent`, `measured-claims`), and prior approach decisions in `docs/reviews/t3/history-to-evals-stillstats/pre-pr-review-3.md`
**Date:** 2026-12-31
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                                             | Method                                                                                                                                                                                                                                                                           | Result                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Working surface and SHAs                                                          | `review-source`, `git merge-base origin/main HEAD`, `git diff --name-status "$BASE"`, `git status --porcelain`, `git cat-file -t` on `a76bfa64` and `eefdf5a8`                                                                                                                   | 2 files (`docs/reviews/stillstats-evals-looks/brief.md`, `evals/history/lib/run.mjs`), +36 / -7, 1 commit (`eefdf5a8`), clean working tree, both SHAs verified                                                                                                                                                                                                                                       |
| Public-repository guard                                                           | `pnpm check:private --range a76bfa6481f30b1c9fbf1663ea31598a6446bfd2..HEAD`                                                                                                                                                                                                      | Passed (0 findings)                                                                                                                                                                                                                                                                                                                                                                                  |
| Lint and test limits                                                              | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and `pnpm exec biome check evals/history/lib/run.mjs`                                                                                                                                                                 | Passed (0 errors; 0 diagnostics on changed files)                                                                                                                                                                                                                                                                                                                                                    |
| Eval suite (`evals/history.test.mjs` standalone)                                  | `/usr/bin/time -p pnpm exec vitest run --config vitest.tooling.config.ts evals/history.test.mjs`                                                                                                                                                                                 | Passed: 1 file, 68/68 tests (`real 43.19s`, `user 12.52s`, `sys 25.38s`)                                                                                                                                                                                                                                                                                                                             |
| Full eval suite (`pnpm test:evals`)                                               | `/usr/bin/time -p pnpm test:evals`                                                                                                                                                                                                                                               | Clean run passed: 4 files, 194/194 tests (`real 84.16s`, `user 37.59s`, `sys 43.80s`). An earlier run stacked behind `pnpm lint` hit 2 transient timeouts (`evals/history.test.mjs:592` and `evals/task-graders.test.mjs:954`), neither touching `endGroups`                                                                                                                                         |
| Preserved `history-to-evals-stillstats` repros                                    | `node docs/reviews/t3/history-to-evals-stillstats/repro/*.mjs`                                                                                                                                                                                                                   | All `endGroups` / shutdown repros passed (`grandchild-hang.mjs`, `billing-race.mjs`, `recheck-ps-failure-crash.mjs`, `recheck-reparented-bg-survives.mjs`, `recheck-shutdown-spawn-survives.mjs`). The 4 failures are pre-existing deferred LOWs from `pre-pr-review-3.md` / `pre-pr-review-2.md` unrelated to `endGroups`                                                                           |
| 7-way concurrent stubborn-process benchmark (BASE vs HEAD vs finish-to-start fix) | Differential harness in `mktemp -d` importing `git show "$BASE":evals/history/lib/run.mjs`, HEAD `evals/history/lib/run.mjs`, and a temp patched copy (`looked = Date.now() - began` after `groupsOf`), across 1 initial + 3 interleaved rounds of 7 concurrent stubborn workers | **Confirmed Finding 1:** HEAD saved only 3% to 16% of looks (72 to 76 vs 74 to 91 on BASE) and 3% to 16% CPU (`21.65s` to `23.52s` vs `22.55s` to `27.09s`), with median end-to-start wait collapsing to `103 ms` to `107 ms` whenever `groupsOf` exceeded 400 ms. Finish-to-start consistently ran 48 to 49 looks (-35% to -46%), `14.08s` to `15.22s` CPU (-38% to -45%), and `509 ms` median wait |
| Fast-exit differential check (BASE vs HEAD vs fix)                                | Same harness with 1 normal process exiting on `SIGTERM`                                                                                                                                                                                                                          | Held: 2 looks on all three (`medianGap` 103 ms BASE, 102 ms HEAD, 101 ms fix); zero extra throttle delay when `left.length === 0`                                                                                                                                                                                                                                                                    |
| Late shutdown-spawn check (HEAD vs fix)                                           | Stubborn parent spawning a detached stubborn grandchild in `/` at 4.7 s after `SIGTERM`                                                                                                                                                                                          | Held on both HEAD (`6289 ms`, 2 spawned, 0 alive) and fix (`6131 ms`, 2 spawned, 0 alive)                                                                                                                                                                                                                                                                                                            |
| Preserved repro for Finding 1                                                     | `node docs/reviews/stillstats-evals-looks/repro/look-throttle-under-slow-groupsof.mjs`                                                                                                                                                                                           | Red on HEAD (`exit 1`, median gap `123 ms` across 8 looks); green on temp patched copy (`exit 0`, median gap `530 ms` across 5 looks)                                                                                                                                                                                                                                                                |
| Full base-checkout Vitest run                                                     | Not run                                                                                                                                                                                                                                                                          | Non-Claude review rules disallow `git worktree add`; BASE comparison used `git show "$BASE":evals/history/lib/run.mjs` in `mktemp -d` instead                                                                                                                                                                                                                                                        |
| Tautology audit (Phase 4.5)                                                       | Skipped                                                                                                                                                                                                                                                                          | Branch adds no tests                                                                                                                                                                                                                                                                                                                                                                                 |
| Typecheck (`pnpm typecheck`)                                                      | Not run                                                                                                                                                                                                                                                                          | Branch changes only `.mjs` and `.md` outside TypeScript projects                                                                                                                                                                                                                                                                                                                                     |

**Overall:** Process termination correctness holds across all existing tests, preserved shutdown repros, fast-exit sessions, and late shutdown-spawned processes. However, `endGroups` records `looked = waited` _before_ the synchronous `groupsOf()` call rather than _after_ it, so the 250 ms to 690 ms runtime of `ps` and `lsof` eats into `lookEveryMs` (500 ms) and completely bypasses the throttle whenever a look takes 400 ms or more, which happens routinely under the 7-way concurrent test load this branch targets. Fix Finding 1 (move `looked` after `groupsOf()` using `Date.now() - began` and add a regression test) before opening the PR.

## Approach decisions

- Measure `lookEveryMs` in `endGroups` (`evals/history/lib/run.mjs`) finish-to-start (`looked = Date.now() - began` after `groupsOf()` completes), mirroring `packages/database/src/running-worker-check.ts:26,90` where `lookEveryMs` is the pause after `read()` completes, while keeping `left.length === 0` as the immediate bypass for fast-exiting sessions and post-`SIGKILL` verification.
- Carried forward from `docs/reviews/t3/history-to-evals-stillstats/pre-pr-review-3.md`: `endGroups` continues scanning `groupsOf(child, tree)` until every group it asked to end was gone before the last look, with a 5-second `SIGTERM` grace window before `SIGKILL` and a 10-second total cap.

## Confirmed Issues

### 1. Recording `looked` before `groupsOf()` runs defeats the 500 ms look throttle under load — MEDIUM

- **Location:** `evals/history/lib/run.mjs:305-312`
- **Attribution:** introduced by `eefdf5a89792f25db45bd3018e6149b67f47c521` ("Look at the machine's processes less often while a session ends"). Verified with `git show a76bfa6481f30b1c9fbf1663ea31598a6446bfd2:evals/history/lib/run.mjs | grep -n -A8 'const left ='` (lines 299-307 had no `looked` / `lookEveryMs` guard) and `git log --oneline --reverse -S'lookEveryMs' a76bfa6481f30b1c9fbf1663ea31598a6446bfd2..HEAD` (returns `eefdf5a8` only).
- **Real-world trigger:** Running `evals/history.test.mjs` (7 concurrent stubborn-process tests, the exact workload named in `brief.md`) or stopping concurrent `pnpm evals:history --jobs 3` sessions on macOS, where `groupsOf()` calls `ps` and `lsof` synchronously and routinely takes 400 ms to 700 ms under contention (`pre-pr-review-3.md` already measured ~400 ms for a single look on this Mac).

**Evidence** — `evals/history/lib/run.mjs:305-313`:

```js
    // A look lists every process on the machine, so while some are left the next one waits.
    if (left.length === 0 || waited - looked >= lookEveryMs) {
      looked = waited
      const found = [...groupsOf(child, tree)].filter(
        (group) => !asked.has(group) && signal(group, 'SIGTERM'),
      )
      for (const group of found) asked.add(group)
      if (left.length + found.length === 0) break
    }
    await sleep(100)
```

**Failure mode** — `looked = waited` stamps the elapsed time _before_ `groupsOf(child, tree)` executes synchronously. On the next loop iteration after `await sleep(100)`, `waited - looked` equals `duration(groupsOf) + 100 ms`. Whenever `groupsOf()` takes 400 ms or more, `waited - looked >= 500` is already true on the very next pass, so the throttle skips zero iterations and falls back to the base branch's behavior (polling on every pass, 100 ms after the previous look ends). Even for a single uncontended stubborn session (`avgDur = 254 ms`), the actual wait between looks is only 204 ms to 305 ms rather than the 500 ms documented on `lookEveryMs` (`evals/history/lib/run.mjs:286`).

Executed proof across 4 rounds of 7 concurrent stubborn workers (1 initial + 3 interleaved, `mktemp -d` harness):

| Run     | BASE looks | HEAD looks | Fix looks | HEAD median wait (end to start) | Fix median wait (end to start) | BASE CPU (u+s) | HEAD CPU (u+s) |  Fix CPU (u+s) |
| ------- | ---------: | ---------: | --------: | ------------------------------: | -----------------------------: | -------------: | -------------: | -------------: |
| Initial |         74 |   72 (-3%) | 48 (-35%) |                    107 ms (avg) |                   468 ms (avg) |        22.55 s |  21.97 s (-3%) | 14.08 s (-38%) |
| Round 1 |         84 |  75 (-11%) | 49 (-42%) |                          303 ms |                         509 ms |        25.59 s | 21.65 s (-15%) | 15.16 s (-41%) |
| Round 2 |         91 |  76 (-16%) | 49 (-46%) |                          203 ms |                         509 ms |        27.09 s | 22.74 s (-16%) | 14.81 s (-45%) |
| Round 3 |         89 |  76 (-15%) | 49 (-45%) |                          103 ms |                         509 ms |        25.93 s |  23.52 s (-9%) | 15.22 s (-41%) |

Deterministic repro (`node docs/reviews/stillstats-evals-looks/repro/look-throttle-under-slow-groupsof.mjs`, using a 400 ms `ps -axo` shim matching observed macOS look cost):

- On HEAD (`eefdf5a8`): `FAIL: expected >= 450 ms between looks while a stubborn process remains, got median 123 ms across 8 looks (gaps: 120, 128, 117, 123, 131, 120 ms)` (`exit 1`).
- With the fix below: `PASS: waited median 530 ms between looks across 5 looks (gaps: 540, 530, 523 ms)` (`exit 0`).

**Recommended fix** — Record `looked` from `Date.now() - began` after `groupsOf(child, tree)` finishes, and add a focused regression test (for example in `evals/history.test.mjs`) verifying that `endGroups` waits at least `lookEveryMs` between looks when a stubborn process remains and a look is slow:

```diff
     if (left.length === 0 || waited - looked >= lookEveryMs) {
-      looked = waited
       const found = [...groupsOf(child, tree)].filter(
         (group) => !asked.has(group) && signal(group, 'SIGTERM'),
       )
+      looked = Date.now() - began
       for (const group of found) asked.add(group)
       if (left.length + found.length === 0) break
     }
```

**Remediation brief**

- **Design intent:** `endGroups` polls known process groups every 100 ms with `signal(group, 0)` (switching to `'SIGKILL'` at `waited >= 5000`, capped at `10_000` ms), while throttling the expensive machine-wide `groupsOf()` scan (`ps` + `lsof`) to wait `lookEveryMs` (500 ms) _between_ the end of one scan and the start of the next whenever any asked group is still alive. As soon as `left.length === 0`, the throttle is bypassed so fast-exiting sessions and post-`SIGKILL` cleanup scan immediately.
- **Full surface:** `evals/history/lib/run.mjs:286-314` (`lookEveryMs` and `endGroups`) and a regression test in `evals/history.test.mjs`. Verified via `git grep -nE 'groupsOf|endGroups|lsof|lookEveryMs'` that no other file in the repo implements a process-listing shutdown loop (`packages/database/src/running-worker-check.ts:26,90` already waits finish-to-start).
- **Must preserve:**
  - Immediate `groupsOf()` scan when `left.length === 0` so fast-exiting sessions finish with zero added delay (verified: 2 looks, 101 ms gap on fast exit).
  - Five-second `SIGTERM` grace period (`waited < 5000 ? 0 : 'SIGKILL'`) and 10-second total cap (`waited < 10_000`), plus late shutdown-spawn termination (a detached stubborn process spawned at 4.7 s is still discovered on the immediate `left.length === 0` scan after `SIGKILL` at 5 s and killed).
  - Idempotency of `end(child, tree)` via the `ending` map, `child.stdout` / `child.stderr` drain loop, and `pnpm test:evals` (all 194 tests, including all 7 concurrent stubborn-process cases in `evals/history.test.mjs:526-573`).
- **Do not touch:** `left.length === 0` bypass, `5000` ms / `10_000` ms deadlines, `ending` map idempotency, `groupsOf()` / `markedBy()` process discovery, and `let looked = Number.NEGATIVE_INFINITY` initialization (all verified under Reviewed and Dismissed).
- **Proof:** `node docs/reviews/stillstats-evals-looks/repro/look-throttle-under-slow-groupsof.mjs` (exits 1 on HEAD `eefdf5a8`, must exit 0 after fix), followed by `pnpm test:evals`, `pnpm lint`, and `pnpm check:private --range a76bfa6481f30b1c9fbf1663ea31598a6446bfd2..HEAD`.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Late shutdown-spawned process escaping termination** (`evals/history/lib/run.mjs:303-312`) — cleared: when already-asked groups die (either cleanly or after `SIGKILL` at 5 s), `left.length === 0` unconditionally bypasses the throttle and runs `groupsOf()` on the very next pass (+100 ms), leaving nearly 5 seconds before the 10-second cap to signal and `SIGKILL` any newly spawned group. Verified by execution with a detached stubborn grandchild spawned in `/` at 4.7 s after `SIGTERM` (0 alive on both HEAD and the fix) and by `docs/reviews/t3/history-to-evals-stillstats/repro/recheck-shutdown-spawn-survives.mjs` (exit 0).
- **Fast-exiting session delayed by 500 ms** (`evals/history/lib/run.mjs:305`) — cleared: pass 0 has `asked` empty (`left.length === 0`), and once the session exits on `SIGTERM`, pass 1 also has `left.length === 0`, bypassing `lookEveryMs`. Verified by execution (2 looks, ~101 ms to 103 ms gap on BASE, HEAD, and fix).
- **Missed final scan when a process is stuck in the kernel near 10 s** (`evals/history/lib/run.mjs:301-312`) — cleared: for `left` to stay non-empty past ~5.2 s, a process in `asked` must ignore `SIGKILL` (uninterruptible kernel sleep), in which case it cannot spawn user-space children, and killable processes were already discovered and killed on earlier scans.
- **Transient timeouts in first `pnpm test:evals` run** (`evals/history.test.mjs:592` and `evals/task-graders.test.mjs:954`) — cleared: neither test exercises `endGroups`; both passed cleanly on standalone `evals/history.test.mjs` (68/68, line 592 in 351 ms) and clean `pnpm test:evals` (194/194).
- **Eval template leakage of `docs/reviews/stillstats-evals-looks/brief.md`** (`evals/history/lib/run.mjs:62-75`) — cleared: `brief.md` mentions `evals/history.test.mjs`, which contains the literal substring `evals/history` matched by `reviewsOfTheEvals()`, so the folder is automatically stripped from eval templates.
- **Privacy policy and public-repository compliance** (`AGENTS.md`, `.claude/rules/public-repository.md`) — cleared: no new stored data or YouTube reads; `pnpm check:private --range a76bfa64..HEAD` passed with 0 findings.

## Minor / nits

- `evals/history/lib/run.mjs:298` — `let looked = Number.NEGATIVE_INFINITY` is redundant on pass 0 because `asked` starts empty so `left.length === 0` short-circuits before `waited - looked` is evaluated; harmless defensive initialization, no action required.

## Test quality

Branch adds no tests; Phase 4.5 (tautology audit) skipped. Note that adding a regression test alongside the Finding 1 fix will guard the throttle against future regressions.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm check:private`, and `pnpm test:evals` (194/194) are green on HEAD; re-run all three after fixing Finding 1.
- **Commit hygiene:** Commit Finding 1's fix (and its regression test) before opening the PR; commit this review doc and its preserved repro under `docs/reviews/stillstats-evals-looks/`.
- **Likely reviewer asks:** Proof that `evals/history.test.mjs` actually uses meaningfully less CPU under 7-way concurrency (which Finding 1's fix delivers: ~38% to 45% CPU reduction instead of ~3% to 16%).

## Verdict

**Not ready to open a PR:** **1 MEDIUM** confirmed issue blocks the PR (Finding 1: `looked` is stamped before the synchronous `groupsOf()` call, defeating the 500 ms throttle under macOS 7-way contention). **0 CRITICAL, 0 HIGH, 0 LOW** issues. Fix Finding 1 via `/pr-review-remediate docs/reviews/stillstats-evals-looks/pre-pr-review-1.md`, confirm `node docs/reviews/stillstats-evals-looks/repro/look-throttle-under-slow-groupsof.mjs` turns green and `pnpm test:evals` / `pnpm lint` / `pnpm check:private` pass, then proceed.

## Remediation

| Finding | Verdict | Commit     | Proof                                                               |
| ------- | ------- | ---------- | ------------------------------------------------------------------- |
| 1       | fixed   | `a19550dd` | The repro and the new test fail before the commit and pass after it |
