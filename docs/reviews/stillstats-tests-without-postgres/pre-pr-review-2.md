# Pre-PR review: stillstats-tests-without-postgres Start Postgres only for the tests that use it (adversarial)

**Branch:** `stillstats-tests-without-postgres` vs `origin/main` (merge-base `2a9a682d`, "Merge pull request #884 from nick-vogel/stillstats-881-cache-windows")
**Reviewed at:** HEAD `61559f29` (stillstats-tests-without-postgres pre-PR review 1) + 0 files with uncommitted changes, 8 files total, +268 / −3
**Reviewed against:** `docs/reviews/stillstats-tests-without-postgres/brief.md` (no issue), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `row-level-security-tests.md`, `testing.md`, `youtube-test-limits.md`), and global review rules
**Date:** 2026-12-29
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                            | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Result                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Surface, toolchain, and static checks                                                            | Checked git refs, merge base, diff, and starting status; ran `pnpm lint`, `pnpm typecheck`, and `pnpm check:private` on HEAD `61559f29`.                                                                                                                                                                                                                                                                                                                              | Passed. Clean working tree, 8 changed files (+268 / −3), lint/typecheck/private-terms checks green, Docker available locally.                                                                                                                                                |
| 1. Unlisted suite file using database harness in solo vs mixed run                               | In-memory Vite transform of unlisted `packages/token-vault/src/encryption.test.ts` importing `test` and `databaseUrls` from `@creator-analytics/database/testing`; ran solo (with broken `DOCKER_HOST` and `TEST_DATABASE_ADMIN_URL`) and alongside listed `packages/database/test/uses-postgres.test.ts`.                                                                                                                                                            | **Broke (MEDIUM).** Solo run failed naming `packages/database/test/uses-postgres.ts`, but the mixed run (matching full `pnpm test`, watch mode, and every CI shard) started Postgres for the listed file and silently passed the unlisted file (2 files, 12 tests passed).   |
| 2. Allowlist completeness across all 250 unlisted suite files                                    | Static transitive import walk across all 250 files where `runUsesPostgres([file]) === false`, plus executed 11 representative files covering every non-DB package (`apps/extension`, `apps/site`, `apps/web`, `packages/api-types`, `packages/fake-google`, `packages/fake-stripe`, `packages/releases`, `packages/reporter`, `packages/token-vault`, `packages/visual-system`, `packages/youtube-gateway`) with invalid `TEST_DATABASE_ADMIN_URL` and `DOCKER_HOST`. | **Held.** Zero transitive imports of `@creator-analytics/database/testing`, `packages/database/test/`, `apps/api/test/start-api`, `pg`, `@testcontainers`, `TEST_DATABASE_ADMIN_URL`, or `inject(`. All 11 cross-package runs passed (163 tests) without Postgres or Docker. |
| 3. Unlisted suite file calling `startApi` without `harness.ts`                                   | In-memory Vite transform of unlisted `packages/api-types/src/days.test.ts` calling `startApi({} as never)` without `webRoot`/`siteRoot`, run with invalid `TEST_DATABASE_ADMIN_URL` and `DOCKER_HOST`.                                                                                                                                                                                                                                                                | **Broke (LOW).** `apps/api/test/start-api.ts:274` threw `TypeError: Cannot read properties of undefined (reading 'webRoot')` instead of an error naming `packages/database/test/uses-postgres.ts`.                                                                           |
| 4. Symlinked worktree path and macOS case-variant `cwd`                                          | Created symlink `$SCRATCH/repo-link -> <worktree>` and also invoked from `/USERS/...` case-variant `cwd`, running `apps/web/src/app-list.test.ts` with broken `DOCKER_HOST` and `TEST_DATABASE_ADMIN_URL`.                                                                                                                                                                                                                                                            | **Held.** Both runs passed (85 tests) without starting Postgres because Vitest canonicalizes `config.root` and `moduleId` to the real path before `state.collectPaths`.                                                                                                      |
| 5. Vitest line-number location filter                                                            | Ran `pnpm exec vitest run packages/api-types/src/days.test.ts:7` with broken `DOCKER_HOST` and `TEST_DATABASE_ADMIN_URL`.                                                                                                                                                                                                                                                                                                                                             | **Held.** `state.getPaths()` holds the bare file path without `:7`; no Postgres started (completed in 221ms).                                                                                                                                                                |
| 6. Review repro config on top of `vitest.config.ts` and subdirectory invocation                  | Executed a test outside the suite (`mktemp -d`) with a config spreading `vitest.config.ts` against real Docker Postgres, and ran `apps/web/src/utc-format.test.ts` from `apps/web` with `--root ../.. --config vitest.config.ts` and broken `DOCKER_HOST`/`TEST_DATABASE_ADMIN_URL`.                                                                                                                                                                                  | **Held.** The outside-suite repro received real Postgres (`creator_analytics_test_worker_*`, `current_user = 'app_web'` in `web.asAnonymous`) and passed; the subdirectory non-PG run passed (4 tests) without Postgres.                                                     |
| 7. Watch mode with only a non-Postgres file                                                      | Ran `pnpm exec vitest --watch packages/api-types/src/days.test.ts` both normally and with `CI=true`, pointing `TEST_DATABASE_ADMIN_URL` at `127.0.0.1:1`.                                                                                                                                                                                                                                                                                                             | **Held.** Both watch runs entered `global-setup.ts` and attempted to connect to Postgres (`ECONNREFUSED` on `127.0.0.1:1`).                                                                                                                                                  |
| 8. Sharding parity (`--shard=1/8`..`8/8`) and post-shard gating                                  | Listed all suite files via `vitest list --filesOnly` and partitioned across 8 shards via `shardsOf`; also split one non-PG and one PG file across `--shard=1/2` and `--shard=2/2` with broken `DOCKER_HOST`/`TEST_DATABASE_ADMIN_URL`.                                                                                                                                                                                                                                | **Held.** All 8 shards partition the exact 373 suite files (372 from base + `uses-postgres.test.ts`, 15–16 PG files per shard). Shard 1/2 (`app-list.test.ts`) passed without Postgres; shard 2/2 (`uses-postgres.test.ts`) attempted Postgres (`ECONNREFUSED`).             |
| 9. Real Postgres startup for listed files, RLS tests, and 2 local workers                        | Executed `apps/web/src/utc-format.test.ts`, `packages/database/test/open.test.ts`, `packages/database/test/pro-grant-policies.test.ts`, `packages/database/test/worker-databases.test.ts`, and `packages/youtube-gateway/src/cache-sweep.test.ts` against real Docker Postgres.                                                                                                                                                                                       | **Held.** Postgres started, all 5 files (22 tests) passed, including RLS policy tests and worker 1/2 isolation.                                                                                                                                                              |
| 10. Programmatic Vitest (`createVitest`, `watch: false`) multi-run                               | Called `createVitest('test', { watch: false, config: './vitest.config.ts' })`, `standalone()`, `runTestFiles(['packages/api-types/src/days.test.ts'])`, then `runTestFiles(['packages/database/test/worker-databases.test.ts'])`.                                                                                                                                                                                                                                     | **Broke (LOW).** First run passed without Postgres and Vitest cached `_globalSetups`; second run of listed `worker-databases.test.ts` failed with `'This run started no Postgres. Add the test file to packages/database/test/uses-postgres.ts'`.                            |
| 11. No eager load of `global-setup.ts` or DB libraries, and no read of `TEST_DATABASE_ADMIN_URL` | Preloaded a `module.registerHooks` probe tracking resolution of `global-setup`, `testcontainers`, and `drizzle-kit` during `pnpm exec vitest run packages/api-types/src/days.test.ts` with broken `DOCKER_HOST` and `TEST_DATABASE_ADMIN_URL`.                                                                                                                                                                                                                        | **Held.** Passed 46 tests in 237ms with `loaded: []`; `global-setup.ts` (the sole reader of `TEST_DATABASE_ADMIN_URL`) and its dependencies were never resolved or imported.                                                                                                 |
| 12. Boundary inputs to `runUsesPostgres`, unchanged CI workflows, and `maxWorkers`               | Executed 22 boundary inputs against `runUsesPostgres`; checked `git diff 2a9a682d -- .github/` and `vitest.config.ts` `maxWorkers`.                                                                                                                                                                                                                                                                                                                                   | **Held.** All 22 inputs matched expected booleans; `.github/` diff is empty; `maxWorkers` remains `2` locally with `VITEST_MAX_WORKERS` override.                                                                                                                            |

