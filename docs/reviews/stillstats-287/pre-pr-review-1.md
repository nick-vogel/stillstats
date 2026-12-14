# Pre-PR review: stillstats#287 Add the release_chart_toggles flag, off (adversarial)

**Branch:** `stillstats-287-release-chart-toggles-flag` vs `origin/main` (merge-base `2ed7ea7a` Merge pull request #286 from nick-vogel/stillstats-257-cards-type-height)
**Reviewed at:** HEAD `db40b565106a4f5b7e9ce3a375bce18eeb25f52f` (stillstats#287 Add the release_chart_toggles flag, off), clean worktree, 6 files total, +24 / −6 (`apps/api/flags/production.json`, `apps/api/flags/staging.json`, `apps/api/src/client-settings.test.ts`, `apps/web/src/client-settings.test.ts`, `packages/api-types/src/flags.ts`, `packages/api-types/test/suite-flags.test.ts`)
**Reviewed against:** stillstats#287 and its acceptance criteria, `AGENTS.md`, `.claude/rules/`, `docs/deploy.md` (Feature flags)
**Date:** 2026-12-07
**Reviewer:** Claude Fable 5.2 (high), adversarial pass

## What was verified and how

| Check                                                                                  | Method                                                                                                                                                                                                                | Result                                                                                                |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Two writers: `origin/main` moved under the branch                                      | `sh docs/reviews/stillstats-287/repro/merge-with-main.sh` merges `origin/main` (`eebdc4bb` Merge pull request #299 from nick-vogel/stillstats-276-flags-and-preferences) into the branch head in a throwaway clone    | Broke: conflicts in 4 of the 6 files, exit 1 (Issue 1)                                                |
| The resolution that takes main's side of both tests                                    | In a temp clone of the merged tree: main's side of the two conflicted tests, values files through `pnpm flags set`, then the five flag suites                                                                         | Issue 1's evidence: the registry test goes red, the API test stays green with no row for the new flag |
| The four-flag resolution Issue 1 recommends                                            | Same clone, the resolution of Issue 1's Recommended fix: `pnpm --silent flags check`, `biome check` on the resolved files, `pnpm typecheck`, the five flag suites at the defaults and with `release_chart_toggles` on | Issue 1's fix audit: check exit 0, type check exit 0, 60 of 60 tests pass in both runs                |
| Both values files against the registry (criterion 2)                                   | `pnpm --silent flags check`, `pnpm --silent flags list production`, `pnpm --silent flags list staging` on the branch head                                                                                             | Held                                                                                                  |
| The answer carries the flag, off, in both environments (criterion 3)                   | Node script: `clientSettingsOf` over `flagsOfEnvironment('production')` and `('staging')` from the committed files                                                                                                    | Held: `{"release_chart_toggles":false,"release_summary_rhythm":false}` for both                       |
| The committed files are what the flags command writes                                  | Node script: `runFlagsCommand(['set', <environment>, 'release_chart_toggles', 'false'])` on a temp copy of `apps/api/flags/`, bytes compared; then `set production ... true`                                          | Held: byte-identical for both files; the flip changes one line                                        |
| A values file from before the flag, and a missing file                                 | Node script: `flagsOfEnvironment` with the new registry over the base's `production.json`, and over a folder with no `staging.json`                                                                                   | Held: both refuse, the first with `release_chart_toggles has no value: write true or false`           |
| Malformed suite flags for the new name                                                 | Node script: `suiteFlags` with a near-miss name, an upper-case name, `"true"` as text, `null`, and the base's production file                                                                                         | Held: every malformed input refused by name; the base file answers the new flag off                   |
| The flag suites with the flag on, as a flip pull request's `flag-values` job runs them | `STILLSTATS_SUITE_FLAGS='{"release_chart_toggles":true,"release_summary_rhythm":false}' pnpm exec vitest run` on the five flag suites, on the branch head                                                             | Held: 53 of 53 pass                                                                                   |
| Setup: the five flag suites on the branch head                                         | `pnpm exec vitest run apps/web/src/client-settings.test.ts packages/api-types/test/suite-flags.test.ts apps/api/src/client-settings.test.ts apps/api/src/web-entry.test.ts apps/api/src/flags.test.ts`                | 53 of 53 pass                                                                                         |
| Setup: type check, lint, private terms                                                 | `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD` on the branch head                                                                                                                      | Type check exit 0; lint reports 42 warnings and no error; the private check prints no term            |
| The full suite, the browser walk, the image smoke run                                  | Not run here                                                                                                                                                                                                          | Not run: see Reviewed and Dismissed                                                                   |

**Overall:** At its own head the branch does what the ticket says: the registry, both values files, the API's answer and the web reader all carry `release_chart_toggles`, off, and nothing reads it. What does not hold is the merge. Main gained stillstats#276's two flags in the same lines after the branch point, so the pull request conflicts in four files and its green checks ran on a merge with a main that is gone. Merge `origin/main` into the branch with the four-flag resolution below, which passed here, and let CI run again.

## Confirmed Issues

### 1. The branch no longer merges into main: four of its six files conflict with stillstats#276's flags — LOW

- **Location:** `apps/api/flags/production.json:2`, `apps/api/flags/staging.json:2`, `apps/api/src/client-settings.test.ts:133-147`, `packages/api-types/test/suite-flags.test.ts:22-27`
- **Attribution:** Introduced, in the one sense available: the conflict exists only between this branch's diff and main's newer commit, and nothing on the base is at fault. `git merge-base origin/main HEAD` prints `2ed7ea7a`, and `git log --oneline 2ed7ea7a..origin/main -- apps/api/flags packages/api-types/src/flags.ts` lists `7cdcaef4` (stillstats#276 Add the release_card_comparison and release_chart_grouping flags, off), which landed with `eebdc4bb` after the branch point.
- **Real-world trigger:** Merging pull request #300. GitHub reports it `CONFLICTING` and refuses the merge, so no wrong tree can land and no user meets a failure. LOW, capped for no user path. It is still not follow-up material: the merge cannot happen until it is done, and every green check on the pull request describes a tree that will not be the merged one.

**Evidence** — the branch and main both insert at the same line of each values file, and both rewrite the same test lines:

```
<<<<<<< branch
  "release_chart_toggles": false,
=======
  "release_card_comparison": false,
  "release_chart_grouping": false,
>>>>>>> origin/main
  "release_summary_rhythm": false
```

**Failure mode** — `sh docs/reviews/stillstats-287/repro/merge-with-main.sh` prints `does not merge, conflicts in:` with the four files above and exits 1. `packages/api-types/src/flags.ts` and `apps/web/src/client-settings.test.ts` merge cleanly, so the merged registry holds four flags while each conflicted file holds one side's subset until a person resolves it. Executed on the merged tree: with main's side of both tests, `packages/api-types/test/suite-flags.test.ts` goes red (`expected { release_chart_toggles: false, …(3) } to deeply equal { release_summary_rhythm: false, …(2) }`), but `apps/api/src/client-settings.test.ts` stays green, because main's version lists its flag names by hand and simply has no row for `release_chart_toggles`.

**Recommended fix** — Merge `origin/main` into the branch, as `97a47f85` (Merge remote-tracking branch 'origin/main' into stillstats-256-summary-section-gaps) and `e0651af6` (Merge remote-tracking branch 'origin/main' into stillstats-276-flags-and-preferences) did, and resolve the four files to hold all four flags:

1. `apps/api/flags/staging.json` and `apps/api/flags/production.json`: take main's side, then run `pnpm flags set staging release_chart_toggles false` and `pnpm flags set production release_chart_toggles false`. Each file ends as:

```json
{
  "release_card_comparison": false,
  "release_chart_grouping": false,
  "release_chart_toggles": false,
  "release_summary_rhythm": false
}
```

2. `packages/api-types/test/suite-flags.test.ts`: take main's side and add the new flag.

```ts
    expect(suiteFlags(undefined)).toEqual({
      release_summary_rhythm: false,
      release_card_comparison: false,
      release_chart_grouping: false,
      release_chart_toggles: false,
    })
```

3. `apps/api/src/client-settings.test.ts`: take main's side, whose test is one row per environment and flag, and add the new flag to its list. The rest of main's test stays as it is.

```ts
  test.for(
    (['production', 'staging'] as const).flatMap((environment) =>
      (
        [
          'release_summary_rhythm',
          'release_card_comparison',
          'release_chart_grouping',
          'release_chart_toggles',
        ] as const
      ).map((flag) => [environment, flag] as const),
    ),
  )(
```

Dropping the branch's own version of that test (one test per environment, titled `carry release_chart_toggles and release_summary_rhythm`, with two `typeof` assertions) is intended: main's row per flag asserts the same thing for each name.

**Remediation brief**

- **Design intent:** The registry in `packages/api-types/src/flags.ts` is the one list of flags. Each values file holds every flag of the registry and no other name, or the API refuses to start (`apps/api/src/flag-values.ts:51-54`). A flag added to the registry gets `false` in both files in the same commit, through `pnpm flags set` (`docs/deploy.md`, Feature flags). The registry is not ordered; the values files are in name order because the command writes them so.
- **Full surface:** `apps/api/flags/production.json`, `apps/api/flags/staging.json`, `apps/api/src/client-settings.test.ts:133-147` (main's `test.for` at its lines 133-154), `packages/api-types/test/suite-flags.test.ts:22-27`. `packages/api-types/src/flags.ts` merges cleanly to four entries (`release_chart_toggles`, `release_summary_rhythm`, `release_card_comparison`, `release_chart_grouping`) and `apps/web/src/client-settings.test.ts` merges cleanly with the branch's new test intact: neither needs a hand edit.
- **Must preserve:** the `release_chart_toggles` row in the API test. Main's side alone passes without it, so nothing goes red if it is left out, and criterion 3's only proof on the API side goes with it. All three of main's flags in every file. The branch's web test `reads release_chart_toggles by its name alone, as the fake API carries it` and the changed Limits comment above it. The registry entry's `epic: 'stillstats#246'`.
- **Do not touch:** the order of the registry entries, the flag loader and the flags command (every attack on them held, below), and main's stillstats#276 changes outside these four files.
- **Proof:** `sh docs/reviews/stillstats-287/repro/merge-with-main.sh` exits 1 now and must print `merges cleanly` and exit 0 after. Then, on the merged branch: `pnpm --silent flags check` (expect "each of the registry's 4 flags"), `pnpm typecheck`, and `pnpm exec vitest run apps/web/src/client-settings.test.ts packages/api-types/test/suite-flags.test.ts apps/api/src/client-settings.test.ts apps/api/src/web-entry.test.ts apps/api/src/flags.test.ts` (expect 60 tests, with `on production, carry release_chart_toggles from the environment's committed values file` and its staging row among them). This exact resolution passed all three here in a temp clone.
- **The fix's own failure:** main can move again before the merge. The repro reads `origin/main` as fetched, so fetch and run it again right before merging, and merge only on checks that ran after the last update of the branch.

## Reviewed and Dismissed

- held: `pnpm --silent flags check` exits 0 on the branch head and both `flags list` runs print `release_chart_toggles=false`.
- held: `clientSettingsOf` over each environment's committed file answers `release_chart_toggles` as `false`, the value criterion 3 names, where the committed API test asserts only its type.
- held: `flags set ... release_chart_toggles false` rewrites each committed values file byte for byte, and `set production ... true` changes one line.
- held: the new registry over the base's `production.json` refuses to start and names the flag; a missing `staging.json` refuses too.
- held: `suiteFlags` refuses `release_chart_toggle`, `RELEASE_CHART_TOGGLES`, `"true"` and `null` for the new name, and answers it off for a values file from before the flag.
- held: the five flag suites pass with `release_chart_toggles` on in `STILLSTATS_SUITE_FLAGS`, as the epic's flip pull request will run them.
- cleared: `apps/web/src/client-settings.ts:29`, the reader answers off for a flag the settings do not carry, so a web bundle with the name against an older API reads off.
- cleared: `packages/api-types/src/client-settings.ts:24`, the answer's `flags` is a record by string, so the hand-built answers in `apps/site/src/main.test.ts`, `apps/site/src/analytics.test.ts` and `scripts/benchmark-first-data.ts` owe the new name nothing; `pnpm typecheck` exits 0.
- cleared: `apps/site/test/screenshot/stub-api.ts:105`, the screenshot stub answers `flags: {}` and takes names only from `setFlags`, so the registry's growth does not reach the browser walk.
- cleared: `packages/api-types/test/testing.ts:52`, the fake API builds its flags from the registry, so the web test's first assertion (`apps/web/src/client-settings.test.ts:84`) reads `undefined` without the registry entry and can go red.
- cleared: `apps/api/src/server.ts:56`, the values are read once at start from static files and nothing writes them, so a double submit, a retry and an out-of-order event have nothing to reach.
- cleared: no screen changes (criterion 4): `git diff --name-only 2ed7ea7a -- apps/web apps/site apps/extension` lists `apps/web/src/client-settings.test.ts` alone, and `git grep release_chart_toggles` finds the name only in the registry, the two values files and three tests.
- cleared: `docs/deploy.md` (Rollback), an older image carries its own registry and values files together, so a rollback across this commit starts.
- cleared: the other open pull request, #270, changes no flag file (`gh pr list --json files`), so main's stillstats#276 is the only second writer.
- not run: the full suite and the browser walk. Nothing reads the flag, so no test outside the five flag suites can tell this branch from its base, and the pass is priced as one cheap run. CI's four shards and `Production flag values` report SUCCESS on `db40b565`, on the merge with main before stillstats#276.
- not run: the image smoke run, which needs an image build. CI's `Build, smoke-run and push the images` reports SUCCESS on `db40b565`, on the same older merge.

## Verdict

One proven break, LOW: the branch does not merge into main, which gained stillstats#276's two flags in the same lines. No break in the flag itself: every attack on the registry entry, the values files, the answer and the reader held or was cleared. The LOW is rated by its reach, since GitHub refuses the merge and nothing wrong can land, but it is not a follow-up: merge `origin/main` into the branch with the four-flag resolution of Issue 1, keep the `release_chart_toggles` row in the API test, and merge the pull request only on checks that ran after that update.
