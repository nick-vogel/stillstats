# Pre-PR review: stillstats#392 Keep 30 days of API request timings, readable from an admin route (adversarial)

**Branch:** `stillstats-392-request-timings-table` vs `origin/main` (merge-base `d388927d` Merge pull request #388 from nick-vogel/stillstats-383-other-heading-toggletip)
**Reviewed at:** HEAD `61ff2b8557328dfc4067d5e8d59554f204d85106` (`stillstats#392 Polish comments, split two-rule tests, and rename turn-queue helpers`), clean worktree, 36 files total, +5907 / −137. Source: `apps/api/src/request-timing.ts`, `apps/api/src/admin-request-timings.ts`, `apps/api/src/routes/admin-request-timings.ts`, `apps/api/src/routes/admin.ts`, `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/worker/src/jobs.ts`, `packages/api-types/src/admin-request-timings.ts`, `packages/database/src/request-timings.ts`, `packages/database/src/access.ts`, `packages/database/src/feedback.ts`, `packages/database/src/retention.ts`, `packages/database/src/jobs.ts`, `packages/database/drizzle/0055_request_timings.sql`, `packages/reporter/src/scrub.ts`, `packages/retention-engine/src/retention-engine.ts`, `scripts/benchmark-first-data.ts`.
**Reviewed against:** `stillstats#392` and its six acceptance criteria; `AGENTS.md`; `.claude/rules/public-repository.md`; `.claude/rules/row-level-security-tests.md`. No prior review doc was read.
**Date:** 2026-12-11
**Reviewer:** Claude Fable 5.2 (Claude Code subagent, session default effort), adversarial pass

## What was verified and how

Every executed attack ran against HEAD `61ff2b85` on Node 26.3.0 and Vitest 5.1.2. The database attacks ran in Postgres 18 through the repo's global setup (testcontainers), as the non-owner `app` login role of `packages/database/test/harness.ts`, through `docs/reviews/stillstats-392/repro/vitest.config.ts`, which reuses the repo's config with `include` narrowed to `docs/reviews/stillstats-392/repro/*.test.ts`. Attacks 6 and 8 ran as plain `node` scripts in a temporary folder.

| Check                                                                                                                                                                                                                                                                                                                                                                                                             | Method                                                                                                                                                                                                                                                                                     | Result                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: the branch's own suites on HEAD                                                                                                                                                                                                                                                                                                                                                                            | `pnpm exec vitest run apps/api/src/admin-request-timings.test.ts apps/api/src/request-timing.test.ts packages/database/test/request-timings.test.ts packages/retention-engine/src/retention-engine.test.ts`                                                                                | 4 files, 68 tests, green                                                                                                                                                                                                                             |
| Setup: the job and scrub suites on HEAD                                                                                                                                                                                                                                                                                                                                                                           | `pnpm exec vitest run apps/worker/test/jobs.test.ts packages/database/test/jobs.test.ts packages/reporter/src/scrub.test.ts`                                                                                                                                                               | 3 files, 42 tests, green                                                                                                                                                                                                                             |
| Setup: private terms                                                                                                                                                                                                                                                                                                                                                                                              | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                    | no term found                                                                                                                                                                                                                                        |
| 1. Admin route: a well-formed `from` or `to` whose instant falls in year 0000 or year 10000                                                                                                                                                                                                                                                                                                                       | executed through the API on the harness: `from=0000-01-01T00:00:00Z`, `from=0001-01-01T00:00:00+01:00`, `to=9999-12-31T23:59:59-01:00`, with `0001-01-01T00:00:00Z` to `9999-12-31T23:59:59Z` as the control                                                                               | **broke**: 500 `internal` on all three, control 200. Finding 1                                                                                                                                                                                       |
| 2. Admin route: a bound with more than three fractional digits                                                                                                                                                                                                                                                                                                                                                    | executed through the API on the harness, with rows seeded at `10:00:00.000` and `10:00:00.999`                                                                                                                                                                                             | **broke**: a row before `from` is answered, a row before `to` is left out. Finding 2                                                                                                                                                                 |
| 3. Writer: a flush Postgres refuses, with the logger and reporter built as `apps/api/src/server.ts` builds them                                                                                                                                                                                                                                                                                                   | executed on the harness: the real multi-row insert, refused by row-level security, 50 rows and 1,000 rows                                                                                                                                                                                  | **broke**: two identical error lines per failed flush. Finding 3                                                                                                                                                                                     |
| 4. Admin route: 19 missing, repeated and malformed query shapes                                                                                                                                                                                                                                                                                                                                                   | executed through the API: no query, one bound missing, an empty bound, each bound repeated, a day alone, no zone, a lowercase `z`, a space for `T`, February 30, hour 24, minute 60, second 60, offset `+24:00`, an unencoded `+`, a trailing newline, `to` before `from`, an epoch number | held: 400 `invalid_query` on all 19                                                                                                                                                                                                                  |
| 5. Stored route of a request no route matches or one refused before its route, with an ID-like path segment, a query value, a doubled slash and a percent-encoded segment; HEAD, OPTIONS and DELETE                                                                                                                                                                                                               | executed through the API: 15 requests as a signed-out visitor, a signed-in user off the allowlist and the admin, then the stored rows read back                                                                                                                                            | held: 15 rows, one per request, and no row holds the segment                                                                                                                                                                                         |
| 6. Writer: every recorded row is persisted, counted in a failed batch or counted as dropped, with one flush in flight                                                                                                                                                                                                                                                                                             | executed as a plain script: one seeded pseudo-random run of 400 bursts against a fake database that answers slowly, stalls, rejects and throws synchronously, with `batchSize` 10, `maxBuffered` 60 and a 3 ms timer                                                                       | held: in that run 15,642 recorded = 5,648 persisted + 1,540 in failed batches + 8,454 dropped, each drop count warned once and reported once, no row persisted twice, rows in order, at most 1 flush in flight                                       |
| 7. The 30-day delete policy in a session whose time zone is `America/New_York`, with the 30 days crossing the end of daylight saving time on 2026-11-01                                                                                                                                                                                                                                                           | executed on the harness in the system scope: rows 1 ms older, exactly 30 days, 30 minutes younger and 30 minutes older                                                                                                                                                                     | held: the two older rows deleted, the other two kept                                                                                                                                                                                                 |
| 8. Migration 0055 against the schema in code, and the policies the `olderThan` and `adminSelectPolicy` refactor touched                                                                                                                                                                                                                                                                                           | executed as a plain script with `drizzle-kit/api`: `generateMigration` from snapshot 0055 to the schema, and from snapshot 0054 to 0055                                                                                                                                                    | held: 0 statements from snapshot 0055 to the schema, `prevId` chains to 0054, and the 6 statements from 0054 to 0055 equal the migration file, all of them `CREATE`, `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` or `CREATE POLICY` on the new table |
| 9 to 27. Access refusals, restart loss, a flush that never settles, a throwing reporter, a poisoned batch, late reads, a missing table, a wide window, growth from signed-out traffic, writer option edges, a read racing a flush, `createApi` callers, the job surface, row-level security reach, an unset scope clock, double timing, the scrub keys, the range parser's concurrency, the drop path's two lines | read at the lines cited under Reviewed and Dismissed                                                                                                                                                                                                                                       | cleared                                                                                                                                                                                                                                              |

**Overall:** The writer, the table's policies, the 30-day rule, the migration and the stored route pattern all held under attack: no request's answer changed, no row went missing without a count, and no path or ID reached a row. Three breaks were proved by execution, all **LOW** and all introduced by this branch: two on the admin route's range parsing (a 500 for a well-formed timestamp Postgres cannot hold, and bounds finer than a millisecond read as the millisecond before), and one in the writer's failure logging (each failed flush logs its error twice under the server's own reporter). None blocks the merge. Each is a follow-up with a preserved repro.

## Confirmed Issues

### 1. A well-formed `from` or `to` whose instant falls outside the years 0001 to 9999 answers 500 `internal` and files an error report, where the route's contract answers 400 `invalid_query` — LOW

- **Location:** `apps/api/src/admin-request-timings.ts:19-28` (`parseIsoTimestamp`), reached from `apps/api/src/routes/admin-request-timings.ts:28-30`
- **Attribution:** introduced. The file is new on this branch (`git diff --name-status d388927d` lists it as `A`), and `git log --oneline --reverse -S'isoTimestampPattern' d388927d..HEAD -- apps/api/src/admin-request-timings.ts` names `ed677277` (`stillstats#392 Add admin route to read request timings for a time range`) as the commit that added the parser.
- **Real-world trigger:** the admin asks for every stored row with an open-ended bound, such as `from=0000-01-01T00:00:00Z`, from `curl` or a script. The route is behind the allowlist, so only the admin can meet it. LOW: no row is answered wrongly, the cost is a 500 where a 400 belongs and one false error report per request.

**Evidence**

```ts
const isoTimestampPattern =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/
...
  if (!day || !isDayText(day) || Number(hour) > 23) return undefined
  const time = Date.parse(value)
  return Number.isNaN(time) ? undefined : new Date(time)
```

**Failure mode** — `0000-01-01T00:00:00Z` matches the pattern, `isDayText('0000-01-01')` is true, and `Date.parse` answers year 0. Drizzle sends the bound to Postgres as `0000-01-01T00:00:00.000Z`, which Postgres refuses as a timestamp, so the query throws, `app.onError` reports it and answers 500 `{"error":"internal"}`. The year in the text is not the test: `0001-01-01T00:00:00+01:00` is year 0001 in the text and year 0000 as an instant, and `9999-12-31T23:59:59-01:00` becomes `+010000-01-01T00:59:59.000Z`. The executed run answered 500 `internal` for all three and 200 for `0001-01-01T00:00:00Z` to `9999-12-31T23:59:59Z`.

**Recommended fix**

```diff
   const time = Date.parse(value)
-  return Number.isNaN(time) ? undefined : new Date(time)
+  if (Number.isNaN(time)) return undefined
+  const instant = new Date(time)
+  const year = instant.getUTCFullYear()
+  return year >= 1 && year <= 9999 ? instant : undefined
```

**Remediation brief**

- **Design intent:** `requestTimingsRangeOf` is the one gate between the query string and Postgres. Every value it lets through must be a timestamp Postgres holds, and everything else answers 400 `invalid_query` before the admin scope opens, so a bad query never reaches the error handler or GlitchTip. The check is on the instant in UTC, because that is what Drizzle sends (`Date.prototype.toISOString`), and an offset moves the instant across a year boundary.
- **Full surface:** `apps/api/src/admin-request-timings.ts:26-27` (the two lines the diff replaces). The doc comments that state the contract and must name the new refusal: `apps/api/src/admin-request-timings.ts:18` and `:30-33`, `apps/api/src/routes/admin-request-timings.ts:13-20`, `packages/api-types/src/admin-request-timings.ts:29-34`. The refusal cases belong in the `test.for` list at `apps/api/src/admin-request-timings.test.ts:213-231`: `?from=0000-01-01T00:00:00Z&to=2026-12-11T00:00:00Z`, `?from=0001-01-01T00:00:00%2B01:00&to=2026-12-11T00:00:00Z` and `?from=2026-12-01T00:00:00Z&to=9999-12-31T23:59:59-01:00`. No other caller: `git grep -n 'requestTimingsRangeOf\|parseIsoTimestamp'` lists the route and this file only.
- **Must preserve:** a `NaN` from `Date.parse` still answers `undefined` (the first new line); every instant in years 0001 to 9999 still parses, including `0000-12-31T23:30:00-01:00`, whose instant is in year 0001; the day check and the hour-24 check above the diff are untouched. Suites that pin them: `apps/api/src/admin-request-timings.test.ts`, its `a query %s answers 400 invalid_query` cases, `accepts ISO timestamps with numeric timezone offsets`, and the half-open range test.
- **Do not touch:** `isDayText` in `packages/api-types/src/days.ts:13-17`, which other routes share and which rightly accepts a day in year 0000 as a day.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-392/repro/vitest.config.ts --root . admin-route -t 'outside the years'` fails now with 500 `internal` on three queries, and passes after. Repro: `docs/reviews/stillstats-392/repro/admin-route.test.ts`.

### 2. A `from` or `to` finer than a millisecond is read as the millisecond before it, so the route answers a row outside the range asked for and leaves out one inside it — LOW

- **Location:** `apps/api/src/admin-request-timings.ts:15-16` (`isoTimestampPattern`, `(?:\.\d{1,9})?`) and `:26` (`Date.parse`)
- **Attribution:** introduced, by the same new file and commit as finding 1 (`ed677277`).
- **Real-world trigger:** a script that builds the bounds with microseconds or nanoseconds, such as Python's `datetime.isoformat()` (6 digits) or `date -u +%Y-%m-%dT%H:%M:%S.%NZ` (9 digits). LOW: the wrong row is one that finished in the same millisecond as a bound. A likely size, not measured for this route: `docs/performance/baseline.md` counts 390 logged API requests between 2026-12-10 07:23 and 2026-12-11 14:08 UTC, so a row inside one millisecond of a bound is rare. Inferred from the truncation, not executed: both bounds truncate the same way, so back-to-back windows still share no row and drop none between them. Upgrade to MEDIUM if a consumer counts rows per window with bounds finer than a millisecond that do not line up between windows.

**Evidence**

```ts
const isoTimestampPattern =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/
```

**Failure mode** — the pattern accepts up to nine fractional digits, and `Date.parse` keeps three and drops the rest (`2026-12-10T10:00:00.9995Z` parses to `10:00:00.999Z`). With rows at `10:00:00.000` and `10:00:00.999`, the executed run answered:

- `from=2026-12-10T10:00:00.0005Z&to=2026-12-10T10:00:01Z`: both rows, though the `.000` row finished before `from`;
- `from=2026-12-10T10:00:00Z&to=2026-12-10T10:00:00.9995Z`: the `.000` row alone, though the `.999` row finished before `to`.

Both break the fourth acceptance criterion by its letter: "the rows inside the time range asked for and none outside it".

**Recommended fix**

```diff
 const isoTimestampPattern =
-  /^(\d{4}-\d{2}-\d{2})T(\d{2}):\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/
+  /^(\d{4}-\d{2}-\d{2})T(\d{2}):\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/
```

**Remediation brief**

- **Design intent:** a stored `finished_at` comes from a JavaScript `Date`, so it holds milliseconds, and the bounds reach Postgres as `Date` values too. A bound the route cannot hold exactly is refused with 400 `invalid_query`, so every query the route accepts gets exactly the rows with `from <= finishedAt < to`. Refusing is chosen over rounding: a refusal is loud, and silent rounding is what this finding is.
- **Full surface:** `apps/api/src/admin-request-timings.ts:16` (the pattern). The doc comments that state what is refused: `apps/api/src/admin-request-timings.ts:18`, `apps/api/src/routes/admin-request-timings.ts:13-20`, `packages/api-types/src/admin-request-timings.ts:29-34`. The refusal cases belong in the `test.for` list at `apps/api/src/admin-request-timings.test.ts:213-231`: `?from=2026-12-10T10:00:00.0005Z&to=2026-12-10T10:00:01Z` and `?from=2026-12-10T10:00:00Z&to=2026-12-10T10:00:00.9995Z`.
- **Must preserve:** one, two and three fractional digits still parse, as does no fraction at all. Dropped on purpose, and to be said in the commit: a bound with four to nine fractional digits, accepted and truncated today, now answers 400 `invalid_query`. No test on the branch sends one (`grep -nE '\.[0-9]{4,}(Z|[+-])' apps/api/src/admin-request-timings.test.ts apps/api/src/request-timing.test.ts` is empty). Suites that pin the rest: `apps/api/src/admin-request-timings.test.ts`, and the seam 6 read-back in `apps/api/src/request-timing.test.ts`, whose bounds come from `toISOString()` with three digits.
- **Do not touch:** the half-open comparison in `listRequestTimings` (`apps/api/src/admin-request-timings.ts:62`), which is right for millisecond bounds.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-392/repro/vitest.config.ts --root . admin-route -t 'finer than a millisecond'` fails now with 200 and the wrong rows on both queries, and passes after. Repro: `docs/reviews/stillstats-392/repro/admin-route.test.ts`.

### 3. Under the API server's own logger and reporter, each failed flush writes its error line twice, and each line carries the whole insert statement — LOW

- **Location:** `apps/api/src/request-timing.ts:116` (`logger.error`) beside `:117-121` (`reporter.report`), with `packages/reporter/src/index.ts:117-121` and `apps/api/src/server.ts:60-61`, `:98`
- **Attribution:** introduced. `git log --oneline --reverse -S"logger.error('Request timings could not be saved'" d388927d..HEAD -- apps/api/src/request-timing.ts` names `cdfb9ba3` (`stillstats#392 Batch request timing writes, capture finish time and flush on shutdown`). On the base, `git grep -n -E "logger\.(error|warn)\(" d388927d -- apps packages ':!*.test.ts'` shows no site that logs an error and also reports it: a site either logs or reports.
- **Real-world trigger:** any Postgres error on the batch insert in production, such as the API starting before migration 0055 has run, or a statement cut off by a Postgres restart. LOW: the request's answer is untouched and the failure is reported once to GlitchTip. The cost is in the container log, read by the operator.

**Evidence**

```ts
          logger.error('Request timings could not be saved', context, error)
          reporter.report({
            message: 'Request timings could not be saved',
            context,
            error,
          })
```

```ts
export function errorTrackingReporter(logger: Logger = createLogger()): Reporter {
  return {
    report({ message, context, error }) {
      logger.error(message, context, error)
```

**Failure mode** — `server.ts` builds `reporter = errorTrackingReporter(logger)` and hands the writer that reporter and that same logger. The production reporter writes every report to the log, so the writer's own `logger.error` is a second copy. The branch's tests use `recordingReporter`, which writes no log line, so they see one. The executed run, with the real insert refused by Postgres and two reads per row on one route:

- a 50-row flush (the default `batchSize`): 2 error lines of 16,803 bytes each;
- a 1,000-row flush (the default `maxBuffered`): 2 error lines of 349,328 bytes each.

The size comes from Drizzle's error message, which holds the statement and its parameters. The rows hold no ID, so nothing private is in it. The writer's doc comment at `apps/api/src/request-timing.ts:69-71` says a failed flush is "logged and reported once per flush".

**Recommended fix**

```diff
           const context = {
             timingRows: String(batch.length),
             ...(droppedCount > 0 ? { droppedTimings: String(droppedCount) } : {}),
           }
-          logger.error('Request timings could not be saved', context, error)
           reporter.report({
```

This removes at most one of the two lines. The line the reporter writes stays, at the sizes above for those batches.

**Remediation brief**

- **Design intent:** the `Reporter` port is how a background failure reaches the operator: its production adapter writes the report to the log and sends it to GlitchTip (`packages/reporter/src/index.ts:116-125`). A site that reports does not also log, as every other reporting site in the API does. The writer keeps its logger for the one line no report covers: the drop warning at the start of a flush.
- **Full surface:** `apps/api/src/request-timing.ts:116` (the removed line). The assertions that read the removed line through `api.logs` and must go, since `startApi` uses a recording reporter that writes no log: `apps/api/src/request-timing.test.ts:754-761` and `:764` in the test at `:724`, and `:804-806` in the test at `:766` (`grep -n "logEntriesOf(api, 'error', 'Request timings could not be saved')" apps/api/src/request-timing.test.ts` lists both). Their titles say "logs the error" and "logged", and take the new wording. The report assertions beside them stay and already pin the message, the context and the error. The rule itself moves to a new test in `apps/api/src/request-timing.test.ts`, ported from the repro: a writer built with `errorTrackingReporter(logger)` writes exactly one error line for a failed flush.
- **Must preserve:** `logger.warn('Dropped buffered request timings because the buffer reached its cap', ...)` at `apps/api/src/request-timing.ts:98-100` stays, because it is the only trace of a drop while the flush that follows it has not settled; the test at `apps/api/src/request-timing.test.ts:810` pins it. The single report per failed flush with `timingRows` and, after a drop, `droppedTimings` (tests at `:724`, `:766`, `:875`). The `logger` option of `createRequestTimingWriter` stays, for the warning.
- **Failure of the fix itself:** with the direct line gone, a writer given a reporter that writes no log, as the tests' recording reporter, logs nothing on a failed flush. Production's reporter logs (`packages/reporter/src/index.ts:119`), and the new test pins that pairing, so the operator still gets one line.
- **Do not touch:** the drop path's two lines of different levels (the warning before the insert, the report after it succeeds), dismissed below as intended. The size of the remaining line, which is Drizzle's message and is the same for every failed query in the product.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-392/repro/vitest.config.ts --root . writer-log` fails now with 2 error lines for 50 rows and for 1,000 rows, and passes after. Repro: `docs/reviews/stillstats-392/repro/writer-log.test.ts`.

## Reviewed and Dismissed

- held: 19 missing, repeated and malformed query shapes on the admin route each answer 400 `invalid_query`, an unencoded `+` in an offset and a trailing newline included (ran through the API on the harness).
- held: 15 requests that no route matches or that are refused before their route, with an ID-like segment in the path, in a query value, behind a doubled slash and percent-encoded, plus HEAD, OPTIONS and DELETE, store 15 rows, each with a pattern and none with the segment (ran through the API on the harness, rows read back in the admin scope).
- held: the writer accounts for every recorded row under slow, stalled, rejected and synchronously throwing flushes with bursts over the cap, with one flush in flight (one seeded run of a plain script, figures in the table above).
- held: the 30-day delete policy keeps a row exactly 30 days old and deletes one a millisecond older in a session on `America/New_York` across the end of daylight saving time (ran on the harness in the system scope).
- held: migration 0055 is expand only and matches the schema in code, and the `olderThan` and `adminSelectPolicy` refactor changes no existing policy (ran `drizzle-kit/api` `generateMigration` both ways).
- cleared: a request under `/api/` that the Cloudflare Access check refuses leaves no row. `apps/api/src/app.ts:225-235` registers the timing after the Access check, as the base did for the log line, and the ticket defines the row by the fields "its request log line already carries".
- cleared: rows buffered when the process stops are lost, since nothing flushes on SIGTERM. A stated limit, at `apps/api/src/request-timing.ts:69-70` and `apps/api/src/routes/admin-request-timings.ts:18-19`, after `32be867c` (`stillstats#392 Remove the SIGTERM and SIGINT shutdown handler from the API server`) removed the handler on purpose.
- cleared: a flush that never settles stops every later write, and logs and reports nothing until it does, since the pool at `apps/api/src/server.ts:63` sets no timeout. `apps/api/src/request-timing.ts:88-89` holds one flush in flight by design, the buffer cap bounds memory (`:162-166`), and the test at `apps/api/src/request-timing.test.ts:810` pins the drop count reported once the flush settles. A Postgres that never answers also holds every request that reads it.
- cleared: a logger or reporter that throws inside a flush would reject a promise nobody awaits. `packages/reporter/src/index.ts:117-125` and `packages/reporter/src/logger.ts:52-67` hold no throw path for an `Error`, and `apps/api/src/request-timing.ts:102-122` catches the insert itself.
- cleared: one bad row failing its whole batch on a constraint. `apps/api/src/request-timing.ts:210-218` takes `totalMs` from two `performance.now()` reads, `status` from the response and `route` from `routePath`, and `:148-153` always stores an array of reads, so no recorded row can fail `request_timings_total_ms` or `request_timings_reads`.
- cleared: a gateway read that finishes after its request cannot change the buffered row, since `apps/api/src/request-timing.ts:148` copies the reads when the row is recorded.
- cleared: the new code running before migration 0055 takes the same catch as any failed flush (`apps/api/src/request-timing.ts:111-122`), outside the request, as the tests at `apps/api/src/request-timing.test.ts:724` and `:766` show for a rejected and a throwing adapter.
- cleared: the admin route answers a window of any width with no cap. The ticket promises "any window" and names no limit. A likely size, borrowed and not measured for this table: `docs/performance/baseline.md` counts 390 logged API requests in about 31 hours, which is a few thousand rows over 30 days.
- cleared: every signed-out request under `/api/` stores a row, so the table grows with unauthenticated traffic until the 30-day delete. The first acceptance criterion asks for a row for "a refusal", and each row is one the request log line already costs. Named in the report as a risk to watch, not a break.
- cleared: `maxBuffered: 0`, `batchSize: 0` and other writer option edges. `apps/api/src/server.ts:98` passes no option, and only `apps/api/test/start-api.ts:207-212` tunes them.
- cleared: an admin read between a request finishing and its flush misses the row. Stated at `apps/api/src/routes/admin-request-timings.ts:17-18`: read windows that closed at least a minute ago.
- cleared: a caller of `createApi` without the now required `timingWriter`. `git grep -n 'createApi('` lists three callers, `apps/api/src/server.ts:104`, `apps/api/test/start-api.ts:240` and `scripts/benchmark-first-data.ts:314`, and each passes one.
- cleared: the retention job missing from one of the places a job is named. `requestTimingRetention` sits beside `feedbackRetention` at all four: `packages/database/src/jobs.ts:19` and `:47`, `apps/worker/src/jobs.ts:102`, `packages/retention-engine/src/retention-engine.ts:236`, and the job suites ran green.
- cleared: another scope reading, changing or deleting a row, or the anonymous scope reading back what it inserts. `packages/database/test/request-timings.test.ts:72-149` runs each scope in Postgres as the `app` role against an expired row and ran green in setup.
- cleared: the system scope deleting every row when the scope clock is unset. `packages/database/src/scopes.ts:78-83` sets `app.now` on every scope entry, and a null clock fails the policy, which then admits no row.
- cleared: a request timed twice. `apps/api/src/app.ts:235` registers the timing once, and `git grep -n 'app\.request\|app\.fetch' apps/api/src ':!*.test.ts'` shows no request the API makes to itself.
- cleared: the two new scrub keys letting a creator's value leave the process. `apps/api/src/request-timing.ts:99`, `:108` and `:113-114` give them counts only, as `packages/reporter/src/scrub.ts:48-50` says.
- cleared: concurrency on the range parser. `apps/api/src/admin-request-timings.ts:19-42` is a pure function of its two strings.
- cleared: the drop path writing a warning and then a report for one drop. The warning precedes the insert and the report follows its success (`apps/api/src/request-timing.ts:97-110`), two events at two times, and the warning is the only trace while the flush is in flight.

## Verdict

Three proven breaks, all LOW, all introduced by this branch, none a merge blocker:

- **LOW 1:** a well-formed timestamp outside the years 0001 to 9999 answers 500 and files an error report. Follow-up.
- **LOW 2:** a bound finer than a millisecond is read as the millisecond before it. Follow-up.
- **LOW 3:** a failed flush logs its error twice in production. Follow-up.

No MEDIUM or higher break was proved. The branch is ready to merge with these three as follow-ups, or after `/pr-review-remediate` on this doc.
