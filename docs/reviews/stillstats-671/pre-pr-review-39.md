# Pre-PR review: stillstats#671 tests for the failure paths of the taken-email sign-in (stillstats#670)

**Branch:** `stillstats-671-taken-email-tests` vs `origin/main` (merge-base `220741bfee4530381874c1c7ca98c8950a693b93`, `Merge pull request #807 from nick-vogel/stillstats-671-log-values`)
**Reviewed at:** HEAD `9726ade6a39adadc1ab60e159a3fb8ccd401a7d1` (`stillstats#670 cover a sign-in update that fails`), clean working tree (0 uncommitted files, 0 untracked files at start), 1 file total, +133 / -0
**Reviewed against:** `nick-vogel/stillstats#670` (under the epic `nick-vogel/stillstats#671`), `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`, `row-level-security-tests`), the global rules `tests-can-go-red`, `tests-state-a-rule`, `test-every-fallback-path`, `comments-must-be-load-bearing`, `nearest-in-repo-precedent`, `leave-the-code-better`, `whole-surface-of-a-change`. Run with `--fresh`, so no delta scoping against reviews 1 to 38 (none of which covers this file).
**Date:** 2026-12-27
**Reviewer:** 1 code-review agent + verify pass

## What was verified and how

| Check                                                                                        | Method                                                                                                                                                                                 | Result                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New tests and the happy-path test                                                            | `pnpm vitest run apps/api/src/auth-database.test.ts apps/api/src/account-linking.test.ts`                                                                                              | Passed, 6/6                                                                                                                                                                                               |
| API suite                                                                                    | `pnpm vitest run apps/api`                                                                                                                                                             | Passed, 68 files, 1703 passed, 1 expected fail                                                                                                                                                            |
| Typecheck, lint, private terms                                                               | `pnpm -s typecheck` in `apps/api`; `pnpm -s biome check apps/api/src/auth-database.test.ts`; `pnpm -s check:private` and `pnpm -s check:private --range origin/main..HEAD`             | All exit 0                                                                                                                                                                                                |
| Root `pnpm test`, `pnpm lint`, `pnpm typecheck`                                              | Not run                                                                                                                                                                                | The branch adds one test file and changes no source; the API suite, the API typecheck and Biome on the file stand in                                                                                      |
| Tautology oracle at `$BASE`                                                                  | Not meaningful                                                                                                                                                                         | The branch changes no source, so every new test passes at `$BASE` by design. The ticket's own oracle (done-when 3) is mutation of `updateKeepingTakenEmail`, run below                                    |
| Mutation: drop the `isTakenEmail` guard (always retry)                                       | Scratch worktree at HEAD, edit `apps/api/src/auth-database.ts:91`, run both files                                                                                                      | Test 1 red: "promise resolved { name: 'Renamed Holder' … } instead of rejecting"                                                                                                                          |
| Mutation: wrap the first error with no cause (`throw new Error('wrapped')`)                  | Same                                                                                                                                                                                   | Test 1 red: "expected undefined to be '22021'"                                                                                                                                                            |
| Mutation: swallow the second try's failure (`.catch(() => null)` on line 93)                 | Same                                                                                                                                                                                   | Test 2 red: "promise resolved null instead of rejecting"                                                                                                                                                  |
| Mutation: replace the second failure with the first (`catch { throw error }` around line 93) | Same                                                                                                                                                                                   | Test 2 red: identity check fails                                                                                                                                                                          |
| Mutation: drop the savepoint (line 89 runs `run(transaction, args)`)                         | Same                                                                                                                                                                                   | This file stays green; `account-linking.test.ts` "a refreshed address another user already holds…" goes red (`internal_server_error`). Covered elsewhere, dismissed below                                 |
| Mutation: `isTakenEmail` matches any 23505 (drop the constraint half, line 67)               | Same                                                                                                                                                                                   | All 6 tests stay green. Finding 2                                                                                                                                                                         |
| Mutation: wrap the first error keeping its cause (`new Error('wrapped', { cause: error })`)  | Same                                                                                                                                                                                   | Both new tests stay green. Minor, below                                                                                                                                                                   |
| Can test 2's row checks see a half save?                                                     | `sh docs/reviews/stillstats-671/repro/taken-email-half-saved-blind.sh` (swallows the second try's failure and replaces the rejection assertion, so only the row checks judge)          | Exit 1, "BLIND": row checks stay green. Finding 1                                                                                                                                                         |
| Finding 1's recommended helper                                                               | The same script with the helper from finding 1 swapped into a scratch copy of the test; the full file with that helper on correct code; `pnpm -s typecheck` in `apps/api` on that copy | Exit 0, "SEEN": "expected { name: 'Renamed Holder' … } to deeply equal { name: 'First Holder' … }". Correct code: 2/2 green. Typecheck exit 0                                                             |
| Finding 2's fix, first try                                                                   | A test that breaks `users_pkey` (`update: { id: otherUser.id, email: … }`) asserting code 23505 and the row unchanged, run against correct code and against the line 67 mutation       | Green on both: the retry without the email fails on the same constraint, so the brief requires a count of update calls                                                                                    |
| NUL byte refusal source                                                                      | Finder agent ran the adapter call against the harness database                                                                                                                         | `DrizzleQueryError` caused by Postgres `DatabaseError` 22021 (`mbutils.c`), raised at parameter bind. A driver that refused NUL itself would leave no code and turn test 1 red, so it cannot pass falsely |
| Isolation                                                                                    | Read `packages/database/test/harness.ts` and `global-setup.ts`                                                                                                                         | Each Vitest worker has its own database and each test rolls back. No sleeps, no filesystem work                                                                                                           |
| Public repository                                                                            | Read the diff                                                                                                                                                                          | `example.com` addresses and made-up IDs only                                                                                                                                                              |

