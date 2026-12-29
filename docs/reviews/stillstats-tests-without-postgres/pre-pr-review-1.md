# Pre-PR review: stillstats-tests-without-postgres Start Postgres only for the tests that use it

**Branch:** `stillstats-tests-without-postgres` vs `origin/main` (merge-base `2a9a682d113d9ccafdad8dc16db261a0cce55f98`, `Merge pull request #884 from nick-vogel/stillstats-881-cache-windows`)
**Reviewed at:** HEAD `177873d90234bbade91b4ee51ee3c5eaf67d5699` (`Start Postgres only for the tests that use it`) + 0 files with uncommitted changes, 0 untracked files at start, 7 files total, +113 / −3
**Reviewed against:** `docs/reviews/stillstats-tests-without-postgres/brief.md` (stands in for an issue), `AGENTS.md`, `CONTEXT.md`, `.claude/rules/` (`public-repository`, `testing`, `row-level-security-tests`), and global review rules (`comments-must-be-load-bearing`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `test-every-fallback-path`, `leave-the-code-better`, `nearest-in-repo-precedent`, `measured-claims`)
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                                                        | Method                                                                                                                                                                                                                                                                                                                                                                       | Result                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint                                                                         | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and targeted `pnpm exec biome check` on all 5 changed TS files                                                                                                                                                                                                                                                    | Passed (0 errors; 0 warnings/infos on changed files; 134 pre-existing warnings and 3 infos in untouched files).                                                                                                                                                                                                                                                                                    |
| Typecheck                                                                    | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                                                                                                                                       | Passed across all workspace packages and apps.                                                                                                                                                                                                                                                                                                                                                     |
| Public-repo guard                                                            | `pnpm check:private --range 2a9a682d113d9ccafdad8dc16db261a0cce55f98..HEAD`                                                                                                                                                                                                                                                                                                  | Passed.                                                                                                                                                                                                                                                                                                                                                                                            |
| Tooling and eval suites                                                      | `pnpm test:tooling` and `pnpm test:evals`                                                                                                                                                                                                                                                                                                                                    | Passed (`test:tooling`: 13 files, 286 tests; `test:evals`: 3 files, 126 tests).                                                                                                                                                                                                                                                                                                                    |
| AC 1 — non-Postgres runs skip container and ignore `TEST_DATABASE_ADMIN_URL` | Ran `pnpm test apps/web/src/app-list.test.ts` with `TEST_DATABASE_ADMIN_URL=postgres://127.0.0.1:1/nope` and `DOCKER_HOST=unix:///nonexistent.sock`, again with `TEST_DATABASE_ADMIN_URL` unset and broken `DOCKER_HOST`, plus 13 non-DB sample files across `apps/site`, `apps/web`, `apps/extension`, and all 10 non-DB packages                                           | Passed: `app-list.test.ts` 85/85 in both modes; `site-nav.test.ts` 21/21; 12-package batch 169/169 in 8.00s. No container started and `TEST_DATABASE_ADMIN_URL` was not read.                                                                                                                                                                                                                      |
| AC 2 — Postgres starts when any DB file is in the run                        | Ran `TEST_DATABASE_ADMIN_URL=postgres://127.0.0.1:1/nope pnpm test` on a mixed run (`apps/web/src/app-list.test.ts packages/database/test/tips.test.ts`) and on each of the 4 single-file allowlist entries (`apps/site/test/site.test.ts`, `apps/web/test/web.test.ts`, `packages/token-vault/src/token-vault.test.ts`, `packages/youtube-gateway/src/cache-sweep.test.ts`) | Confirmed: every run imported `global-setup.ts`, read `TEST_DATABASE_ADMIN_URL`, and attempted to connect to `127.0.0.1:1` (`ECONNREFUSED`).                                                                                                                                                                                                                                                       |
| AC 3 — full suite and `--shard` inventory                                    | Compared `pnpm exec vitest list --filesOnly` against the union of `--shard=1/10` through `10/10`; checked `shardsOf` across all 10 main shards and 8 `flag-values` shards; ran `--shard=1/2` and `--shard=2/2` on `app-list.test.ts tips.test.ts` with broken `TEST_DATABASE_ADMIN_URL`                                                                                      | Passed: 373 files total (123 in `usesPostgres`, 250 outside = 67.0%); exact disjoint union across all 10 shards (373 total, 373 unique, 0 diff). Every CI main shard holds 10–15 DB files and every `flag-values` shard holds 7–11. In the 2-file shard test, shard 1 (`app-list.test.ts`) skipped Postgres and passed 85/85; shard 2 (`tips.test.ts`) invoked `global-setup.ts` (`ECONNREFUSED`). |
| AC 4 — harness error when Postgres was not started                           | Temporary Vitest suite in `mktemp -d` with `globalSetup: []` calling `databaseUrlsOf(1)`, `databaseUrls()`, and `startApi(stubDb)`                                                                                                                                                                                                                                           | `databaseUrlsOf(1)` and `databaseUrls()` threw `This run started no Postgres. Add the test file to packages/database/test/uses-postgres.ts`. `startApi(stubDb)` threw `TypeError: Cannot read properties of undefined (reading 'webRoot')` (Finding 1).                                                                                                                                            |
| AC 5 — review repro config and watch mode                                    | Ran `docs/reviews/stillstats-540/repro/vitest.config.ts` (`--root .`) and `pnpm exec vitest --watch apps/web/src/app-list.test.ts` with `TEST_DATABASE_ADMIN_URL=postgres://127.0.0.1:1/nope`                                                                                                                                                                                | Confirmed: both invoked `global-setup.ts` and attempted to connect to `127.0.0.1:1` (`ECONNREFUSED`).                                                                                                                                                                                                                                                                                              |
| Transitive DB dependency audit across all 250 non-Postgres files             | Node script tracing static imports of all 250 suite files outside `usesPostgres` for `@creator-analytics/database/testing`, `packages/database/test/harness.ts`, `apps/api/test/start-api.ts`, `workerDatabaseUrls`, or `staticRoots`                                                                                                                                        | Passed: 250 files checked, 0 direct or transitive hits.                                                                                                                                                                                                                                                                                                                                            |
| Phase 4.5 — tautology / base oracle                                          | Ran `packages/database/test/uses-postgres.test.ts` against a stub returning `true` (base behaviour: always start Postgres) in `mktemp -d` (no `git worktree add`, per non-Claude reviewer rules), and ran the real file against `uses-postgres.ts`                                                                                                                           | Confirmed red against base-behaviour stub (1 failed: `a run of files that never use it does not`, expected `false`, got `true`); real file passes 11/11 in 324ms.                                                                                                                                                                                                                                  |
| Full `pnpm test` against a live Postgres container                           | Not run                                                                                                                                                                                                                                                                                                                                                                      | Integration tests require starting a Postgres container / Docker infrastructure, which review runs do not start; CI runs all 10 shards and 8 `flag-values` shards against Postgres 18.                                                                                                                                                                                                             |

