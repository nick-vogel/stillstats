# Pre-PR review: stillstats#253 Add the release_summary_rhythm flag, off (adversarial)

**Branch:** `stillstats-253-release-summary-rhythm-flag` vs `origin/main` (merge-base `37b15ae2`, Merge pull request #252)
**Reviewed at:** HEAD `5e207c9d` (stillstats#253 Add the release_summary_rhythm flag, off), 0 files with uncommitted changes, 9 files total, +48 / −17
**Reviewed against:** stillstats#253 and its four acceptance criteria, `.claude/rules/public-repository.md`, the flag contract in `apps/api/src/flags.ts`
**Date:** 2026-12-05
**Reviewer:** Claude Sonnet 5.5 (medium), adversarial pass

## What was verified and how

| Check                                                                     | Method                                                                                                                                          | Result                                                                                                                                              |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Attack 1: production flip run, web and api-types suites                   | `STILLSTATS_SUITE_FLAGS='{"release_summary_rhythm":true}' pnpm exec vitest run apps/web packages/api-types` (the CI `flag-values` job's run)    | held: 89 files, 3211 tests passed                                                                                                                   |
| Attack 2: production flip run, API flag suites                            | same env, `pnpm exec vitest run apps/api/src/client-settings.test.ts flags.test.ts flag-values.test.ts web-entry.test.ts flags-command.test.ts` | held: 5 files, 61 tests passed                                                                                                                      |
| Attack 3: default run, new tests with the env unset                       | `pnpm exec vitest run apps/api/src/client-settings.test.ts apps/api/src/web-entry.test.ts packages/api-types`                                   | held: green                                                                                                                                         |
| Attack 4: values files against the registry                               | `pnpm --silent flags check`                                                                                                                     | held: "Both values files hold each of the registry's 1 flags", exit 0                                                                               |
| Attack 5: flip diff size and file format                                  | script in a `mktemp -d` folder calling `setFlagValue` on each committed file with `false` and `true`                                            | held: `false` reproduces both files byte for byte, `true` changes one line                                                                          |
| Attack 6: callers that build a client settings answer with `flags: {}`    | read `packages/api-types/src/client-settings.ts:24`                                                                                             | cleared: `flags` is `Readonly<Record<string, boolean>>`, so an empty object still type-checks                                                       |
| Attack 7: web reader accepts the name and nothing else                    | read `apps/web/src/client-settings.test.ts` and the `FlagName` type derived from `flags`                                                        | cleared: `FlagName` is `(typeof flags)[number]['name']`, so `release_summary_rhythm` is accepted and the misspelt-name type-error test still stands |
| Attack 8: an environment's file missing the flag, or holding a stray name | `parseFlagValues` at `apps/api/src/flag-values.ts:34`                                                                                           | cleared: both throw at API start, and both files hold the flag                                                                                      |

**Overall:** The branch holds under every attack I ran. The one environment that differs from the shards, a production flip, passes the web, api-types and API flag suites, and the values files round-trip through the flag command unchanged. No executed run shows a wrong result.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: production flip, web and api-types suites, 3211 tests green (Attack 1).
- held: production flip, API flag suites, 61 tests green (Attack 2).
- held: default env, new client-settings, web-entry and suite-flags tests green (Attack 3).
- held: `pnpm --silent flags check` passes on both files (Attack 4).
- held: `setFlagValue` round-trips both committed files and a flip is one line (Attack 5).
- cleared: `packages/api-types/src/client-settings.ts:24`, `flags: {}` literals in `apps/web/src/*.test.ts`, `apps/site/src/*.test.ts` and `scripts/benchmark-first-data.ts:327` still type-check against a record of strings (Attack 6).
- cleared: `packages/api-types/src/flags.ts:34`, the web reader's `FlagName` follows the registry (Attack 7).
- cleared: `apps/api/src/flag-values.ts:34-55`, a missing or unknown name fails at start, and the committed files hold the flag (Attack 8).
- cleared: `apps/api/src/client-settings.test.ts:144` asserts `typeof ... === 'boolean'`, so it would stay green if a file held `true`. Nothing in the ticket's criteria pins "off" beyond the committed files, and a flip pull request changes the file on purpose. It is a test strength note, not a wrong result, so it is no break.
- not run: concurrent API start during a values-file edit. The file is read once at start (`apps/api/src/flags.ts` header) and ships in the image, so there is no write path to race.

## Verdict

No proven break. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW.
