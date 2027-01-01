# Pre-PR review: stillstats-test-only-what-changed Test only what changed before a commit

**Branch:** `test-only-what-changed` vs `origin/main` (merge-base `eb302e0784db1e66426b1a526ed97cfe50ec1370`, `Merge pull request #932 from nick-vogel/compute-wins-flag-suite-in-ci`)
**Reviewed at:** HEAD `48764c48c09aa8a1b23084fc70f9d9527a07ae37` (`Test only what changed before a commit, and leave the whole suite to CI`) + 0 files with uncommitted changes, 0 untracked files at start, 2 files total, +25 / −2
**Reviewed against:** `docs/reviews/stillstats-test-only-what-changed/brief.md` (stands in for an issue), `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`, `row-level-security-tests`, `youtube-test-limits`), `docs/merge-rules.md`, `docs/deploy.md`, `.github/workflows/ci.yml`, `scripts/ci-plan.mjs`, `README.md`, and global review rules (`comments-must-be-load-bearing`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `test-every-fallback-path`, `leave-the-code-better`, `nearest-in-repo-precedent`, `measured-claims`)
**Date:** 2026-12-31
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                             | Method                                                                                                                                                                                                                                                                                            | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Working surface and SHAs                                          | `git merge-base origin/main HEAD`, `git diff --name-status "$BASE"`, `git status --porcelain`, `git cat-file -t` on `eb302e07` and `48764c48`                                                                                                                                                     | 2 files (`.claude/rules/testing.md`, `docs/reviews/stillstats-test-only-what-changed/brief.md`), +25 / −2, 1 commit, clean working tree, both SHAs verified as commits. No check, CI job, or merge rule file changed                                                                                                                                                                                                                                                                                         |
| Lint and `// Limits:` check                                       | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and `pnpm exec biome check .claude/rules/testing.md docs/reviews/stillstats-test-only-what-changed/brief.md`                                                                                                                           | Passed (exit 0; `Checked 2 files in 7ms. No fixes applied.` on changed files)                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Typecheck                                                         | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                                                            | Passed across all 19 workspace projects (exit 0)                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Private-terms check                                               | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                    | Passed (exit 0, with local private-terms list)                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| CI plan and workflow check                                        | Inspected `.github/workflows/ci.yml`, `scripts/ci-plan.mjs`, `docs/merge-rules.md`, `docs/deploy.md`, `apps/api/flags/production.json`, and live GitHub ruleset `28252022` via `gh api`; ran `pnpm exec vitest run --config vitest.tooling.config.ts scripts/ci-plan.test.mjs`                    | `ci-plan.test.mjs` passed (23/23 tests). Ruleset `28252022` (`main: pull requests with green CI only`) is `active` with `bypass_actors: []`, `strict_required_status_checks_policy: true`, and required checks `Lint, type check and test` and `Build, smoke-run and push the images`. CI runs `pnpm test` (10 shards), `flag-values` (8 shards), `tooling` (`pnpm lint`, `pnpm typecheck`, `pnpm test:tooling`, `pnpm test:evals`), and `images` on code PRs; it never runs `pnpm test:browser` (Finding 1) |
| Targeted-test command probes                                      | Executed `pnpm test apps/web/src/analytics.test.ts`, `pnpm test scripts/ci-plan.test.mjs`, `pnpm test:tooling scripts/ci-plan.test.mjs`, and `pnpm exec vitest run --config vitest.tooling.config.ts scripts/ci-plan.test.mjs`                                                                    | `pnpm test apps/web/src/analytics.test.ts` passed (1 file, 8/8 tests, no Postgres); `pnpm test scripts/ci-plan.test.mjs` exited 1 (`No test files found`); `pnpm test:tooling scripts/ci-plan.test.mjs` ran all 16 tooling files (326/326 tests, 20.72s); `pnpm exec vitest run --config vitest.tooling.config.ts scripts/ci-plan.test.mjs` ran 1 file (23/23 tests) (Finding 2)                                                                                                                             |
| Repo-wide audit for conflicting pre-commit instructions           | `git grep` across all tracked files (excluding `docs/reviews/` and `pnpm-lock.yaml`) for `pnpm test`, `vitest`, `whole suite`, `full suite`, `every change`, `before.*commit`, `before.*push`, `before.*merge`, `test:browser`, and `testing.md`; checked `.claude/` and all `package.json` files | **Held.** No other file in the repository tells an agent to run the whole suite before a commit. Only root `AGENTS.md` exists (no `CLAUDE.md`). Only `scripts/ci-plan.test.mjs:35` references `.claude/rules/testing.md`                                                                                                                                                                                                                                                                                     |
| Tautology audit (Phase 4.5)                                       | Checked working surface (`git diff --name-status "$BASE"`)                                                                                                                                                                                                                                        | Skipped: branch adds or modifies no test files                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Base-checkout run (`$BASE`)                                       | Not run                                                                                                                                                                                                                                                                                           | No full base checkout created (no `git worktree add` per non-Claude review rules); inspected `$BASE:.claude/rules/testing.md` directly via `git show`                                                                                                                                                                                                                                                                                                                                                        |
| Full Postgres / browser suites (`pnpm test`, `pnpm test:browser`) | Not run                                                                                                                                                                                                                                                                                           | Only `.claude/rules/testing.md` and `brief.md` changed; review runs do not start Docker/Postgres or headless Chrome infrastructure                                                                                                                                                                                                                                                                                                                                                                           |

