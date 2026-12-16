# Pre-PR review: stillstats#421 Test suite trim and speedup

**Branch:** `stillstats-421-test-suite-trim` vs `origin/main` (merge-base `e86ccdaf` Merge pull request #513 from nick-vogel/stillstats-497-earlier-dates-under-the-switch)
**Reviewed at:** HEAD `49e0e625` (stillstats#421 Test suite trim (phase 4): in-process tooling checks, shared release git fixtures, and CI flag-values/worker tuning), clean working tree, 59 files total, +2452 / −9150
**Reviewed against:** `nick-vogel/stillstats#421`, `AGENTS.md`, `.claude/rules/` (`public-repository`, `row-level-security-tests`, `testing`, `youtube-test-limits`), global review rules (`~/.claude/rules/`, `~/.claude/docs/review/rules/`)
**Date:** 2026-12-15
**Reviewer:** Gemini through Antigravity (gemini-4-neon) + verify pass

## What was verified and how

| Check                                                         | Method                                                                                                                                                                                                              | Result                                                                                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Workspace lint & Google limits check                          | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                                                                                                                          | passed (0 errors)                                                                                                             |
| Workspace typecheck                                           | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                              | passed (all 19 workspace projects)                                                                                            |
| Workspace build                                               | `pnpm build` (`pnpm -r build`)                                                                                                                                                                                      | passed                                                                                                                        |
| Default test suite                                            | `/usr/bin/time -p pnpm test` (`maxWorkers: 2`)                                                                                                                                                                      | passed (285 files, 7,488 tests, 182.9s wall, 372.4s CPU)                                                                      |
| Tooling & eval suites                                         | `pnpm test:tooling` and `pnpm test:evals`                                                                                                                                                                           | passed (10 files / 257 tests; 4 files / 133 tests)                                                                            |
| Public repository private-terms check                         | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                      | passed (0 findings)                                                                                                           |
| Feature flag registry check                                   | `pnpm --silent flags check`                                                                                                                                                                                         | passed (both values files match all 4 flags)                                                                                  |
| Pre-push standalone script contract                           | Copied `scripts/check-private-terms.mjs` alone into `mktemp -d` and ran `node <tmp>/check-private-terms.mjs --stdin` on clean & dirty input                                                                         | passed (exit 0 on clean, exit 1 on a sample home-folder path, zero local imports)                                             |
| Startup GlitchTip error-reporting order (Finding 1)           | `pnpm exec vitest run --config docs/reviews/stillstats-421/repro/vitest.config.ts --root . docs/reviews/stillstats-421/repro/startup-glitchtip-reporting.test.ts` + BASE order probe against `startFakeGlitchTip()` | **3 of 3 red on HEAD** (`eventCount: 0` for API billing/email and worker Stripe key); BASE order delivered `eventCount: 1`    |
| `seedChannel()` fake-clock expiry handling (Finding 2)        | `pnpm exec vitest run --config docs/reviews/stillstats-421/repro/vitest.config.ts --root . docs/reviews/stillstats-421/repro/seed-channel-clock.test.ts`                                                            | **2 of 2 red on HEAD** (past clock + 1h advance returns `200` instead of `502`; future clock returns `502` instead of `200`)  |
| `STILLSTATS_SUITE_FLAGS` scoping in CI `flag-values`          | `git grep -nE "STILLSTATS_SUITE_FLAGS\|suiteFlags"` across repository                                                                                                                                               | cleared: only `apps/api` and `apps/web` read `STILLSTATS_SUITE_FLAGS` (plus `packages/api-types` parser unit tests in shards) |
| Deleted `packages/thumbnail-preview` tracing suites           | `git show e86ccdaf:<path>` vs remaining 11 test files (`badge-placement.test.ts`, `thumbnail-sizes.test.ts`)                                                                                                        | cleared: all behavioral badge/Shorts/stress-plate/overlay invariants remain covered                                           |
| Vitest `inject('staticRoots')` fallback without `globalSetup` | Inspected `node_modules/vitest/dist/chunks/index.D5jWOaqm.js:7975`                                                                                                                                                  | cleared: `inject(key)` returns `undefined` when unprovided, cleanly hitting the temp-dir fallback                             |
| Tautology & removal-test audit (Phase 4.5)                    | Diff inspection of all added/modified tests and `git show e86ccdaf:<path>` verification; full base-checkout worktree execution skipped per non-Claude reviewer rule (no `git worktree add`)                         | cleared: zero removal tests and zero self-fulfilling tests found                                                              |

**Overall:** The 4-phase trim cuts default local `pnpm test` summed file time by 48.9% (455.0s → 232.6s) and wall time by 37.0% (290.5s → 182.9s) while preserving real Postgres RLS, OAuth/Stripe/Google conformance, and CI gating via the new parallel `tooling` job. Two real MEDIUM regressions were proved by execution and must be fixed before opening the PR: Phase 2 moved post-`initErrorTracking` startup config validation ahead of `initErrorTracking` in both `apps/api/src/server.ts` and `apps/worker/src/worker.ts` (silently dropping GlitchTip reports for misconfigured integration env vars at startup), and Phase 3's `seedChannel()` stores wall-clock `accessTokenExpiresAt` instead of computing expiry from `tx.now`. One aggregated LOW doc-hygiene item updates `README.md`, `docs/deploy.md`, and `docs/merge-rules.md` to match the split tooling suites and scoped `flag-values` job.

## Approach decisions

- Split startup config validation into boot config (needed to call `initErrorTracking`: release content, deployment environment/version, trace sample rate) and runtime config (validated immediately after `initErrorTracking` and before `DATABASE_URL`), mirroring `e86ccdaf:apps/api/src/server.ts:38-59` and `e86ccdaf:apps/worker/src/worker.ts:35-48`.
- Compute `connections.accessTokenExpiresAt` from `tx.now` inside `seedChannel()` (`new Date(now.getTime() + issued.expiresIn * 1000)`), mirroring `packages/token-vault/src/token-vault.ts:360-362`, while keeping `signIn()` session expiry on wall-clock `new Date()` because Better Auth compares `sessions.expiresAt` against `new Date()`.

## Confirmed Issues

### 1. Post-init startup config validation moved ahead of `initErrorTracking`, dropping GlitchTip crash reports — MEDIUM

- **Location:** `apps/api/src/server.ts:22-37`, `apps/api/src/server-config.ts:22-44`, `apps/worker/src/worker.ts:21-29`, `apps/worker/src/worker-config.ts:18-23`
- **Attribution:** Introduced in `c46d704e` (`stillstats#421 Test suite trim (phase 2): disable fake-Stripe retries, cache extension DOM/WXT builds, in-process startup config, shared static roots`). Confirmed by `git show e86ccdaf:apps/api/src/server.ts` (`initErrorTracking` at line 43, followed by `supportSettingsOf`/`billingSettingsOf`/`emailSettingsOf`/`flagsOfEnvironment`/`cloudflareAccessSettingsOf` at lines 51–59) and `git show e86ccdaf:apps/worker/src/worker.ts` (`initErrorTracking` at line 37, followed by `stripeSecretKeyOf` at line 48).
- **Real-world trigger:** A staging or production deploy with a half-set or malformed integration variable (`STRIPE_SECRET_KEY`, `STRIPE_PRICE_*`, `CLOUDFLARE_EMAIL_*`, `FEEDBACK_EMAIL_*`, `CLOUDFLARE_ACCESS_*` on staging, `SUPPORT_*`, or malformed flags JSON) crashes the container on boot; stderr still logs the throw, but GlitchTip receives zero events because `Sentry.init` (`OnUncaughtException`) has not run yet.

**Evidence** — `apps/api/src/server.ts:25-37` and `apps/worker/src/worker.ts:21-29`:

```ts
const {
  deployment,
  appVersions,
  tracesSampleRate,
  support,
  billingSettings,
  email,
  flags,
  accessSettings,
} = readApiStartupConfig(process.env)
initErrorTracking({ ... })
```
```ts
const { environment, version, tracesSampleRate, stripeSecretKey } = readWorkerStartupConfig(
  process.env,
)
initErrorTracking({ ... })
```

**Failure mode** — Starting `apps/api/src/server.ts` with `STRIPE_SECRET_KEY=sk_test_only_key_missing_prices` or `CLOUDFLARE_EMAIL_ACCOUNT_ID=only-one-email-var`, or `apps/worker/src/worker.ts` with `STRIPE_SECRET_KEY=not-a-stripe-key`, exits with code 1 and sends `0` events to GlitchTip (`expected [] to have a length of 1`). Running the pre-change order delivers `1` event with the exact exception message, `environment`, and `release`. Proved by `docs/reviews/stillstats-421/repro/startup-glitchtip-reporting.test.ts` (3 of 3 red).

**Recommended fix** — Split each config helper into boot config (before `initErrorTracking`) and runtime config (after `initErrorTracking`, before `DATABASE_URL`):

```diff
--- a/apps/api/src/server-config.ts
+++ b/apps/api/src/server-config.ts
@@ -15,30 +15,28 @@ export function requiredEnv(
   return value
 }
 
-export function readApiStartupConfig(env: Readonly<Record<string, string | undefined>>) {
+export function readApiBootConfig(env: Readonly<Record<string, string | undefined>>) {
   const { releases } = readReleaseContent(env.RELEASE_CONTENT_ROOT || packageContentRoot)
   const deployment = deploymentOf(env, releases)
   const appVersions = new Set(
     releases.filter(({ product }) => product === 'app').map(({ version }) => version),
   )
   const tracesSampleRate = tracesSampleRateOf(env)
+  return { deployment, appVersions, tracesSampleRate }
+}
+
+export function readApiRuntimeConfig(
+  env: Readonly<Record<string, string | undefined>>,
+  environment: ReturnType<typeof deploymentOf>['environment'],
+) {
   const support = supportSettingsOf(env)
   const billingSettings = billingSettingsOf(env)
   const email = emailSettingsOf(env)
-  const flags = flagsOfEnvironment(deployment.environment)
-  const accessSettings = cloudflareAccessSettingsOf(env, deployment.environment)
+  const flags = flagsOfEnvironment(environment)
+  const accessSettings = cloudflareAccessSettingsOf(env, environment)
   return {
-    deployment,
-    appVersions,
-    tracesSampleRate,
     support,
     billingSettings,
     email,
     flags,
     accessSettings,
   }
 }
```
```diff
--- a/apps/api/src/server.ts
+++ b/apps/api/src/server.ts
@@ -15,29 +15,22 @@ import { createRequestTimingWriter } from './request-timing.ts'
 import { googleRiscConfigurationUrl } from './risc.ts'
 import { clientSettingsOf } from './routes/client-settings.ts'
-import { readApiStartupConfig, requiredEnv } from './server-config.ts'
+import { readApiBootConfig, readApiRuntimeConfig, requiredEnv } from './server-config.ts'
 
 const required = (name: string) => requiredEnv(process.env, name)
 
-const {
-  deployment,
-  appVersions,
-  tracesSampleRate,
-  support,
-  billingSettings,
-  email,
-  flags,
-  accessSettings,
-} = readApiStartupConfig(process.env)
+const { deployment, appVersions, tracesSampleRate } = readApiBootConfig(process.env)
 initErrorTracking({
   dsn: process.env.GLITCHTIP_DSN,
   environment: deployment.environment,
   release: deployment.version ?? undefined,
   tracesSampleRate,
 })
+const { support, billingSettings, email, flags, accessSettings } = readApiRuntimeConfig(
+  process.env,
+  deployment.environment,
+)
 const logger = createLogger()
 const reporter = errorTrackingReporter(logger)
```
Apply the symmetric split in `apps/worker/src/worker-config.ts` (`readWorkerBootConfig` returning `{ environment, version, tracesSampleRate }`, `readWorkerRuntimeConfig` returning `{ stripeSecretKey }`) and `apps/worker/src/worker.ts` (calling `initErrorTracking` between them). Update `apps/api/src/server.test.ts` and `apps/worker/test/worker.test.ts` to call both phases in `startConfigWith()` and add post-`initErrorTracking` GlitchTip smoke coverage for a runtime config failure in each file.

**Remediation brief**

- **Design intent:** `server.ts` and `worker.ts` must validate only the settings needed to initialize GlitchTip (`RELEASE_CONTENT_ROOT`, `STILLSTATS_ENVIRONMENT`, `GLITCHTIP_TRACES_SAMPLE_RATE`) before `initErrorTracking()`, so `Sentry.init` installs its uncaught-exception hook before validating integration settings (`support`, `billing`, `email`, `flags`, `accessSettings`, `stripeSecretKey`) and `DATABASE_URL`. That way any misconfigured integration env var fails fast before opening Postgres and still lands in GlitchTip with the right `environment` and `release`.
- **Full surface:** `apps/api/src/server-config.ts`, `apps/api/src/server.ts`, `apps/api/src/server.test.ts`, `apps/worker/src/worker-config.ts`, `apps/worker/src/worker.ts`, `apps/worker/test/worker.test.ts`.
- **Must preserve:** All in-process env-validation cases in `apps/api/src/server.test.ts` and `apps/worker/test/worker.test.ts` (keeping both suites under ~1.5s), pre-`initErrorTracking` rejection of missing/unknown `STILLSTATS_ENVIRONMENT` and invalid `GLITCHTIP_TRACES_SAMPLE_RATE`, and GlitchTip reporting of `DATABASE_URL is not set`.
- **Do not touch:** `packages/reporter/src/index.ts` (`initErrorTracking` itself is unchanged and behaves as designed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-421/repro/vitest.config.ts --root . docs/reviews/stillstats-421/repro/startup-glitchtip-reporting.test.ts` (3 of 3 red now; must pass 3 of 3 after), followed by `pnpm exec vitest run apps/api/src/server.test.ts apps/worker/test/worker.test.ts`.

---

### 2. `seedChannel()` stores wall-clock `accessTokenExpiresAt` instead of `tx.now`, breaking fake-clock token refresh tests — MEDIUM

- **Location:** `apps/api/test/flows.ts:134,145` and `packages/fake-google/src/index.ts:275-280,1074`
- **Attribution:** Introduced in `925e37df` (`stillstats#421 Test suite trim (phase 3): in-process Browser dispatch and fast Postgres session/channel test seeders`). Before Phase 3, `connect()` ran through `packages/token-vault/src/token-vault.ts:360-362`, which computes `new Date(now.getTime() + response.expires_in * 1000)` using `tx.now`.
- **Real-world trigger:** Any API test that pins the database test harness clock with `clock.set(...)` and calls `seedChannel()` gets a mismatched token expiry: a past clock (`2026-10-07`) followed by `clock.advance(60 * 60 * 1000)` never expires the seeded token (silently skipping token-refresh failure paths and returning `200` instead of `502`), while a future clock (`2027-06-01`) starts with an already-expired token and unexpectedly calls `/token` on the first Google API read (returning `502` under `failTokenEndpoint(503)` instead of `200`).

**Evidence** — `packages/fake-google/src/index.ts:1070-1076` and `apps/api/test/flows.ts:128-139`:

```ts
return {
  accessToken,
  refreshToken,
  expiresAt: new Date(Date.now() + 3599 * 1000),
  subject: targetUser.sub,
}
```
```ts
await tx.sql
  .insert(connections)
  .values({
    channelId,
    refreshToken: sealedRefresh.ciphertext,
    accessToken: sealedAccess.ciphertext,
    accessTokenExpiresAt: issued.expiresAt,
```

**Failure mode** — `docs/reviews/stillstats-421/repro/seed-channel-clock.test.ts` fails 2 of 2: advancing `2026-10-07T19:00:00Z` by 1 hour returns HTTP `200` instead of `502` (`google_failed`), and starting at `2027-06-01T12:00:00Z` with a failing token endpoint returns HTTP `502` instead of `200`.

**Recommended fix** — Return `expiresIn: 3599` (seconds, matching Google's `/token` response) from `issueGrant()` and compute `accessTokenExpiresAt` from `tx.now` inside `seedChannel()`:

```diff
--- a/packages/fake-google/src/index.ts
+++ b/packages/fake-google/src/index.ts
@@ -272,7 +272,7 @@ export interface FakeGoogle {
   issueGrant(options: { user?: GoogleUser; scopes: string[]; channelId: string | null }): {
     accessToken: string
     refreshToken: string
-    expiresAt: Date
+    expiresIn: number
     subject: string
   }
   close(): Promise<void>
@@ -1071,7 +1071,7 @@ export async function startFakeGoogle(): Promise<FakeGoogle> {
       return {
         accessToken,
         refreshToken,
-        expiresAt: new Date(Date.now() + 3599 * 1000),
+        expiresIn: 3599,
         subject: targetUser.sub,
       }
     },
```
```diff
--- a/apps/api/test/flows.ts
+++ b/apps/api/test/flows.ts
@@ -122,6 +122,7 @@ export async function seedChannel(
   return api.database.asUser(userId, async (tx) => {
     const now = tx.now
     const grantedAt = now.toISOString()
+    const accessTokenExpiresAt = new Date(now.getTime() + issued.expiresIn * 1000)
     const { rows } = await tx.sql.execute<{ outcome: string; channelId: string | null }>(
       sql`select outcome, channel_id as "channelId" from claim_channel(${youtubeChannelId})`,
     )
@@ -137,7 +138,7 @@ export async function seedChannel(
         channelId,
         refreshToken: sealedRefresh.ciphertext,
         accessToken: sealedAccess.ciphertext,
-        accessTokenExpiresAt: issued.expiresAt,
+        accessTokenExpiresAt,
         keyVersion: sealedRefresh.keyVersion,
         scopes,
         status: 'active',
@@ -148,7 +149,7 @@ export async function seedChannel(
         set: {
           refreshToken: sealedRefresh.ciphertext,
           accessToken: sealedAccess.ciphertext,
-          accessTokenExpiresAt: issued.expiresAt,
+          accessTokenExpiresAt,
           keyVersion: sealedRefresh.keyVersion,
           scopes,
           status: 'active',
```

**Remediation brief**

- **Design intent:** `token-vault` checks token expiry against the database transaction clock (`tx.now`), so `seedChannel()` must anchor `connections.accessTokenExpiresAt` to `tx.now + expiresIn * 1000` just like `packages/token-vault/src/token-vault.ts:360-362`. `issueGrant()` has no access to the DB transaction clock, so returning `expiresIn` (seconds) keeps the fake clock-agnostic.
- **Full surface:** `packages/fake-google/src/index.ts:275,1074` (`issueGrant` return shape), `apps/api/test/flows.ts:122-160` (`seedChannel`). Verified via `git grep issueGrant` that no other caller reads `expiresAt`.
- **Must preserve:** All 18 API test files calling `seedChannel()`, including the token-refresh timeout/5xx tests in `apps/api/src/video-list.test.ts:2633-2696`.
- **Do not touch:** `signIn()` in `apps/api/test/flows.ts:45-46` (`const now = new Date()` for `sessions.expiresAt`): Better Auth validates `sessions.expiresAt` against real wall-clock `new Date()`, not `tx.now` (see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-421/repro/vitest.config.ts --root . docs/reviews/stillstats-421/repro/seed-channel-clock.test.ts` (2 of 2 red now; must pass 2 of 2 after), followed by `pnpm exec vitest run apps/api/src/video-list.test.ts apps/api/src/channel-summary.test.ts`.

---

### 3. Comment hygiene — LOW (aggregated)

- `README.md:52` — `pnpm lint`, `pnpm typecheck`, `pnpm build` and `pnpm test` are the four checks CI runs on every pull request → also note `pnpm test:tooling` and `pnpm test:evals`, which CI runs in the parallel `tooling` job feeding `Lint, type check and test`.
- `docs/deploy.md:9,60` — `flag-values` runs `pnpm test` → `flag-values` runs `pnpm test apps/api apps/web` (the suites that read `STILLSTATS_SUITE_FLAGS`), and note the parallel `tooling` job running `pnpm test:tooling` and `pnpm test:evals`.
- `docs/merge-rules.md:15` — `pnpm test` in four shards (`Lint, type check and test`) → `pnpm test` in four shards, `pnpm test:tooling` and `pnpm test:evals` in the `tooling` job (`Lint, type check and test`).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/api/test/flows.ts:45-46` (`signIn` using `new Date()` instead of `tx.now` for `sessions.expiresAt`) — Not a defect; Better Auth checks `session.expiresAt > new Date()` against real wall clock, so using `tx.now` would expire sessions immediately in every test whose fake clock is set more than 14 days in the past. Do not change.
- `apps/api/src/upgrade-preview.test.ts:386-393` (checking `readsDuringBackoff.length <= 2`, unique paths, and `api.reporter.reports.length === 1`) — Not a weakened assertion; because `readPrices` fires both monthly and annual reads via `Promise.all` and reports every failure via `reporter.report`, a broken 60s backoff would both duplicate at least one price path and increment `api.reporter.reports` to 2.
- `apps/api/test/start-api.ts:49-65` (`inject('staticRoots')` fallback when `globalSetup` is omitted) — Cleared by inspecting Vitest's `inject()` implementation (`getWorkerState().providedContext[key]`); it returns `undefined` rather than throwing, so custom repro configs without `globalSetup` cleanly fall back to per-test `mkdtemp` + `onTestFinished(rm)`.
- `apps/api/src/billing.ts:277-285` (`maxNetworkRetries: 0` gated on `stripeApi`) — Verified via `git grep stripeApi` that `stripeApi` is only injected in test harnesses, never in `apps/api/src/server.ts`, so production Stripe retry behavior is untouched.
- `apps/extension/test/manifest.test.ts:58-92` (`vi.stubEnv` / `vi.unstubAllEnvs` inside cached `built()`) — Cleared; every caller in `manifest.test.ts` awaits `built(...)` sequentially inside its own test (no `Promise.all` over differing tokens), and failed builds clear `buildCache` and clean up `outDir`.
- `scripts/check-private-terms.mjs:365-368` (`isMain` guard and standalone pre-push hook copy) — Verified zero local imports (`node:*` only) and executed a standalone copy in `mktemp -d` (`exit 0` on clean stdin, `exit 1` on a sample home-folder path), plus `node -e "import('./scripts/check-private-terms.mjs')"` without triggering `main()`.
- `packages/thumbnail-preview/test/` deletion of 3 markdown-table tracing files (`duration-badge-tracing.test.ts`, `new-badge-tracing.test.ts`, `title-typography-tracing.test.ts`) — Cleared; `badge-placement.test.ts` and `thumbnail-sizes.test.ts` still cover landscape/Shorts/stress-plate duration and New badge placement, overlay geometry, and Shorts title records.
- `.github/workflows/ci.yml:144-149` (scoping `flag-values` to `pnpm test apps/api apps/web`) — Verified via `git grep STILLSTATS_SUITE_FLAGS` and `git grep suiteFlags` that no other app or package reads `STILLSTATS_SUITE_FLAGS`.

## Minor / nits

- `vitest.config.ts:25` & `vitest.tooling.config.ts:9`: `process.env.VITEST_MAX_WORKERS ? Number(process.env.VITEST_MAX_WORKERS) : 2` would pass `NaN` or `0` if someone exported an invalid value like `VITEST_MAX_WORKERS=abc`; not reachable under CI's literal `"4"` or local unset default.
- `packages/retention-engine/src/subscription-cancellation.ts:64`: passes `stripeApi ?? {}` without `maxNetworkRetries: 0` (unlike `apps/api/src/billing.ts:283`); `packages/retention-engine` takes only 1.7s total so no measurable impact today.
- `scripts/check-private-terms.test.mjs:58,197,656,665,686`: five direct `spawnSync('git', ...)` calls still pass `process.env` rather than `cleanGitEnv` (pre-existing on `e86ccdaf`).

## Test quality

Tests added or rewritten across `apps/api/src/server.test.ts`, `apps/worker/test/worker.test.ts`, `packages/fake-google/src/fake-google.test.ts`, `packages/fake-stripe/src/fake-stripe.test.ts`, `packages/releases/test/merged-since-release.test.ts`, and `scripts/check-private-terms.test.mjs`: 0 removal tests found · 0 tautology shapes found · full base-checkout worktree execution skipped per non-Claude reviewer rule (verified new module/export absence against `e86ccdaf` via `git show`). Finding 1's gap in startup `initErrorTracking` ordering will be pinned directly by moving `docs/reviews/stillstats-421/repro/startup-glitchtip-reporting.test.ts` cases into `server.test.ts` and `worker.test.ts`.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:tooling`, `pnpm test:evals`, and `pnpm check:private --range origin/main..HEAD` all pass on `49e0e625`.
- **Commit hygiene:** Four clean phase commits (`b930b7ff`, `c46d704e`, `925e37df`, `49e0e625`); remediate Findings 1 and 2 (and Finding 3 doc updates) via `/pr-review-remediate` before opening the PR.
- **Likely reviewer asks:** Confirm the first CI PR run shows `tooling` feeding `Lint, type check and test` and measures the reduced `flag-values` wall time with `VITEST_MAX_WORKERS: "4"`.

## Verdict

**Not ready to open a PR yet.** Fix **Finding 1 (MEDIUM)** and **Finding 2 (MEDIUM)** first (both have live red repros under `docs/reviews/stillstats-421/repro/`), and batch **Finding 3 (LOW — Comment hygiene)** alongside them; once those pass green and `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:tooling`, `pnpm test:evals`, and `pnpm check:private --range origin/main..HEAD` stay green, the branch is ready to open a PR.

## Remediation — 2026-12-15

| Finding    | Commit                                                                                                              | Proof                                                                                                                                                                                                                                                                           | Comments added                   | Verify verdict                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------- |
| 1 (MEDIUM) | `2cb99a21` stillstats#421 pre-PR review 1 finding 1: split boot and runtime startup config around initErrorTracking | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-421/repro/vitest.config.ts --root . docs/reviews/stillstats-421/repro/startup-glitchtip-reporting.test.ts` (3/3) + `pnpm exec vitest run apps/api/src/server.test.ts apps/worker/test/worker.test.ts` (18/18) | 6 (Limits header updates, 0 new) | fixed                                       |
| 2 (MEDIUM) | `9b84dda8` stillstats#421 pre-PR review 1 finding 2: anchor seedChannel token expiry to tx.now                      | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-421/repro/vitest.config.ts --root . docs/reviews/stillstats-421/repro/seed-channel-clock.test.ts` (2/2) + 18 API `seedChannel` suites & `packages/fake-google/src/fake-google.test.ts` (19 files / 739 tests) | 0                                | proved by execution                         |
| 3 (LOW)    | — skipped                                                                                                           | —                                                                                                                                                                                                                                                                               | —                                | deferred: LOW comment hygiene tail (opt-in) |

Workspace checks after final commit: `pnpm typecheck` (19/19 workspace projects passed), `pnpm exec biome check apps packages scripts lint && node lint/test-limits.mjs` (0 errors), `pnpm check:private --range origin/main..HEAD` (0 findings). Both approach decisions in `## Approach decisions` above held unchanged.