**Overall:** The implementation satisfies every acceptance criterion and invariant in `docs/reviews/stillstats-tests-without-postgres/brief.md`, skips Postgres and `global-setup.ts` imports cleanly for all 250 non-database test files (67.0% of the 373-file suite), and preserves Postgres startup for mixed runs, single-file allowlist entries, review repro configs, watch mode, and CI shards without touching CI workflows or `maxWorkers`. Two LOW issues were confirmed: `ProvidedContext` in `packages/database/test/database-urls.ts` still types `workerDatabaseUrls` and `staticRoots` as non-optional and `apps/api/test/start-api.ts` dereferences `inject('staticRoots')` without a guard, and `README.md:64` misstates when a new database test must be added to `uses-postgres.ts`. Neither blocks the PR.

## Confirmed Issues

### 1. `ProvidedContext` still types `globalSetup` values as always defined and `startApi` dereferences `inject('staticRoots')` unguarded — LOW

- **Location:** `packages/database/test/database-urls.ts:22-25`, `apps/api/test/start-api.ts:274-275`
- **Attribution:** Introduced. At `$BASE` (`2a9a682d`, checked via `git show 2a9a682d:vitest.config.ts`), `vitest.config.ts` ran `packages/database/test/global-setup.ts` unconditionally, so both `workerDatabaseUrls` and `staticRoots` were always provided. Commit `177873d9` made `global-setup.ts` conditional via `run-setup.ts` and guarded `inject('workerDatabaseUrls')` in `packages/database/test/harness.ts:48` with a manual `: DatabaseUrls[] | undefined` annotation, leaving `ProvidedContext` non-optional and `inject('staticRoots')` unguarded in `apps/api/test/start-api.ts:274-275`.
- **Real-world trigger:** Only reached if a new test file outside `uses-postgres.ts` calls `startApi` with a non-harness `WebDatabase` and omits `webRoot` or `siteRoot`, or if a new helper calls `inject('workerDatabaseUrls')` / `inject('staticRoots')` relying on `ProvidedContext`'s type. No existing test in the repository does this, and `harness.ts` throws first for every test using the database fixture. Capped at LOW because it fails loudly rather than silently passing and has no existing caller path.

