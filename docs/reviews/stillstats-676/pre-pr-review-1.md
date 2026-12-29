# Pre-PR review: stillstats#676 Add the release_year_report flag

**Branch:** `stillstats-676-year-report-flag` vs `origin/main` (merge-base `c6f476a508b0535276870e719bdef5b0bcffeebe`, Merge pull request #674 from nick-vogel/stillstats-310-charts-places)
**Reviewed at:** HEAD `ee5159a637a69bd95fb29758e3b1ed4958fb5b73` (stillstats#676 Add the release_year_report flag, on in staging and off in production) + 0 files with uncommitted changes, 0 untracked files, 6 files total, +10 / −4
**Reviewed against:** [stillstats#676](https://github.com/nick-vogel/stillstats/issues/676), parent epic [stillstats#675](https://github.com/nick-vogel/stillstats/issues/675), PR [#683](https://github.com/nick-vogel/stillstats/pull/683) (already open at this HEAD), `AGENTS.md`, `.claude/rules/`, `docs/deploy.md` (Feature flags), the global review rules, and the precedents `e6965da0` (stillstats#633 Add the release_average_viewed flag, on in staging and off in production) and `935a7ad4` (stillstats#569 Add the release_phone_controls and release_phone_retention flags, on in staging and off in production)
**Date:** 2026-12-24
**Reviewer:** 1 code-review agent + verify pass (Claude Opus 5.6)

## What was verified and how

| Check                                         | Method                                                                                                                                                              | Result                                                                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Registry entry (criterion 1)                  | Read `packages/api-types/src/flags.ts:35-37`; looked up stillstats#675, #633 and #632 with `gh issue view`                                                          | Holds: kind `release`, default `false`, epic `stillstats#675`, the open Year report epic. The comment's references resolve.             |
| Values files (criterion 2)                    | `pnpm --silent flags check`, and `flags list` for both environments                                                                                                 | Holds: both files carry all 3 flags. Staging `true`, production `false`. Same commit as the registry entry.                             |
| Files are as `pnpm flags set` writes them     | Ran `setFlagValue`, the function behind the command, on the merge-base files in a scratch folder and compared with HEAD                                             | Identical text for both files.                                                                                                          |
| Client settings and web reader (criterion 3)  | `pnpm typecheck`; the web client settings test; a scratch test of `flagsOfEnvironment` for both environments                                                        | Holds: `flagOf` accepts the name, and the reader returns `true` for staging and `false` for production.                                 |
| No screen change (criterion 4)                | `git grep` for the flag name and for `flagOf(` outside tests                                                                                                        | Holds: no non-test code reads the new flag. The only `flagOf` calls are for the two phone flags, `apps/web/src/App.tsx:732` and `:734`. |
| Staging exception recorded (criterion 5)      | Read the body of PR #683                                                                                                                                            | Holds: it names the exception and the `docs/deploy.md` rule it overrides.                                                               |
| Flag suites that need no database             | Vitest with a scratch config that leaves out the Postgres `globalSetup`: web client settings, suite flags, and the API's flags, flag values and flags command tests | 62 of 62 pass on the registry defaults. The first two files also pass, 22 of 22, with production's values in `STILLSTATS_SUITE_FLAGS`.  |
| New tests against the base                    | The same scratch config with the merge-base `flags.ts` loaded in place of HEAD's; the API assertion through `flagsOfEnvironment`                                    | Red on every new assertion. See Test quality.                                                                                           |
| An older values file under the new registry   | `flagsOfEnvironment` over the merge-base files                                                                                                                      | Refused in both environments, naming `release_year_report`, as designed.                                                                |
| Lint                                          | `pnpm lint`; Biome on the 6 files                                                                                                                                   | Exit 0. No diagnostics in the 6 files; the repository-wide warnings are elsewhere.                                                      |
| Public repository                             | `pnpm check:private`, with `--range origin/main..HEAD`, and with `--stdin` on the PR title and body                                                                 | All exit 0. Author is a noreply address.                                                                                                |
| `apps/api/src/client-settings.test.ts` itself | Not run locally: it needs Postgres, and a review starts no infrastructure                                                                                           | Covered by CI: the 4 shards, which run the whole suite with Postgres, passed at this HEAD.                                              |
| CI's "Production flag values" job             | Read the PR's checks                                                                                                                                                | Still pending when last read. Not verified.                                                                                             |
| Full `pnpm test` and `pnpm test:browser`      | Not run locally: Postgres, and no screen or style file changed                                                                                                      | The full suite is covered by the CI shards. The browser walk was not run.                                                               |

Local commands ran on Node 26.3.0, outside the repository's `>=24.22.1 <25` range. CI runs on the pinned version.

**Overall:** All five acceptance criteria of stillstats#676 hold, and the change follows the stillstats#569 and stillstats#633 precedents. No defect was found. One CI job was still pending.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/api/src/client-settings.test.ts:152` checks only that the value is a boolean, so it would pass with the two environments' values swapped. Deliberate: a flip changes the values file, so pinned values would make every flip edit a test. The committed values were checked directly here.
- The flag names are written out in `apps/api/src/client-settings.test.ts:137` and `apps/web/src/client-settings.test.ts:74` instead of read from the registry. Deliberate: a list derived from the registry would pass with the flag missing.
- The comment at `packages/api-types/src/flags.ts:35-36` resembles the one above it. It stays: `docs/deploy.md:60` says a new flag starts `false` in both files, so without the comment a reader could turn staging back off.
- Other places that list flags: none was missed. The API, the test harness, the fake API and CI all read the registry or the values files whole, and the `evals/` patches are historical replays.

## Minor / nits

- `docs/deploy.md:60` (pre-existing, untouched) says a new flag gets `false` in both files, while stillstats#569, stillstats#633 and now stillstats#676 each started staging on as a recorded exception. If that is now the normal practice, the document could say so in a separate change. No action for this branch.

## Test quality

- **Tests changed:** 3 files. One key in the suite-flags defaults assertion, 2 parameterized API cases (staging and production), and 1 parameterized web case.
- **Green against the base:** 0. With the merge-base registry, `suite-flags.test.ts` fails on the missing `release_year_report` key and the web case fails with `expected 'undefined' to be 'boolean'`. The API file was not run at the base; its assertion, run through `flagsOfEnvironment`, fails for both environments with the same `'undefined'` message.
- **Tautology shapes and removal tests found:** 0.

## Before opening the PR

- **CI readiness:** lint, type check, the flag check and the 4 test shards pass. "Production flag values" must finish green before the merge.
- **Commit hygiene:** one commit, clean tree at the start. This review doc is the only new file.
- **Likely reviewer asks:** none open. PR #683 already records the staging exception.

## Verdict

**Ready as-is.** 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. PR #683 is already open, and nothing in this review blocks it. The merge still waits on the pending "Production flag values" check.