**Overall:** The two tests do what the ticket's first half of each criterion asks: each goes red when the matching branch of `updateKeepingTakenEmail` is broken (5 mutations above). Two gaps remain, both LOW. Test 2's "nothing is half saved" checks cannot go red, because the injected failure fires before the second UPDATE reaches Postgres. And no test pins the constraint half of the taken-email guard. One comment is false. All three are cheap and in this ticket's scope, so fold them in before the PR.

## Approach decisions

- Failure injection for the second try: wrap the anonymous scope's transaction in a Proxy that counts `update` calls (savepoints included) and fails the second. Finding 1 keeps this helper and moves the failure to after the second UPDATE has run in Postgres, so the scope's rollback of a real write is what the row checks observe.
- "Passed on" means the same error object for an injected failure (`rejects.toBe`) and the Postgres SQLSTATE in the cause chain for a real refusal (`postgresCodeOf`). Kept as is.

## Confirmed Issues

### 1. Test 2's "nothing is half saved" checks cannot go red — LOW

- **Location:** `apps/api/src/auth-database.test.ts:62` (the injected throw), checks at `:122-131`, test name at `:104`
- **Attribution:** introduced (the file is new in `9726ade6`).
- **Real-world trigger:** none, this is a test gap. Today nothing can be half saved: the first try is refused by Postgres inside a savepoint, and the adapter's update is one `UPDATE … RETURNING` statement. The gap matters only if a later change lets a second try write and then fail while the scope keeps the write. LOW, capped: upgrade to MEDIUM if the user update ever becomes more than one statement (check `@better-auth/drizzle-adapter` `update` in `node_modules/.pnpm/@better-auth+drizzle-adapter@*/node_modules/@better-auth/drizzle-adapter/dist/index.mjs`, currently `db.update(table).set(values).where(...clause)` then `builder.returning()`).

**Evidence**

```ts
if (key === 'update') {
  return (...args: Parameters<DrizzleTransaction['update']>) => {
    updates += 1
    if (updates === 2) throw failure
    return target.update(...args)
  }
}
```
**Failure mode** — the throw fires when `update(table)` is called, before a builder exists, so the second try never sends SQL. With the second try's failure swallowed in `updateKeepingTakenEmail` and the rejection assertion taken out, the row checks stay green (`taken-email-half-saved-blind.sh`, exit 1). The test name and the ticket's done-when 2 claim a property these checks never observe, and the file has no `// Limits:` line saying so (`tests-state-a-rule`, "A test states its own limits"; precedent `apps/api/src/refused-values.test.ts:1`).

**Recommended fix** — let the second UPDATE run in Postgres, then fail:

```diff
               if (key === 'update') {
                 return (...args: Parameters<DrizzleTransaction['update']>) => {
                   updates += 1
-                  if (updates === 2) throw failure
-                  return target.update(...args)
+                  const builder = target.update(...args)
+                  if (updates !== 2) return builder
+                  const set = builder.set.bind(builder)
+                  return Object.assign(builder, {
+                    set: (values: Parameters<typeof set>[0]) => {
+                      const query = set(values)
+                      const { execute } = query
+                      return Object.assign(query, {
+                        execute: async (...run: Parameters<typeof execute>) => {
+                          await execute(...run)
+                          throw failure
+                        },
+                      })
+                    },
+                  })
                 }
               }
```
Then add a `// Limits:` header at the top of the file, in the shape of `refused-values.test.ts:1`, saying that the second try's failure is injected after its UPDATE has run rather than raised by Postgres, and that the harness runs each scope as a savepoint inside the test's transaction, so a scope that commits on a pooled connection in production is not what rolls back here. Update the helper's doc comment at `:44` to match ("the second update runs, then fails").

