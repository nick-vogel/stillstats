# Pre-PR review: stillstats-react-stacks Recheck of React owner stacks test fix

**Branch:** `compute-wins-react-stacks` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, `Merge pull request #923 from nick-vogel/release-2026.12.30`)
**Reviewed at:** HEAD `f48a4d48f93ed830916bc4d4e50af9e25c406ae7` (`stillstats-react-stacks pre-PR review 1 finding 1: test the way back to React's own stacks`) + 0 files with uncommitted changes, 0 untracked files at start. Branch total 5 files, +245 / −0 (excluding `docs/reviews/`: 3 files, +49 / −0).
**Delta under review:** Recheck of [pre-pr-review-1.md](pre-pr-review-1.md), added in `93db3a9fb1dfde8553169406d285aff574b6ed1c` (`stillstats-react-stacks pre-PR review 1`). Note: `pre-pr-review-1.md` has no appended remediation closure table; per the re-check procedure, this pass uses the git log commit list after `93db3a9f`, which holds one fix commit (`f48a4d48`) touching 1 file (`apps/web/src/without-owner-stacks.test.ts`), +19 / −8.
**Reviewed against:** `docs/reviews/stillstats-react-stacks/brief.md`, `pre-pr-review-1.md` Finding 1 and its remediation brief, `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`), and global review rules (`tests-can-go-red`, `tests-state-a-rule`).
**Date:** 2026-12-31
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## Fix commits in order

- `f48a4d48f93ed830916bc4d4e50af9e25c406ae7` stillstats-react-stacks pre-PR review 1 finding 1: test the way back to React's own stacks

## What was verified and how

Each parent-vs-HEAD and mutant check ran Vitest against copies in a temporary folder from `mktemp -d` (`git show f48a4d48^:...`), leaving the working tree untouched.

| Check                                                     | Method                                                                                                                                                                                                                                                                                                                                                    | Result                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fix scope and SHAs                                        | `git log --reverse "$DOC_AT"..HEAD --grep "pre-PR review 1 finding"`, `git show f48a4d48`, `git diff --stat 93db3a9f..HEAD -- ':!docs/reviews/'`, `git cat-file -t` on all cited SHAs                                                                                                                                                                     | One fix commit (`f48a4d48`); only `apps/web/src/without-owner-stacks.test.ts` changed (+19 / −8). `without-owner-stacks.ts` and `fake-api.ts` are untouched. Working tree clean; all SHAs verified.                                                                                                          |
| Finding 1 proof commands (parent vs HEAD)                 | Ran parent (`f48a4d48^`) in `mktemp -d` and HEAD in the repo under both default env and `REACT_OWNER_STACKS=1` (`pnpm test apps/web/src/without-owner-stacks.test.ts` and `REACT_OWNER_STACKS=1 pnpm test apps/web/src/without-owner-stacks.test.ts`)                                                                                                     | Parent (`f48a4d48^`): passed under default env (1/1), failed under `REACT_OWNER_STACKS=1` (`AssertionError` at line 12). HEAD (`f48a4d48`): passed under both default env (1/1) and `REACT_OWNER_STACKS=1` (1/1).                                                                                            |
| Must-preserve 1 (React upgrade rename tripwire)           | Ran HEAD `without-owner-stacks.test.ts` in `mktemp -d` against a no-op `without-owner-stacks.ts` stub under both default env and `REACT_OWNER_STACKS=1`                                                                                                                                                                                                   | Failed red in both modes at line 23 (`expect(stackOf()).toBe(stackOf())`, `AssertionError: expected Error: react-stack-top-frame to be Error: react-stack-top-frame`).                                                                                                                                       |
| Must-preserve 2 (`REACT_OWNER_STACKS` env guard tripwire) | Ran HEAD `without-owner-stacks.test.ts` in `mktemp -d` against `without-owner-stacks.ts` with `&& !process.env.REACT_OWNER_STACKS` removed, under both default env and `REACT_OWNER_STACKS=1`                                                                                                                                                             | Failed red in both modes at line 17 (`expect(stackOf()).not.toBe(stackOf())`, `AssertionError: expected Error: react-stack-top-frame not to be Error: react-stack-top-frame`).                                                                                                                               |
| Regression / cross-file isolation check                   | Ran `REACT_OWNER_STACKS=1 pnpm exec vitest run --maxWorkers=1 apps/web/src/without-owner-stacks.test.ts apps/web/src/cold-load-places.test.ts apps/web/src/calendar.test.ts`, plus a two-file descriptor probe in `mktemp -d` (`--maxWorkers=1` with default `isolate: true` vs `--no-isolate`), and `git grep -n "isolate"` across configs and workflows | Repo run passed (3 files, 11 tests; Vitest spawned 3 isolated workers). Under default `isolate: true`, the following file sees unpatched `recentlyCreatedOwnerStacks` (`value: 0`, `hasGet: false`) and distinct per-element stacks. No config, script, or workflow sets `isolate: false` or `--no-isolate`. |
| Lint, typecheck, private terms                            | `pnpm lint` (`biome check . && node lint/test-limits.mjs`), `pnpm exec biome check apps/web/src/without-owner-stacks.test.ts`, `pnpm typecheck`, `pnpm check:private --range a76bfa6481f30b1c9fbf1663ea31598a6446bfd2..HEAD`                                                                                                                              | All exited 0 cleanly (0 errors/warnings on changed files; 143 pre-existing Biome warnings and 3 infos in untouched files).                                                                                                                                                                                   |
| Full `pnpm test` across all packages / DB suites          | Not rerun in this recheck                                                                                                                                                                                                                                                                                                                                 | `f48a4d48` touched only `apps/web/src/without-owner-stacks.test.ts`, and integration suites require starting Postgres in Docker.                                                                                                                                                                             |

