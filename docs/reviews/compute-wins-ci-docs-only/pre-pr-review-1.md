# Pre-PR review: compute-wins-ci-docs-only Leave the suite and the images out of CI when only docs changed

**Branch:** `compute-wins-ci-docs-only` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, "Merge pull request #923 from nick-vogel/release-2026.12.30")
**Reviewed at:** HEAD `2c9850a12a1e2590ad98df0b609bf2da18b0ffe9` ("Leave the suite and the images out of CI when only docs changed") + 0 files with uncommitted changes, 0 untracked files at start, 6 files total, +301 / −10
**Reviewed against:** `docs/reviews/stillstats-ci-docs-only/brief.md` (stands in for an issue), `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`), and global rules (`comments-must-be-load-bearing`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `test-every-fallback-path`, `leave-the-code-better`, `nearest-in-repo-precedent`, `measured-claims`)
**Date:** 2026-12-31
**Reviewer:** Gemini through Antigravity (gemini-4-neon, high reasoning effort) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                                | Method                                                                                                                                                                                                              | Result                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Working surface and SHAs                                             | `git merge-base origin/main HEAD`, `git diff --name-status "$BASE"`, `git status --porcelain`, `git cat-file -t` on `a76bfa64` and `2c9850a1`                                                                       | 6 files (+301 / −10), 1 commit (`2c9850a1`), clean working tree, both SHAs verified as commits                                                                                                                                                                |
| New unit suite                                                       | `pnpm exec vitest run --config vitest.tooling.config.ts scripts/ci-plan.test.mjs`                                                                                                                                   | Passed: 1 file, 23/23 tests in 309ms                                                                                                                                                                                                                          |
| Tooling and eval suites                                              | `pnpm test:tooling` and `pnpm test:evals`                                                                                                                                                                           | `ci-plan.test.mjs` and 14/15 tooling files passed; 2 pre-existing 5s timeouts in untouched `scripts/check-private-terms.test.mjs` (last changed in `bcf487a2`) and 4 pre-existing 5s timeouts in untouched `evals/` files (tracked in open PRs #925 and #927) |
| Lint and formatting                                                  | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and targeted `pnpm exec biome check` on all changed non-YAML files plus `repro/ci-plan-gaps.test.mjs`                                                    | Exited 0; 0 errors and 0 warnings on changed files (143 pre-existing warnings, 3 infos in untouched files)                                                                                                                                                    |
| Typecheck (full monorepo)                                            | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                              | Passed across all 19 workspace projects                                                                                                                                                                                                                       |
| Public-repository check                                              | `pnpm check:private --range a76bfa6481f30b1c9fbf1663ea31598a6446bfd2..HEAD`                                                                                                                                         | Passed (exit 0)                                                                                                                                                                                                                                               |
| Static reader audit of `docs/` and root `*.md`                       | `git grep` across `apps/`, `packages/`, all `tsconfig*.json`, `package.json`, `vite.config.*`, `wxt.config.*`, `vitest.config.ts`, `.dockerignore`, and both Dockerfiles                                            | Confirmed no app, package, Docker image, or default Vitest suite reads `docs/` or root `*.md`; every tool that reads them runs in `tooling`                                                                                                                   |
| Live GitHub ruleset and API payload check                            | `gh api` on `repos/nick-vogel/stillstats/rulesets/28252022`, PR #930 (`base.ref`, `check-runs`, run `53058939952` job `164298907296`), an in-progress PR commit (`0e4005f8`), and a `main` push commit (`a76bfa64`) | Confirmed required check names match `scripts/ci-plan.mjs`, ruleset applies only to `~DEFAULT_BRANCH` (`main`), `base.ref` is `"main"`, and a single PR commit carries 29 check runs with multiple suites accumulating under `filter=latest`                  |
| GitHub Actions `needs` / `success()` spec check                      | Fetched verbatim `github/docs` (`section-using-jobs-in-a-workflow-needs.md`, `expressions.md`, `control-jobs-with-conditions.md`) via `gh api`                                                                      | Confirmed failure in an ancestor job (`plan`) propagates to downstream implicit `success()` checks on `migrate-staging` and `deploy-staging` (Finding 2)                                                                                                      |
| Phase 4.5 tautology audit                                            | Ran `scripts/ci-plan.test.mjs` in `mktemp -d` against a `false`-returning stub (base behaviour) and a `true`-returning stub (no `git worktree add`, per non-Claude reviewer rules)                                  | 5/23 failed against the `false` stub and 20/23 failed against the `true` stub (23/23 can go red); 0 removal tests, 0 tautological shapes                                                                                                                      |
| Executed repro for Findings 1 to 3                                   | `node --test docs/reviews/compute-wins-ci-docs-only/repro/ci-plan-gaps.test.mjs`                                                                                                                                    | All 4 assertions failed red against HEAD `2c9850a1` as expected                                                                                                                                                                                               |
| Live GitHub Actions execution of a failed `plan` on `push` to `main` | Not run                                                                                                                                                                                                             | Cannot trigger a `push` to `main` during pre-PR review; grounded in verbatim GitHub Actions documentation and the workflow's own comment at `.github/workflows/ci.yml:25-27`                                                                                  |
| Full `pnpm test` (Postgres/RLS)                                      | Not run                                                                                                                                                                                                             | No app or package source changed; review runs do not start Docker/Postgres infrastructure                                                                                                                                                                     |

**Overall:** The docs-only path filter (`docs/` and root `*.md`), `check` job verification, and fail-closed HTTP handling in `scripts/ci-plan.mjs` are sound and well-tested (23/23 tests pass and can all go red). However, three defects block merging: (1) `docsOnly` never checks `pull_request.base.ref === 'main'`, so a docs-only PR targeting an unprotected epic or feature branch gets green required checks on untested base-branch code that can then merge to `main` on base retargeting; (2) inserting `plan` ahead of `images` without overriding implicit `success()` on `migrate-staging` and `deploy-staging` means a transient `plan` failure on a push to `main` skips staging migration and deploy even after `images` succeeds; and (3) `passedBefore` discards `total_count` pagination truncation and `run.status !== 'completed'` from GitHub's `check-runs` response, departing from the repository's own check-runs precedent (`packages/releases/src/staging-migration-check.ts`). Fix Findings 1, 2, and 3 before opening or merging the PR.

## Approach decisions

- Gate `docsOnly` on `base?.ref === 'main'`, matching `.github/workflows/ci.yml`'s `refs/heads/main` and ruleset `28252022` (`~DEFAULT_BRANCH`), so only PRs targeting the protected default branch can skip the suite and images.
- Override implicit `success()` on `migrate-staging` and `deploy-staging` with `!cancelled()` plus explicit direct-parent `needs.<parent>.result == 'success'` checks, so a failure in ancestor `plan` cannot skip staging migration or deploy after `images` succeeds.
- Mirror `packages/releases/src/staging-migration-check.ts:41-75` in `passedBefore(answer)` by taking the full `check-runs` response object, refusing truncated pages (`total_count > check_runs.length` or missing `total_count`), and requiring `run.status === 'completed'` inside `.every(...)` (never inside `.filter(...)`, which would hide in-progress runs alongside completed ones).

## Confirmed Issues

### 1. `docsOnly` ignores `pull_request.base.ref`, allowing a docs-only PR against an unprotected non-`main` branch to stamp untested code with green required checks — HIGH

- **Location:** `scripts/ci-plan.mjs:55-66`
- **Attribution:** Introduced by `2c9850a12a1e2590ad98df0b609bf2da18b0ffe9` (`Leave the suite and the images out of CI when only docs changed`). `scripts/ci-plan.mjs` does not exist at `$BASE` (`a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`), where every `pull_request` ran `test`, `flag-values`, and `images` unconditionally regardless of `base.ref`.
- **Real-world trigger:** A branch `feature-base` (such as an epic branch under the epic-branch flow in `AGENTS.md` / `scripts/flow.mjs`, or a stacked branch) is cut from current `main` with untested or broken code; only `main` has the ruleset `main: pull requests with green CI only` (`conditions.ref_name.include: ["~DEFAULT_BRANCH"]`, ruleset `28252022`). A child branch `child` adds a docs commit on top of `feature-base` and opens a PR targeting `feature-base`. Because `docsOnly` compares `base.sha...head.sha` without checking `base.ref === 'main'`, `plan` outputs `docs_only=true`, skips the suite and images, and stamps `child` with `Lint, type check and test = success` and `Build, smoke-run and push the images = skipped`. If that PR is retargeted to `main` (which fires `pull_request: edited`, not in `ci.yml`'s trigger), `main` is already an ancestor of `child` (`strict_required_status_checks_policy` is satisfied) and both required checks are already green, letting `feature-base`'s untested code merge to `main` and deploy to staging.

**Evidence** — `scripts/ci-plan.mjs:55-61`:

```js
/** Decides for an event, reading GitHub through `get(path)`, which answers parsed JSON. */
export async function docsOnly({ eventName, event, get }) {
  if (eventName !== 'pull_request') return false
  const { base, head } = event.pull_request
  if (changesOnlyDocs(await get(`compare/${base.sha}...${head.sha}`))) return true
  if (event.action !== 'synchronize' || !event.before) return false
```

**Failure mode** — Calling `docsOnly` with `{ eventName: 'pull_request', event: { action: 'opened', pull_request: { base: { ref: 'feature-untested', sha: 'feat-sha' }, head: { sha: 'head-sha' } } }, get }` where `compare/feat-sha...head-sha` returns `{ status: 'ahead', files: [{ filename: 'docs/notes.md' }] }` returns `true` instead of `false`. Proved by `node --test docs/reviews/compute-wins-ci-docs-only/repro/ci-plan-gaps.test.mjs` (`Finding 1`: `AssertionError: true !== false`).

**Recommended fix**

```diff
--- a/scripts/ci-plan.mjs
+++ b/scripts/ci-plan.mjs
@@ -55,6 +55,7 @@ export function passedBefore(checkRuns) {
 export async function docsOnly({ eventName, event, get }) {
   if (eventName !== 'pull_request') return false
   const { base, head } = event.pull_request
+  if (base?.ref !== 'main') return false
   if (changesOnlyDocs(await get(`compare/${base.sha}...${head.sha}`))) return true
   if (event.action !== 'synchronize' || !event.before) return false
   const push = await get(`compare/${event.before}...${head.sha}`)
```

**Remediation brief**

- **Design intent:** Skipping the suite and images on a docs-only PR or docs-only push is safe only because `main`'s branch ruleset guarantees `main` itself passed CI and rejects any PR not up to date with `main`. Any PR targeting a branch other than `main` has no such guarantee and must run the full suite and images.
- **Full surface:**
  - `scripts/ci-plan.mjs:57-58` — add `if (base?.ref !== 'main') return false`.
  - `scripts/ci-plan.test.mjs:70` — update `pullRequest` fixture to include `ref: 'main'` (`{ base: { ref: 'main', sha: 'base' }, head: { sha: 'head' } }`), and add tests verifying `docsOnly` returns `false` when `base.ref` is not `'main'` on both `opened` and `synchronize`.
  - `scripts/ci-plan.test.mjs:112` — update the CLI fallback test's `event.json` fixture to include `ref: 'main'` (`base: { ref: 'main', sha: 'a' }`) so it still reaches `fetch` and tests the GitHub-unreachable fallback rather than returning early before `fetch`.
- **Must preserve:** All existing `docsOnly` tests for `base.ref === 'main'` (docs-only PR, docs push on a green commit, code changes, force push, red prior commit, push to `main`, and unreachable GitHub CLI fallback printing `::warning::` and writing `docs_only=false\n`) in `scripts/ci-plan.test.mjs`.
- **Do not touch:** `isDoc` in `scripts/ci-plan.mjs:24` and the three-dot `compare/${base.sha}...${head.sha}` logic for `main`-targeted PRs (see Reviewed and Dismissed items 1 and 2).
- **Proof:** `node --test docs/reviews/compute-wins-ci-docs-only/repro/ci-plan-gaps.test.mjs --test-name-pattern="Finding 1"` (fails red now with `true !== false`; must pass after the fix) and `pnpm exec vitest run --config vitest.tooling.config.ts scripts/ci-plan.test.mjs`.

### 2. A `plan` failure on a push to `main` skips `migrate-staging` and `deploy-staging` even after `images` succeeds — MEDIUM

- **Location:** `.github/workflows/ci.yml:406-409`, `.github/workflows/ci.yml:435-438` (contradicting `.github/workflows/ci.yml:24-25`)
- **Attribution:** Introduced by `2c9850a12a1e2590ad98df0b609bf2da18b0ffe9`. At `$BASE` (`git show a76bfa6481f30b1c9fbf1663ea31598a6446bfd2:.github/workflows/ci.yml`), `images` had no `needs:` key, so `plan` was not an ancestor of `migrate-staging` or `deploy-staging`.
- **Real-world trigger:** On a merge (`push`) to `main`, `plan` runs `actions/checkout` and `node scripts/ci-plan.mjs`. If `plan` fails transiently (for example, a GitHub checkout outage or runner error), `images` still runs via `!cancelled()` and pushes `sha-$GITHUB_SHA` images, finishing with `success`. Both `migrate-staging` (`needs: [images]`) and `deploy-staging` (`needs: [migrate-staging]`) omit a status check function in `if:`, so GitHub Actions prepends implicit `success()`. Per GitHub Actions documentation (`github/docs` `section-using-jobs-in-a-workflow-needs.md` and `expressions.md:364`), a failure in any ancestor job in a dependency chain (`plan -> images -> migrate-staging -> deploy-staging`) propagates down the chain, causing `migrate-staging` and `deploy-staging` to be skipped. That silently skips staging migration and deploy on `main` (violating brief criterion 5 and `.github/workflows/ci.yml:24-25`) and causes `release.yml`'s `staging-migration-check` to reject any release from that commit.

**Evidence** — `.github/workflows/ci.yml:24-27`, `406-409`, and `435-438`:

```yaml
  # It answers no when it cannot tell, and the jobs below run when it fails. It runs on a push to
  # main too, where it answers no: a skipped job here would skip every job after `images`, the
  # staging deploy included.
```

```yaml
  migrate-staging:
    name: Migrate the staging database
    needs: [images]
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
```

```yaml
  deploy-staging:
    name: Deploy staging through Dokploy
    needs: [migrate-staging]
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
```

**Failure mode** — `plan` (`failure`) -> `images` (`if: !cancelled() && ...` -> runs and `success`) -> `migrate-staging` (implicit `success()` sees failed ancestor `plan` -> `skipped`) -> `deploy-staging` (`skipped`). Proved structurally by `node --test docs/reviews/compute-wins-ci-docs-only/repro/ci-plan-gaps.test.mjs` (`Finding 2`: neither `migrate-staging` nor `deploy-staging` overrides implicit `success()`).

**Recommended fix**

```diff
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -406,7 +406,7 @@ jobs:
   migrate-staging:
     name: Migrate the staging database
     needs: [images]
-    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
+    if: ${{ !cancelled() && needs.images.result == 'success' && github.event_name == 'push' && github.ref == 'refs/heads/main' }}
     environment: staging
     runs-on: ubuntu-latest
     timeout-minutes: 5
@@ -435,7 +435,7 @@ jobs:
   deploy-staging:
     name: Deploy staging through Dokploy
     needs: [migrate-staging]
-    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
+    if: ${{ !cancelled() && needs.migrate-staging.result == 'success' && github.event_name == 'push' && github.ref == 'refs/heads/main' }}
     environment: staging
     runs-on: ubuntu-latest
     timeout-minutes: 5
```

**Remediation brief**

- **Design intent:** On a push to `main`, `plan` is advisory for PRs only and must never block staging migration or deployment when `images` succeeded. Conversely, `migrate-staging` must run only when `images` ended in `'success'` (never `'failure'`, `'skipped'`, or `'cancelled'`), and `deploy-staging` must run only when `migrate-staging` ended in `'success'`. Both jobs must override GitHub's implicit ancestor `success()` check with `!cancelled()` plus an explicit direct-parent result check, because `plan` is a transitive ancestor of both jobs.
- **Full surface:**
  - `.github/workflows/ci.yml:409` (`migrate-staging.if`)
  - `.github/workflows/ci.yml:438` (`deploy-staging.if`)
- **Must preserve:**
  - On `pull_request`, both `migrate-staging` and `deploy-staging` remain skipped (`github.event_name == 'push'` is false).
  - On `push` to `main`, a failed or skipped `images` skips `migrate-staging` and `deploy-staging` (`needs.images.result == 'success'` is false), and a failed or skipped `migrate-staging` skips `deploy-staging` (`needs.migrate-staging.result == 'success'` is false), preserving the guarantee in `docs/deploy.md` that staging never moves on a failed migration.
  - On workflow cancellation, `!cancelled()` is false, so neither job runs.
  - Keep `plan` running on `push` to `main` (no job-level `if:` on `plan`), so `images` never sees a `skipped` parent.
- **Do not touch:** `check` job (`if: ${{ always() && github.event_name == 'pull_request' }}` at `.github/workflows/ci.yml:218`) and `images` job (`if: ${{ !cancelled() && needs.plan.outputs.docs_only != 'true' }}` at `.github/workflows/ci.yml:249`).
- **Proof:** `node --test docs/reviews/compute-wins-ci-docs-only/repro/ci-plan-gaps.test.mjs --test-name-pattern="Finding 2"` (fails red now; must pass after the fix).

### 3. `docsOnly` / `passedBefore` ignores truncated `check-runs` pagination and `run.status !== 'completed'`, departing from `staging-migration-check.ts` (`nearest-in-repo-precedent`) — MEDIUM

- **Location:** `scripts/ci-plan.mjs:39-51`, `scripts/ci-plan.mjs:63-66`
- **Attribution:** Introduced by `2c9850a12a1e2590ad98df0b609bf2da18b0ffe9`.
- **Real-world trigger:** Live `gh api` on PR #930 (`2c9850a1`) shows 29 check runs on a single PR commit (24 from `ci.yml`, 2 from `public-repository.yml`, 3 from CodeQL), and multiple check suites on one commit accumulate under `filter=latest`. On a commit whose `total_count` exceeds `per_page=100` (for example, 4+ check suites across reopens, multiple PRs, or additional checks), GitHub returns only the first 100 check runs. `docsOnly` reads only `check_runs` and discards `total_count`, so if page 1 holds passing runs of both required checks and page 2 holds a failing or running check of either name, `passedBefore` returns `true` and skips the suite and images. In addition, `passedBefore` checks `run.conclusion` without checking `run.status === 'completed'`. The repository's existing check-runs parser (`packages/releases/src/staging-migration-check.ts:50-54,74`) explicitly refuses both `total_count > check_runs.length` and `run.status !== 'completed'`. Capped at MEDIUM (rather than HIGH) because exceeding 100 check runs on a single commit requires ~4+ check suites on the same SHA; upgrade to HIGH if any commit in CI reaches `total_count > 100` (check via `gh api "repos/nick-vogel/stillstats/commits/<sha>/check-runs?filter=latest&per_page=100" --jq .total_count`).

**Evidence** — `scripts/ci-plan.mjs:39-51` and `63-66`:

```js
export function passedBefore(checkRuns) {
  const conclusionsOf = (name) =>
    (checkRuns ?? [])
      .filter((run) => run.name === name && run.app?.slug === 'github-actions')
      .map((run) => run.conclusion)
  const suite = conclusionsOf(suiteCheck)
  const images = conclusionsOf(imagesCheck)
  return (
    suite.length > 0 &&
    suite.every((conclusion) => conclusion === 'success') &&
    images.length > 0 &&
    images.every((conclusion) => conclusion === 'success' || conclusion === 'skipped')
  )
}
```

```js
  const { check_runs: checkRuns } = await get(
    `commits/${event.before}/check-runs?filter=latest&per_page=100`,
  )
  return passedBefore(checkRuns)
```

**Failure mode** — `docsOnly` returns `true` when `commits/before/check-runs?filter=latest&per_page=100` answers `{ total_count: 101, check_runs: [green suite, green images] }`, and also returns `true` when a matching check run has `status: 'in_progress'` with a non-null `conclusion`. Proved by `node --test docs/reviews/compute-wins-ci-docs-only/repro/ci-plan-gaps.test.mjs` (`Finding 3a` and `Finding 3b`, both failing with `true !== false`).

**Recommended fix**

```diff
--- a/scripts/ci-plan.mjs
+++ b/scripts/ci-plan.mjs
@@ -36,19 +36,24 @@ export function changesOnlyDocs(comparison) {
  * Whether both required checks passed on a commit, from its latest check runs. The images job is
  * skipped on a run this script cut short, and that run's suite check then says it was right to.
  */
-export function passedBefore(checkRuns) {
-  const conclusionsOf = (name) =>
-    (checkRuns ?? [])
-      .filter((run) => run.name === name && run.app?.slug === 'github-actions')
-      .map((run) => run.conclusion)
-  const suite = conclusionsOf(suiteCheck)
-  const images = conclusionsOf(imagesCheck)
+export function passedBefore(answer) {
+  const runs = answer?.check_runs
+  if (!Array.isArray(runs)) return false
+  if (typeof answer.total_count !== 'number' || answer.total_count > runs.length) return false
+  const runsOf = (name) =>
+    runs.filter((run) => run?.name === name && run.app?.slug === 'github-actions')
+  const suite = runsOf(suiteCheck)
+  const images = runsOf(imagesCheck)
   return (
     suite.length > 0 &&
-    suite.every((conclusion) => conclusion === 'success') &&
+    suite.every((run) => run.status === 'completed' && run.conclusion === 'success') &&
     images.length > 0 &&
-    images.every((conclusion) => conclusion === 'success' || conclusion === 'skipped')
+    images.every(
+      (run) =>
+        run.status === 'completed' &&
+        (run.conclusion === 'success' || run.conclusion === 'skipped'),
+    )
   )
 }
 
@@ -60,10 +65,9 @@ export async function docsOnly({ eventName, event, get }) {
   const push = await get(`compare/${event.before}...${head.sha}`)
   // `ahead`: the commit before is an ancestor, so the files are all that the push changed.
   if (push.status !== 'ahead' || !changesOnlyDocs(push)) return false
-  const { check_runs: checkRuns } = await get(
+  return passedBefore(
+    await get(`commits/${event.before}/check-runs?filter=latest&per_page=100`),
+  )
-  )
-  return passedBefore(checkRuns)
 }
```

**Remediation brief**

- **Design intent:** `ci-plan.mjs` fails closed whenever GitHub returns an incomplete list (just as `changesOnlyDocs` refuses `files.length >= 300` and `packages/releases/src/staging-migration-check.ts:50-54,74` refuses `total_count > check_runs.length` and `status !== 'completed'`). Passing the full `check-runs` response into `passedBefore(answer)` mirrors both `changesOnlyDocs(comparison)` and `checkStagingMigration(answer, checkName)`. Checking `run.status === 'completed'` inside `.every(...)` (never inside `.filter(...)`) ensures an in-progress run alongside a completed passing run still causes `passedBefore` to return `false`.
- **Full surface:**
  - `scripts/ci-plan.mjs:39-51` — update `passedBefore` to accept `answer` (`{ total_count, check_runs }`), check `Array.isArray(runs)` and `typeof answer.total_count !== 'number' || answer.total_count > runs.length`, and verify `run.status === 'completed'` inside `.every(...)`.
  - `scripts/ci-plan.mjs:63-66` — pass `await get(...)` directly to `passedBefore(...)`.
  - `scripts/ci-plan.test.mjs:13,47-66,77,94` — add `status: 'completed'` to the `check` helper (with optional override), wrap `check_runs` fixtures with `total_count`, and add tests for `total_count > check_runs.length`, missing `total_count`, non-completed `status`, and one completed-success plus one in-progress run of the same check name.
- **Must preserve:** All 10 existing `passedBefore` cases (including accepting `images` with `conclusion: 'skipped'`, rejecting empty list, red/cancelled/skipped/running suite, red/missing images, mixed green+red suite, and non-`github-actions` app slugs) in `scripts/ci-plan.test.mjs`.
- **Do not touch:** Accepting `images` `conclusion === 'skipped'` when `suite` is `success` (see Reviewed and Dismissed item 4).
- **Proof:** `node --test docs/reviews/compute-wins-ci-docs-only/repro/ci-plan-gaps.test.mjs --test-name-pattern="Finding 3"` (both `Finding 3a` and `Finding 3b` fail red now; both must pass after the fix) and `pnpm exec vitest run --config vitest.tooling.config.ts scripts/ci-plan.test.mjs`.

### 4. Comment hygiene — LOW (aggregated)

- `docs/deploy.md:12` — ``4. `check` ("Lint, type check and test") passes only when every shard of `test` and of `flag-values`, and `tooling`, passed, on the pull request only.`` → clarify that `test` and `flag-values` may also be skipped when `plan` leaves them out on a docs-only run (and mention `plan` before item 1 or in item 4 so the numbered list matches the paragraph below it).
- `docs/merge-rules.md:18-20` — `A push that changes only docs on top of a green commit leaves out the shards and the images (scripts/ci-plan.mjs)` → mention both qualifying cases (`A pull request that changes only docs, or a push that changes only docs on top of a green commit, leaves out the shards and the images (scripts/ci-plan.mjs)`).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`isDoc` matching `docs/` (including `.ts` repros) and root `*.md` (`scripts/ci-plan.mjs:24`)** — Verified across `vitest.config.ts`, `.dockerignore`, both Dockerfiles, and `git grep` over `apps/` and `packages/` that neither the test shards, `flag-values`, nor the images read `docs/` or root `*.md`; every tool that reads them (`biome`, `typecheck`, `scripts/*.test.mjs`, `evals/`) runs in `tooling`, which is never skipped on pull requests, and release notes live under `packages/releases/content/` (rejected by `isDoc`).
- **Stale `base.sha` or `main` advancing under an open PR (`scripts/ci-plan.mjs:58-66`)** — Under `main`'s live ruleset (`28252022`, `strict_required_status_checks_policy: true`), a PR behind `main` cannot merge until updated; merging `main` puts `main`'s code changes into `compare/before...head` (failing `changesOnlyDocs` and running everything), rebasing onto `main` produces `status: 'diverged'` (running everything), and a stale `base.sha` in three-dot `compare/base.sha...head.sha` only over-reports changes and fails closed.
- **Rapid push race (`C1` green -> `C2` broken code -> `D1` docs) and cancelled runs (`scripts/ci-plan.mjs:60-66`, `.github/workflows/ci.yml:12-14,215-235`)** — On `D1`, `event.before` is `C2`, whose run was cancelled by concurrency so `check` ran via `always()` and failed (or never succeeded), causing `passedBefore(C2)` to return `false`; cancelling a run during `plan` or `tooling` also fails `check`.
- **Accepting `images` `conclusion === 'skipped'` in `passedBefore` (`scripts/ci-plan.mjs:49-50`)** — In `.github/workflows/ci.yml:215-250`, `images` is skipped on a PR only when `docs_only == 'true'` or when `cancelled()` is true (in which case `check` fails), so `suite: success` plus `images: skipped` can occur only when `plan` legitimately returned `docs_only=true`.
- **Fork pull requests and `GITHUB_TOKEN` permissions (`.github/workflows/ci.yml:34-45`)** — `plan` requests only `checks: read` and `contents: read`, and any 403/404 from GitHub is caught by `scripts/ci-plan.mjs:81-86`, logs `::warning::`, and outputs `docs_only=false`.
- **`plan` running on `ubuntu-latest`'s preinstalled Node without `actions/setup-node` (`.github/workflows/ci.yml:38-45`)** — Verified on PR #930's live run (`53058939952`, job `164298907296`): `node scripts/ci-plan.mjs` ran cleanly in ~3s and set output `docs_only`.
- **Local timeouts in `scripts/check-private-terms.test.mjs` (2 tests) and `evals/` (4 tests)** — Pre-existing 5s Vitest default timeouts on untouched files (`bcf487a2`, before `$BASE`), already tracked in PRs #925 and #927.

## Minor / nits

None beyond Finding 4 (Comment hygiene).

## Test quality

Tests added: 23 (in `scripts/ci-plan.test.mjs`) · green against base-behaviour stub: 18 pure negative refusal tests (all 18 failed red against a `true`-returning stub; 5 positive/boundary/CLI tests failed red against the `false`-returning base stub, so 23/23 tests can go red) · removal tests found: 0 · tautology shapes found: 0. Coverage gaps correspond directly to Confirmed Findings 1 and 3 (non-`main` `base.ref`, `total_count > check_runs.length`, and non-completed `status`).

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm check:private --range a76bfa6481f30b1c9fbf1663ea31598a6446bfd2..HEAD`, and `scripts/ci-plan.test.mjs` all pass. Re-run `scripts/ci-plan.test.mjs`, `docs/reviews/compute-wins-ci-docs-only/repro/ci-plan-gaps.test.mjs`, `pnpm lint`, and `pnpm check:private` after applying fixes.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review start; commit the remediation fixes (one commit per finding) and this review doc with its preserved repro under `docs/reviews/compute-wins-ci-docs-only/`.
- **Likely reviewer asks:** Proof that a docs-only PR against a non-`main` branch runs the full suite, proof that a truncated or in-progress `check-runs` answer fails closed, and confirmation that `migrate-staging` and `deploy-staging` still run if `plan` fails on `push` to `main`.

## Verdict

**Not ready to merge.** Fix Confirmed Findings 1 (HIGH), 2 (MEDIUM), and 3 (MEDIUM) before merging (PR #930 is already open). Finding 4 (Comment hygiene, LOW) can be batched into the same round or deferred as a follow-up.
