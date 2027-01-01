# Pre-PR review: stillstats-react-stacks Skip React's stack trace for every element in the tests that render the app

**Branch:** `compute-wins-react-stacks` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, `Merge pull request #923 from nick-vogel/release-2026.12.30`)
**Reviewed at:** HEAD `5ccd89694148df2ba5cc1d615d3305499b32c85a` (`Skip React's stack trace for every element in the tests that render the app`) + 0 files with uncommitted changes, 0 untracked files at start, 4 files total, +59 / −0
**Reviewed against:** `docs/reviews/stillstats-react-stacks/brief.md` (stands in for an issue), `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`), and global review rules (`comments-must-be-load-bearing`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `test-every-fallback-path`, `nearest-in-repo-precedent`, `leave-the-code-better`, `measured-claims`)
**Date:** 2026-12-31
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                            | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint                                                             | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and targeted `pnpm exec biome check` on all 4 changed files                                                                                                                                                                                                                                                                                                                                             | Passed (0 errors; 0 warnings/infos on changed files; 143 pre-existing warnings and 3 infos in untouched files).                                                                                                                                                                                                                                                                                                                                                                                         |
| Typecheck                                                        | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                                                                                                                                                                                                                             | Passed across all workspace packages and apps.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Public-repo guard                                                | `pnpm check:private --range a76bfa6481f30b1c9fbf1663ea31598a6446bfd2..HEAD`                                                                                                                                                                                                                                                                                                                                                                                        | Passed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Tooling suite                                                    | `pnpm test:tooling`                                                                                                                                                                                                                                                                                                                                                                                                                                                | Passed (14 files, 290 tests, 44.68s).                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| AC 1 — tests pass with less processor time                       | 3 paired runs of `/usr/bin/time -p pnpm test apps/web/src/app-edit-mode.test.ts` (default vs `REACT_OWNER_STACKS=1`), worker CPU profiles (`--pool=forks` + `--cpu-prof`), plus `pnpm test` on `without-owner-stacks.test.ts` (1/1), `analytics.test.ts` (8/8), `cold-load-places.test.ts` (7/7), 5 `app-*.test.ts` files (`app-list`, `app-navigation`, `app-paging`, `app-paid-channel`, `app-screens`: 492/492), and 9 standalone React component tests (32/32) | Passed: `app-edit-mode.test.ts` (59/59) `user` CPU dropped from median 13.30s (mean 13.21s; runs 13.30s, 12.48s, 13.84s) to median 12.37s (mean 12.23s; runs 12.49s, 12.37s, 11.84s), saving ~0.93s median (~7%). In the worker CPU profile, `jsxDEV` dropped from 0.724s (6.7%, #1 non-GC frame) out of the top 15 and total `react-jsx/dev` time dropped from 2.09s to 1.27s. Across the 5-file `app-*.test.ts` batch (492/492), `user` CPU was 45.84s default vs 46.84s with `REACT_OWNER_STACKS=1`. |
| AC 2 — `REACT_OWNER_STACKS=1` restores traces                    | Ran Vitest harness in `mktemp -d` checking `_debugStack` on `jsxDEV` and `createElement` elements and `React.captureOwnerStack()`, plus `REACT_OWNER_STACKS=1 pnpm test apps/web/src/without-owner-stacks.test.ts`                                                                                                                                                                                                                                                 | Mechanism works: `REACT_OWNER_STACKS=1` restores distinct per-element `Error("react-stack-top-frame")` instances on both `jsxDEV` and `createElement` and restores `React.captureOwnerStack()`. However, `without-owner-stacks.test.ts` fails under `REACT_OWNER_STACKS=1` and has no test covering AC 2 (Finding 1).                                                                                                                                                                                   |
| AC 3 — no production file imports it                             | `git grep -n "without-owner-stacks"`, `git grep -n "fake-api" apps/ packages/`, `pnpm --filter @creator-analytics/web build`, and `grep` on `apps/web/dist/`                                                                                                                                                                                                                                                                                                       | Passed: only `apps/web/src/fake-api.ts` and `apps/web/src/without-owner-stacks.test.ts` import `without-owner-stacks.ts`; no production file imports `fake-api.ts`; `apps/web/dist/` builds cleanly in 1.30s with zero matches for `recentlyCreatedOwnerStacks`, `REACT_OWNER_STACKS`, or `without-owner-stacks`.                                                                                                                                                                                       |
| Invariant — warnings print and error component stacks stay whole | Ran Vitest harness in `mktemp -d` rendering a missing-`key` list and a 4-component error boundary tree (`Outer -> Boundary -> Middle -> Boom`) in both default and `REACT_OWNER_STACKS=1` modes                                                                                                                                                                                                                                                                    | Passed: the missing-`key` warning printed identically in both modes (`Check the render method of ListHost`), and `errorInfo.componentStack` was byte-identical (`at Boom ... at Middle ... at Boundary ... at Outer`).                                                                                                                                                                                                                                                                                  |
| `Object.defineProperty` / `vi.resetModules()` safety             | Inspected `Object.getOwnPropertyDescriptor(internals, 'recentlyCreatedOwnerStacks')` before/after import and across `vi.resetModules()` in `mktemp -d`, plus ran `apps/web/src/cold-load-places.test.ts` (7 tests calling `vi.resetModules()` + dynamic `import('./fake-api.ts')`)                                                                                                                                                                                 | Passed: `configurable: true` and `enumerable: true` are preserved across re-definitions and all 7 `cold-load-places.test.ts` tests pass.                                                                                                                                                                                                                                                                                                                                                                |
| Phase 4.5 — tautology / base oracle                              | Ran a copy of `apps/web/src/without-owner-stacks.test.ts` against a no-op stub of `without-owner-stacks.ts` in `mktemp -d` (no `git worktree add`, per non-Claude reviewer rules)                                                                                                                                                                                                                                                                                  | Confirmed red against base behaviour (`AssertionError: expected Error: react-stack-top-frame to be Error: react-stack-top-frame // Object.is equality`). No tautology or removal shapes found; missing AC 2 coverage is tracked in Finding 1.                                                                                                                                                                                                                                                           |
| Full `pnpm test` across all packages / DB suites                 | Not run                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Integration tests require starting Postgres in Docker, which review runs do not start; CI runs the full sharded suite.                                                                                                                                                                                                                                                                                                                                                                                  |

**Overall:** The core mechanism in `apps/web/src/without-owner-stacks.ts` is concise, properly isolated to test code, verified against React 19.3.1's `createElement` and `jsxDEV` paths, preserves React warnings and error component stacks, and removes the top non-GC self-time frame (`jsxDEV`, 0.724s) from `apps/web/src/app-edit-mode.test.ts`. One MEDIUM issue blocks the PR: `apps/web/src/without-owner-stacks.test.ts` fails whenever the suite is run with `REACT_OWNER_STACKS=1` and never tests that `REACT_OWNER_STACKS=1` restores per-element stacks (brief AC 2). Fix that test before opening the PR.

## Approach decisions

- Isolate `apps/web/src/without-owner-stacks.test.ts` from the caller's `REACT_OWNER_STACKS` environment variable using `vi.stubEnv` and `vi.resetModules()`, mirroring `apps/web/src/analytics.test.ts:20-26,57-64`, while saving and restoring the original `recentlyCreatedOwnerStacks` property descriptor on React's shared internals around each test.

## Confirmed Issues

### 1. `without-owner-stacks.test.ts` fails when run under `REACT_OWNER_STACKS=1` and never tests the `REACT_OWNER_STACKS=1` opt-out — MEDIUM

- **Location:** `apps/web/src/without-owner-stacks.test.ts:1-13`
- **Attribution:** Introduced by `5ccd89694148df2ba5cc1d615d3305499b32c85a` (`Skip React's stack trace for every element in the tests that render the app`); `git show a76bfa6481f30b1c9fbf1663ea31598a6446bfd2:apps/web/src/without-owner-stacks.test.ts` confirms the file did not exist at `$BASE`.
- **Real-world trigger:** Any developer following the brief (`REACT_OWNER_STACKS=1` brings the traces back) or `apps/web/src/without-owner-stacks.ts:5-6` (`To see those lines, run a test with REACT_OWNER_STACKS=1`) who runs `REACT_OWNER_STACKS=1 pnpm test` or `REACT_OWNER_STACKS=1 pnpm test apps/web/src/` hits a failing `without-owner-stacks.test.ts`. In addition, brief AC 2 (`REACT_OWNER_STACKS=1` brings the traces back) has zero test coverage, so a typo or refactor breaking the env guard would pass CI undetected.

**Evidence** — `apps/web/src/without-owner-stacks.test.ts:1-13`:

```ts
import { createElement } from 'react'
import { expect, it } from 'vitest'
import './without-owner-stacks.ts'

// React names no such setting, so an upgrade can undo this and leave the tests slower with no sign.
it('has React give every element the one stack it uses past its own limit', () => {
  const stackOf = (element: object) => (element as { _debugStack?: Error })._debugStack
  const first = createElement('p')
  const second = createElement('p')

  expect(stackOf(first)).toBeInstanceOf(Error)
  expect(stackOf(first)).toBe(stackOf(second))
})
```

**Failure mode** — Proved by running `REACT_OWNER_STACKS=1 pnpm test apps/web/src/without-owner-stacks.test.ts`: the top-level `import './without-owner-stacks.ts'` sees `process.env.REACT_OWNER_STACKS === '1'`, skips patching `recentlyCreatedOwnerStacks`, and line 12 fails with `AssertionError: expected Error: react-stack-top-frame to be Error: react-stack-top-frame // Object.is equality`. No test asserts the inverse behaviour when `REACT_OWNER_STACKS=1` is set.

**Recommended fix** — Replace the static side-effect import with per-test `vi.stubEnv` + `vi.resetModules()` + dynamic `import('./without-owner-stacks.ts')`, resetting and restoring React's `recentlyCreatedOwnerStacks` property descriptor (only when it already exists on React's internals, so a React upgrade removing or renaming it still turns the first test red) and adding a second test for `REACT_OWNER_STACKS=1`:

```diff
--- a/apps/web/src/without-owner-stacks.test.ts
+++ b/apps/web/src/without-owner-stacks.test.ts
@@ -1,13 +1,52 @@
-import { createElement } from 'react'
-import { expect, it } from 'vitest'
-import './without-owner-stacks.ts'
+import * as React from 'react'
+import { afterEach, beforeEach, expect, it, vi } from 'vitest'
+
+const internals = (React as unknown as Record<string, Record<string, unknown> | undefined>)
+  .__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
+const originalDescriptor = internals
+  ? Object.getOwnPropertyDescriptor(internals, 'recentlyCreatedOwnerStacks')
+  : undefined
+
+const stackOf = (element: object) => (element as { _debugStack?: Error })._debugStack
+
+beforeEach(() => {
+  if (internals && originalDescriptor) {
+    Object.defineProperty(internals, 'recentlyCreatedOwnerStacks', {
+      value: 0,
+      writable: true,
+      enumerable: true,
+      configurable: true,
+    })
+  }
+  vi.resetModules()
+})
+
+afterEach(() => {
+  if (internals && originalDescriptor) {
+    Object.defineProperty(internals, 'recentlyCreatedOwnerStacks', originalDescriptor)
+  }
+  vi.unstubAllEnvs()
+  vi.resetModules()
+})
 
 // React names no such setting, so an upgrade can undo this and leave the tests slower with no sign.
-it('has React give every element the one stack it uses past its own limit', () => {
-  const stackOf = (element: object) => (element as { _debugStack?: Error })._debugStack
-  const first = createElement('p')
-  const second = createElement('p')
+it('has React give every element the one stack it uses past its own limit', async () => {
+  vi.stubEnv('REACT_OWNER_STACKS', '')
+  await import('./without-owner-stacks.ts')
+
+  const first = React.createElement('p')
+  const second = React.createElement('p')
 
   expect(stackOf(first)).toBeInstanceOf(Error)
   expect(stackOf(first)).toBe(stackOf(second))
 })
+
+it('keeps per-element stacks when REACT_OWNER_STACKS=1 is set', async () => {
+  vi.stubEnv('REACT_OWNER_STACKS', '1')
+  await import('./without-owner-stacks.ts')
+
+  const first = React.createElement('p')
+  const second = React.createElement('p')
+
+  expect(stackOf(first)).toBeInstanceOf(Error)
+  expect(stackOf(second)).toBeInstanceOf(Error)
+  expect(stackOf(first)).not.toBe(stackOf(second))
+})
```

