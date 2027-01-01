# Pre-PR review: stillstats-evals-looks Look at the machine's processes less often while an eval's session ends

**Branch:** `compute-wins-evals-looks` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, "Merge pull request #923 from nick-vogel/release-2026.12.30")
**Reviewed at:** HEAD `7efc0e3f06efc23f872675af20e2bfecb1256ea0` ("stillstats-evals-looks pre-PR review 1, closure"), 0 files with uncommitted changes, 0 untracked files at start (5 files changed, +319 / -7 vs merge-base)
**Re-check of:** `docs/reviews/stillstats-evals-looks/pre-pr-review-1.md` (added at `617bd26456c61e0518f1e8a1bb7b22808408056b`, "stillstats-evals-looks pre-PR review 1")
**Fix commits in scope:** `a19550dd2fcd9fba9f279bc5b23bd0244a7d6fa5` ("stillstats-evals-looks pre-PR review 1 finding 1: count the half second between two looks from the end of the first"; 2 files, +44 / -1; matches the closure table in `pre-pr-review-1.md`)
**Reviewed against:** `docs/reviews/stillstats-evals-looks/pre-pr-review-1.md`, `docs/reviews/stillstats-evals-looks/brief.md`, `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`), and the re-check protocol
**Date:** 2026-12-31
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                                | Method                                                                                                                                                                                                                        | Result                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Re-check surface and SHAs                                            | `git log --diff-filter=A` on `pre-pr-review-1.md`, `git log --grep "pre-PR review 1 finding"`, `git show a19550dd`, `git status --porcelain`, `git cat-file -t` on `a76bfa64`, `eefdf5a8`, `617bd264`, `a19550dd`, `7efc0e3f` | 1 fix commit (`a19550dd`, matching closure table: `evals/history/lib/run.mjs` +1/-1, `evals/history.test.mjs` +43/-0), clean working tree, all 5 SHAs verified                                                                                                           |
| Preserved repro for Finding 1 (parent vs HEAD)                       | `node docs/reviews/stillstats-evals-looks/repro/look-throttle-under-slow-groupsof.mjs` on HEAD (`7efc0e3f`) and against `git show 617bd264:evals/history/lib/run.mjs` in `mktemp -d`                                          | Red on parent `617bd264` (`exit 1`, median `123 ms` across 8 looks, gaps `121, 123, 114, 125, 116, 123 ms`); green on HEAD `7efc0e3f` (`exit 0`, median `522 ms` across 6 looks, gaps `526, 521, 518, 522 ms`)                                                           |
| New regression test standalone                                       | `pnpm exec vitest run --config vitest.tooling.config.ts evals/history.test.mjs -t "waits half a second after a slow look"`                                                                                                    | Passed: 1 passed, 68 skipped (`7815 ms`)                                                                                                                                                                                                                                 |
| New regression test red-before-green oracle (BASE vs parent vs HEAD) | Exact `ps` shim (`sleep 0.4`, `mtimeMs` gaps, `minGap > 850`) run in `mktemp -d` against `a76bfa64` (BASE), `617bd264` (parent, both idle and under 7-way concurrent load), and `7efc0e3f` (HEAD)                             | Red on BASE (`minGap=792 ms`, 8 looks), red on parent idle (`minGap=801 ms`, 8 looks), red on parent under 7-way load (`minGap=764 ms`, 7 looks), green on HEAD (`minGap=1224 ms`, 5 looks)                                                                              |
| 7-way concurrent stubborn-process benchmark (BASE vs parent vs HEAD) | Differential harness in `mktemp -d` importing `a76bfa64`, `617bd264`, and `7efc0e3f` versions of `evals/history/lib/run.mjs` across 7 concurrent stubborn workers                                                             | BASE: 68 looks, `125 ms` median wait, `22.67 s` CPU (`7.47 u + 15.20 s`); parent `617bd264`: 61 looks, `120 ms` median wait, `20.62 s` CPU; HEAD `7efc0e3f`: 32 looks (-53% vs BASE, -48% vs parent), `536 ms` median wait, `11.00 s` CPU (-51% vs BASE, -47% vs parent) |
| Fast-exit differential check (parent vs HEAD)                        | Single fast-exiting process on `SIGTERM` against `617bd264` vs `7efc0e3f` in `mktemp -d`                                                                                                                                      | No regression: 2 looks on both (`1116 ms` elapsed on parent, `1026 ms` on HEAD; `left.length === 0` bypass preserved)                                                                                                                                                    |
| Late shutdown-spawn differential check (parent vs HEAD)              | Detached stubborn grandchild spawned in `/` at 4.7 s after `SIGTERM` against `617bd264` vs `7efc0e3f` in `mktemp -d`                                                                                                          | No regression: both terminated all spawned processes (`spawned=2, alive=0`; `6278 ms` parent, `6545 ms` HEAD)                                                                                                                                                            |
| Eval suite (`evals/history.test.mjs` standalone)                     | `/usr/bin/time -p pnpm exec vitest run --config vitest.tooling.config.ts evals/history.test.mjs`                                                                                                                              | Passed: 1 file, 69/69 tests (`real 52.92 s`, `user 11.64 s`, `sys 21.10 s`, total `32.74 s` CPU vs `37.90 s` before fix despite adding an 8th stubborn-process test)                                                                                                     |
| Full eval suite (`pnpm test:evals`)                                  | `/usr/bin/time -p pnpm test:evals`                                                                                                                                                                                            | Passed: 4 files, 195/195 tests (`real 79.70 s`, `user 38.04 s`, `sys 39.47 s`)                                                                                                                                                                                           |
| Preserved `history-to-evals-stillstats` shutdown repros              | `node docs/reviews/t3/history-to-evals-stillstats/repro/{grandchild-hang,billing-race,recheck-ps-failure-crash,recheck-reparented-bg-survives,recheck-shutdown-spawn-survives}.mjs`                                           | All 5 passed (`exit 0`)                                                                                                                                                                                                                                                  |
| Lint and test limits                                                 | `pnpm lint` and `pnpm exec biome check evals/history/lib/run.mjs evals/history.test.mjs`                                                                                                                                      | Passed: 0 errors, 0 diagnostics on lines touched by `a19550dd` (1 pre-existing warning at `evals/history.test.mjs:100`)                                                                                                                                                  |
| Public-repository guard                                              | `pnpm check:private --range a76bfa6481f30b1c9fbf1663ea31598a6446bfd2..HEAD`                                                                                                                                                   | Passed (0 findings)                                                                                                                                                                                                                                                      |
| Full base-checkout Vitest run                                        | Not run                                                                                                                                                                                                                       | Non-Claude review rules disallow `git worktree add`; parent and BASE comparisons used `git show <sha>:evals/history/lib/run.mjs` in `mktemp -d` instead                                                                                                                  |
| Typecheck (`pnpm typecheck`)                                         | Not run                                                                                                                                                                                                                       | Fix commit touches only `.mjs` files outside TypeScript projects                                                                                                                                                                                                         |