**Overall:** The change meets all three acceptance criteria and both invariants in `docs/reviews/stillstats-test-only-what-changed/brief.md`: `.claude/rules/testing.md` now directs agents to run only the test files for what they changed before a commit and leave the full Vitest suite to CI, no other file in the repository contradicts it, and no CI job, check, or merge rule changed. Zero CRITICAL, HIGH, or MEDIUM defects were found. Two LOW clarity findings surfaced around the two commands that sit outside default `pnpm test` (`pnpm test:browser`, which CI never runs, and single-file runs under `vitest.tooling.config.ts`); neither blocks opening the PR.

## Confirmed Issues

### 1. `.claude/rules/testing.md` says CI runs the whole suite before merge without noting that `pnpm test:browser` never runs in CI — LOW

- **Location:** `.claude/rules/testing.md:3-4` (with `pnpm test:browser` referenced at lines 11 and 16)
- **Attribution:** Pre-existing, exposed — `git show eb302e0784db1e66426b1a526ed97cfe50ec1370:.claude/rules/testing.md` already referenced `pnpm test:browser` in rules 1 and 2 without noting that CI never runs it, and `48764c48` (`Test only what changed before a commit, and leave the whole suite to CI`) exposes that omission by replacing the opening paragraph with `"CI runs the whole suite on the pull request before every merge"` while no auto-loaded rule file in `.claude/rules/` or `AGENTS.md` states that `pnpm test:browser` is local-only.
- **Real-world trigger:** An agent editing web app or site layout/CSS loads `AGENTS.md` and `.claude/rules/*.md` (without reading the 117 KB `README.md`), follows Rule 2 to leave rendered layout assertions to `pnpm test:browser`, runs only its changed unit test file per line 3, and opens a PR assuming `"CI runs the whole suite on the pull request before every merge"` includes `pnpm test:browser`. Because `.github/workflows/ci.yml` never runs `pnpm test:browser` (`README.md:56`), a rendered layout, responsive overflow, or runtime CSP regression can merge with green CI. Rated LOW because line 3-5 sits between two explicit `pnpm test` references, cites `docs/merge-rules.md` (which enumerates the exact CI jobs without `pnpm test:browser`), and addresses pre-commit runs while `README.md:56` already records that `pnpm test:browser` runs locally before each pull request.

**Evidence** — `.claude/rules/testing.md:3-5` and lines 11, 16:

```markdown
Before a commit, run only the test files for what you changed (`pnpm test <files>`). CI runs the whole suite on the pull
request before every merge (`docs/merge-rules.md`). Keep `pnpm test` fast, low-friction, and focused on real runtime
regressions, so that neither makes a laptop chug or a pull request wait.
```

Compare `README.md:56`:

```markdown
`pnpm test:browser` is the browser walk, run locally before each pull request and never in CI or in `pnpm test`.
```

**Failure mode** — Trusting `.claude/rules/testing.md` alone on a UI/CSS change leaves `pnpm test:browser` unrun locally and unrun in `.github/workflows/ci.yml`, so rendered Chrome layout or runtime CSP regressions are not caught before merge. Confirmed by inspecting `.github/workflows/ci.yml` (0 matches for `test:browser` or `browser-walk`) and `git grep` across `AGENTS.md` and `.claude/` (0 mentions that `pnpm test:browser` is excluded from CI).

**Recommended fix**

```diff
--- a/.claude/rules/testing.md
+++ b/.claude/rules/testing.md
@@ -1,7 +1,8 @@
 # Testing
 
 Before a commit, run only the test files for what you changed (`pnpm test <files>`). CI runs the whole suite on the pull
-request before every merge (`docs/merge-rules.md`). Keep `pnpm test` fast, low-friction, and focused on real runtime
-regressions, so that neither makes a laptop chug or a pull request wait.
+request before every merge (`docs/merge-rules.md`), except the headless Chrome browser walk (`pnpm test:browser`), which
+runs locally before a pull request (`README.md`). Keep `pnpm test` fast, low-friction, and focused on real runtime
+regressions, so that neither makes a laptop chug or a pull request wait.
 
 ## Rules
```

