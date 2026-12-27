# Pre-PR review: stillstats#671 sign-in update failure tests (adversarial)

**Branch:** `stillstats-671-taken-email-tests` vs `origin/main` (merge-base `220741bfee4530381874c1c7ca98c8950a693b93`, Merge pull request #807 from nick-vogel/stillstats-671-log-values)
**Reviewed at:** HEAD `5e397cb4c1624298e33d17a04d159c219e122820` (stillstats#671 record what each finding's fix changed), clean checkout, 3 files, +396 / −0
**Files:** `apps/api/src/auth-database.test.ts` (+194), `docs/reviews/stillstats-671/pre-pr-review-39.md` (+167), `docs/reviews/stillstats-671/repro/taken-email-half-saved-blind.sh` (+35). The last two are review records, excluded from the attacks.
**Reviewed against:** stillstats#670 under #671, `tests-can-go-red`, `tests-state-a-rule`, `testing`, `row-level-security-tests`, ADR 0002
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                                  | Method                                                                                                                                              | Result                                                                                                                                                                               |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Checkout and scope                                     | Checked origin, AGENTS.md, branch ancestry, ticket, callers and diff                                                                                | Stillstats checkout. Only the tests changed outside review records.                                                                                                                  |
| Project suite                                          | `pnpm test`                                                                                                                                         | 357 files passed, 8,961 tests passed and 2 expected failures. Default Node 26.3.0 was above the project's supported range. Focused checks and both saved probes ran on Node 24.22.1. |
| Baseline                                               | `pnpm exec vitest run --no-cache apps/api/src/auth-database.test.ts apps/api/src/account-linking.test.ts` on Node 24.22.1 with the Postgres harness | 7/7 passed                                                                                                                                                                           |
| A. Repeat the original update after a non-unique error | Run the same arguments again after the savepoint rolls back                                                                                         | Broke, 7/7 passed despite two refusals. Finding 1                                                                                                                                    |
| B. Resolve with a unique error                         | Return the non-email conflict to the caller as a value                                                                                              | Broke, 7/7 passed. Finding 2                                                                                                                                                         |
| C. Preserve a write after a failed retry               | Catch inside the anonymous scope and rethrow after it returns                                                                                       | Held, line 154 saw the changed name                                                                                                                                                  |
| D. Hide the second error                               | Rethrow the original conflict when the retry fails                                                                                                  | Held, line 153 rejected the first error                                                                                                                                              |
| E. Broaden the conflict check                          | Accept every 23505 as a taken address                                                                                                               | Held, line 187 counted two attempts                                                                                                                                                  |
| F. Drop the address for every error                    | Remove the guard entirely                                                                                                                           | Held, the malformed address case resolved and the primary key case counted two attempts. Both tests failed                                                                           |
| G. Swallow unrelated errors                            | Return null on a non-email failure                                                                                                                  | Held, both non-email tests failed                                                                                                                                                    |
| H. Skip the retry                                      | Always rethrow the first update error                                                                                                               | Held, the retry failure test and the sign-in success test both failed                                                                                                                |
| I. Cross-test interference                             | Trace fixture IDs, counters, worker databases and scope scheduling                                                                                  | Cleared, per-test rollback and independent counters                                                                                                                                  |

**Overall:** Postgres refused both real fixture updates as expected. Each non-email test checks a different half of the rule. Both need to prove that the adapter rejects after exactly one attempt. The production adapter is unchanged and neither probe demonstrates a live sign-in failure.

## Confirmed Issues

### 1. The malformed address test passes when the adapter repeats the failed update — MEDIUM

- **Location:** `apps/api/src/auth-database.test.ts:110-132`
- **Attribution:** Introduced. `git show 220741bf:apps/api/src/auth-database.test.ts` found no file. `git log --reverse -S'postgresCodeOf(caught)' 220741bf..HEAD -- apps/api/src/auth-database.test.ts` first shows `9726ade6` (stillstats#670 cover a sign-in update that fails).
- **Real-world trigger:** A maintainer adds a general retry for database failures outside the unique-conflict handler and runs the sign-in suite. The branch's own test data reproduces the missed retry. MEDIUM for the missing #670 check. A higher rating would require observing a repeated write on the unchanged sign-in path.

**Evidence** (selected lines)

```ts
const adapter = anonymousScopeAdapter(web)({})
const caught = await updating.catch((error: unknown) => error)
await expect(updating).rejects.toThrow()
expect(postgresCodeOf(caught)).toBe('22021')
```

**Failure mode**

The probe sent the original arguments twice. It printed `two failures 22021 22021` and all seven tests passed. Both attempts failed before saving a row. The final SQLSTATE and unchanged name therefore proved nothing about the number of tries. The primary key test never entered this non-unique branch.

**Recommended fix**

Use the same counter as the primary key test and keep the rejection, code and row checks.

```diff
-    const adapter = anonymousScopeAdapter(web)({})
+    const watched = watchAnonymousUpdates(web)
+    const adapter = anonymousScopeAdapter(watched.web)({})
@@
     expect(postgresCodeOf(caught)).toBe('22021')
+    expect(watched.updates()).toBe(1)
```

**Remediation brief**

- **Design intent:** The adapter opens a savepoint for a user update that includes an email. Only the email conflict allows a retry. The existing observer counts updates inside and outside that savepoint.
- **Full surface:** Change the adapter setup at line 111 and assertion block at 126-128. Reuse lines 71-104 and mirror 170-171 and 187 in the same file. The helper is local. `apps/api/src/auth.ts:56` wires the production adapter and `apps/api/src/auth-database.ts:85-94` owns the retry.
- **Must preserve:** Keep the real invalid text, the real Postgres rejection, SQLSTATE 22021 and the read through the original web handle. If the observer misses the savepoint or the query fails for a different reason, the count or SQLSTATE must fail.
- **Do not touch:** The injected failure and row checks at 135-164 caught the partial save and wrong error in C and D. Keep the existing success case in `apps/api/src/account-linking.test.ts:104`.
- **Proof:** `bash docs/reviews/stillstats-671/repro/taken-email-error-contract.sh repeat` exits 1 now. After the fix it should exit 0 when the test reports two attempts instead of one. Run the unmodified baseline again.

### 2. The primary key test accepts an error returned as a successful result — MEDIUM

- **Location:** `apps/api/src/auth-database.test.ts:173-187`
- **Attribution:** Introduced. The same base lookup found no file. The same `git log -S` search shows the second occurrence added in `d816c076` (stillstats#670 pre-PR review 39 finding 2: unique constraint unpinned).
- **Real-world trigger:** A maintainer changes handling of unique conflicts to return the caught error instead of throwing it. The adapter caller sees fulfillment and the existing test stays green. MEDIUM for the missed rejection contract in this sign-in suite. No live sign-in producing a primary key conflict was demonstrated.

**Evidence**

```ts
      .catch((error: unknown) => error)

    expect(postgresCodeOf(caught)).toBe('23505')
    expect(watched.updates()).toBe(1)
```

**Failure mode**

The probe printed `returned users_pkey` and all seven tests passed. A fulfilled error passes through the catch unchanged. Its cause still has SQLSTATE 23505, one attempt ran and neither row changed. A caller waiting for rejection never receives one.

**Recommended fix**

Keep the original promise and check its rejection as the first test already does. Keep the error inspection separate.

```diff
-    const caught = await adapter
-      .update({
+    const updating = adapter.update({
@@
-      })
-      .catch((error: unknown) => error)
+    })
+    const caught = await updating.catch((error: unknown) => error)

+    await expect(updating).rejects.toThrow()
     expect(postgresCodeOf(caught)).toBe('23505')
```

**Remediation brief**

- **Design intent:** The caller must receive a rejected promise for a non-email unique violation. A returned error object and a thrown error can carry identical Postgres details.
- **Full surface:** Reformat the unchanged update payload at 175-182 with its call at 173-184. Add the rejection assertion before 186, following 115-127. Keep the cause walk at 39-45 and the caller boundary at `apps/api/src/auth-database.ts:49-55` intact.
- **Must preserve:** Issue one update against the two real fixtures. Observe the same promise twice, retain the SQLSTATE, single attempt and stored row assertions. A different rejection must still fail the code check. A retry must still fail the count as in E.
- **Do not touch:** The guard at `apps/api/src/auth-database.ts:64-70` and the success case at `apps/api/src/account-linking.test.ts:104` are covered by E and H.
- **Proof:** `bash docs/reviews/stillstats-671/repro/taken-email-error-contract.sh resolve` exits 1 now. After the fix it should exit 0 when the test reports fulfillment instead of rejection. Run the unmodified baseline again.

## Reviewed and Dismissed

- held: C. Moving the rethrow outside the scope left “Renamed Holder” visible to the real row reader and failed the rollback test.
- held: D. Substituting the first error failed the identity assertion on the second.
- held: E. Retrying every unique conflict tripped the observer on the primary key.
- held: F. Removing the guard let the invalid address retry succeed without the address and retried the primary key collision. Both tests went red.
- held: G. Returning null failed the rejection and SQLSTATE checks in the two respective tests.
- held: H. Removing the retry broke both the injected failure case and the successful sign-in case.
- cleared: I. `apps/api/src/auth-database.test.ts:75` allocates each counter locally. `packages/database/test/harness.ts:90-104` serializes scopes and rolls back each test. `packages/database/test/global-setup.ts:84-99` separates workers. No parallel writer is under test.

## Verdict

Two MEDIUM merge blockers, zero CRITICAL, HIGH or LOW findings. Close both gaps in the tests and rerun both probes and the unchanged suite before merging.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                                     | Proof                                                                                                                    | Comments added | Verify verdict      |
| ---------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------------- |
| 1 (MEDIUM) | `c7ad9a7b` stillstats#670 pre-PR review 40 finding 1: malformed address test misses repeated updates       | red→green: `bash docs/reviews/stillstats-671/repro/taken-email-error-contract.sh repeat` (exit 1 before, exit 0 after)   | 0              | proved by execution |
| 2 (MEDIUM) | `30329ff4` stillstats#670 pre-PR review 40 finding 2: primary key test accepts resolved errors             | red→green: `bash docs/reviews/stillstats-671/repro/taken-email-error-contract.sh resolve` (exit 1 before, exit 0 after)  | 0              | proved by execution |

## Approach decisions

- Non-email error contract in `apps/api/src/auth-database.test.ts`: both non-email refusal tests (malformed address 22021 and non-email unique constraint 23505) wrap `web` with the existing `watchAnonymousUpdates` helper to assert `watched.updates() === 1` and hold the unawaited `adapter.update(...)` promise to assert `await expect(updating).rejects.toThrow()` before inspecting `postgresCodeOf(caught)` and the unchanged row, mirroring each other's existing half.