**Overall:** Non-Postgres runs skip Docker, `TEST_DATABASE_ADMIN_URL`, and `global-setup.ts` cleanly across all 250 unlisted suite files, shards, line filters, symlinks, watch mode, and review repros. One MEDIUM break blocks merge: `packages/database/test/harness.ts` only checks whether `workerDatabaseUrls` is defined, so an unlisted suite file using the database harness silently passes in full `pnpm test`, watch mode, and every CI shard (each of which carries 15–16 Postgres files), allowing broken manifests to merge to `main`. Two LOW follow-up breaks cover `startApi` dereferencing unprovided `staticRoots` and programmatic `createVitest({ watch: false })` multi-runs.

## Confirmed Issues

### 1. An unlisted suite file using the database harness silently passes whenever it runs alongside any Postgres-listed file (full `pnpm test`, watch mode, or any CI `--shard`) — MEDIUM

- **Location:** `packages/database/test/harness.ts:46-57`
- **Attribution:** introduced by `177873d9` ("Start Postgres only for the tests that use it"). At merge-base `2a9a682d`, `git show 2a9a682d:packages/database/test/harness.ts | grep -n -A8 'databaseUrlsOf'` had no `uses-postgres.ts` check (`const urls = inject('workerDatabaseUrls')[poolId - 1]`). `git log --oneline --reverse -S'uses-postgres.ts' 2a9a682d..HEAD` points to `177873d9`.
- **Real-world trigger:** A developer or agent adds a new database-backed test file in one of the four individually-listed packages (`apps/site/test/`, `apps/web/test/`, `packages/token-vault/src/`, `packages/youtube-gateway/src/`) or adds the first database test in another package, forgets to list it in `packages/database/test/uses-postgres.ts` (or renames one of the four listed files), and validates with `pnpm test`, package-level `pnpm test packages/token-vault/`, watch mode, or PR CI (`--shard=1/8` through `8/8`, every shard of which contains 15–16 Postgres-listed files). Postgres starts for the other files, so the unlisted test passes locally and in CI, merges to `main`, and only fails later when run solo or in a non-Postgres subset.