**Overall:** Review 1's single MEDIUM finding is closed, and the fix introduced no regression. `apps/web/src/without-owner-stacks.test.ts` now passes under both default env and `REACT_OWNER_STACKS=1`, fails red when either the React internals patch or the `REACT_OWNER_STACKS` env guard breaks, and leaves `without-owner-stacks.ts` and `fake-api.ts` untouched. No blockers remain.

## Prior-review closure

One fully fixed, zero partial, zero untouched, and zero closed through documentation alone.

- **1 (MEDIUM), closed.** `f48a4d48` replaced the top-level side-effect import with `vi.stubEnv` and `vi.resetModules()` inside a single ordered test (`REACT_OWNER_STACKS='1'` first, asserting distinct `Error` instances; then `REACT_OWNER_STACKS=''` after `vi.resetModules()`, asserting the shared `Error` instance), with `afterEach` restoring env stubs and resetting modules. Both review 1 proof commands pass, and both tripwire assertions were proved red against their respective mutants.

## Approach decisions

Updated from review 1:

- Isolate `apps/web/src/without-owner-stacks.test.ts` from the caller's `REACT_OWNER_STACKS` environment variable with `vi.stubEnv` and `vi.resetModules()` in a single ordered test (`REACT_OWNER_STACKS='1'` before `''`), rather than saving and restoring `React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE.recentlyCreatedOwnerStacks` directly in the test file. This keeps the test decoupled from React's internal symbol names and relies on Vitest's default per-file worker isolation (`isolate: true` in `vitest.config.ts`).

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Leaving `recentlyCreatedOwnerStacks` patched at the end of `without-owner-stacks.test.ts` (rather than restoring the descriptor in `afterEach`) — Checked with a two-file `--maxWorkers=1` probe under `REACT_OWNER_STACKS=1`: under Vitest's default `isolate: true` (`vitest.config.ts`), each test file runs in its own worker process so later files see the unpatched property (`value: 0`, `hasGet: false`). Only `--no-isolate` leaks the patch across files, and `git grep -n "isolate"` confirms no config, script, or CI workflow in the repository uses `isolate: false` or `--no-isolate`. Parent `f48a4d48^` did not restore the descriptor either, so this is not a regression.
- `apps/web/src/without-owner-stacks.ts` and `apps/web/src/fake-api.ts` — Verified untouched between `93db3a9f` and `f48a4d48`, matching Finding 1's "Do not touch" section.

## Minor / nits

None in the fix.

## Test quality

One test file modified (`apps/web/src/without-owner-stacks.test.ts`, +19 / −8). Verified red against both target regressions (a no-op / renamed-internals stub fails line 23; removing `!process.env.REACT_OWNER_STACKS` fails line 17) regardless of caller env, and green on HEAD under both default env and `REACT_OWNER_STACKS=1`. Zero tautologies or removal-only assertions.

## Before opening the PR

- **CI readiness:** `pnpm test apps/web/src/without-owner-stacks.test.ts`, `REACT_OWNER_STACKS=1 pnpm test apps/web/src/without-owner-stacks.test.ts`, `pnpm lint`, `pnpm typecheck`, and `pnpm check:private --range a76bfa6481f30b1c9fbf1663ea31598a6446bfd2..HEAD` all pass on HEAD (`f48a4d48`).
- **Commit hygiene:** Only this review document (`docs/reviews/stillstats-react-stacks/pre-pr-review-2.md`) was added during the recheck; HEAD and all tracked files are untouched. Commit the doc as `stillstats-react-stacks pre-PR review 2` (and append a closure table to `pre-pr-review-1.md` if desired by the pipeline) and re-run `pnpm check:private --range origin/main..HEAD` before pushing.
- **Likely reviewer asks:** None beyond what `pre-pr-review-1.md` already covered.

## Verdict

**Ready to open a PR as-is.** Zero CRITICAL, HIGH, MEDIUM, or LOW findings remain; review 1 Finding 1 (MEDIUM) is closed with no regressions.
