# Pre-PR review: stillstats#676 The release_year_report flag (adversarial)

**Branch:** `stillstats-676-year-report-flag` vs `origin/main` (merge-base `c6f476a508b0535276870e719bdef5b0bcffeebe`, "Merge pull request #674 from nick-vogel/stillstats-310-charts-places")
**Reviewed at:** HEAD `e9bf24e16fbdf3f78ad1f762c5f3870db63d4d69` (stillstats#676 pre-PR review 1) + 0 files with uncommitted changes, 7 files total, +75 / −4
**Reviewed against:** stillstats#676 and its acceptance criteria, the parent epic stillstats#675, PR #683's body, `AGENTS.md`, `.claude/rules/`, `docs/deploy.md` (Feature flags)
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6 (effort not recorded), adversarial pass

The attacked surface is `apps/api/flags/production.json`, `apps/api/flags/staging.json`, `apps/api/src/client-settings.test.ts`, `apps/web/src/client-settings.test.ts`, `packages/api-types/src/flags.ts` and `packages/api-types/test/suite-flags.test.ts` (+10 / −4). The seventh file, `docs/reviews/stillstats-676/pre-pr-review-1.md` (+65), is a prior review doc and was not read.

Every local run used Node 26.3.0, while `.node-version` pins 24. CI ran on the pinned version.

## What was verified and how

| Check                                                    | Method                                                                                                                                                    | Result                                                                                                                                                                                                                                           |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Wrong value in an environment                         | Node script: `clientSettingsOf` over `flagsOfEnvironment` with each committed file, passed through JSON, then read by the web app's `flagOf`              | Held: `true` on staging, `false` on production. Both phone flags stay `true` in both                                                                                                                                                             |
| 2. Files not written by the command, or a repeated write | Node script: `runFlagsCommand(['set', ...])` on temp copies of the base's files, bytes compared with HEAD, production's write repeated                    | Held: both files byte-identical, and the repeat changed nothing                                                                                                                                                                                  |
| 3. Registry and values file out of step                  | Node script: the new registry over the base's production file, and the base's registry over the new production file                                       | Held: both refuse to load, and each error names `release_year_report`                                                                                                                                                                            |
| 4. Malformed value for the new flag                      | Node script: `"true"`, `null`, `0`, `1`, `[]` and `{}` in each environment's file                                                                         | Held: all 12 refused by name                                                                                                                                                                                                                     |
| 5. Malformed or older client settings                    | Node script: `flagOf` over null settings, absent or null `flags`, a missing key, `"true"`, `1`, `null` and `true`                                         | Held: only literal `true` reads on                                                                                                                                                                                                               |
| 6. A misspelt name                                       | `flags set production release_year_reports true` on a temp copy, and a temp TypeScript file with an expected error on the same name                       | Held: the command refuses it, and the type check accepts only the real name                                                                                                                                                                      |
| 7. A duplicate or badly shaped entry                     | Node script over the real registry: names unique, each `<kind>_<feature>` in snake_case, and the flag with no value given                                 | Held: unique, well formed, reads off                                                                                                                                                                                                             |
| 8. A screen or bundle change                             | Two Vite builds of the web app to a temp folder, one with the merge-base's `flags.ts` swapped in, compared with `diff -r`                                 | Held: identical output, and neither holds the flag's name                                                                                                                                                                                        |
| 9. A test that depends on the flag being off             | `pnpm test apps/api apps/web apps/site` with `STILLSTATS_SUITE_FLAGS` set to staging's file, where all three flags are on                                 | Held: 5844 of 5844 tests pass in 193 files                                                                                                                                                                                                       |
| 10. Tests that pass without the change                   | The web client settings and suite flags tests at HEAD, with the merge-base's `flags.ts` swapped in                                                        | Held: exactly the 2 tests that name the new flag go red on their assertions, 20 pass                                                                                                                                                             |
| 11. Replay evals that patch the flag files               | `git apply --check` of every `evals/tasks/*/start.patch` on exports of the merge-base and of HEAD                                                         | Held: the same result on both. Three replay patches already fail on the merge-base, and the probe's applies on both                                                                                                                              |
| Setup: values check                                      | `pnpm --silent flags check`, and `flags list` for both environments                                                                                       | Exit 0, "each of the registry's 3 flags"                                                                                                                                                                                                         |
| Setup: flag suites at the registry defaults              | `pnpm test packages/api-types apps/api/src/flag apps/api/src/client-settings.test.ts apps/web/src/client-settings.test.ts apps/api/src/web-entry.test.ts` | 256 of 256 pass in 14 files                                                                                                                                                                                                                      |
| Setup: types, lint, private terms                        | `pnpm typecheck` in `packages/api-types`, `apps/api` and `apps/web`, Biome on the changed files, `check-private-terms.mjs --range origin/main..HEAD`      | All clean                                                                                                                                                                                                                                        |
| Setup: CI                                                | PR #683's checks                                                                                                                                          | Every check that ran succeeded, "Production flag values" among them, on `ee5159a6` (stillstats#676 Add the release_year_report flag, on in staging and off in production). HEAD adds only the first review doc and was not pushed at review time |

**Overall:** The registry, both values files, the API's answer and the web reader all carry `release_year_report` with the values the ticket names. Nothing reads it, and the built web app is identical with and without the entry. No attack produced a wrong result.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: attack 1, each environment answers the ticket's exact value. The committed API test asserts only that it is a boolean, as it does for the other flags, since a flip changes the value.
- held: attack 2, `pnpm flags set` reproduces both committed files byte for byte, and a repeated write changes nothing.
- held: attack 3, a registry and a values file from different sides of this commit refuse to load rather than misread the flag.
- held: attack 4, each malformed value stops the load in both environments.
- held: attack 5, an older API's answer or a malformed one reads the flag off.
- held: attack 6, a misspelt name is refused by the command and by the type check.
- held: attack 7, the registry holds one well-formed entry for the flag, off by default.
- held: attack 8, the web app's build is identical with the merge-base's registry (criterion 4).
- held: attack 9, the API, web and site suites pass with the flag on.
- held: attack 10, the two new cases that need no database fail without the registry entry.
- held: attack 11, this branch changes no replay eval's result. The three patches that do not apply already failed on the merge-base.
- cleared: `apps/api/src/server-config.ts:35`, the API reads the values once at start and nothing writes them while it runs, so a double submit, a retry or an out-of-order event cannot reach them.
- cleared: `apps/api/src/flags-command.ts:63`, two `flags set` runs at once could overwrite each other, but this branch does not change the command, a person runs it by hand, and attack 2 shows the committed result is right.
- cleared: `apps/api/Dockerfile:39`, the registry and both values files ship in one image, so a deploy or a rollback never pairs one side with the other's older copy.
- cleared: `apps/site/test/screenshot/stub-api.ts:114`, the browser walk's stub starts from `flags: {}` and turns flags on by name, so the new entry does not reach it.
- cleared: `docs/deploy.md:60`, the rule that a new flag gets `false` in both files. The ticket orders the staging exception, and PR #683's body records it (criterion 5).
- cleared: a second writer on `main`. `main` on GitHub is still the merge-base, and no other open pull request changes a flag file.
- cleared: UI copy and CSS truncation. The branch changes no string and no style.
- not run: the API's two new test rows against the merge-base's registry. The swap in attack 10 ran without the test database, which those rows need. Attack 1 checked their exact values another way.
- not run: the browser walk. It builds and drives the whole app, and attack 8 shows the web app's build does not change.
- not run: the image build and smoke run locally. CI's "Build, smoke-run and push the images" succeeded on PR #683, and it starts the image as production only.

## Verdict

No proven break. Nothing here blocks the merge.
