# Pre-PR review: stillstats#421 Test suite trim and speedup (review 2)

**Branch:** `stillstats-421-test-suite-trim` vs `origin/main` (merge-base `e86ccdaf` Merge pull request #513 from nick-vogel/stillstats-497-earlier-dates-under-the-switch)
**Reviewed at:** HEAD `9b84dda8` (stillstats#421 pre-PR review 1 finding 2: anchor seedChannel token expiry to tx.now), clean tracked working tree (untracked `docs/reviews/stillstats-421/`), 59 files total (+2501 / −9136 vs `e86ccdaf`)
**Delta under review:** 9 files (+117 / −54) since `49e0e625` (`stillstats#421 Test suite trim (phase 4): in-process tooling checks, shared release git fixtures, and CI flag-values/worker tuning`), reviewed in `docs/reviews/stillstats-421/pre-pr-review-1.md`
**Reviewed against:** `nick-vogel/stillstats#421`, `docs/reviews/stillstats-421/pre-pr-review-1.md`, `AGENTS.md`, `.claude/rules/` (`public-repository`, `row-level-security-tests`, `testing`, `youtube-test-limits`), global review rules (`~/.claude/rules/`, `~/.claude/docs/review/rules/`)
**Date:** 2026-12-15
**Reviewer:** Gemini through Antigravity (gemini-4-neon) + verify pass

## What was verified and how

| Check                                      | Method                                                                                                                                                                                                                                       | Result                                                                                                                                                  |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace typecheck                        | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                       | passed (all 19 workspace projects)                                                                                                                      |
| Workspace build                            | `pnpm build` (`pnpm -r build`)                                                                                                                                                                                                               | passed (all 19 workspace projects)                                                                                                                      |
| Tracked-code lint & Google limits check    | `pnpm exec biome check apps packages scripts lint && node lint/test-limits.mjs`                                                                                                                                                              | passed (0 errors across 993 files; untracked `docs/reviews/stillstats-421/pre-pr-review-1.md` has markdown formatting diffs under root `biome check .`) |
| Public repository private-terms check      | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                               | passed (0 findings)                                                                                                                                     |
| Feature flag registry check                | `pnpm --silent flags check`                                                                                                                                                                                                                  | passed                                                                                                                                                  |
| Preserved repros (prior Findings 1 & 2)    | `pnpm exec vitest run --config docs/reviews/stillstats-421/repro/vitest.config.ts --root . docs/reviews/stillstats-421/repro/startup-glitchtip-reporting.test.ts docs/reviews/stillstats-421/repro/seed-channel-clock.test.ts`               | passed (2 files / 5 tests in 5.35s)                                                                                                                     |
| All delta-touched workspaces               | `pnpm exec vitest run apps/api apps/worker packages/fake-google`                                                                                                                                                                             | passed (64 files / 1,631 tests in 68.15s)                                                                                                               |
| Tooling & eval suites                      | `pnpm test:tooling` and `pnpm test:evals`                                                                                                                                                                                                    | passed (10 files / 257 tests in 15.03s; 4 files / 133 tests in 43.90s)                                                                                  |
| Full surface & caller cross-checks         | `git grep -nE "readApiStartupConfig\|readWorkerStartupConfig\|issueGrant"`, `git grep -n "expires_in" packages/fake-google/ packages/token-vault/`, `git diff e86ccdaf..HEAD -S "accessTokenExpiresAt" --name-only`                          | cleared: zero dangling old startup-config names, single caller of `issueGrant`, exact `expires_in: 3599` / `tx.now` parity with `token-vault.ts:361`    |
| Tautology & removal-test audit (Phase 4.5) | Inspection of all 4 new tests in `apps/api/src/server.test.ts`, `apps/worker/test/worker.test.ts`, and `apps/api/src/video-list.test.ts`; full base-checkout worktree execution skipped per non-Claude reviewer rule (no `git worktree add`) | cleared: 0 removal tests · 0 tautology shapes found; all 4 tests proved red at `49e0e625` and green at `9b84dda8`                                       |

**Overall:** Both MEDIUM regressions from `pre-pr-review-1.md` are cleanly closed by `2cb99a21` and `9b84dda8` with zero introduced defects, zero half-fixes, and full green runs across all touched workspaces, preserved repros, typecheck, build, lint, tooling/eval suites, and the private-terms check. Only the deliberately deferred LOW comment-hygiene item from review 1 remains open across `README.md`, `docs/deploy.md`, and `docs/merge-rules.md`. The branch is ready to open a PR.

## Prior-review closure

Reviewed against `docs/reviews/stillstats-421/pre-pr-review-1.md` (3 findings):

- **Fully fixed (2 of 3):**
  - Prior Finding 1 (MEDIUM — startup `initErrorTracking` ordering): Fixed in `2cb99a21` (`stillstats#421 pre-PR review 1 finding 1: split boot and runtime startup config around initErrorTracking`). Both `apps/api/src/server.ts` and `apps/worker/src/worker.ts` now validate only boot settings (`RELEASE_CONTENT_ROOT`, `STILLSTATS_ENVIRONMENT`, `GLITCHTIP_TRACES_SAMPLE_RATE`) before `initErrorTracking()`, then validate runtime/integration settings (`support`, `billingSettings`, `email`, `flags`, `accessSettings`, `stripeSecretKey`) after `initErrorTracking()` and before `DATABASE_URL`, matching `e86ccdaf`. Repro passes 3/3 and both entry suites pass 18/18.
  - Prior Finding 2 (MEDIUM — `seedChannel()` wall-clock `accessTokenExpiresAt`): Fixed in `9b84dda8` (`stillstats#421 pre-PR review 1 finding 2: anchor seedChannel token expiry to tx.now`). `FakeGoogle.issueGrant()` now returns `expiresIn: 3599` (matching `/token`), and `seedChannel()` computes `accessTokenExpiresAt` from `tx.now` on both insert and conflict-update paths while preserving wall-clock `new Date()` in `signIn()`. Repro passes 2/2 and all 64 test files across `apps/api`, `apps/worker`, and `packages/fake-google` pass (1,631/1,631).
- **Partially fixed (0 of 3):** None.
- **Untouched (1 of 3):**
  - Prior Finding 3 (LOW — aggregated Comment hygiene): Deliberately deferred during remediation per the LOW-tail rule; carried forward as Finding 1 below.

## Approach decisions

- Split startup config validation into boot config (needed to call `initErrorTracking`: release content, deployment environment/version, trace sample rate) and runtime config (validated immediately after `initErrorTracking` and before `DATABASE_URL`), mirroring `e86ccdaf:apps/api/src/server.ts:38-59` and `e86ccdaf:apps/worker/src/worker.ts:35-48`.
- Compute `connections.accessTokenExpiresAt` from `tx.now` inside `seedChannel()` (`new Date(now.getTime() + issued.expiresIn * 1000)`), mirroring `packages/token-vault/src/token-vault.ts:360-362`, while keeping `signIn()` session expiry on wall-clock `new Date()` because Better Auth compares `sessions.expiresAt` against `new Date()`.

## Confirmed Issues

Zero CRITICAL, zero HIGH, and zero MEDIUM findings remain.

### 1. Comment hygiene — LOW (aggregated, carried forward from pre-pr-review-1 Finding 3)

- `README.md:52` — `pnpm lint`, `pnpm typecheck`, `pnpm build` and `pnpm test` are the four checks CI runs on every pull request → also note `pnpm test:tooling` and `pnpm test:evals`, which CI runs in the parallel `tooling` job feeding `Lint, type check and test`.
- `docs/deploy.md:9,11,16,60` — `check` waits on `every shard and flag-values`, PR runs list `test`, `flag-values`, `check` and `images`, and `flag-values` runs `pnpm test` → add the parallel `tooling` job (`pnpm test:tooling` and `pnpm test:evals`) to the PR job list and `check` dependencies, and update `flag-values` to `pnpm test apps/api apps/web` (the suites that read `STILLSTATS_SUITE_FLAGS`).
- `docs/merge-rules.md:15` — `pnpm test` in four shards (`Lint, type check and test`) → `pnpm test` in four shards, `pnpm test:tooling` and `pnpm test:evals` in the `tooling` job (`Lint, type check and test`).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/worker/src/worker.ts:25-27` (`readWorkerRuntimeConfig(process.env)` running two lines before `createLogger()` / `errorTrackingReporter(logger)`, whereas `e86ccdaf` ran `stripeSecretKeyOf` two lines after them) — Not a defect; `createLogger()` and `errorTrackingReporter()` are pure object factories with no process hooks or Sentry side effects, and `initErrorTracking()` has already completed before `readWorkerRuntimeConfig()`.
- `apps/api/test/flows.ts:45-46` (`signIn()` keeping wall-clock `new Date()` for `sessions.expiresAt`) — Confirmed untouched by `9b84dda8`; Better Auth checks `session.expiresAt > new Date()` against real wall clock.
- `apps/api/src/server.test.ts:1-3` and `apps/worker/test/worker.test.ts:1-3` (`// Limits:` headers updated in `2cb99a21`) — Verified accurate against the split `readApiBootConfig`/`readApiRuntimeConfig` and `readWorkerBootConfig`/`readWorkerRuntimeConfig` helpers and the two child-process GlitchTip smoke tests in each file.
- All prior dismissals from `docs/reviews/stillstats-421/pre-pr-review-1.md` remain undisturbed in the delta (`49e0e625..9b84dda8`).

## Minor / nits

- None added in the delta (`49e0e625..9b84dda8`). The three pre-existing/phase-1–4 nits from `pre-pr-review-1.md` remain non-blocking.

## Test quality

Tests added in the delta (`49e0e625..9b84dda8`): 4 new tests across `apps/api/src/server.test.ts` (1), `apps/worker/test/worker.test.ts` (1), and `apps/api/src/video-list.test.ts` (2) · 0 removal tests found · 0 tautology shapes found · full base-checkout worktree execution skipped per non-Claude reviewer rule (no `git worktree add`). All 4 tests were proved red against `49e0e625` and green at `9b84dda8`, and serve as regression guards for prior Findings 1 and 2 (falling under `tautology-audit.md`'s finding-proof carve-out against `$BASE` `e86ccdaf`).

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm build`, `pnpm exec biome check apps packages scripts lint && node lint/test-limits.mjs`, `pnpm check:private --range origin/main..HEAD`, `pnpm --silent flags check`, all 64 test files in `apps/api`, `apps/worker`, and `packages/fake-google` (1,631 tests), `pnpm test:tooling` (257 tests), and `pnpm test:evals` (133 tests) all pass on `9b84dda8`. Note: if `docs/reviews/stillstats-421/` is kept untracked locally, delete or format it before committing anything inside it because root `biome check .` checks markdown under `docs/`.
- **Commit hygiene:** Six clean commits (`b930b7ff`, `c46d704e`, `925e37df`, `49e0e625`, `2cb99a21`, `9b84dda8`). Optionally remediate Finding 1 (LOW comment hygiene) before opening the PR or in a follow-up commit.
- **Likely reviewer asks:** Confirm the first CI PR run shows `tooling` feeding `Lint, type check and test` and measures the reduced `flag-values` wall time with `VITEST_MAX_WORKERS: "4"`.

## Verdict

**Ready to open a PR.** Zero CRITICAL, zero HIGH, and zero MEDIUM findings remain; both MEDIUM regressions from review 1 are verified closed with no new defects introduced. Finding 1 (LOW — Comment hygiene in three docs) is optional to batch before opening the PR or as a small follow-up.