**Remediation brief**

- **Design intent:** `.claude/rules/testing.md` is auto-loaded into every agent session and is the primary testing instruction; it should accurately reflect what CI catches before a merge so agents do not assume a local-only check (`pnpm test:browser`) is covered by CI.
- **Full surface:** `.claude/rules/testing.md:3-5` only. `README.md:56` and `apps/site/test/screenshot/browser-walk.ts:26` already state that `pnpm test:browser` runs locally before each pull request and never in CI.
- **Must preserve:** The pre-commit instruction (`Before a commit, run only the test files for what you changed (pnpm test <files>)`), the `docs/merge-rules.md` citation, the third sentence keeping `pnpm test` fast for both laptops and PRs, and zero em-dashes or private terms.
- **Do not touch:** `.github/workflows/ci.yml`, `docs/merge-rules.md`, and `scripts/ci-plan.mjs` (brief invariant §3: no check, CI job, or merge rule changes; see Reviewed and Dismissed).
- **Proof:** `pnpm lint && pnpm check:private --range origin/main..HEAD` passes and `.claude/rules/testing.md` names `pnpm test:browser` as excluded from CI alongside `README.md:56`.

### 2. Single-file command for `scripts/`, `lint/`, and `evals/` tests is not documented beside `pnpm test <files>` — LOW

- **Location:** `.claude/rules/testing.md:3,28-31`
- **Attribution:** Introduced — `48764c48` (`Test only what changed before a commit, and leave the whole suite to CI`) adds the pre-commit instruction `(`pnpm test <files>`)` at line 3, while `vitest.config.ts:21` excludes `scripts/`, `lint/`, and `evals/` and `package.json:15-16` hardcodes directory filters (`scripts lint` / `evals`) into `pnpm test:tooling` and `pnpm test:evals`.
- **Real-world trigger:** An agent changing a file under `scripts/`, `lint/`, or `evals/` follows line 3 and runs `pnpm test scripts/ci-plan.test.mjs`, which exits 1 with `No test files found`. If it then reads Rule 5 and tries `pnpm test:tooling scripts/ci-plan.test.mjs`, Vitest runs all 16 tooling files (326 tests, ~20s) instead of the single changed file because `scripts lint` remains in the script arguments. Rated LOW because it fails loudly (exit 1) rather than silently skipping tests, and CI's `tooling` job runs both suites unconditionally on every PR.

**Evidence** — `.claude/rules/testing.md:3` and `28-31`, `package.json:14-16`:

```markdown
Before a commit, run only the test files for what you changed (`pnpm test <files>`).
```

```json
    "test": "vitest run",
    "test:tooling": "vitest run --config vitest.tooling.config.ts scripts lint",
    "test:evals": "vitest run --config vitest.tooling.config.ts evals",
```

**Failure mode** — Proved by execution:

- `pnpm test scripts/ci-plan.test.mjs` → `No test files found, exiting with code 1` (exit 1).
- `pnpm test:tooling scripts/ci-plan.test.mjs` → `Test Files  16 passed (16)` / `326 passed` in 20.72s (runs the whole tooling suite, not only `scripts/ci-plan.test.mjs`).
- `pnpm exec vitest run --config vitest.tooling.config.ts scripts/ci-plan.test.mjs` → `Test Files  1 passed (1)` / `23 passed` (runs only the changed file).

**Recommended fix**

```diff
--- a/.claude/rules/testing.md
+++ b/.claude/rules/testing.md
@@ -26,7 +26,8 @@
    razor-thin margins that flake under saturated CI runners.
 5. **Keep slow non-app tooling checks out of the default `pnpm test` loop, and keep `maxWorkers: 2` locally.**
    Repo script and Biome lint fixture checks (`pnpm test:tooling`) and the eval grader suite (`pnpm test:evals`) run
-   through their own Vitest config without Postgres `globalSetup`, and remain gated in CI's parallel `tooling` job
+   through their own Vitest config without Postgres `globalSetup` (target one file with
+   `pnpm exec vitest run --config vitest.tooling.config.ts <files>`), and remain gated in CI's parallel `tooling` job
    feeding `Lint, type check and test`. Keep `maxWorkers: 2` in `vitest.config.ts` so concurrent local worktrees do
    not starve a laptop (`stillstats#222`); CI runners override via `VITEST_MAX_WORKERS`.