**Evidence** — `packages/database/test/harness.ts:46-57`:

```ts
export function databaseUrlsOf(poolId: number): DatabaseUrls {
  // Undefined in a run that started no Postgres (uses-postgres.ts).
  const workers: DatabaseUrls[] | undefined = inject('workerDatabaseUrls')
  if (!workers) {
    throw new Error(
      'This run started no Postgres. Add the test file to packages/database/test/uses-postgres.ts',
    )
  }
  const urls = workers[poolId - 1]
  if (!urls) throw new Error(`No test database for the Vitest worker ${poolId}`)
  return urls
}
```

**Failure mode** — When `packages/token-vault/src/encryption.test.ts` (unlisted in `uses-postgres.ts`) imports `test` and `databaseUrls` from `@creator-analytics/database/testing` and runs together with listed `packages/database/test/uses-postgres.test.ts`, `run-setup.ts` starts Postgres for the listed file and provides `workerDatabaseUrls`. `databaseUrlsOf` sees `workers` is defined and returns worker URLs without checking whether the calling test file is listed, so the run exits 0 (2 files, 12 tests passed) instead of failing with an error naming `packages/database/test/uses-postgres.ts`. This violates `docs/reviews/stillstats-tests-without-postgres/brief.md` ("A test file outside the list that uses the database harness fails with an error that names the list") and the contract in `packages/database/test/uses-postgres.ts:3-4` ("A suite file that is not here and uses it fails at once, and its error names this list (harness.ts)").

**Recommended fix** — Share repository-relative path normalization in `packages/database/test/uses-postgres.ts` and check `expect.getState().testPath` against `runUsesPostgres` inside `databaseUrlsOf`:

