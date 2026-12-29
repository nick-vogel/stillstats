# Pre-PR review: stillstats#760 Turn release_more_page_pills and release_subscription_ending on in staging

**Branch:** `stillstats-760-staging-flags` vs `origin/main` (merge-base `cecb5bcb841fcad832a55f670a6a872d642339e9`, "Merge pull request #904 from nick-vogel/stillstats-760-signed-in-pages")
**Reviewed at:** HEAD `17b225d74831de9e533d4372360856ac9bd7de42` ("stillstats#671 Turn release_subscription_ending on in staging") + 0 files with uncommitted changes, 1 file total (`apps/api/flags/staging.json`), +2 / -2
**Reviewed against:** `nick-vogel/stillstats#760` (and closed sub-issues `#761`, `#762`), `nick-vogel/stillstats#671` (and closed sub-issue `#57`), PR `#911`, `AGENTS.md`, `.claude/rules/`, `CONTEXT.md`, `docs/deploy.md`, `docs/merge-rules.md`, `docs/reviews/stillstats-760/pre-pr-review-1.md`, `docs/reviews/stillstats-760/pre-pr-review-2.md`, `docs/reviews/stillstats-57/pre-pr-review-1.md`
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                                                   | Method                                                                                                                                                                                                                                                              | Result                                                                                                                                                                        |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Feature flag registry and values files                                                  | `pnpm flags check`, `pnpm flags list staging`, `pnpm flags list production`                                                                                                                                                                                         | Passed: both files hold all 2 registry flags; `staging` has both `true`, `production` keeps both `false`                                                                      |
| Runtime loading and byte-identity probe                                                 | Node script running `flagsOfEnvironment('staging')`, `flagsOfEnvironment('production')`, `clientSettingsOf(...)`, and comparing `apps/api/flags/staging.json` against two `setFlagValue` calls from `$BASE` (`cecb5bcb`)                                            | Passed: `staging` loads `{release_more_page_pills:true,release_subscription_ending:true}`, `production` loads both `false`, file is byte-identical to `pnpm flags set` output |
| Flag and API-types unit suites                                                          | `pnpm vitest run apps/api/src/flags.test.ts apps/api/src/flag-values.test.ts apps/api/src/flags-command.test.ts packages/api-types/test/suite-flags.test.ts`                                                                                                        | Passed: 4 files, 47 tests                                                                                                                                                     |
| Web suite with staging flags active                                                     | `STILLSTATS_SUITE_FLAGS='{"release_more_page_pills":true,"release_subscription_ending":true}' pnpm vitest run apps/web`                                                                                                                                             | Passed: 148 files, 4,222 tests (closes the gap where CI's `flag-values` job only re-runs suites when `production.json` flips a flag on)                                       |
| Extension flag and feed suites                                                          | `pnpm vitest run apps/extension/src/product-api.test.ts apps/extension/src/kept-flag.test.ts apps/extension/src/surfaces/feed.test.ts`                                                                                                                              | Passed: 3 files, 238 tests                                                                                                                                                    |
| Typecheck across workspace                                                              | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                              | Passed across all 19 workspace packages (0 errors)                                                                                                                            |
| Lint and changed-file Biome check                                                       | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and `pnpm exec biome check apps/api/flags/staging.json`                                                                                                                                                  | Passed: exited 0; 0 diagnostics on `apps/api/flags/staging.json` (`test-limits.mjs` passed)                                                                                   |
| Public repository and private terms check                                               | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                             | Passed: 0 findings; both commits use GitHub noreply author addresses                                                                                                          |
| Postgres/Docker integration suites, headless Chrome walk, and live staging verification | Not run: Postgres/Docker integration suites (`apps/api`, `packages/database`, `apps/worker`), `pnpm test:browser`, and Docker image smoke run require local infrastructure; live Chrome/Firefox and staging UI verification happen on staging after this PR deploys | Not run                                                                                                                                                                       |

**Overall:** The branch cleanly enables `release_more_page_pills` (`42f144a5`, `stillstats#760`) and `release_subscription_ending` (`17b225d7`, `stillstats#671`) in `apps/api/flags/staging.json` alone while keeping `apps/api/flags/production.json` off for both. Both underlying features are already merged on `origin/main` (`cecb5bcb` and `601ecfc9`), each flip is its own single-line commit matching `docs/deploy.md`, and running all 4,222 web tests with `STILLSTATS_SUITE_FLAGS` set to `staging.json` plus the flag and extension suites produced zero failures. Zero defects were found; the branch is ready to merge as-is once CI passes.

## Confirmed Issues

None.

## Needs Further Investigation

None blocking this staging flip. After merge and staging deploy, complete the live staging checks that this PR enables before opening any production flip PR:

- Inspect `/feed/subscriptions` (including List view `/feed/subscriptions?flow=2` if still served), `/feed/history`, and the home feed Shorts shelf in signed-in Chrome and Firefox against staging (noting `apps/extension` caches `release_more_page_pills` for up to 1 hour in IndexedDB, `docs/deploy.md:62`; carried from `docs/reviews/stillstats-760/pre-pr-review-1.md`).
- Inspect the cancelled-subscription ending line in Settings on staging for word-for-word approval and confirm staging's Stripe webhook delivers `subscription_schedule.released` (carried from `docs/reviews/stillstats-57/pre-pr-review-1.md`).

## Reviewed and Dismissed

- **Production isolation (`apps/api/flags/production.json`)** — verified untouched vs `$BASE` (`cecb5bcb`) and both flags read `false` through `flagsOfEnvironment('production')` and `pnpm flags list production`, honoring `stillstats#760` ("off in production until I turn it on") and `stillstats#57`/`#671`.
- **Two epics' staging flips on one branch (`stillstats#760` and `stillstats#671`)** — each flag flip is its own single-line commit (`42f144a5` and `17b225d7`), conforming to `docs/deploy.md` ("A flag flip is a commit (stillstats#138)") so either can be independently reverted with `git revert <sha>`, and both features are already on `origin/main` (`cecb5bcb` and `601ecfc9`).
- **Docker packaging and staging API startup (`apps/api/Dockerfile`, `.dockerignore`, `apps/api/src/server-config.ts`)** — `apps/api/flags/staging.json` is not excluded by `.dockerignore`, ships in the API image via `COPY . .` beside `production.json`, matches `setFlagValue` byte-for-byte, and loads cleanly through `flagsOfEnvironment('staging')` and `clientSettingsOf(...)`.
- **CI `flag-values` job skips re-running suites for staging-only flips (`.github/workflows/ci.yml:142-158`)** — because `flag-values` checks `apps/api/flags/production.json`, CI runs the default-off shards only on this PR. Verified locally by running all 148 `apps/web` test files (4,222 tests) with `STILLSTATS_SUITE_FLAGS` set to `staging.json` and 3 extension suites (238 tests), all passing.
- **Staging extension reading `GET /api/client-settings` behind Cloudflare Access (`apps/extension/src/product-api.ts:318`)** — `readFlag` passes `headers` (carrying the staging build's `CF-Access-Client-Id` and `CF-Access-Client-Secret`) with `credentials: 'omit'`, so the staging extension reads the flipped flag without sending a session cookie.
- **Public-repository and private-terms rules (`.claude/rules/public-repository.md`)** — `pnpm check:private` and `pnpm check:private --range origin/main..HEAD` returned 0 findings, commit authors use GitHub noreply addresses, and `staging.json` contains only public flag names and booleans.

## Minor / nits

None.

## Test quality

Branch adds no tests (config-only flip of `apps/api/flags/staging.json`), so Phase 4.5 tautology audit was skipped.

## Before opening the PR

- **CI readiness:** `pnpm flags check`, `pnpm typecheck`, `pnpm lint`, `pnpm check:private` (tree and range), flag unit suites (47 tests), extension flag/feed suites (238 tests), and `apps/web` under staging flag values (4,222 tests) are green locally. Confirm GitHub CI (`Lint, type check and test` and `Build, smoke-run and push the images`) is green on PR `#911`.
- **Commit hygiene:** Working tree had 0 uncommitted changes before this review doc; only `docs/reviews/stillstats-760/pre-pr-review-3.md` was added.
- **Likely reviewer asks:** None beyond confirming `production.json` remains `false` for both flags (verified) and keeping in mind the extension's 1-hour IndexedDB cache on `release_more_page_pills` after staging deploys.

## Verdict

**Ready to open a PR as-is (PR `#911` ready to merge once CI is green).** Zero CRITICAL, zero HIGH, zero MEDIUM, and zero LOW findings.
