# Pre-PR review: stillstats-incremental-typecheck Keep what the type check learned between runs (re-check)

**Branch:** `compute-wins-incremental-typecheck` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, "Merge pull request #923 from nick-vogel/release-2026.12.30")
**Reviewed at:** HEAD `dcab8dae1253dfd0187f3568e00fff4220c67a82` ("stillstats-incremental-typecheck pre-PR review 1, closure") + 0 files with uncommitted changes, 0 untracked files at start, 6 files total vs merge-base, +424 / -90
**Delta under review:** Re-check of `docs/reviews/stillstats-incremental-typecheck/pre-pr-review-1.md` (added in `de8b2e4b9206047dd2ae42ed3e640807bbde455a`, "stillstats-incremental-typecheck pre-PR review 1"). Matching fix commit: `37f6d4b2be077effe8236f124bc84a910f499aa1` ("stillstats-incremental-typecheck pre-PR review 1 finding 1: move to TypeScript 7.1.2, whose warm check sees a changed global declaration"), 2 files, +99 / -89. Closure commit `dcab8dae1253dfd0187f3568e00fff4220c67a82` updated `pre-pr-review-1.md` and `brief.md`.
**Reviewed against:** `docs/reviews/stillstats-incremental-typecheck/pre-pr-review-1.md` (Finding 1 remediation brief and Approach decisions) and `docs/reviews/stillstats-incremental-typecheck/brief.md`
**Date:** 2026-12-31
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                               | Method                                                                                                                                                                                                                                              | Result                                                                                                                                                                                                                   |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Re-check surface and commit SHAs                                    | Ran `git log --diff-filter=A --format=%H -1 -- docs/reviews/stillstats-incremental-typecheck/pre-pr-review-1.md`, `git log --reverse --format='%H %s' "$DOC_AT"..HEAD --grep "pre-PR review 1 finding"`, `git show 37f6d4b2`, and `git cat-file -t` | Fix commit list matches the closure table (`37f6d4b2be077effe8236f124bc84a910f499aa1` only). `package.json:36` bumped `typescript` from `^7.0.2` to `^7.1.2`; `pnpm-lock.yaml` updated only `typescript`, its platform packages, and `wxt@0.21.5`'s optional `typescript` peer. No other `package.json` declares `typescript` and no `typescript@7.0.2` entry remains. All cited SHAs verified. |
| Preserved repro for Finding 1                                       | `node docs/reviews/stillstats-incremental-typecheck/repro/global-scope-stale-cache.mjs` on HEAD (`Version 7.1.2`)                                                                                                                                   | **Passed (5/5, exit 0):** warm breaks caught in `apps/extension/src/env.d.ts`, `apps/web/src/vite-env.d.ts`, `apps/site/src/vite-env.d.ts`, and `packages/api-types` alongside `apps/web/src/youtube-player.ts`; warm fix clears cached errors in `apps/extension/src/env.d.ts`. |
| Remaining global-scope triggers, persistence, and cross-package check | In `mktemp -d` APFS copy after cold warmup: audited all 22 `.tsbuildinfo` files for workspace `affectsGlobalScope: true` files (5 found, all version `7.1.2`), then tested warm break, repeated warm run #2, and warm fix on `apps/web/src/youtube-player.ts` (`declare global`), `apps/extension/.wxt/types/globals.d.ts`, `apps/extension/src/env.d.ts`, and `packages/api-types/src/client-settings.ts` (checked in `apps/web` and `apps/api`) | **Passed (14/14 checks):** every break failed warm on run #1 (`exit=2`), persisted on run #2 (`exit=2`), and cleared on fix (`exit=0`). All 5 workspace `affectsGlobalScope: true` files are verified closed.             |
| Cold vs warm `pnpm typecheck` timing on HEAD (`7.1.2`)              | In `mktemp -d` APFS copy with all `tsconfig.tsbuildinfo` files cleared: `/usr/bin/time -p pnpm typecheck` cold (run 1) and warm (runs 2 and 3)                                                                                                      | All 3 runs exited 0 across all 19 workspace packages (22 `tsconfig.json` / 22 `tsconfig.tsbuildinfo` files). Cold: `12.30s` real (`15.52u + 4.81s = 20.33s` CPU); warm run 2: `6.28s` real (`9.72u + 4.27s = 13.99s` CPU); warm run 3: `7.56s` real (`9.38u + 4.32s = 13.70s` CPU). |
| Lockfile, build, lint, and public-repo checks                       | `pnpm install --frozen-lockfile --offline` and `pnpm build` in `mktemp -d` copy; `pnpm lint`, `pnpm exec biome check tsconfig.base.json package.json docs/reviews/stillstats-incremental-typecheck/repro/global-scope-stale-cache.mjs`, `pnpm check:private`, and `pnpm check:private --range origin/main..HEAD` on HEAD | All exited 0. Offline frozen install confirmed lockfile parity (`Already up to date`); full workspace build succeeded; Biome reported 0 errors on all branch files; private-terms check passed on tree and commit range. |
| Extension tests (including Firefox sources ZIP)                     | `pnpm exec vitest run apps/extension/test/store-package.test.ts` on HEAD and full `pnpm exec vitest run apps/extension/test/` warm in `mktemp -d` copy                                                                                              | `store-package.test.ts` passed 4/4; warm `apps/extension/test/` passed 7/7 files (64/64 tests).                                                                                                                          |
| Full `pnpm test` (Postgres/RLS), `pnpm test:browser`, and parent-side repro re-run | Not run                                                                                                                                                                                                                              | Only `package.json` and `pnpm-lock.yaml` changed in the fix commit; Docker/Postgres and headless Chrome infrastructure were not started. Parent `7.0.2` failure (5/5 FAIL) was already proved in `pre-pr-review-1.md`.   |

