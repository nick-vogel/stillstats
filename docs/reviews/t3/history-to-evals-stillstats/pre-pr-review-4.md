# Pre-PR review: t3/history-to-evals-stillstats History eval harness and graders (adversarial re-check)

**Branch:** `t3/history-to-evals-stillstats` vs `origin/main` (merge-base `afb1cc357588513daf8fa9f476debaf354737f6b`, Merge pull request #911 from nick-vogel/stillstats-760-staging-flags)
**Reviewed at:** HEAD `ce0b78cb4382265c94e0081c9d7e5e6d9404e759` (t3/history-to-evals-stillstats Give the tests that start a whole run 20 seconds), 50 files total, +4508 / -0, clean working tree
**Re-checked doc:** `docs/reviews/t3/history-to-evals-stillstats/pre-pr-review-3.md` (added at `ddf1fef9e59bcb2bb3ca2f52d3a9fed62301be0c`, t3/history-to-evals-stillstats pre-PR review 3, adversarial re-check)
**Fix commits in scope (5, matching the closure table in `pre-pr-review-3.md`):**

- `1a33b7a70a109d35f47b8ae1e6e51b65c6da2afd` - t3/history-to-evals-stillstats pre-PR review 3 finding 1: an apostrophe or a bracket inside a substitution hid the test runs after it
- `f40787b32a028549bc64a169903429083c886d25` - t3/history-to-evals-stillstats pre-PR review 3 finding 4: a quoted path to Vitest did not count as a test run
- `9beed6560782e2a7619464b675a2112c2976b7d7` - t3/history-to-evals-stillstats pre-PR review 3 finding 2: a process left by a shell that had ended, in a group of its own, outlived the session
- `162981f56a61bbaf0a9f94707593cb156f3f1eb2` - t3/history-to-evals-stillstats pre-PR review 3 finding 3: a process started while the session was ending outlived it
- `192057438df5a8b33d050b01ec91977b8256abe8` - t3/history-to-evals-stillstats pre-PR review 3 finding 2: rework: find what a session started by a mark in its environment too, since a server can change folder

Also present after `ddf1fef9e59bcb2bb3ca2f52d3a9fed62301be0c` (outside the `pre-PR review 3 finding` commit list): `c8543d79e0365a27e1ea1b0166d02389dd4eaea2` (closure table update) and `ce0b78cb4382265c94e0081c9d7e5e6d9404e759` (raises the `describe('the runner')` timeout in `evals/history.test.mjs` to 20 seconds).

**Date:** 2026-12-29
**Reviewer:** Gemini Neon (High), adversarial re-check

## What was verified and how

| Check                                                                                           | Method                                                                                                                                      | Result                                                                                       |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Eval unit suite on HEAD                                                                         | `pnpm test:evals`                                                                                                                           | Passed (4 files, 194 tests)                                                                  |
| Lint and test limits on HEAD                                                                    | `pnpm lint`                                                                                                                                 | Passed (0 errors)                                                                            |
| Public repository private terms on range                                                        | `pnpm check:private --range afb1cc357588513daf8fa9f476debaf354737f6b..HEAD`                                                                 | Passed (0 errors)                                                                            |
| Prior Finding 1 repro (`1a33b7a7`)                                                              | `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-shell-subst-regression.mjs`                                                 | Passed (exit 0)                                                                              |
| Prior Finding 2 repro (`9beed656`, `19205743`)                                                  | `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-reparented-bg-survives.mjs`                                                 | Passed (exit 0)                                                                              |
| Prior Finding 3 repro (`162981f5`)                                                              | `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-shutdown-spawn-survives.mjs`                                                | Passed (exit 0)                                                                              |
| Prior Finding 4 repro (`f40787b3`)                                                              | `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-quoted-vitest-regression.mjs`                                               | Passed (exit 0)                                                                              |
| Prior Finding 6 repro (`9beed656`)                                                              | `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-ps-failure-crash.mjs`                                                       | Passed (exit 0)                                                                              |
| Earlier Finding 2, 3, and 6 repros from `pre-pr-review-2.md`                                    | `node docs/reviews/t3/history-to-evals-stillstats/repro/{grandchild-hang,billing-race,grep-false-test-run}.mjs`                             | Passed (all exit 0)                                                                          |
| Differential check on `1a33b7a7` (`evals/history/lib/shell.mjs`)                                | Differential execution of `1a33b7a7^` vs HEAD across 39 shell substitution, heredoc, comment, quote, subshell, backtick, and unclosed cases | Held (0 regressions)                                                                         |
| Differential check on `f40787b3` (`evals/history/lib/checks.mjs`)                               | Differential execution of `f40787b3^` vs HEAD across 18 quoted/unquoted `.bin/vitest`, wrapper, non-wrapper, and variable cases             | Held (0 regressions)                                                                         |
| Closure check on `9beed656` + `19205743`: reparented SIP binary in session folder               | Executed runner `SIGTERM` with reparented `/bin/sleep 60` in session tree (`lsof` cwd path)                                                 | Held (terminated cleanly)                                                                    |
| Closure check on `9beed656` + `19205743`: reparented process in `/tmp` with detached grandchild | Executed runner `SIGTERM` with reparented stubborn `node` in `/tmp` spawning a third detached group                                         | Held (both terminated cleanly)                                                               |
| Closure check on `9beed656` + `19205743`: reparented process in `/tmp` on normal session exit   | Executed runner with session exiting normally after leaving detached reparented `node` in `/tmp`                                            | Held (terminated cleanly)                                                                    |
| Closure check on `162981f5` + `19205743`: stubborn process in `/tmp` spawned during shutdown    | Executed runner `SIGTERM` where session spawns a `SIGTERM`-ignoring detached process in `/tmp` during its shutdown handler                  | Held (escalated to `SIGKILL` and terminated)                                                 |
| Regression check on `9beed656` + `162981f5` + `19205743`: concurrent session isolation          | Executed `--trials 2 --jobs 2` where fast trial exits while slow sibling holds a detached background process                                | Held (sibling and its background server stayed alive until sibling finished; 2 rows written) |
| Regression check on `9beed656` + `19205743`: both `lsof` and `ps` failing                       | Executed runner with stubbed failing `ps` and `lsof` in `PATH`                                                                              | Held (exited 0, 0 scratch leftovers)                                                         |
| Regression check on `9beed656` + `19205743`: `runSession` spawn `ENOENT`                        | Executed `runSession` with nonexistent binary path                                                                                          | Held (rejected cleanly with `ENOENT`)                                                        |

**Overall:** All five fixed findings from `pre-pr-review-3.md` (Findings 1, 2, 3, 4, and 6) are closed, with every preserved repro and new regression test passing and all 194 tests in `pnpm test:evals` green. Differential and execution checks across all five fix commits found zero regressions and zero remaining closure gaps on the fixed findings.

## Prior-review closure

Out of 8 findings in `pre-pr-review-3.md`:

- **Fully closed (5):** Findings 1 (`1a33b7a7`), 2 (`9beed656`, rework `19205743`), 3 (`162981f5`), 4 (`f40787b3`), and 6 (closed alongside `9beed656`).
- **Untouched (3):** Findings 5, 7, and 8 (all LOW), intentionally deferred by the gate.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Finding 1 (`1a33b7a7`) - `repro/recheck-shell-subst-regression.mjs` passes (exit 0) and differential execution of `1a33b7a7^` vs HEAD across 39 shell substitution, heredoc, comment, nested `$(...)`, backtick, arithmetic, and subshell cases showed 0 regressions; the one unclosed-substitution case (`echo "$(cat f\npnpm test a.test.ts`) behaved identically on `1a33b7a7^` and HEAD and terminated without looping.
- held: Finding 4 (`f40787b3`) - `repro/recheck-quoted-vitest-regression.mjs` passes (exit 0) and differential execution of `f40787b3^` vs HEAD across 18 quoted/unquoted `.bin/vitest`, wrapper, non-wrapper (`grep`, `git grep`, `ls`, `echo`, `command -v`), and assignment cases showed 0 regressions.
- held: Finding 2 (`9beed656`, `19205743`) - `repro/recheck-reparented-bg-survives.mjs` and `repro/grandchild-hang.mjs` pass (exit 0), and execution confirmed termination of a reparented SIP `/bin/sleep` in the session tree (`lsof` cwd match), a reparented stubborn `node` in `/tmp` plus its detached grandchild (`SESSION_FOLDER` env match plus `ppid` closure), and a reparented process left behind on normal session exit.
- held: Finding 3 (`162981f5`, `19205743`) - `repro/recheck-shutdown-spawn-survives.mjs` passes (exit 0), and execution confirmed a stubborn (`SIGTERM`-ignoring) detached process spawned in `/tmp` during a session's `SIGTERM` handler is re-discovered by `endGroups` and killed via `SIGKILL`.
- held: Finding 6 (`9beed656`, `19205743`) - `repro/recheck-ps-failure-crash.mjs` passes (exit 0), and an additional run with both `ps` and `lsof` stubbed to exit 1 completed with exit 0 and 0 scratch leftovers.
- held: Concurrent session isolation and `runSession` error path (`9beed656`, `162981f5`, `19205743`) - a `--trials 2 --jobs 2` run confirmed that a fast trial's exit cleanup leaves a running sibling and its detached background process untouched until the sibling exits, and `runSession` with a missing executable still rejects cleanly with `ENOENT`.
- cleared: `lsof -a -d cwd -Fpn` record parsing in `markedBy` (`evals/history/lib/run.mjs:236`) - inspected all 653 live process records on this Mac; every `p<pid>` entry matched `^p(\d+)\nfcwd\nn(.*)$` with zero malformed blocks.
- cleared: `python3 -c "node_modules/.bin/vitest"` edge on `f40787b3` (`evals/history/lib/checks.mjs:67`) - invalid Python syntax (not a real command produced by sessions); real Python/Perl print snippets (`python3 -c "print('node_modules/.bin/vitest')"`) do not match `/^(?!\w+=)(?:.*\/)?\.bin\/vitest$/` and return 0 on both sides.

## Verdict

No proven break: **0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW** new issues or regressions. All MEDIUM-and-higher findings from `pre-pr-review-3.md` (Findings 1 through 4) plus Finding 6 (LOW) are closed and verified by execution. Ready to merge with follow-ups (the untouched LOWs from `pre-pr-review-3.md`, Findings 5, 7, and 8, and `pre-pr-review-2.md`, Finding 10).