**Remediation brief**

- **Design intent:** `apps/web/src/without-owner-stacks.ts` runs its side effect at module evaluation time against the process-wide CJS singleton `React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE.recentlyCreatedOwnerStacks`, skipping the patch when `process.env.REACT_OWNER_STACKS` is truthy. Its unit test must verify both branches independently of the caller's shell environment and without leaking mutations to the shared React internals object across tests or fabricating `recentlyCreatedOwnerStacks` if a future React upgrade removes it.
- **Full surface:** `apps/web/src/without-owner-stacks.test.ts:1-13` only. `apps/web/src/without-owner-stacks.ts` and `apps/web/src/fake-api.ts` need no change.
- **Must preserve:**
  - The first test must still go red if a React upgrade renames `__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE` or `recentlyCreatedOwnerStacks` (achieved by guarding `beforeEach`/`afterEach` with `if (internals && originalDescriptor)` so the hook never creates a missing property).
  - The second test must go red if the `!process.env.REACT_OWNER_STACKS` guard in `apps/web/src/without-owner-stacks.ts:18` is removed or broken.
  - `pnpm lint` (`biome check .`) and `pnpm typecheck` (`apps/web/tsconfig.json`) remain clean.
- **Do not touch:** `apps/web/src/without-owner-stacks.ts:18-24` (`!process.env.REACT_OWNER_STACKS` follows repo env-flag precedent and `Object.defineProperty` already preserves `configurable: true`; see Reviewed and Dismissed #1 and #3).
- **Proof:** Both commands must pass (the second fails today before the fix):

  ```sh
  pnpm test apps/web/src/without-owner-stacks.test.ts
  REACT_OWNER_STACKS=1 pnpm test apps/web/src/without-owner-stacks.test.ts
  ```

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `Object.defineProperty` omitting `configurable: true` (`apps/web/src/without-owner-stacks.ts:19-23`) — ECMAScript preserves existing `configurable: true` and `enumerable: true` attributes when modifying an existing property on `ReactSharedInternals`. Verified via `Object.getOwnPropertyDescriptor` across `vi.resetModules()` and by passing `apps/web/src/cold-load-places.test.ts` (7/7 tests calling `vi.resetModules()` and re-importing `fake-api.ts`).
- `without-owner-stacks.test.ts` checking `createElement` rather than `jsxDEV` — In React 19.3.1, `react.development.js:1125`, `react-jsx-dev-runtime.development.js:305,329`, and `react-jsx-runtime.development.js:305,329,347` all read the identical `React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE.recentlyCreatedOwnerStacks` property; verified by execution in Vitest and confirmed in the `app-edit-mode.test.ts` CPU profile (`jsxDEV` dropped from 0.724s out of the top 15).
- `!process.env.REACT_OWNER_STACKS` treating `'0'` / `'false'` as truthy (`apps/web/src/without-owner-stacks.ts:18`) — Mirrors the repo's own debug env-flag precedent (`FULL_WINDOW` and `SHOWN_TEXT` in `apps/extension/test/screenshot/take-screenshots.ts:321,327`, `FLOW_BRANCH_LISTING` in `scripts/flow.mjs:47`); no file in the repository compares env flags to `'1'`, and only unset vs `REACT_OWNER_STACKS=1` is documented.
- Nine standalone React component test files in `apps/web/src/` that call `createRoot` without importing `fake-api.ts` (`calendar.test.ts`, `change-switch-focus.test.ts`, `cursor-plot.test.ts`, `custom-range-focus.test.ts`, `lazy-chart-remount.test.ts`, `lazy-charts.test.ts`, `lazy-screen.test.ts`, `popup-layer.test.ts`, `toast-shown.test.ts`) — None imports `App.tsx` (verified via `git grep "App\.tsx"`), and all 9 files (32 tests) already run together in 4.03s total (22% test time). Importing in `fake-api.ts` matches the brief ("in the tests that render the app") without modifying `vitest.config.ts`.
- React warnings and error `componentStack` preservation — Verified by execution in Vitest against React 19.3.1: missing-`key` warnings print identically (`Check the render method of ListHost`), and `ErrorBoundary`'s `errorInfo.componentStack` for a 4-component stack is byte-identical.
- Production bundle isolation (brief AC 3) — Verified via `git grep` and `pnpm --filter @creator-analytics/web build`: no production file imports `without-owner-stacks.ts` or `fake-api.ts`, and `apps/web/dist/` contains none of the symbols.

## Minor / nits

- `apps/web/src/without-owner-stacks.ts:13-14` states "When an upgrade renames either name, nothing here applies and the tests are only slower" without noting `without-owner-stacks.test.ts`, which is the tripwire that turns red on an upgrade rename; referencing `without-owner-stacks.test.ts` there would align the two comments.

## Test quality

Tests added: 1 (`apps/web/src/without-owner-stacks.test.ts`) · green against `$BASE` (assert nothing new): 0 (proved red against a no-op base stub in `mktemp -d`; full base checkout not built per non-Claude reviewer rules) · tautology / removal shapes found: 0 · gap: the test fails when `REACT_OWNER_STACKS=1` is set and omits coverage for brief AC 2 (`REACT_OWNER_STACKS=1` bringing per-element traces back), tracked in Finding 1.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm check:private`, `pnpm test:tooling`, and `pnpm --filter @creator-analytics/web build` all pass. Re-run `pnpm test apps/web/src/without-owner-stacks.test.ts` both with default env and with `REACT_OWNER_STACKS=1` after remediating Finding 1.
- **Commit hygiene:** Working tree was clean at review time (`5ccd8969`). Commit the Finding 1 fix and this review doc before opening the PR.
- **Likely reviewer asks:** None beyond confirming `REACT_OWNER_STACKS=1` is tested and passes the full web suite (Finding 1). Privacy policy (`apps/site/privacy.html`) needs no update because this change is test-only and stores or reads nothing new.

## Verdict

**Not ready** to open a PR as-is. Gate: fix **Finding 1 (MEDIUM)** so `apps/web/src/without-owner-stacks.test.ts` tests both default and `REACT_OWNER_STACKS=1` modes in isolation and stays green when `REACT_OWNER_STACKS=1` is set in the environment. No other findings block the PR.