```diff
--- a/packages/database/test/uses-postgres.ts
+++ b/packages/database/test/uses-postgres.ts
@@ -1,3 +1,8 @@
+import { relative, sep } from 'node:path'
+import { fileURLToPath } from 'node:url'
+
+const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url))
+
 // Which test files may use Postgres, through the database harness or the API's `startApi`: every
 // file of the packages built on the database, and the one file in each other package that does. A run
 // of none of them starts no Postgres (run-setup.ts). A suite file that is not here and uses it
@@ -13,6 +18,9 @@ const usesPostgres = [
 /** A file of the suite, as vitest.config.ts includes them. */
 const suiteFile = /^(?:apps|packages)\/[^/]+\/(?:src|test)\/.+\.test\.ts$/
 
+export const repositoryPathOf = (path: string) =>
+  relative(repositoryRoot, path).split(sep).join('/')
+
 /**
  * Whether a run of these files, given from the repository's root, needs Postgres. It does unless each
  * is a suite file known not to use it, so a file from elsewhere, such as a review's repro, gets one.
--- a/packages/database/test/run-setup.ts
+++ b/packages/database/test/run-setup.ts
@@ -1,10 +1,6 @@
-import { relative, sep } from 'node:path'
-import { fileURLToPath } from 'node:url'
 import type { TestProject } from 'vitest/node'
-import { runUsesPostgres } from './uses-postgres.ts'
-
-const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url))
+import { repositoryPathOf, runUsesPostgres } from './uses-postgres.ts'
 
 /**
  * The suite's global setup (vitest.config.ts): Postgres and what comes with it (global-setup.ts), for
@@ -13,9 +9,7 @@ const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url))
  */
 export default async function setup(project: TestProject) {
   // Vitest records the run's files, after its filters and `--shard`, before it calls this.
-  const files = project.vitest.state
-    .getPaths()
-    .map((path) => relative(repositoryRoot, path).split(sep).join('/'))
+  const files = project.vitest.state.getPaths().map(repositoryPathOf)
   if (!project.vitest.config.watch && !runUsesPostgres(files)) return
   const { default: startPostgres } = await import('./global-setup.ts')
   return startPostgres(project)
--- a/packages/database/test/harness.ts
+++ b/packages/database/test/harness.ts
@@ -1,7 +1,7 @@
 import { drizzle } from 'drizzle-orm/node-postgres'
 import pg from 'pg'
 import type { JobWithMetadata, PgBoss } from 'pg-boss'
-import { test as base, inject } from 'vitest'
+import { test as base, expect, inject } from 'vitest'
 import {
   type JobName,
   type JobQueue,
@@ -40,10 +40,19 @@ export {
 export { seedChannel, seedUser } from './seed.ts'
 
 import { turnQueueOf } from './turn-queue.ts'
+import { repositoryPathOf, runUsesPostgres } from './uses-postgres.ts'
 
 /** The connections to the database of the Vitest worker with this VITEST_POOL_ID. */
 export function databaseUrlsOf(poolId: number): DatabaseUrls {
+  const testPath = expect.getState().testPath
+  if (testPath) {
+    const file = repositoryPathOf(testPath)
+    if (!runUsesPostgres([file])) {
+      throw new Error(
+        `${file} uses Postgres but is not listed in packages/database/test/uses-postgres.ts`,
+      )
+    }
+  }
   // Undefined in a run that started no Postgres (uses-postgres.ts).
   const workers: DatabaseUrls[] | undefined = inject('workerDatabaseUrls')
   if (!workers) {
```

**Remediation brief**

