# Pre-PR review: stillstats-incremental-typecheck Keep what the type check learned between runs

**Branch:** `compute-wins-incremental-typecheck` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, "Merge pull request #923 from nick-vogel/release-2026.12.30")
**Reviewed at:** HEAD `0027285d2cc6ca1c5845b4bb6455c36542c0eacb` ("Keep what the type check learned between runs") + 0 files with uncommitted changes, 0 untracked files at start, 2 files total, +25 / −1
**Reviewed against:** `docs/reviews/stillstats-incremental-typecheck/brief.md` (stands in for an issue), `AGENTS.md`, `CONTEXT.md`, `.claude/rules/` (`public-repository`, `testing`), and global review rules (`comments-must-be-load-bearing`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `test-every-fallback-path`, `nearest-in-repo-precedent`, `leave-the-code-better`, `measured-claims`)
**Date:** 2026-12-31
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                                                              | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Working surface and SHAs                                                                           | `git merge-base origin/main HEAD`, `git diff --name-status "$BASE"`, `git status --porcelain`, `git cat-file -t` on `a76bfa64` and `0027285d`                                                                                                                                                                                                                                                                                                                                                           | 2 files (+25 / −1), 1 commit (`0027285d`), clean working tree, both SHAs verified                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Cold vs warm `pnpm typecheck` timing (`$BASE` vs HEAD)                                             | APFS copy-on-write clone in `mktemp -d`; `/usr/bin/time -p pnpm typecheck` with `$BASE`'s `tsconfig.base.json`, then HEAD cold, warm run 2, and warm run 3                                                                                                                                                                                                                                                                                                                                              | `$BASE` cold: `8.10s` real (`21.21u + 4.57s = 25.78s` CPU); HEAD cold: `8.61s` real (`22.03u + 4.14s = 26.17s` CPU); HEAD warm 2: `5.05s` real (`10.26u + 4.62s = 14.88s` CPU); HEAD warm 3: `3.62s` real (`10.42u + 3.50s = 13.92s` CPU)                                                                                                                                                                                                                                                         |
| Config and file-list parity across all 22 `tsconfig.json` files                                    | Diffed `tsc -p <cfg> --showConfig` and `tsc -p <cfg> --listFilesOnly` between `$BASE` and warm HEAD across all 22 configs                                                                                                                                                                                                                                                                                                                                                                               | 0 file-list diffs; `--showConfig` differs only in `"incremental": true` and `"tsBuildInfoFile": "./node_modules/.cache/tsconfig.tsbuildinfo"`; 22 distinct `.tsbuildinfo` files written, including when invoked from repo root via `tsc -p apps/api/tsconfig.json`                                                                                                                                                                                                                                |
| Error persistence and standard invalidation                                                        | In temp clone: warm error repeated 2x and after unrelated edit, cold-error to warm rerun, nested `apps/extension/test/tsconfig.json` error, unused `@ts-expect-error` in `apps/web/src/cards-consent-types.ts`, cross-package `packages/api-types` -> `apps/{api,web,site,extension,worker}` and `apps/web/src` -> `apps/web/test`, `package.json` export removal, `tsconfig.base.json` option change, preserved-mtime edit, new file, deleted import, truncated `.tsbuildinfo`                         | All passed: errors persisted on every run, cross-package and config changes failed warm, and truncated `.tsbuildinfo` recovered cleanly                                                                                                                                                                                                                                                                                                                                                           |
| Global-scope (`affectsGlobalScope: true`) invalidation audit                                       | Audited all 22 `.tsbuildinfo` files for non-`node_modules` `affectsGlobalScope: true` files (5 found across 3 apps); tested warm edits and fixes via preserved repro `docs/reviews/stillstats-incremental-typecheck/repro/global-scope-stale-cache.mjs`                                                                                                                                                                                                                                                 | **Failed (Finding 1):** 5/5 checks fail on `typescript@7.0.2` (`microsoft/typescript-go#4664`). Warm `pnpm typecheck` exits 0 hiding errors in `apps/extension`, `apps/web`, and `apps/site`, suppresses 11 `apps/web` errors from a `packages/api-types` break when `apps/web/src/youtube-player.ts` also changed, and leaves stale errors stuck after fixing `apps/extension/src/env.d.ts`                                                                                                      |
| Recommended fix verification (`typescript@^7.1.2`)                                                 | In temp clone: `pnpm add -D -w typescript@^7.1.2`, ran preserved repro, cold and warm `pnpm typecheck`, `youtube-player.ts` `declare global` edit, error persistence, `pnpm build`, and `apps/extension/test/store-package.test.ts`                                                                                                                                                                                                                                                                     | Repro switched from 5/5 FAIL to 5/5 PASS (exit 0); all 22 configs pass; cold `9.38s` real (`19.96s` CPU) -> warm `5.47s` real (`12.79s` CPU); `pnpm build` and `store-package.test.ts` (4/4) pass                                                                                                                                                                                                                                                                                                 |
| Artifact hygiene (git, Biome, private terms, extension ZIPs, Docker, `pnpm install`, `pnpm build`) | In warm temp clone with all 22 `.tsbuildinfo` files present: `git status --porcelain`, `git check-ignore -v`, `pnpm lint`, `pnpm exec biome check tsconfig.base.json docs/reviews/stillstats-incremental-typecheck/brief.md`, `pnpm check:private` and `--range origin/main..HEAD`, live `wxt zip` for Chrome and Firefox (`unzip -Z1`), `.dockerignore` and Dockerfile inspection, `pnpm install --frozen-lockfile --offline`, `pnpm build`, and 5 non-Postgres suites under `apps/*/test/` (66 tests) | All 22 files gitignored (`.gitignore:1:node_modules/`); `biome check .` scanned the same 2,492 files before and after warm run (0 errors on changed files); `pnpm check:private` passed; 0 `.tsbuildinfo`/`node_modules` entries in Chrome ZIP (20 files), Firefox ZIP (20 files), Firefox `-sources.zip` (126 files), or `dist`/`.output`; `.dockerignore` excludes `**/node_modules` and `**/*.tsbuildinfo` and neither Dockerfile runs `tsc`; `pnpm install` exited 0; 66/66 warm tests passed |
| Tooling and eval test suites                                                                       | `pnpm test:tooling`, `pnpm test:evals`, and isolated `scripts/check-private-terms.test.mjs`                                                                                                                                                                                                                                                                                                                                                                                                             | `scripts/check-private-terms.test.mjs` passed 115/115 in isolation; 1 to 3 unrelated 5000ms scratch-git `TestTimeoutError` flakes occurred under concurrent CPU load (`scripts/check-private-terms.test.mjs` and `evals/task-graders.test.mjs`)                                                                                                                                                                                                                                                   |
| Full `pnpm test` (Postgres/RLS) and `pnpm test:browser`                                            | Not run                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Only `tsconfig.base.json` and `brief.md` changed; Docker/Postgres and headless Chrome infrastructure were not started                                                                                                                                                                                                                                                                                                                                                                             |
| Tautology audit (Phase 4.5)                                                                        | Skipped                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Branch adds no tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

