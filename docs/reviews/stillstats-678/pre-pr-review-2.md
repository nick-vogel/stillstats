# Pre-PR review: stillstats#678 Store a channel's choice of Year report metrics (adversarial)

**Branch:** `stillstats-678-year-report-choice` vs `origin/main` (merge-base `8bb5556aa8db46c43c1597bc3bfbbb866164d83d`, "Merge pull request #683 from nick-vogel/stillstats-676-year-report-flag")
**Reviewed at:** HEAD `93e3a8fed35849707713dd3a4b02fa97ff911ce3` (stillstats#678 pre-PR review 1) + 0 files with uncommitted changes, 19 files total, +5173 / −0 (4133 of the added lines are the generated `0057_snapshot.json`)
**Reviewed against:** stillstats#678 and its acceptance criteria, `AGENTS.md`, `.claude/rules/`. The earlier review doc was not used as a source.
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6 (effort level not visible to the reviewer), adversarial pass

Files in the surface: `README.md`, `apps/api/src/app.ts`, `apps/api/src/delete-user.test.ts`, `apps/api/src/routes/year-report-metrics.ts`, `apps/api/src/year-report-choice.ts`, `apps/api/src/year-report-metrics.test.ts`, `packages/api-types/src/{index,refusals,year-report-metrics,year-report-metrics.test}.ts`, `packages/database/drizzle/0057_year_report_metrics.sql` with its snapshot and journal entry, `packages/database/src/{schema,year-report-metrics}.ts`, `packages/database/test/{seed,year-report-metrics.test}.ts`, and two files under `docs/reviews/stillstats-678/`.

## What was verified and how

Local runs used Node 26.3.0, while `package.json` asks for Node 24. The attacks that needed committed rows or parallel requests ran the real API on a database of its own in Postgres 18, with a pooled connection per request, as production has.

| Check                                                                 | Method                                                                                                                                                        | Result                                                  |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Setup: related suites on HEAD                                         | 12 test files: this branch's three, user deletion, sign-in's route inventory, channel ownership, migrations, scopes, the retention engine, the sponsor report | 226 passed                                              |
| Setup: type check                                                     | `pnpm -r typecheck`                                                                                                                                           | clean                                                   |
| Setup: lint                                                           | `pnpm lint`                                                                                                                                                   | 0 errors, 89 warnings and 2 infos across the repository |
| Setup: full `pnpm test`                                               | not run in this pass                                                                                                                                          | not run                                                 |
| 1. Migration on a database left at 0056 with a stored sponsor choice  | migrated on, then a save through the API's own write                                                                                                          | held                                                    |
| 2. Eight first saves of one channel at once                           | parallel PUTs                                                                                                                                                 | held                                                    |
| 3. The channel is disconnected between the save's check and its write | table lock holds the save, the disconnect commits, the lock goes                                                                                              | **broke** (finding 1)                                   |
| 4. The channel is deleted while a save holds its row uncommitted      | the retention engine's own `deleteChannel` against an open save                                                                                               | held                                                    |
| 5. Hostile bodies                                                     | 18 malformed bodies, an oversized one, a list of 6,001 names, a byte order mark                                                                               | held                                                    |
| 6. Malformed channel ids                                              | five malformed forms, over HTTP                                                                                                                               | held                                                    |
| 7. Disconnect, deletion, then a reconnect of the same YouTube channel | real disconnect and deletion, then a new claim                                                                                                                | held                                                    |
| 8. Lists written past the API                                         | eight raw inserts as the database admin                                                                                                                       | held                                                    |
| 9. Schema drift                                                       | drizzle-kit's API: snapshot 0057 to the schema, and 0056 to the schema against `0057_year_report_metrics.sql`                                                 | held                                                    |
| 10. The save's connection dies at its write, and a revoked connection | `pg_terminate_backend` on the waiting save; `connections.status` set to `revoked`                                                                             | held                                                    |
| 11. Attack 3 on the sponsor report's route                            | the same lock and disconnect                                                                                                                                  | same answer, 500 (evidence for finding 1)               |

**Overall:** One break, LOW. Isolation, the stored data, the migration and the deletion all held under execution. The break is a wrong error answer in a narrow race, and nothing is stored when it happens. It does not block the merge.

## Confirmed Issues

### 1. A save that races a disconnect answers 500 `internal`, not 404 `not_connected` — LOW

- **Location:** `apps/api/src/routes/year-report-metrics.ts:53-58`
- **Attribution:** introduced. The route file does not exist at the merge-base (`git show 8bb5556a:apps/api/src/routes/year-report-metrics.ts` fails). The shape is copied from `apps/api/src/routes/sponsor-report.ts:77-81`, which gives the same 500 under the same race. That one is pre-existing, untouched.
- **Real-world trigger:** a member saves a choice in one tab while they disconnect the channel, or delete their account, in another, and the disconnect commits between the save's two statements. The window is the gap between two consecutive queries. No screen sends this PUT yet, so nobody can meet it before the Year report's checklist ships. LOW because no data is stored or exposed, and the user is told of a server fault rather than a lost channel.

**Evidence**

```ts
const saved = await database.asUser(c.get('user').id, async (tx) => {
  const held = await holdsChannel(tx, channelId)
  if (held) await saveYearReportChoice(tx, channelId, metrics)
  return held
})
if (!saved) return refuse(c, 'not_connected')
```

**Failure mode** — The membership is read in one statement and the row is written in the next. Each statement sees what is committed when it starts, so a disconnect that commits in between leaves `held` true and the write refused by the row-level security policy (SQLSTATE 42501). The error reaches `onError`: the answer is 500 `{"error":"internal"}` and the reporter gets "The API failed a request". `README.md` says a channel the user is no member of answers 404 `not_connected`. Executed: 500, one report, no row stored. The control, held at the same point with the membership still there, answers 200.

**Recommended fix** — Read the policy's refusal in the route, as `apps/api/src/routes/saved-layouts.ts` does for a rename that loses its race. Check the membership again before answering, so a refusal with another cause, such as a lost grant, still answers 500 and is reported.

In `apps/api/src/year-report-choice.ts`, append:

```ts
const insufficientPrivilege = '42501'

/** Whether `error` is a write the database refused, as Drizzle wraps the node-postgres error. */
export function isChoiceWriteRefused(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined
  return cause instanceof Error && 'code' in cause && cause.code === insufficientPrivilege
}
```

In `apps/api/src/routes/year-report-metrics.ts`:

```diff
-import { readYearReportChoice, saveYearReportChoice } from '../year-report-choice.ts'
+import {
+  isChoiceWriteRefused,
+  readYearReportChoice,
+  saveYearReportChoice,
+} from '../year-report-choice.ts'
@@
-    const saved = await database.asUser(c.get('user').id, async (tx) => {
-      const held = await holdsChannel(tx, channelId)
-      if (held) await saveYearReportChoice(tx, channelId, metrics)
-      return held
-    })
+    const userId = c.get('user').id
+    let saved: boolean
+    try {
+      saved = await database.asUser(userId, async (tx) => {
+        const held = await holdsChannel(tx, channelId)
+        if (held) await saveYearReportChoice(tx, channelId, metrics)
+        return held
+      })
+    } catch (error) {
+      if (!isChoiceWriteRefused(error)) throw error
+      if (await database.asUser(userId, (tx) => holdsChannel(tx, channelId))) throw error
+      saved = false
+    }
```

This logic was tried in memory against HEAD, with no source file changed: the repro's two tests and the 12 tests of `apps/api/src/year-report-metrics.test.ts` passed. It was not type checked or linted.

**Remediation brief**

- **Design intent:** Row-level security is what keeps channels apart. The route's membership check exists only to turn "no such channel for you" into a refusal instead of an empty read or a policy error. A user who is not a member at the moment of the write stores nothing and is answered `not_connected`.
- **Full surface:** `apps/api/src/routes/year-report-metrics.ts:12` and `:53-58`, `apps/api/src/year-report-choice.ts`, and a test in `apps/api/src/`. The GET at `:37-47` needs no change: it only reads, and a membership lost between its two reads makes the second read return no row, never an error. `apps/api/src/routes/sponsor-report.ts:77-81` holds the same race, and belongs in a follow-up, since stillstats#678 asks that the sponsor report's choice stay unchanged.
- **Must preserve:** the check and the write share one `asUser` transaction; 400 `invalid_metric` is answered before any database work; every other error still reaches `onError` as a reported 500. If the second membership read itself fails, that error surfaces as a 500 too, and nothing was stored. `apps/api/src/year-report-metrics.test.ts` pins the 200, 400, 401 and 404 answers.
- **Do not touch:** the policy, the check constraint and `heldChannelsOf`. They behaved correctly in every attack.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-678/repro/vitest.config.ts --root .` runs `docs/reviews/stillstats-678/repro/save-races-disconnect.test.ts`. Now: the control passes and the race fails with 500. After the fix: both pass. It needs Docker, or `TEST_DATABASE_ADMIN_URL`. For the suite, move the race into `apps/api/src/` with the same `migrationDatabase` setup, since the shared `test` harness puts every scope in one transaction and cannot show two requests at once.

## Reviewed and Dismissed

- held: the migration on a populated 0056 database. The stored sponsor choice was unchanged, row-level security was on and forced on the new table, and the existing member's save was stored.
- held: eight first saves of one channel at once. All answered 200 and one row remained.
- held: deleting the channel while a save held its row uncommitted. Both finished, and neither the channel nor its choice remained.
- held: hostile bodies. Eighteen malformed ones (a `__proto__` key, a nested list, a list-like object, a null byte, a lookalike letter, a repeated `metrics` key whose last value is unknown, trailing text) each answered 400 and left the stored choice as it was. A list of 20,000 names answered 413, and one of 6,001 valid names was stored once each, in order. A leading byte order mark caused no server error.
- held: malformed channel ids (`%00`, a quote, a trailing space, braces, an encoded path step) each answered 404 on the read.
- held: disconnect, deletion and a reconnect of the same YouTube channel. The old id answered 404 and the new channel answered `{"metrics":null}`.
- held: lists written past the API. The database refused an empty list, an unknown name, a null item, a known name beside an unknown one, and a null list.
- held: schema drift. drizzle-kit finds no difference between snapshot 0057 and the schema, generates the same SQL as the file, and the snapshot follows 0056.
- held: a connection killed at the save's write. The save answered 500, the earlier choice stayed, and the next read and save worked. The scratch run also logged an uncaught `Connection terminated unexpectedly` from the killed node-postgres client. That is connection handling every route shares, outside this diff, and it was not traced further.
- held: a channel whose Google connection is revoked. Its member still read and saved the choice, which needs nothing from Google.
- cleared: the database stores a repeated or misordered list written past the API, and a two-dimensional one. `packages/api-types/src/year-report-metrics.ts:36` normalizes every list first, the API is the only writer, and the ticket asks the database to refuse only an empty list and an unknown name.
- cleared: an uppercase form of the channel's own id answers 404 on both routes. `packages/database/src/jobs.ts:112` admits either case and `apps/api/src/routes/year-report-metrics.ts:25` compares exactly, but the API hands out ids in Postgres's lowercase form, so only a hand-typed address reaches it.
- cleared: a user outside the channel, and a scope with no user, reading or writing the choice. `packages/database/test/year-report-metrics.test.ts` runs both in real Postgres beside rows the policy must refuse, and passed in the setup run.
- cleared: the release before this one deleting a channel that holds a choice. `packages/retention-engine/src/retention-engine.ts:118-128` finds tables by foreign key in the catalog and is unchanged by this branch.
- cleared: a change to the sponsor report or to a screen. The branch changes no file in `apps/web`, `apps/site` or `apps/extension`, nor the sponsor report's route, write or table.
- cleared: a caller broken by a changed shape. Both routes, the table and the exported names are new, and `invalid_metric` is an added member of `ErrorCode` that type checks across the workspace.

## Verdict

One proven break, LOW: finding 1, a follow-up and not a merge blocker. No break of MEDIUM or higher.