**Overall:** Finding 1 from `pre-pr-review-1.md` is closed: `endGroups` now stamps `looked = Date.now() - began` after `groupsOf()` completes, cutting 7-way concurrent looks by ~50% and CPU time roughly in half while keeping the preserved repro and the new regression test red before the commit and green after. Every existing test, preserved shutdown repro, fast-exit check, and late shutdown-spawn check passes with no regressions. The branch is ready to open a PR.

## Prior-review closure

- **Fully fixed:** 1 of 1 (`pre-pr-review-1.md` Finding 1, MEDIUM, closed by `a19550dd`).
- **Partially fixed:** 0.
- **Untouched:** 0.

## Approach decisions

- Carried forward and verified as implemented: `endGroups` (`evals/history/lib/run.mjs:305-312`) measures `lookEveryMs` (500 ms) finish-to-start via `looked = Date.now() - began` after `groupsOf(child, tree)` returns, mirroring `packages/database/src/running-worker-check.ts:26,90`, while preserving the `left.length === 0` bypass, the 5-second `SIGTERM` grace period, and the 10-second total cap.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Start-to-start threshold (`> 850 ms`) passing falsely under contention in the new test** (`evals/history.test.mjs:611`) — cleared: although `look-$$` timestamps the start of `ps -axo` rather than the end of `groupsOf()`, checking `Math.min(...gaps) > 850` went cleanly red on both BASE (`minGap=792 ms`) and the fix parent (`minGap=801 ms` idle, `minGap=764 ms` under 7-way concurrent load), while passing with margin on HEAD (`minGap=1224 ms`, and `~920 ms` on Linux where `markedBy()` uses `/proc`).
- **Fast-exit delay introduced by stamping `looked` later** (`evals/history/lib/run.mjs:305-309`) — cleared: `left.length === 0` short-circuits before `waited - looked >= lookEveryMs` on both pass 0 and pass 1 once the session exits on `SIGTERM`. Verified by parent vs HEAD differential execution (2 looks on both, no added wait).
- **Late shutdown-spawn escape under fewer looks** (`evals/history/lib/run.mjs:303-312`) — cleared: `left.length === 0` after `SIGKILL` at 5 s triggers an immediate `groupsOf()` scan, leaving ~4.8 s before the 10 s cap. Verified by parent vs HEAD differential execution with a detached stubborn grandchild spawned in `/` at 4.7 s (`alive=0` on both) and by `recheck-shutdown-spawn-survives.mjs` (`exit 0`).
- **Hardcoded `/bin/ps` in the new test's shim** (`evals/history.test.mjs:592`) — cleared: `/bin/ps` exists on both macOS and Ubuntu Linux CI runners (`/bin` -> `/usr/bin`).

## Minor / nits

- `evals/history.test.mjs:599` — `whenDone(() => void runnerProcess.kill('SIGKILL'))` does not separately track and `SIGKILL` the detached stubborn agent PID if the test ever aborts or times out before `runnerProcess` finishes `endGroups()`, unlike the `it.concurrent.for` stubborn-process cases at lines 555-558; harmless when the test passes, no action required.

## Test quality

- Tests added in `a19550dd`: 1 (`evals/history.test.mjs:573-613`, `waits half a second after a slow look at the processes before the next`).
- Green against `$BASE` or fix parent: 0 (verified red on `$BASE` `a76bfa64` with `minGap=792 ms`, red on fix parent `617bd264` idle with `minGap=801 ms` and under 7-way concurrent load with `minGap=764 ms`, and green on HEAD `7efc0e3f` with `minGap=1224 ms` and standalone Vitest passing in 7.8 s).
- Tautology or removal-test shapes found: 0 (drives the real runner with a 400 ms `ps -axo` shim and asserts real wall-clock spacing between looks).

## Before opening the PR

- **CI readiness:** `pnpm test:evals` (195/195), `pnpm lint`, and `pnpm check:private` are all green on HEAD.
- **Commit hygiene:** Commit this re-check review doc under `docs/reviews/stillstats-evals-looks/pre-pr-review-2.md` before opening the PR; no other uncommitted changes exist.
- **Likely reviewer asks:** None remaining; the 7-way benchmark confirms ~50% fewer process scans and ~50% less CPU time with no loss of shutdown coverage.

## Verdict

**Ready to open a PR:** **0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW** confirmed issues. Finding 1 from `docs/reviews/stillstats-evals-looks/pre-pr-review-1.md` is closed and verified against both its preserved repro and the new regression test, with zero regressions across the eval suite and shutdown repros.