**Overall:** The `tsconfig.base.json` placement (`${configDir}/node_modules/.cache/tsconfig.tsbuildinfo`) cuts warm `pnpm typecheck` CPU time nearly in half, keeps all 22 `tsconfig.json` file lists and checks identical to `$BASE`, and passes every git, lint, extension-ZIP, and Docker hygiene check. However, enabling `"incremental": true` while the repository remains locked to `typescript@7.0.2` hits `microsoft/typescript-go#4664`: whenever any of the repository's 5 `affectsGlobalScope: true` files changes, warm `pnpm typecheck` silently exits 0 while hiding real type errors (including suppressing all 11 `apps/web` errors from a `packages/api-types` change in the same warm batch) and leaves cached errors stuck after a fix. Upgrade `typescript` to `^7.1.2` in `package.json` and `pnpm-lock.yaml` (which already contains the fix and passed every check cleanly) before opening the PR.

## Approach decisions

- Keep `"incremental": true` and `"tsBuildInfoFile": "${configDir}/node_modules/.cache/tsconfig.tsbuildinfo"` in `tsconfig.base.json`, and resolve the TypeScript 7.0.2 global-scope incremental bug (`microsoft/typescript-go#4664`, fixed in PR #4665) by upgrading the root `typescript` devDependency from `^7.0.2` to `^7.1.2` in `package.json` and `pnpm-lock.yaml`, rather than disabling incremental mode on `apps/extension`, `apps/site`, and `apps/web` or stripping ambient declarations.

## Confirmed Issues

### 1. Enabling incremental type-checking on TypeScript 7.0.2 silently hides errors whenever a global-scope file changes — HIGH

- **Location:** `tsconfig.base.json:19-20` and `package.json:36` (locked to `typescript@7.0.2` in `pnpm-lock.yaml`)
- **Attribution:** Introduced. `git show a76bfa6481f30b1c9fbf1663ea31598a6446bfd2:tsconfig.base.json` has no `"incremental"` or `"tsBuildInfoFile"` (ends at `"noEmit": true` on line 18). Commit `0027285d2cc6ca1c5845b4bb6455c36542c0eacb` (`git log --oneline --reverse -S'"incremental": true' a76bfa64..HEAD`) enabled incremental builds while leaving `typescript` at `7.0.2`, making the compiler bug reachable on every warm `pnpm typecheck`.
- **Real-world trigger:** An agent or maintainer edits any of the five non-`node_modules` files marked `affectsGlobalScope: true` in this workspace (`apps/extension/src/env.d.ts`, `apps/extension/.wxt/types/globals.d.ts`, `apps/site/src/vite-env.d.ts`, `apps/web/src/vite-env.d.ts`, or `apps/web/src/youtube-player.ts`), or touches `apps/web/src/youtube-player.ts` or `apps/web/src/vite-env.d.ts` in the same session or rebase as a breaking type change in `packages/api-types`, and runs `pnpm typecheck` warm.

**Evidence** — `tsconfig.base.json:18-21` and `package.json:35-38`:

```json
    "noEmit": true,
    "incremental": true,
    "tsBuildInfoFile": "${configDir}/node_modules/.cache/tsconfig.tsbuildinfo"
  }
```

```json
    "happy-dom": "^21.0.4",
    "typescript": "^7.0.2",
    "vitest": "^5.1.2"
  }
```

**Failure mode** — TypeScript 7.0.2 carries `microsoft/typescript-go#4664` (fixed in PR #4665, released in `typescript@7.1.2`): when any changed file has `affectsGlobalScope: true`, incremental invalidation records the file's new content hash in `tsconfig.tsbuildinfo` without re-checking its dependents, and drops cross-package invalidation in the same warm batch. Executed via `node docs/reviews/stillstats-incremental-typecheck/repro/global-scope-stale-cache.mjs` on HEAD (`Version 7.0.2`), all 5 checks fail:

1. Changing `API_ORIGIN: string` to `number` in `apps/extension/src/env.d.ts` silently passes warm `pnpm typecheck` (exit 0) instead of reporting 4 `TS2322` errors across `src/entrypoints/{background,popup/main,studio.content,youtube.content}.ts`, and stays exit 0 on every subsequent warm run because `.tsbuildinfo` now stores the mutated hash.
2. Fixing `apps/extension/src/env.d.ts` after a cold failure leaves all 4 stale `TS2322` errors failing on every subsequent warm run (exit 1) until `.tsbuildinfo` is deleted.
3. Breaking `declare module 'virtual:highlights'` in `apps/web/src/vite-env.d.ts` silently passes warm (exit 0).
4. Adding a harmless comment to `apps/web/src/youtube-player.ts` (which has `declare global { interface Window { ... } }`) while breaking `ClientSettingsAnswer.version` (`string | null` -> `number | null`) in `packages/api-types/src/client-settings.ts` silently passes `tsc -p apps/web/tsconfig.json` warm (exit 0), hiding all 11 `TS2322`/`TS2379` errors across 11 files in `apps/web/src/`.
5. Breaking `VITE_OPENPANEL_API_URL` in `apps/site/src/vite-env.d.ts` silently passes warm (exit 0).

This directly violates brief criteria 2 ("An error is reported on every run until it is fixed, warm or cold") and 3 ("A type changed in a package fails the apps that use it, warm"), and triggers the exact risk named in Section 4 ("a stale file that hides an error").

**Recommended fix** — Upgrade `typescript` to `^7.1.2` in `package.json` and update `pnpm-lock.yaml` via `pnpm install` (or `pnpm add -D -w typescript@^7.1.2`):

```diff
--- a/package.json
+++ b/package.json
@@ -33,7 +33,7 @@
     "@testcontainers/postgresql": "^12.2.2",
     "@types/node": "^24.19.4",
     "happy-dom": "^21.0.4",
-    "typescript": "^7.0.2",
+    "typescript": "^7.1.2",
     "vitest": "^5.1.2"
   }
 }
```

**Remediation brief**

- **Design intent:** Every workspace `tsconfig.json` inherits `"incremental": true` and `"tsBuildInfoFile": "${configDir}/node_modules/.cache/tsconfig.tsbuildinfo"` from `tsconfig.base.json`. Correct warm type-checking requires TypeScript's incremental builder to re-check all dependents whenever a file with `affectsGlobalScope: true` changes, to avoid suppressing other cross-package invalidations in the same batch, and to clear cached errors when a global declaration is fixed. TypeScript 7.0.2 has `microsoft/typescript-go#4664`; upgrading to `typescript@^7.1.2` pulls in PR #4665 while keeping the incremental cache layout unchanged.
- **Full surface:**
  - `package.json:36` (`devDependencies.typescript`: `"^7.0.2"` -> `"^7.1.2"`)
  - `pnpm-lock.yaml` (regenerated by `pnpm install` so `typescript@7.1.2` is locked across root devDependencies and `wxt@0.21.5`'s optional `typescript` peer, which allows `>=5.4`; also bundled into the Firefox `-sources.zip` via `apps/extension/wxt.config.ts:39-40`)
  - No other `package.json` declares `typescript` (verified via `git grep '"typescript"'`).
- **Must preserve:**
  - All 22 `tsconfig.json` projects pass `pnpm typecheck` cold and warm with the same files and checks as `$BASE`.
  - A second `pnpm typecheck` takes less processor time than the first (verified on 7.1.2: `19.96s` CPU cold -> `12.79s` CPU warm).
  - Errors persist across repeated warm runs and clear on fix.
  - `pnpm build`, `pnpm lint`, `pnpm check:private`, and `apps/extension/test/store-package.test.ts` (4 tests) remain green.
  - If a future TypeScript upgrade reintroduces a `.tsbuildinfo` format change, TS 7 discards mismatched-version buildinfo files automatically; no manual cache-clearing step is required for developers.
- **Do not touch:** `tsconfig.base.json:19-20`, `.gitignore`, `.dockerignore`, `biome.json`, `apps/extension/wxt.config.ts`, and `.github/workflows/ci.yml` (all verified clean in Reviewed and Dismissed below).
- **Proof:** Run `node docs/reviews/stillstats-incremental-typecheck/repro/global-scope-stale-cache.mjs` from the repo root. It exits 1 now with 5/5 FAIL on `Version 7.0.2`, and must exit 0 with 5/5 PASS on `Version 7.1.2`. Then run `pnpm typecheck` twice (confirming exit 0 and lower CPU time on run 2), `pnpm lint`, `pnpm build`, and `pnpm exec vitest run apps/extension/test/store-package.test.ts`.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Extension sources ZIP (`apps/extension/wxt.config.ts:31-51`) — `wxt`'s default `excludeSources` includes `**/node_modules` with `dotSources: false`, and `apps/extension/test/**` is excluded; live `wxt zip` for Chrome and Firefox with all 22 `.tsbuildinfo` files present produced 0 `.tsbuildinfo` or `node_modules` entries in Chrome ZIP (20 files), Firefox ZIP (20 files), and Firefox `-sources.zip` (126 files).
- Creating `node_modules/.cache/tsconfig.tsbuildinfo` inside `apps/{extension,site,web}/test/` and `packages/api-types/` (which previously had no `node_modules/`) — all 22 paths are ignored by `.gitignore:1` (`node_modules/`) and `.gitignore:6` (`*.tsbuildinfo`); `biome check .` scanned the exact same 2,492 files before and after a warm run; `lint/test-limits.mjs` and `pnpm check:private` ignore them; `pnpm install --frozen-lockfile --offline` exits 0 and preserves them; 66/66 tests across 5 non-Postgres suites under `apps/*/test/` and `pnpm build` pass while they exist; a repo-wide `git grep` of `readdir` and `glob` found no walker scanning those directories.
- Docker image inclusion (`apps/api/Dockerfile`, `apps/worker/Dockerfile`, `.dockerignore`) — `.dockerignore` excludes `**/node_modules`, `**/test`, and `**/*.tsbuildinfo`, and neither Dockerfile runs `tsc` or `pnpm typecheck`.
- CI cold-start requirement (`.github/workflows/ci.yml`) — `actions/setup-node` uses `cache: pnpm`, which caches only the pnpm store and never `node_modules/`, so every CI job starts cold.
- Same-directory `.tsbuildinfo` collisions or root-cwd `tsc -p` path drift — all 22 `tsconfig.json` files live in distinct directories, `${configDir}` resolves to each config's own directory even when invoked from the repo root (`tsc -p apps/api/tsconfig.json`), and `--listFilesOnly` + `--showConfig` match `$BASE` across all 22 configs aside from `incremental` and `tsBuildInfoFile`.
- `wxt prepare` busting `apps/extension` incremental cache — running `wxt prepare` before a warm `tsc -p tsconfig.json` still reduced CPU time from `1.00s` (`0.86u + 0.14s`) cold to `0.41s` (`0.32u + 0.09s`) warm.
- Repeated error persistence, standard cross-package invalidation, same-mtime edits, `tsconfig.base.json` option edits, `package.json` export removals, unused `@ts-expect-error`, deleted imports, and truncated `.tsbuildinfo` recovery — all verified passing by execution.
- Transient 5000ms timeouts in `scripts/check-private-terms.test.mjs` and `evals/task-graders.test.mjs` during concurrent load — pre-existing host contention unrelated to `tsconfig.base.json`; `scripts/check-private-terms.test.mjs` passed 115/115 when run alone.

## Minor / nits

None.

## Test quality

Branch adds no tests (Phase 4.5 tautology audit skipped).

## Before opening the PR

- **CI readiness:** Upgrade `typescript` to `^7.1.2` in `package.json` and `pnpm-lock.yaml`, then run `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, `pnpm test:tooling`, and `pnpm test:evals`.
- **Commit hygiene:** Commit the `package.json` + `pnpm-lock.yaml` fix for Finding 1 and this review doc (`docs/reviews/stillstats-incremental-typecheck/pre-pr-review-1.md` plus `repro/global-scope-stale-cache.mjs`). No `.tsbuildinfo` files are tracked.
- **Likely reviewer asks:** Note in the PR body that TypeScript was bumped to `7.1.2` to avoid `microsoft/typescript-go#4664` on incremental global-scope invalidation, and include the cold vs warm `pnpm typecheck` CPU timings measured on `7.1.2`.

## Verdict

**Not ready.** Fix Finding 1 (HIGH: upgrade `typescript` from `^7.0.2` to `^7.1.2` in `package.json` and `pnpm-lock.yaml`, verified with `docs/reviews/stillstats-incremental-typecheck/repro/global-scope-stale-cache.mjs`) before opening the PR.

## Remediation

| Finding | Verdict | Commit     | Proof                                                                 |
| ------- | ------- | ---------- | --------------------------------------------------------------------- |
| 1       | fixed   | `37f6d4b2` | The repro fails 5 of 5 on TypeScript 7.0.2 and passes 5 of 5 on 7.1.2 |
