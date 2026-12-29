# Pre-PR review: stillstats#628 Save every old single chart card as a chart choice, and stop using it

**Branch:** `stillstats-628-chart-choice-backfill` vs `origin/main` (merge-base `2d70187de5488b456f88f322ca46740fbad1a919`, Merge pull request #843 from nick-vogel/stillstats-837-split-payment-refund)
**Reviewed at:** HEAD `d8bb8a1caa90bcf5252aceeecc5e1e9fe995e901` (Merge remote-tracking branch 'origin/main' into stillstats-628-chart-choice-backfill), 0 uncommitted files, 0 untracked files at start, 15 files total, +4320 / -110 (+159 / -110 without the generated `meta/0067_snapshot.json`). The branch's own change is one commit, `c55b25dc` (stillstats#628 Save every old single chart card as a chart choice, and stop using it).
**Reviewed against:** [stillstats#628](https://github.com/nick-vogel/stillstats/issues/628) (steps 1 and 2; step 3, the column drop, is a later release by the issue's own terms), `docs/deploy.md` "The release step", migration 0051 as the row-level security precedent. Fresh review (`--fresh`), no prior review of this branch, no brief or plan doc found.
**Date:** 2026-12-28
**Reviewer:** Claude (Opus 5.5): 1 code-review agent + 1 test-audit agent + verify pass

## What was verified and how

| Check                        | Method                                                                                                                                       | Result                                                                                                                                                                                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and attribution        | `git diff 2d70187d`, `git log 2d70187d..HEAD`, `git show 2d70187d:<path>`                                                                    | Every finding below is in `c55b25dc`. HEAD and the tree stayed unchanged through the review.                                                                                                                                                                            |
| Typecheck                    | `pnpm typecheck`                                                                                                                             | Passed.                                                                                                                                                                                                                                                                 |
| Lint                         | `pnpm lint`; `biome check` on the changed files; `node lint/test-limits.mjs`                                                                 | No errors. 4 warnings and 1 info in the changed files, none on lines this branch wrote that a rule refuses.                                                                                                                                                             |
| Public repository            | `node scripts/check-private-terms.mjs --range origin/main..HEAD`, and on the tree, with the maintainer's list                                | Passed.                                                                                                                                                                                                                                                                 |
| Full suite                   | `pnpm exec vitest run --shard=1/2` and `--shard=2/2` at `d8bb8a1c` (Postgres from the repo's testcontainers `globalSetup`)                   | 364 files, 8,339 passed, 2 expected fail, exit 0 on both halves.                                                                                                                                                                                                        |
| Browser walk                 | `pnpm test:browser`                                                                                                                          | Not run: the branch's only change there drops `chartCard` from one destructure in `withNoChartChoice`, which reads back through `preferencesBackTo` (DELETE then PUT). Read, not executed.                                                                              |
| Leftover readers and writers | `git grep -n -P "\b(chart_card\|chartCard)\b"` over the whole repo, then over `apps/*/src` and `packages/*/src` without tests                | Product code: only the API's filter and its doc comment (`apps/api/src/preferences.ts:67`, `:77`). Tests: the new migration test and `packages/database/test/preferences.test.ts:97` (the column's check, still in the database). Old review docs only otherwise.       |
| Snapshot and journal         | Diff of `meta/0067_snapshot.json` against `0066` without `id`/`prevId`; journal order; `packages/database/test/migrations.test.ts:42`, `:54` | Only the `chart_card` column and the `preferences_chart_card` check differ. `prevId` chains to 0066, `when` is later. The "no change for drizzle-kit generate" test keeps schema and snapshot in step.                                                                  |
| Migration SQL                | Read against 0051; reversals in a scratch worktree at `d8bb8a1c`                                                                             | Same NO FORCE, fill, FORCE pattern as 0051. Deleting the NO FORCE/FORCE lines turns migration case 1 red (the fill reads no row under forced RLS, as the test header says). Widening the WHERE to `chart_card IS NOT NULL` turns it red (an empty `[]` choice is kept). |
| Test audit (Phase 4.5)       | Branch tests copied onto a scratch worktree at `2d70187d`, run there; code changes reversed one at a time at `d8bb8a1c`                      | 3 new tests red at base on real assertions, all green on the branch. Migration case 2 is a removal test (finding 1). Details under Test quality.                                                                                                                        |
| Deploy and rollback          | Read `docs/deploy.md` "The release step", `readPreferences` (`select()`), `savePreferences` (`.returning()`), `clearPreferences`             | The previous release's images keep working after 0067 (the column and check stay). A rollback to it reads `chartChoice` first, so a filled row reads the same. Both Drizzle reads name only schema columns, so a later DROP COLUMN is safe for these images.            |
| Empty update                 | Read `apps/api/src/preferences.ts:77`, `:129`                                                                                                | A body of only `chartCard` filters to `{}`; `savePreferences` answers `readPreferences` with 200 and changes nothing. The new API test pins it.                                                                                                                         |

**Overall:** The backfill, the API's silent drop of `chartCard`, and the removal of the web fallback all hold, proved by red-at-base tests and by reversing each change. One test the branch adds asserts only that the schema no longer names the column, which the repo's rules refuse, and three comments still describe the chart card. Delete the one test case and fix the comments, then the branch is ready for its PR.

## Approach decisions

- The expand release removes `chart_card` from the Drizzle schema and from 0067's snapshot while the column and check stay in the database, so the later remove release can drop them while this release's images run (`select()` and `.returning()` name every schema column). The drop is then a migration written by hand that repeats this fill first. `packages/database/test/migrations.test.ts:54` keeps the schema and the snapshot in step.
- A data fill under forced row-level security lifts it around the statement, as 0051 did.
- The API leaves a `chartCard` key out of a save instead of refusing the save, so an open tab of an earlier release keeps saving everything else.

## Confirmed Issues

### 1. The migration test's second case asserts only that the schema no longer names the column — MEDIUM

- **Location:** `packages/database/test/chart-choice-migration.test.ts:69-89`
- **Attribution:** introduced in `c55b25dc`. `git show 2d70187d:packages/database/test/chart-choice-migration.test.ts` finds no file.
- **Real-world trigger:** none needed: a removal test is MEDIUM by `tests-can-go-red` and `tautology-audit.md`, whatever its user path.

**Evidence**

```ts
  test("this release's code reads and saves preferences with the old column gone", async () => {
    await database.asAdmin((setup) => setup.query('alter table preferences drop column chart_card'))
    const saved = await database.asApp(async (app) => {
      const web = await openWebDatabase(app, { jobs: noJobs, clock })
      return web.asUser('choice-only', async (scope) => {
        await scope.sql.insert(preferences).values({ userId: 'choice-only', theme: 'light' })
          .onConflictDoUpdate({ target: preferences.userId, set: { theme: 'light' } })
        const [row] = await scope.sql.select().from(preferences)
```

**Failure mode**: It was red at base for one reason: base's Drizzle schema still named `chart_card` (`Failed query: insert into "preferences" (..., "chart_card", ...)`). At `d8bb8a1c` it stayed green under every reversal of the branch's code (filter removed, NO FORCE removed, WHERE widened); only putting `chartCard` back in the Drizzle table turns it red. It runs the test's own insert and select, not `readPreferences` or `savePreferences`, so it checks the table definition and nothing else, and raw SQL naming `chart_card` elsewhere would pass it. Re-adding the column to the schema is already caught by `migrations.test.ts:54` (schema against the last snapshot), and a regenerated snapshot would write an `ADD COLUMN chart_card` that fails the global setup's migrate, since the column is still there. Its secondary assertion (`toMatchObject({ theme: 'light', chartChoice: ['watchTime'] })`) is true at base as well.

**Recommended fix**: Delete the case and the two comment lines above it (lines 68-89, through the closing `}, 60_000)` of that test), and put the removal proof below in the commit message.

**Remediation brief**

- **Design intent:** this release's images must keep working when the remove release drops `chart_card` beside them (`docs/deploy.md`, "The release step"). That holds because the Drizzle schema no longer names the column and every Drizzle read and write lists only schema columns. The proof of that is a command run once, not a test that runs on every build.
- **Full surface:** `packages/database/test/chart-choice-migration.test.ts:68-89` only. The imports `openWebDatabase`, `noJobs` and `clock` stay, since case 1 (`:46`) uses them.
- **Must preserve:** case 1, "a chart card with no choice becomes a choice of one, and every saved choice stays, an empty one included" (`:46`), its seed rows and the file header comment; `packages/database/test/migrations.test.ts:54` ("leaves no change in the schema for drizzle-kit generate to write").
- **Do not touch:** `packages/database/test/preferences.test.ts:97` (Dismissed, below); the migration SQL's statements.
- **Proof:** run from the repo root and paste the command and its output into the commit message:
  `git grep -n -P "\b(chart_card|chartCard)\b" -- ':(glob)apps/*/src/**' ':(glob)packages/*/src/**' ':!*.test.ts'`
  It prints only `apps/api/src/preferences.ts:67` (the doc comment) and `apps/api/src/preferences.ts:77` (the filter, which names the request key, not the column). Then `pnpm exec vitest run packages/database/test/chart-choice-migration.test.ts packages/database/test/migrations.test.ts` stays green.

### 2. Comment hygiene — LOW, aggregated

- `apps/api/src/preferences.test.ts:393-394`: "The old chart card takes only the six charts the previous release and the database's check know; each later chart is a chart choice's alone (stillstats#293, #294, #295, #635)." → delete: the test below it no longer says anything about the chart card.
- `apps/web/src/preferences.test.ts:376-377`: "Two arrays of one chart, as the change and the address hold their own, and a choice of no chart saved after RPM, which left the old chart card at RPM." → "Two arrays of one chart, as the change and the address hold their own, and a saved choice of no chart."
- `packages/database/drizzle/0067_preferences_chart_choice_backfill.sql:5`: "From this release on, no code names chart_card, and its column and check are gone from the Drizzle schema" → "From this release on, no product code reads or writes chart_card, and its column and check are gone from the Drizzle schema" (`packages/database/test/preferences.test.ts:97` still tests the check, which stays in the database until the drop). The migration has not run on staging or production yet, so its comment can still change.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- A chart card that the previous release's API saves after 0067 ran, during the deploy window, stays invisible for this release: accepted by design: it needs a tab from before 2026.12.14 sending `chartCard` alone, which loses every chart save under this release anyway (the issue's stated trade-off), and the 0067 comment records that the drop repeats the fill first. A process note for #628 is under "Before opening the PR".
- A tab from before stillstats#289 now reads answers with no `chartCard` and shows its default chart: same accepted trade-off as dropping the key on save; the issue gates the work on such tabs being unlikely.
- Removing the column from the Drizzle schema in the expand release, where the `view` column stayed in the schema after stillstats#126: deliberate and required: the remove release can only drop a column this release's queries do not name. Recorded under Approach decisions.
- `packages/database/test/preferences.test.ts:97`, the refusal of an unknown `chart_card` value: the check still exists in the database and guards the previous release's writes during the deploy; the row goes with the drop release, when the column does.
- The NO FORCE/FORCE lift in 0067: mirrors 0051, and the reversal proves it is needed.
- The `ACCESS EXCLUSIVE` lock from `ALTER TABLE ... NO FORCE` for the migration's transaction: 0051 did the same on the same small table.
- `jsonb_build_array(chart_card)`: gives a one-string array, which passes `preferences_chart_choice`; the column's check allows only the six charts, all in `chartCards`.
- A `chartCard` key with a value outside the old set is dropped, not refused: intended: the key is never saved.
- Rollback to the previous release: it reads `chartChoice` first, so every filled row reads as before, and nothing was removed from the database, so no `removes: true`.

## Minor / nits

- `apps/api/src/preferences.test.ts:395-407`, "the chart %s is saved in a chart choice": with the refusal half gone, its save half repeats the every-value test (`:345`, a one-chart choice for every chart). Its GET read-back is the only part the sweep does not do. Keep or fold, either is fine.
- `packages/api-types/src/preferences.ts:163`, `export type PreferencesUpdate = Preferences` is now an alias. It still names the PUT body for its many callers, so leaving it is reasonable.

## Test quality

Tests added: 3 new cases (`chart-choice-migration.test.ts:46`, `:72`; `apps/api/src/preferences.test.ts:411`), plus renames and fixture edits in `apps/web/src/preferences.test.ts`, `app-video.test.ts` and `chart-toggles.test.ts`.

- Red at `2d70187d`: all 3 new cases, each on a real assertion or the expected query failure. Green on the branch: all.
- `apps/api/src/preferences.test.ts:411`, a save that still sends the old chart card: live guard. It turns red when the filter at `apps/api/src/preferences.ts:77` is removed (400 in place of 200). Keep.
- `chart-choice-migration.test.ts:46`: live guard. Red without the NO FORCE lift and red with the WHERE widened. Keep.
- `chart-choice-migration.test.ts:72`: removal test (finding 1). Delete.
- The web renames (`preferences.test.ts:56`, `:60`, `:64`, the row at `:390`; `app-video.test.ts:865`, `:1164`) pass at base, as their inputs' behaviour did not change. Each traces to an earlier commit (`7b70a1b9`, stillstats#289; `ad9d4be5`; `970ee0a0`) and still states a rule in force. Keep.
- Deleted tests: each rule they held is gone (the card fallback moved into 0067, which case 1's `card-only` row covers; the refusal became the silent drop, which `:411` covers). No rule still in force lost its test.
- Tautology shapes found: 1 (the removal test). No self-computed expectations, mocked units, call-shaped assertions, snapshots or prose assertions.

## Before opening the PR

- **CI readiness:** typecheck, lint, the private-terms check and both halves of the full suite pass at `d8bb8a1c`.
- **Commit hygiene:** fix finding 1 and the comment hygiene in their own commits; the tree had no other changes.
- **The issue:** do not close #628 with this PR: step 3 (dropping the column and its check, with `removes: true` in that release's note) is still to do. Record on #628 that the drop migration repeats 0067's fill first, since today only the 0067 comment says so.
- **Likely reviewer asks:** whether a tab open on a release before 2026.12.21 is now unlikely enough, the issue's start condition (2026.12.21 was 7 days before this review, and 2026.12.23, .23.1, .26 and .26.1 have shipped since). That call is Nick's.

## Verdict

Not ready as-is, one small fix away. Finding 1 (MEDIUM) must be fixed before the PR opens: delete the removal test and record its proof command. The comment hygiene is LOW and cheap to fold into the same pass. No prior findings to close.

## Remediation — 2026-12-28

| Finding    | Commit                                                                                  | Proof                                                                                                                                                                                                                                                                       | Comments added       | Verify verdict |
| ---------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | -------------- |
| 1 (MEDIUM) | `6391bd0b` a migration test only checked that the schema no longer names the old column | The case and its comment are deleted, and the `git grep` with its output is in the commit message. It prints only `apps/api/src/preferences.ts:67` and `:77`. The fill's own test stays and passes. The full suite is green on the commit: 8,338 tests, 2 expected failures | 0, two lines removed | fixed          |

Finding 2 (LOW) stays as it is.

### Known regressions, deferred

None.