**Evidence** — `packages/database/test/database-urls.ts:20-26` and `apps/api/test/start-api.ts:274-275`:

```ts
declare module 'vitest' {
  interface ProvidedContext {
    /** One worker's database per entry, the worker with VITEST_POOL_ID n at index n - 1. */
    workerDatabaseUrls: DatabaseUrls[]
    /** Shared read-only static stand-in roots for startApi tests. */
    staticRoots: StaticRoots
  }
}
```
```ts
    webRoot: webRoot ?? inject('staticRoots').webRoot,
    siteRoot: siteRoot ?? inject('staticRoots').siteRoot,
```

**Failure mode** — Calling `startApi(stubDb)` in a Vitest run where `global-setup.ts` did not run (proved in `mktemp -d` with `globalSetup: []`) throws `TypeError: Cannot read properties of undefined (reading 'webRoot')` instead of naming `packages/database/test/uses-postgres.ts`, and `tsc` accepts unguarded reads of `inject('workerDatabaseUrls')` and `inject('staticRoots')` as always defined.

**Recommended fix** — Mark both `ProvidedContext` entries `| undefined`, remove the redundant manual type widening in `harness.ts:48`, and guard `inject('staticRoots')` in `start-api.ts` with the same error message:

```diff
--- a/packages/database/test/database-urls.ts
+++ b/packages/database/test/database-urls.ts
@@ -19,8 +19,8 @@ export interface StaticRoots {
 declare module 'vitest' {
   interface ProvidedContext {
     /** One worker's database per entry, the worker with VITEST_POOL_ID n at index n - 1. */
-    workerDatabaseUrls: DatabaseUrls[]
+    workerDatabaseUrls: DatabaseUrls[] | undefined
     /** Shared read-only static stand-in roots for startApi tests. */
-    staticRoots: StaticRoots
+    staticRoots: StaticRoots | undefined
   }
 }
--- a/packages/database/test/harness.ts
+++ b/packages/database/test/harness.ts
@@ -45,7 +45,7 @@ import { turnQueueOf } from './turn-queue.ts'
 /** The connections to the database of the Vitest worker with this VITEST_POOL_ID. */
 export function databaseUrlsOf(poolId: number): DatabaseUrls {
   // Undefined in a run that started no Postgres (uses-postgres.ts).
-  const workers: DatabaseUrls[] | undefined = inject('workerDatabaseUrls')
+  const workers = inject('workerDatabaseUrls')
   if (!workers) {
     throw new Error(
       'This run started no Postgres. Add the test file to packages/database/test/uses-postgres.ts',
--- a/apps/api/test/start-api.ts
+++ b/apps/api/test/start-api.ts
@@ -251,6 +251,14 @@ export async function startApi(
     logger,
   })
+  const staticRoots =
+    webRoot !== undefined && siteRoot !== undefined ? undefined : inject('staticRoots')
+  const resolvedWebRoot = webRoot ?? staticRoots?.webRoot
+  const resolvedSiteRoot = siteRoot ?? staticRoots?.siteRoot
+  if (resolvedWebRoot === undefined || resolvedSiteRoot === undefined) {
+    throw new Error(
+      'This run started no Postgres. Add the test file to packages/database/test/uses-postgres.ts',
+    )
+  }
   app = createApi({
     database,
     auth,
@@ -271,8 +279,8 @@ export async function startApi(
     clientSettings,
     appVersions,
     adminUserIds,
-    webRoot: webRoot ?? inject('staticRoots').webRoot,
-    siteRoot: siteRoot ?? inject('staticRoots').siteRoot,
+    webRoot: resolvedWebRoot,
+    siteRoot: resolvedSiteRoot,
   })
```