**Remediation brief**

- **Design intent:** `updateKeepingTakenEmail` (`apps/api/src/auth-database.ts:79-95`) tries the user update in a savepoint; on a 23505 on `users_email_unique` it retries in the outer scope transaction without `email` and `emailVerified`. Any error from the retry propagates, and `database.asAnonymous` (`anonymousScopeAdapter`, `:49-55`) rolls the scope back, which is what keeps a failed second try from leaving a write behind. The test should observe that rollback of a real write.
- **Full surface:** `apps/api/src/auth-database.test.ts:44` (helper doc comment), `:60-64` (the `update` trap), top of file (new `// Limits:` header). No production file changes.
- **Must preserve:** the counter still counts savepoint updates (the `transaction` trap at `:55-58` wraps the savepoint); test 2 still asserts `rejects.toBe(secondFailure)` and both rows unchanged; test 1 is untouched; `account-linking.test.ts` stays green. The drizzle query's `execute` is a per-instance arrow property (`drizzle-orm` `pg-core/query-builders/update.js`, `execute = (placeholderValues) => …`) and `then` calls `this.execute()`, which is why replacing it on the instance takes effect. The adapter calls `.where(…)` and `.returning()` after `.set`, and both return the same instance.
- **Do not touch:** the production code in `auth-database.ts` (no fault found); the savepoint (covered by `account-linking.test.ts`, dismissed below).
- **Proof:** `sh docs/reviews/stillstats-671/repro/taken-email-half-saved-blind.sh` exits 1 now and must exit 0 after the fix (it copies the working tree's test file into a scratch worktree at HEAD, so it reads an uncommitted fix too). Then `pnpm vitest run apps/api/src/auth-database.test.ts apps/api/src/account-linking.test.ts` green, and `pnpm -s typecheck` in `apps/api` exit 0.

### 2. No test pins the constraint half of the taken-email guard — LOW

- **Location:** `apps/api/src/auth-database.ts:67` (unpinned), tests at `apps/api/src/auth-database.test.ts:76-102`
- **Attribution:** pre-existing, untouched: `b10f780f` (`GHSA-mmqc-w2h8-c6c3: Find a Google account's user by its subject alone`) added `isTakenEmail` with only the happy-path test. Within #670's scope, done-when 1 ("a database error other than the taken email is passed on, with no second try"), which this branch meets with a 22021 only.
- **Real-world trigger:** none today. `users` holds only `users_pkey` and `users_email_unique` (`packages/database/drizzle/0002_better_auth.sql:39`, no other unique index on `users` in `packages/database/drizzle/*.sql`), and Better Auth never updates a user's `id`. LOW, capped: upgrade to MEDIUM when `users` gains another unique constraint, check `grep -n 'UNIQUE\|unique' packages/database/drizzle/*.sql | grep -i users`.

**Evidence**

```ts
if (code === '23505' && constraint === 'users_email_unique') return true
```
**Failure mode** — changing that line to `if (code === '23505') return true` keeps all 6 tests green (run above). A unique refusal on any other constraint would then be retried without the email, and no test would notice.

**Recommended fix** — a third test, `a unique refusal on a constraint other than the email is passed on, with no second try`: seed `firstUser` and `otherUser`, run `adapter.update` on `firstUser` with `update: { id: otherUser.id, email: 'auth-db-new@example.com', name: 'Renamed Holder' }` (Better Auth passes `id` through; Postgres refuses it on `users_pkey`), and assert the SQLSTATE is 23505, the row is unchanged, **and exactly one `update` call was made**. The count is load-bearing: without it the test stays green under the mutation, because the retry without the email fails on the same constraint (run above). Get the count by turning the Proxy into a helper that counts updates and fails on a chosen call, used by both test 2 and this test, rather than a second Proxy.

**Remediation brief**

- **Design intent:** only a 23505 on `users_email_unique` means "another user holds this address"; every other error must pass on unchanged after the first try. The retry exists only for the taken address.
- **Full surface:** `apps/api/src/auth-database.test.ts` (new test; the Proxy helper at `:44-73` generalised to count `update` calls and fail on an optional call number). No production change.
- **Must preserve:** tests 1 and 2 and their assertions; finding 1's post-write failure; the savepoint wrapping in the `transaction` trap.
- **Do not touch:** `isTakenEmail` itself (correct).
- **Proof:** with the new test in place, in a scratch worktree (`git worktree add --detach "$(mktemp -d)/t" HEAD`, `pnpm install --frozen-lockfile --offline`, copy the test file in), change `apps/api/src/auth-database.ts:67` to `if (code === '23505') return true` and run `pnpm vitest run apps/api/src/auth-database.test.ts`: the new test must go red on the update count. On unchanged code it must be green.

### 3. Comment hygiene — LOW (aggregated)

- `apps/api/src/auth-database.test.ts:7` — "Addresses no other test file uses: test files run in parallel against one database." → delete the line. Each Vitest worker gets its own database (`packages/database/test/global-setup.ts:89-95`, `harness.ts` `databaseUrlsOf`) and each test rolls back, so no address can collide. The same stale sentence sits in many other `apps/api/src/*.test.ts` files (for example `account-linking.test.ts:16`); those are outside this branch's path and belong in an issue.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- The savepoint at `auth-database.ts:89` is not pinned by this file — `account-linking.test.ts` goes red without it (run above), so it is covered.
- The NUL byte case could pass falsely if the driver changed — a driver-side refusal leaves no SQLSTATE and turns test 1 red; Postgres raises 22021 today (finder agent run).
- The `scope` spread keeps `enqueue` and `countJobs` bound to the unwrapped transaction — the code under test calls neither.
- The early-return branches of `updateKeepingTakenEmail` (a model other than `user`, no `email`) are not tested here — outside #670.
- Test 2 surfaces the second error, not the original taken-email error (`test-every-fallback-path`, "the original error still surfaces") — the taken email is an expected condition, and #670 asks for the second try's error explicitly.

## Minor / nits

- `auth-database.test.ts:95` `await expect(updating).rejects.toThrow()` is redundant with `:96`: a resolved promise would already fail the code check.
- `auth-database.test.ts:56-57` the `transaction` trap drops `transaction(callback, config?)`'s second argument. Nothing passes one today.
- `auth-database.test.ts:46-49` binds `asUser` and `asAdmin` one by one, where `refused-values.test.ts:84` spreads `...web`.
- Test 1 stays green if the first error is wrapped with its cause kept (run above). Whether that still counts as "passed on" is a judgement; asserting the top error is a `DrizzleQueryError` would pin it.

## Test quality

Tests added: 2 · green against `$BASE`: 2 (expected, the branch changes no source) · seen red under mutation: both (5 mutations, table above) · tautology shapes found: 1 partial (finding 1, the row checks of test 2) · no removal tests.

## Before opening the PR

- **CI readiness:** API suite, API typecheck, Biome on the file and both private-term checks green. Root `pnpm test` not run.
- **Commit hygiene:** the untracked `docs/reviews/stillstats-671/repro/taken-email-half-saved-blind.sh` and this doc go in with the review commit.
- **Likely reviewer asks:** why test 2's row checks exist if nothing can be half saved (finding 1); whether a unique refusal on another constraint is covered (finding 2).

## Verdict

Ready to open a PR, with no MEDIUM or higher finding. Findings 1 to 3 are LOW and in #670's own scope (done-when 1 and 2), and each is a small test-only change, so fixing them in this branch before the PR is recommended over a follow-up.

## Remediation — 2026-12-27

| Finding | Commit                                                   | Proof                                                                                  | Comments added                                          | Verify verdict      |
| ------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------- |
| 1 (LOW) | `a6da5707` The second update never ran                   | red→green: the preserved repro, exit 1 before and 0 after                              | the `// Limits:` header, 3 lines, and the helper's note | proved by execution |
| 2 (LOW) | `d816c076` No test held the constraint half of the guard | a new test, red on two updates in place of one with any 23505 counted as a taken email | the helper's note                                       | proved by execution |
| 3 (LOW) | `f866881b` A false comment on the shared database        | read                                                                                   | 0, 1 deleted                                            | read                |

## Approach decisions

- Findings 1 and 2: one helper counts the updates of an anonymous scope and can fail one of them after its UPDATE has run in Postgres. The review's finding 3 also names the same line in other test files, which this branch does not touch.
- The three fixes landed before the adversarial pass, so that pass reads the final tests.