- **Design intent:** `uses-postgres.ts` is the single source of truth for which suite files may touch Postgres. `run-setup.ts` uses it before workers start to skip Docker when no listed file is in the run, and `harness.ts` must enforce the same allowlist inside every worker so an unlisted suite file fails immediately even when another file in the run (or watch mode) caused Postgres to start. Files outside `suiteFile` (such as `docs/reviews/.../repro/*.test.ts` or temporary paths) evaluate `runUsesPostgres([file]) === true`, so they remain permitted. If `expect.getState().testPath` is undefined (for example, top-level module evaluation outside a hook, fixture, or test), the existing `!workers` guard remains the backstop on solo runs.
- **Full surface:**
  - `packages/database/test/uses-postgres.ts:1-22` (export `repositoryPathOf` using `fileURLToPath(new URL('../../../', import.meta.url))`)
  - `packages/database/test/run-setup.ts:1-21` (reuse `repositoryPathOf` instead of duplicating `repositoryRoot` and `relative(...).split(sep).join('/')`)
  - `packages/database/test/harness.ts:1-57` (check `expect.getState().testPath` in `databaseUrlsOf`; all harness entry points—`databaseUrls()`, `test`'s file-scoped `pool` fixture at `harness.ts:125`, `migrationDatabase()` at `packages/database/test/migration-database.ts:86`, and `worker-databases.test.ts`—flow through `databaseUrlsOf`)
  - `packages/database/test/uses-postgres.test.ts` (add regression coverage for `repositoryPathOf` and unlisted-file rejection)
- **Must preserve:**
  - Solo non-Postgres runs still throw an error naming `packages/database/test/uses-postgres.ts` when `workers` is undefined.
  - Out-of-range `poolId` still throws `No test database for the Vitest worker ${poolId}`.
  - Review repros outside `suiteFile` (such as `docs/reviews/<slug>/repro/*.test.ts` or `mktemp -d`) still receive Postgres and pass `databaseUrlsOf`.
  - All 123 listed database test files—including `packages/database/test/open.test.ts`, `packages/database/test/pro-grant-policies.test.ts`, `packages/database/test/worker-databases.test.ts`, `packages/youtube-gateway/src/cache-sweep.test.ts`, `packages/token-vault/src/token-vault.test.ts`, `apps/site/test/site.test.ts`, and `apps/web/test/web.test.ts`—keep passing.
  - `expect.getState().testPath` is populated in Vitest file-scoped fixtures (`pool`), `beforeAll`, and `test()` bodies (verified against Vitest 5.1.2).
- **Do not touch:** Do not alter `usesPostgres` regexes for existing packages (`apps/api`, `apps/worker`, `packages/database`, `packages/retention-engine`) or remove the `!project.vitest.config.watch` check in `run-setup.ts` (see Reviewed and Dismissed attacks 2, 7, 8, and 9).
- **Proof:** `node docs/reviews/stillstats-tests-without-postgres/repro/finding-1-unlisted-in-mixed-run.mjs` (currently exits 1 because `packages/token-vault/src/encryption.test.ts` silently passes alongside `packages/database/test/uses-postgres.test.ts`; must exit 0 after the fix, plus `pnpm exec vitest run packages/database/test/open.test.ts packages/database/test/worker-databases.test.ts packages/database/test/uses-postgres.test.ts`).

### 2. `startApi` crashes with an unguarded `TypeError` on `inject('staticRoots')` when called from an unlisted file without `harness.ts` — LOW

- **Location:** `apps/api/test/start-api.ts:274-275`, `packages/database/test/database-urls.ts:20-25`
- **Attribution:** pre-existing, exposed by `177873d9` ("Start Postgres only for the tests that use it"). `git show 2a9a682d:apps/api/test/start-api.ts | grep -n -A4 "inject('staticRoots')"` shows the unguarded `.webRoot`/`.siteRoot` access already existed on the base (previously reachable only when a config explicitly cleared `globalSetup: []`), and this branch widens it to every non-Postgres `pnpm test <file>` run because `run-setup.ts` skips `global-setup.ts` (which provides both `workerDatabaseUrls` and `staticRoots`).
- **Real-world trigger:** Low attainability: every existing caller of `startApi` in the repo obtains `database` from `harness.ts`'s `test` fixture, which fails first in `databaseUrlsOf`. Capped at LOW because hitting this requires a new unlisted test file that passes a non-harness/stub `WebDatabase` to `startApi` without `webRoot`/`siteRoot` (upgrade to MEDIUM if any test introduces a fake `WebDatabase` with `startApi`, check via `git grep -n 'startApi(' -- apps/ packages/`).

**Evidence** — `apps/api/test/start-api.ts:274-275`:

```ts
    webRoot: webRoot ?? inject('staticRoots').webRoot,
    siteRoot: siteRoot ?? inject('staticRoots').siteRoot,
```
and `packages/database/test/database-urls.ts:20-25`:

```ts
declare module 'vitest' {
  interface ProvidedContext {
    workerDatabaseUrls: DatabaseUrls[]
    staticRoots: StaticRoots
  }
}
```

**Failure mode** — When an unlisted suite file calls `startApi(stubDatabase)` without `webRoot` or `siteRoot`, `run-setup.ts` skips `global-setup.ts`, so `inject('staticRoots')` returns `undefined` despite its non-optional `ProvidedContext` type. `start-api.ts:274` throws `TypeError: Cannot read properties of undefined (reading 'webRoot')` instead of an error naming `packages/database/test/uses-postgres.ts`.

**Recommended fix** — Mark both `ProvidedContext` fields optional in `packages/database/test/database-urls.ts` and guard `inject('staticRoots')` in `apps/api/test/start-api.ts`:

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
--- a/apps/api/test/start-api.ts
+++ b/apps/api/test/start-api.ts
@@ -250,6 +250,15 @@ export async function startApi(
     reporter,
     logger,
   })
+  let resolvedWebRoot = webRoot
+  let resolvedSiteRoot = siteRoot
+  if (resolvedWebRoot === undefined || resolvedSiteRoot === undefined) {
+    const staticRoots = inject('staticRoots')
+    if (!staticRoots) {
+      throw new Error(
+        'This run started no Postgres. Add the test file to packages/database/test/uses-postgres.ts',
+      )
+    }
+    resolvedWebRoot ??= staticRoots.webRoot
+    resolvedSiteRoot ??= staticRoots.siteRoot
+  }
   app = createApi({
     database,
     auth,
@@ -271,8 +280,8 @@ export async function startApi(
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

- **Design intent:** `global-setup.ts` provides both `workerDatabaseUrls` and `staticRoots`, and `run-setup.ts` omits both on non-Postgres runs. Typing both as `| undefined` in `ProvidedContext` forces every `inject(...)` caller to handle their absence, and `startApi` only reads `staticRoots` when `webRoot` or `siteRoot` is omitted, failing with the same `uses-postgres.ts` guidance if unprovided.
- **Full surface:**
  - `packages/database/test/database-urls.ts:20-25` (only `ProvidedContext` declarations in the repo)
  - `apps/api/test/start-api.ts:250-285` (only caller of `inject('staticRoots')`, verified via `git grep -n 'staticRoots'`)
  - `packages/database/test/harness.ts:48` (only caller of `inject('workerDatabaseUrls')`, already typed `DatabaseUrls[] | undefined`)
- **Must preserve:**
  - Callers passing explicit `webRoot` and `siteRoot` (such as `webRootWithIndex()`) must continue to work without requiring `inject('staticRoots')`.
  - Existing `startApi` tests (`apps/api/test/start-api.test.ts`, `apps/site/test/site.test.ts`, `apps/web/test/web.test.ts`) must keep using the shared read-only `staticRoots` when Postgres runs.
  - `pnpm typecheck` across all 19 workspace packages must remain green.
- **Do not touch:** Do not move `staticRoots` creation into `run-setup.ts` for non-Postgres runs; non-Postgres runs should not create temp directories they never use.
- **Proof:** `node docs/reviews/stillstats-tests-without-postgres/repro/finding-2-start-api-static-roots.mjs` (currently exits 1 with `TypeError: Cannot read properties of undefined (reading 'webRoot')`; must exit 0 after the fix).

### 3. Programmatic Vitest (`createVitest` with `watch: false`) reusing one instance across a non-Postgres run and a later Postgres run fails on the second run — LOW

- **Location:** `packages/database/test/run-setup.ts:13-20`
- **Attribution:** introduced by `177873d9` ("Start Postgres only for the tests that use it"). `git log --oneline --reverse -S'run-setup.ts' 2a9a682d..HEAD` points to `177873d9`.
- **Real-world trigger:** No CLI command in Vitest (`vitest run` exits after one run; `vitest`, `vitest --watch`, and `vitest --standalone` all run with `config.watch === true`) and no code in this repository calls `createVitest` or `startVitest` (`git grep -n -E 'createVitest|startVitest'` returns zero matches). Capped at LOW because hitting it requires a custom programmatic runner calling `createVitest('test', { watch: false })` and invoking `runTestFiles` multiple times on the same instance (upgrade to MEDIUM if the repo adds a programmatic Vitest runner with `watch: false`).

**Evidence** — `packages/database/test/run-setup.ts:13-20`:

```ts
export default async function setup(project: TestProject) {
  // Vitest records the run's files, after its filters and `--shard`, before it calls this.
  const files = project.vitest.state
    .getPaths()
    .map((path) => relative(repositoryRoot, path).split(sep).join('/'))
  if (!project.vitest.config.watch && !runUsesPostgres(files)) return
  const { default: startPostgres } = await import('./global-setup.ts')
  return startPostgres(project)
}
```

**Failure mode** — Vitest's `TestProject._initializeGlobalSetup()` invokes `globalSetup` only once per Vitest instance (`if (this._globalSetups) return`). When a programmatic `createVitest('test', { watch: false })` caller runs `packages/api-types/src/days.test.ts` first, `run-setup.ts` returns early without starting Postgres and Vitest caches `_globalSetups`. A subsequent `vitest.runTestFiles(['packages/database/test/worker-databases.test.ts'])` on the same instance never calls `run-setup.ts` again, so the listed Postgres test fails with `Error: This run started no Postgres. Add the test file to packages/database/test/uses-postgres.ts`.

**Recommended fix** — When skipping Postgres on the initial run in `packages/database/test/run-setup.ts`, attach a lightweight `onTestRunStart` reporter hook that lazily imports and runs `global-setup.ts` if a later `runTestFiles` on the same Vitest instance includes a Postgres-using file, and clean it up in `setup`'s returned teardown:

```diff
--- a/packages/database/test/run-setup.ts
+++ b/packages/database/test/run-setup.ts
@@ -15,7 +15,27 @@ export default async function setup(project: TestProject) {
   const files = project.vitest.state
     .getPaths()
     .map((path) => relative(repositoryRoot, path).split(sep).join('/'))
-  if (!project.vitest.config.watch && !runUsesPostgres(files)) return
-  const { default: startPostgres } = await import('./global-setup.ts')
-  return startPostgres(project)
+  let teardown: (() => Promise<void> | void) | undefined
+  let started: Promise<void> | undefined
+  const ensureStarted = () => {
+    started ??= import('./global-setup.ts')
+      .then(({ default: startPostgres }) => startPostgres(project))
+      .then((stop) => {
+        teardown = stop
+      })
+      .catch((error) => {
+        started = undefined
+        throw error
+      })
+    return started
+  }
+  if (project.vitest.config.watch || runUsesPostgres(files)) {
+    await ensureStarted()
+  } else {
+    project.vitest.reporters.push({
+      async onTestRunStart(specifications) {
+        const paths = specifications.map((spec) => relative(repositoryRoot, spec.moduleId).split(sep).join('/'))
+        if (runUsesPostgres(paths)) await ensureStarted()
+      },
+    })
+  }
+  return async () => {
+    await teardown?.()
+  }
 }
```

**Remediation brief**

- **Design intent:** `run-setup.ts` defers importing `global-setup.ts` (and starting Docker/Postgres) until a run actually needs Postgres. Returning early on a one-shot non-Postgres run must remain zero-cost (no dynamic import of `global-setup.ts`), while registering an `onTestRunStart` hook ensures a reused programmatic Vitest instance starts Postgres before `pool.runTests` reads `project.getProvidedContext()` on a later run and tears it down when `vitest.close()` runs. If `startPostgres` rejects, `started` is reset to `undefined` so the failure surfaces rather than hanging or caching a rejected promise.
- **Full surface:**
  - `packages/database/test/run-setup.ts:13-21` (if Finding 1 is fixed first, reuse `repositoryPathOf` inside both `getPaths().map(...)` and `specifications.map(...)`)
- **Must preserve:**
  - One-shot non-Postgres `vitest run` must never import `global-setup.ts`, `@testcontainers/postgresql`, or `drizzle-kit`, and must never read `TEST_DATABASE_ADMIN_URL` (verified by Attack 11).
  - Watch mode (`project.vitest.config.watch === true`) must still start Postgres eagerly on the first run.
  - Teardown returned by `global-setup.ts` (`rm(staticBase)` and `container?.stop()`) must still run on `vitest.close()`.
- **Do not touch:** Do not switch `run-setup.ts` to always import `global-setup.ts` at top level, which would defeat the startup-time goal of the brief.
- **Proof:** `node docs/reviews/stillstats-tests-without-postgres/repro/finding-3-programmatic-second-run.mjs` (currently exits 1 when `worker-databases.test.ts` fails on the second `runTestFiles` call; must exit 0 after the fix).

## Reviewed and Dismissed

- held: Attack 2 — static transitive import walk of all 250 unlisted suite files found zero database/harness/`startApi`/`inject(` references, and executing 11 representative files across all 11 non-DB packages passed (163 tests) with broken `DOCKER_HOST` and `TEST_DATABASE_ADMIN_URL`.
- held: Attack 4 — running `apps/web/src/app-list.test.ts` through a symlinked repo path and through a macOS case-variant `cwd` (`/USERS/...`) both passed (85 tests) without starting Postgres.
- held: Attack 5 — running `packages/api-types/src/days.test.ts:7` with a Vitest line-number location filter kept the bare path in `state.getPaths()` and completed in 221ms without starting Postgres.
- held: Attack 6 — a review repro outside the suite (`mktemp -d`) with a config on top of `vitest.config.ts` received real Docker Postgres (`app_web` scope role) and passed, and running from subdirectory `apps/web` with `--root ../.. --config vitest.config.ts` passed `utc-format.test.ts` without Postgres.
- held: Attack 7 — `vitest --watch packages/api-types/src/days.test.ts` (both normally and with `CI=true`) entered `global-setup.ts` and attempted to connect to Postgres (`ECONNREFUSED` on `127.0.0.1:1`).
- held: Attack 8 — all 8 shards partition the exact 373 suite files (372 from base plus `uses-postgres.test.ts`), and splitting one non-PG and one PG file across `--shard=1/2` and `--shard=2/2` proved `state.getPaths()` is post-shard (shard 1/2 passed without Postgres; shard 2/2 attempted Postgres).
- held: Attack 9 — real Docker Postgres started for a mixed run of `utc-format.test.ts`, `open.test.ts`, `pro-grant-policies.test.ts` (RLS), `worker-databases.test.ts` (2 local workers), and `cache-sweep.test.ts`, with all 5 files (22 tests) passing.
- held: Attack 11 — a `module.registerHooks` preload confirmed `packages/api-types/src/days.test.ts` passed (46 tests, 237ms) without resolving `global-setup.ts`, `@testcontainers/postgresql`, or `drizzle-kit`, and without reading `TEST_DATABASE_ADMIN_URL`.
- held: Attack 12 — all 22 boundary inputs to `runUsesPostgres` returned the expected boolean, `.github/` has zero diff from merge-base `2a9a682d`, and `vitest.config.ts` preserves `maxWorkers: 2` locally with `VITEST_MAX_WORKERS` override.

## Verdict

3 proven breaks: 0 CRITICAL, 0 HIGH, 1 MEDIUM (merge blocker), 2 LOW (follow-ups).

- **Merge blocker:** Finding 1 (MEDIUM) — enforce `uses-postgres.ts` inside `packages/database/test/harness.ts` (`databaseUrlsOf`) so an unlisted suite file using the database harness fails even when run alongside Postgres-listed files (full `pnpm test`, watch mode, and every CI shard).
- **Follow-ups:** Finding 2 (LOW — guard `inject('staticRoots')` in `apps/api/test/start-api.ts` and make `ProvidedContext` fields optional) and Finding 3 (LOW — lazily start Postgres on a second programmatic `createVitest({ watch: false })` run).

## Remediation — 2026-12-29

| Finding    | Commit                                                                                         | Proof                                                                                                                                                                                                                       | Comments added                | Verify verdict                              |
| ---------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------- |
| 1 (MEDIUM) | `2bd4d3c9` a database test missing from the list passed whenever another file started Postgres | red→green: `pnpm exec vitest run packages/database/test/worker-databases.test.ts` (one new case), and `node docs/reviews/stillstats-tests-without-postgres/repro/finding-1-unlisted-in-mixed-run.mjs` goes from exit 1 to 0 | 1 on the check, 1 on the test | fixed                                       |
| 2 (LOW)    | not fixed                                                                                      | none                                                                                                                                                                                                                        | 0                             | left as is: the gate fixes MEDIUM and above |
| 3 (LOW)    | not fixed                                                                                      | none                                                                                                                                                                                                                        | 0                             | left as is: the gate fixes MEDIUM and above |

The new case reads the test's own path from Vitest's state and puts it back, so it covers the check in a run that did start Postgres.

## Approach decisions

- The database harness refuses a file by its own path (`databaseUrlsOf`), with the same list and the same path form that `run-setup.ts` reads the run's files in. A file outside the suite stays allowed, as a review's repro needs.