**Remediation brief**

- **Design intent:** `packages/database/test/run-setup.ts` skips importing and running `global-setup.ts` whenever a non-watch run contains only suite files outside `uses-postgres.ts`. Because `global-setup.ts` is the sole provider of both `workerDatabaseUrls` and `staticRoots`, both keys on Vitest's `ProvidedContext` can be `undefined` at runtime, and every `inject(...)` consumer must either receive explicit values or fail with an error naming `packages/database/test/uses-postgres.ts`.
- **Full surface:** Grep-verified every `inject(` call in the repository: `packages/database/test/database-urls.ts:22-25` (type declaration), `packages/database/test/harness.ts:48` (`inject('workerDatabaseUrls')`), and `apps/api/test/start-api.ts:274-275` (`inject('staticRoots')`). No other file calls `inject(`.
- **Must preserve:** Calling `startApi` with explicit `webRoot` and `siteRoot` must still avoid calling `inject('staticRoots')` (matching the existing `??` short-circuit). Throwing before `createApi` must keep the earlier `onTestFinished` cleanups registered for `google`, `server`, `fakeStripe`, and `timingWriter`. `pnpm typecheck`, `pnpm lint`, and all `apps/api`, `apps/site/test/site.test.ts`, and `apps/web/test/web.test.ts` suites must stay green.
- **Do not touch:** Do not split `staticRoots` creation out of `global-setup.ts` into `run-setup.ts` (that would add temp-dir I/O to non-DB runs). Do not modify `global-setup.ts`.
- **Proof:** `pnpm typecheck` passes with `ProvidedContext` narrowed to `| undefined`, and calling `startApi({} as WebDatabase)` in a Vitest run with `globalSetup: []` rejects with `This run started no Postgres. Add the test file to packages/database/test/uses-postgres.ts` rather than `TypeError`.

### 2. Comment hygiene — LOW (aggregated)