```

**Remediation brief**

- **Design intent:** Keep `pnpm test` scoped to `{apps,packages}/*/{src,test}/**/*.test.ts` and `vitest.tooling.config.ts` separate, while giving agents the exact command to run a single changed file under `scripts/`, `lint/`, or `evals/` without running all 16 tooling files or all 4 eval files.
- **Full surface:** `.claude/rules/testing.md:28-31` only (`AGENTS.md:7` already scopes `pnpm test <files>` to `*.test.ts` files in an app's or a package's `src/` and `test/`).
- **Must preserve:** Rule 5's requirement to keep tooling and eval suites out of `pnpm test` and `maxWorkers: 2` in `vitest.config.ts`, the CI `tooling` job reference, and unchanged `package.json` scripts.
- **Do not touch:** `package.json`, `vitest.config.ts`, and `vitest.tooling.config.ts` (brief invariant §3: no check, CI job, or merge rule changes).
- **Proof:** `pnpm exec vitest run --config vitest.tooling.config.ts scripts/ci-plan.test.mjs` runs 1 file (23/23 tests) and `pnpm lint && pnpm check:private --range origin/main..HEAD` passes.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Docs-only PRs skip the Vitest shards (`test` and `flag-values`) and `images` in CI (`scripts/ci-plan.mjs`)** — Checked `.github/workflows/ci.yml:24-28,53,144,225-237` and `scripts/ci-plan.mjs:23-69`: `docs_only=true` triggers only when every changed or moved file is under `docs/` or root `*.md` (which no app, package, image, or `pnpm test` file reads) and `base.ref === 'main'`, while `tooling` (`pnpm lint`, `pnpm typecheck`, `pnpm test:tooling`, `pnpm test:evals`) still runs on every PR. No code change can merge without the full suite running in CI, and `docs/merge-rules.md` already documents `scripts/ci-plan.mjs`.
- **Pre-existing wording gap in `docs/merge-rules.md:18-20` (mentions docs-only pushes on top of a green commit, omits docs-only PRs)** — Pre-existing from `2c9850a1` (`Leave the suite and the images out of CI when only docs changed`), untouched by this branch, and out of scope for brief §3 ("No check, CI job or merge rule changes").
- **`pnpm check:private` with the local private-terms list does not run in CI** — Explicitly documented in `.claude/rules/public-repository.md:21` (also unconditionally loaded in every session), which instructs running it with the list before every push and before every merge.
- **Other files in the repository telling an agent to run the whole suite before a commit** — Audited all tracked docs, rules, hooks, scripts, and eval prompts (`AGENTS.md`, `.claude/rules/*`, `README.md`, `CONTEXT.md`, `docs/*`, `evals/*`). `AGENTS.md:7-9` already directs `pnpm test <files>` and leaves `STILLSTATS_SUITE_FLAGS` to CI; `docs/adr/0012` and `docs/adr/0018` describe historical architectural decisions on release notes rather than pre-commit agent instructions; `evals/history/tasks/add-a-product-event/prompt.md` explains why Docker is absent in the eval sandbox.
- **`scripts/ci-plan.test.mjs:35` references `.claude/rules/testing.md`** — Confirmed it only asserts `.claude/rules/testing.md` is not treated as docs-only (`changesOnlyDocs` returns `false`), so editing `.claude/rules/testing.md` triggers full CI as expected; `ci-plan.test.mjs` passes 23/23.
- **Privacy policy (`apps/site/privacy.html`)** — Branch edits only `.claude/rules/testing.md` and adds `brief.md`, with no storage, YouTube read, retention, or third-party data change; no privacy policy line is needed.

## Minor / nits

None beyond the two LOW findings above.

## Test quality

Branch adds no tests (Phase 4.5 tautology audit skipped). Every claim in `.claude/rules/testing.md` and `docs/reviews/stillstats-test-only-what-changed/brief.md` was verified against `.github/workflows/ci.yml`, `scripts/ci-plan.mjs`, live GitHub ruleset `28252022`, `vitest.config.ts`, `vitest.tooling.config.ts`, `package.json`, and targeted Vitest probes.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm check:private --range origin/main..HEAD`, and `scripts/ci-plan.test.mjs` (23/23) all pass on HEAD `48764c48`. Because `.claude/rules/testing.md` is not in `docs/` or root `*.md`, CI will run the full PR pipeline (`test`, `flag-values`, `tooling`, `check`, and `images`).
- **Commit hygiene:** Working tree had zero uncommitted changes at review start; commit this review doc if keeping the audit trail on the branch (`stillstats-test-only-what-changed pre-PR review 1`).
- **Likely reviewer asks:** Whether to fold the two optional LOW clarifications (noting `pnpm test:browser` is local-only and naming the single-file `vitest.tooling.config.ts` command) into `.claude/rules/testing.md`.

## Verdict

**Ready to open a PR as-is.** Zero CRITICAL, HIGH, or MEDIUM findings. The two LOW findings are optional clarity improvements to `.claude/rules/testing.md` and do not block opening or merging the PR.