**Overall:** Commit `37f6d4b2` cleanly closes Review 1 Finding 1 (HIGH) by upgrading `typescript` from `^7.0.2` to `^7.1.2` in `package.json` and `pnpm-lock.yaml` without altering `tsconfig.base.json` or any unrelated dependency. All 5 preserved repro cases and all 14 additional warm global-scope, error-persistence, and cross-package checks pass on `7.1.2`, warm `pnpm typecheck` still uses roughly one-third less CPU time than cold, and offline install, build, lint, private-terms, and extension package tests all pass with no regressions.

## Approach decisions

- Carried forward from `pre-pr-review-1.md` and followed unchanged by `37f6d4b2`: keep `"incremental": true` and `"tsBuildInfoFile": "${configDir}/node_modules/.cache/tsconfig.tsbuildinfo"` in `tsconfig.base.json`, and resolve the TypeScript 7.0.2 global-scope incremental bug (`microsoft/typescript-go#4664`, fixed in PR #4665) by upgrading the root `typescript` devDependency from `^7.0.2` to `^7.1.2` in `package.json` and `pnpm-lock.yaml`.

## Prior-review closure

1 fully fixed, 0 partially fixed, 0 untouched.

- **Finding 1 (HIGH), Closed (`37f6d4b2be077effe8236f124bc84a910f499aa1`):** Upgraded `devDependencies.typescript` in `package.json:36` from `^7.0.2` to `^7.1.2` and regenerated `pnpm-lock.yaml` (updating root `typescript`, its `@typescript/typescript-*` platform binaries, and `wxt@0.21.5`'s optional `typescript` peer). Verified against both the preserved repro (5/5 PASS on `Version 7.1.2`) and the remaining workspace `affectsGlobalScope: true` files (`apps/web/src/youtube-player.ts` `declare global` and `apps/extension/.wxt/types/globals.d.ts`), plus repeated warm error persistence and cross-package invalidation. Every "Do not touch" file (`tsconfig.base.json:19-20`, `.gitignore`, `.dockerignore`, `biome.json`, `apps/extension/wxt.config.ts`, `.github/workflows/ci.yml`) remained untouched.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `pnpm-lock.yaml` churn in `37f6d4b2`: audited every added and removed line; only `typescript` (`7.0.2` to `7.1.2`), its platform optional binaries (including the new `@typescript/typescript-android-arm64@7.1.2`), and `wxt@0.21.5`'s optional `typescript` peer changed, and `pnpm install --frozen-lockfile --offline` exits 0.
- `brief.md` edit in closure commit `dcab8dae`: updated Section 4 risk from "Low" to "Medium" and noted the TypeScript `7.1.2` requirement; consistent with Finding 1 and passes `pnpm check:private --range origin/main..HEAD`.
- Warm `pnpm typecheck` speedup under TypeScript `7.1.2`: held; CPU time dropped from `20.33s` cold to `13.99s` (warm run 2) and `13.70s` (warm run 3), with all 22 `tsconfig.tsbuildinfo` files written at version `7.1.2`.
- Extension packaging and build under TypeScript `7.1.2`: held; `pnpm build`, `apps/extension/test/store-package.test.ts` (4/4), and warm `apps/extension/test/` (64/64) all pass.

## Minor / nits

None.

## Test quality

Branch adds no tests (re-check of dependency upgrade; preserved repro `docs/reviews/stillstats-incremental-typecheck/repro/global-scope-stale-cache.mjs` verified 5/5 passing on HEAD).

## Before opening the PR

- **CI readiness:** `pnpm typecheck` (cold and warm), `pnpm build`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, and `apps/extension/test/` (64/64) are green on HEAD.
- **Commit hygiene:** Commit this re-check doc (`docs/reviews/stillstats-incremental-typecheck/pre-pr-review-2.md`) if keeping the full review audit trail. No `.tsbuildinfo` or scratch files are tracked.
- **Likely reviewer asks:** Include the cold vs warm `pnpm typecheck` CPU timings measured on TypeScript `7.1.2` and mention `microsoft/typescript-go#4664` as the reason for bumping `typescript` to `^7.1.2` alongside `tsconfig.base.json`.

## Verdict

**Ready to open a PR as-is.** 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. Review 1 Finding 1 (HIGH) is closed and no regression was found.