- `README.md:64` — `` `packages/database/test/uses-postgres.ts` names the files that may use it: add a test there when it is the first in its package to use the database. `` → `` `packages/database/test/uses-postgres.ts` names the files that may use it: add a test there unless its whole package is already listed. `` (`apps/site`, `apps/web`, `packages/token-vault`, and `packages/youtube-gateway` are matched by single file path rather than package prefix, so a second database test in any of those four packages also needs to be added.)

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`packages/database/test/run-setup.ts:15` reading `project.vitest.state.getPaths()` inside `globalSetup`** — Cleared. Verified in Vitest 5.1.2 (`node_modules/vitest/dist/chunks/cli-api.9v9AxcPO.js`) that `start()` resolves filters and `_shardSpecifications()` (or `preParseSpecifications()`), then `runFiles()` invokes `_testRun.start(specs)` -> `state.collectPaths(filepaths)` before `initializeGlobalSetup(specs)`. Confirmed by execution across single-file, mixed, sharded, repro-config, and watch runs.
- **`packages/database/test/run-setup.ts:18` forcing Postgres in watch mode (`project.vitest.config.watch`)** — Cleared. Required by Brief AC 5 because Vitest runs `globalSetup` once per watch session and later reruns can include database tests. Confirmed by execution (`vitest --watch apps/web/src/app-list.test.ts` triggered `global-setup.ts`).
- **`packages/database/test/run-setup.ts:6` computing `repositoryRoot` from `import.meta.url` instead of `project.config.root`** — Cleared. Prevents a custom config with a different `root` from matching `suiteFile`, and any symlink mismatch between `import.meta.url` and `state.getPaths()` produces a `../` relative path that fails open to starting Postgres rather than skipping it.
- **`packages/database/test/uses-postgres.ts:5-11` missing a database-using test file** — Cleared. Static import tracing of all 250 test files outside `usesPostgres` found 0 direct or transitive references to `@creator-analytics/database/testing`, `packages/database/test/harness.ts`, `apps/api/test/start-api.ts`, `workerDatabaseUrls`, or `staticRoots`, and 190 tests across 13 representative files in every non-DB app/package passed with broken `TEST_DATABASE_ADMIN_URL` and broken `DOCKER_HOST`.
- **`packages/database/test/uses-postgres.test.ts` (and 8 other pure-logic test files in `apps/api` and `packages/database`) starting Postgres when run alone** — Cleared. Matching the four database-built packages (`apps/api`, `apps/worker`, `packages/database`, `packages/retention-engine`) by directory prefix is an intentional trade-off documented in `uses-postgres.ts:1-4`, avoiding a high-churn per-file allowlist while still skipping Postgres for 250 of 373 suite files. Do not convert those four prefixes to per-file entries.
- **`packages/database/test/uses-postgres.ts:14` `suiteFile` regex drift vs `vitest.config.ts:21` `include` glob** — Cleared. All 373 files returned by `vitest list --filesOnly` match `suiteFile`; review repro paths under `docs/reviews/` and external temp paths do not match and fail open to starting Postgres.
- **No unit test mocking `global-setup.ts` to test `run-setup.ts` directly** — Cleared. `lint/no-mocked-database-module.grit` forbids `vi.mock` of relative modules inside `packages/database/`, and the decision logic is isolated in `runUsesPostgres` (`uses-postgres.test.ts`, 11 tests). Do not add a `vi.mock('./global-setup.ts')` test inside `packages/database/`.
- **Backward compatibility for configs pointing directly at `packages/database/test/global-setup.ts` (e.g. `docs/reviews/creator-analytics-265/repro/vitest.config.ts`) and `.github/workflows/ci.yml:51`** — Cleared. `global-setup.ts` was not moved or changed.

## Minor / nits

- `packages/database/test/uses-postgres.test.ts:18` uses the synthetic path `'apps/worker/src/worker.test.ts'` (the real file lives at `apps/worker/test/worker.test.ts`); both match `suiteFile` and the `apps/worker/` prefix, so the assertion is unaffected.

## Test quality

- **Tests added:** 11 tests in 1 new file (`packages/database/test/uses-postgres.test.ts`).
- **Green against `$BASE` (assert nothing new):** 0. `uses-postgres.ts` does not exist at `$BASE`; running `uses-postgres.test.ts` against a base-behaviour stub (`runUsesPostgres = () => true`, always starting Postgres) fails `a run of files that never use it does not` (`expected true to be false`), and a `() => false` stub fails the other 10 tests.
- **Tautology / removal shapes found:** 0. Every test asserts a concrete classification rule on `runUsesPostgres` with clear rule-stating names (`tests-state-a-rule`).

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm check:private --range 2a9a682d..HEAD`, `pnpm test:tooling` (286/286), `pnpm test:evals` (126/126), and all executed non-Postgres and `global-setup.ts` dispatch checks pass on HEAD. Full `pnpm test` against Postgres 18 was not run locally and will run across all 10 shards and 8 `flag-values` shards in CI.
- **Commit hygiene:** Single clean commit (`177873d9`) with no uncommitted changes prior to writing this review doc; `.github/workflows/ci.yml` is untouched; `maxWorkers` remains capped at 2 locally (`stillstats#222`).
- **Likely reviewer asks:** None beyond optionally addressing the two LOW items (either before merge or as follow-ups).

## Verdict

**Ready to open a PR with optional follow-ups** (0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW). No merge blockers: all acceptance criteria and invariants in `docs/reviews/stillstats-tests-without-postgres/brief.md` hold and were verified by execution. Findings 1 and 2 are both LOW and can either be fixed before opening the PR or tracked as follow-ups.
