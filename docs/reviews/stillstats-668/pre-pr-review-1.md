# Pre-PR review: stillstats#668 User quota after a database error, and joined reads at another user's limit

**Branch:** `stillstats-668-user-quota` vs `origin/main` (merge-base `cdcd52f673db873dabe37f62017d88915a032059`, Merge pull request #818 from nick-vogel/stillstats-817-revenue-placeholder-change-line)
**Reviewed at:** HEAD `e5c8634a36c0945e726cdfa20c0ecc0613492616` (stillstats#668 give a user's quota back after an error, and refuse nobody for another's limit), 0 uncommitted changes, 0 untracked files, 2 files total, +667 / -31
**Reviewed against:** [stillstats#668](https://github.com/nick-vogel/stillstats/issues/668), `AGENTS.md`, `.claude/rules/`, the global rules in `~/.claude/rules/` and `~/.claude/docs/review/rules/`, and commit `a1d039fe` (stillstats#804 say when added scopes were not stored, and refund a user once), which added `reserveInScope`. No plan or spec docs name this issue, and no earlier review of it exists.
**Date:** 2026-12-27
**Reviewer:** 1 code-review agent + verify pass (run with `--fresh`)

## What was verified and how

| Check                                                                                          | Method                                                                                                 | Result                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck                                                                                      | `pnpm --filter @creator-analytics/youtube-gateway --filter @creator-analytics/api typecheck`           | Passed                                                                                                                                                            |
| Lint                                                                                           | `pnpm exec biome check` on both files, `node lint/test-limits.mjs`                                     | Passed                                                                                                                                                            |
| Private terms                                                                                  | `pnpm check:private --range origin/main..HEAD`, with the maintainer's list present                     | Passed (exit 0)                                                                                                                                                   |
| Branch test file                                                                               | `pnpm exec vitest run apps/api/src/user-quota.test.ts` (real Postgres harness)                         | 20/20 passed                                                                                                                                                      |
| Full suite                                                                                     | `pnpm test`                                                                                            | 359 files, 8595 passed, 2 expected fail, 0 failed                                                                                                                 |
| Base oracle                                                                                    | Scratch worktree at `cdcd52f6` with the branch's `user-quota.test.ts` copied in                        | 5 of the 9 new tests fail at base (caller-transaction refund, joined user at leader's limit, multi-page, both three-user tests). 4 pass at base: see Test quality |
| Mutant: shared refusal marked as a user limit (`userLimit: true` at `youtube-gateway.ts:1109`) | HEAD gateway in scratch, mutated, test file run                                                        | "a refusal by the shared quota stays shared..." fails                                                                                                             |
| Mutant: no refund in `reserveUpTo`'s catch                                                     | Same                                                                                                   | "a shared wave reservation that throws inside reserveUpTo..." fails                                                                                               |
| Mutant: every leader result resolved as `retry: true`                                          | Same                                                                                                   | "neither joined user is at a limit", "stays shared", "three users... first at its limit" fail                                                                     |
| Mutant: `!seenFlights.has(existing)` removed                                                   | Same, run by this pass and independently by the finder agent                                           | 20/20 still pass (finding 1)                                                                                                                                      |
| Mutant: `maxCoalescedRetries = 1`                                                              | Run by the finder agent                                                                                | "three users... first at its limit" fails (coalescing on retry is tested; the cap's own path is not, finding 2)                                                   |
| Double or lost refund                                                                          | Read every path through `reserveQuota`, `reserveUpTo`, `reserveInScope`, `refundUserOnce` and `call()` | No path refunds twice or not at all (Dismissed)                                                                                                                   |
| Loop, deadlock, starvation in `runWave` retry                                                  | Read `runWave` (`youtube-gateway.ts:1347-1706`)                                                        | Recursion is at most 9 deep; `runOwned` never waits on `runJoined` (Dismissed)                                                                                    |
| Production run against real Google                                                             | Not run                                                                                                | Out of scope for a pre-PR review; the file's `// Limits:` header names the human step                                                                             |

**Overall:** Both defects the issue names are fixed and proved. The caller-transaction path now gives a user's units back when the shared reservation throws, and a joined reader with units left gets the read when its leader is refused at the leader's own limit, with one Google call for any number of waiting readers. The shared quota and single-payment guarantees hold under mutation. Two LOW findings and one comment fix remain, none of which blocks a PR.

## Approach decisions

- User units are refunded by exactly one owner: a catch inside `reserveQuota` and `reserveUpTo` while the shared reservation is in progress, and `reserveInScope`'s rollback refund (stillstats#804, `a1d039fe`) only for units pushed to `taken` after the shared reservation succeeded. Recommended fixes below keep that split.
- A joined read retries only on a caller-scoped refusal of its leader (`not_connected`, `consent_missing`, or a `RefusedCall` marked `userLimit`), never on a shared-quota refusal, and the retry coalesces onto one new leader through `inFlight`.

## Confirmed Issues

### 1. The `seenFlights` guard in `runWave` can never match, and the commit describes it as something it is not — LOW

- **Location:** `packages/youtube-gateway/src/youtube-gateway.ts:1350`, `:1367-1368`, `:1703`
- **Attribution:** Introduced. `git show cdcd52f6:packages/youtube-gateway/src/youtube-gateway.ts | grep -n seenFlights` finds nothing; `e5c8634a` adds it.
- **Real-world trigger:** None. It is dead code, so the cost is a reader's wrong model of how the retry is bounded, plus a latent hazard if a later change made it reachable.

**Evidence**

```ts
const existing = allowCoalesce ? inFlight.get(flightKey) : undefined
if (existing && !seenFlights.has(existing)) {
  seenFlights.add(existing)
  joined.push({ entry, flight: existing })
} else {
  ...
  if (allowCoalesce) inFlight.set(flightKey, promise)
```

**Failure mode** - A leader deletes its promise from `inFlight` before it resolves it, on the normal path (`:1631-1634` delete, then `ownedItem.resolve` at `:1660`) and on the error path (`:1665-1668` delete, then `resolve({ retry: true })` at `:1690`). A follower only retries after its flight resolved, so the promise it already joined is never in `inFlight` again, and `seenFlights.has(existing)` is always false. Removing the check leaves all 20 tests green (mutant run above). The commit message says "each caller tried at most once as a leader (seenFlights)", but the set records flights joined, not leaders. If the check ever did match, the else branch would `inFlight.set` over a live leader's entry and duplicate that Google call.

**Recommended fix**

```diff
     async function runWave(
       waveEntries: MissEntry[],
       retries = 0,
-      seenFlights = new Set<Promise<FlightResult>>(),
     ): Promise<Map<string, AnyResult>> {
...
-        if (existing && !seenFlights.has(existing)) {
-          seenFlights.add(existing)
+        if (existing) {
           joined.push({ entry, flight: existing })
...
-        const retried = await runWave(retryFromJoined, retries + 1, seenFlights)
+        const retried = await runWave(retryFromJoined, retries + 1)
```

**Remediation brief**

- **Design intent:** `inFlight` maps a channel's read key to the one promise every concurrent reader awaits. The owning wave removes its entry before resolving it, so a reader that retries can only meet a newer leader's promise. The retry is bounded by `maxCoalescedRetries`, not by remembering flights.
- **Full surface:** `youtube-gateway.ts:1350` (parameter), `:1367-1368` (check and add), `:1703` (recursive call). No other reference: `grep -n seenFlights packages/youtube-gateway/src/youtube-gateway.ts`.
- **Must preserve:** the delete-before-resolve order at `:1631-1634`/`:1660` and `:1665-1668`/`:1690`, and the `finally` delete at `:1692-1697`; `allowCoalesce` at `:1354`. Pinned by every `stillstats#668` test in `apps/api/src/user-quota.test.ts` and by `apps/api/src/scoped-quota-concurrency.test.ts`.
- **Do not touch:** the retry cap (finding 2 adds a test for it, it does not remove it).
- **Proof:** a removal, so there is no red state. After the change, `grep -n seenFlights packages/youtube-gateway/src/youtube-gateway.ts` finds nothing and `pnpm exec vitest run apps/api/src/user-quota.test.ts apps/api/src/scoped-quota-concurrency.test.ts` stays green. Put both outputs in the commit message.

### 2. The retry cap's direct-run path has no test — LOW

- **Location:** `packages/youtube-gateway/src/youtube-gateway.ts:462-466` (`maxCoalescedRetries`), `:1354` (`allowCoalesce = retries < maxCoalescedRetries`)
- **Attribution:** Introduced. At base the retry ran once with `allowCoalesce = false` (`git show cdcd52f6:packages/youtube-gateway/src/youtube-gateway.ts | grep -n "runWave(retryFromJoined, false)"`); the cap is new in `e5c8634a`.
- **Real-world trigger:** A caller has to lose the race to lead eight times in a row, each time behind a leader refused at its own limit or for its own authority. That needs many members on one channel, and nothing adds a second member yet (stillstats#668). LOW, capped: upgrade to MEDIUM once shared channels ship, check via `select channel_id, count(*) from memberships group by channel_id having count(*) > 1`.

**Evidence**

```ts
const maxCoalescedRetries = 8
...
const allowCoalesce = retries < maxCoalescedRetries
...
const existing = allowCoalesce ? inFlight.get(flightKey) : undefined
...
if (allowCoalesce) inFlight.set(flightKey, promise)
```

**Failure mode** - `test-every-fallback-path`: the path taken at the cap runs the read under the caller's own scope without joining or registering in `inFlight`. No test reaches it, so nothing shows that a caller at the cap still gets its read (or its own refusal) rather than hanging or inheriting another user's refusal. The finder's `maxCoalescedRetries = 1` mutant changed only the Google request count of an existing test, which proves the coalescing retry is tested but not what the cap path returns.

**Recommended fix** - Make the cap a `createYouTubeGateway` option, following `userDailyLimits` (already an option, set by the multi-page test at `apps/api/src/user-quota.test.ts:625-634`), default 8. Add a test beside "three users on one channel with the first at its limit ask Google once for the other two" (`user-quota.test.ts`) on a gateway built with a cap of 1: the first user at its limit leads, two members with units left join, the leader is refused. Assert the leader gets `{ ok: false, refusal: 'quota_reserved' }`, both members get `ok: true`, and Google was asked twice (each ran directly at the cap), with the shared units up by 2.

**Remediation brief**

- **Design intent:** a joined reader retries after each caller-scoped leader refusal, coalescing onto one new leader. The cap exists only to bound one reader's wait under a stream of failing leaders; past it, the reader stops coalescing and pays for its own read, which may duplicate a concurrent leader's Google call.
- **Full surface:** `youtube-gateway.ts:462-466` (constant), `:1354` (use), the `createYouTubeGateway` options type and destructuring (next to `userDailyLimits`), and the new test in `apps/api/src/user-quota.test.ts`.
- **Must preserve:** default behaviour with no option set (cap 8); the existing "three users..." tests' assertion of one Google call; `apps/api/src/scoped-quota-concurrency.test.ts`.
- **Do not touch:** the duplicate Google call at the cap is accepted design, not a defect (Dismissed, "Retry cap duplicates a call").
- **Proof:** the new test fails if `allowCoalesce` is forced to `true` at `:1354` (the members coalesce, Google is asked once, the count assertion fails) and passes on the fix. Run `pnpm exec vitest run apps/api/src/user-quota.test.ts -t "cap"`.

### 3. Comment hygiene — LOW (aggregated)

- `packages/youtube-gateway/src/youtube-gateway.ts:1343-1345` - "waiting followers retry and coalesce onto one new leader instead of inheriting the leader's failure or duplicating the Google call." → "waiting followers retry and coalesce onto one new leader instead of inheriting the leader's failure. A leader refused on a later page has already paid for its earlier pages, so the new leader pays for them again, and a reader past `maxCoalescedRetries` runs on its own." (The old text claims no Google call is ever repeated; the multi-page test's path and the cap path both repeat one.)

## Needs Further Investigation

### A. "when both joined users are at their limits, both are refused and nothing shared is spent" may not be able to fail

It passes at base, and no mutant run turned it red. What would confirm it guards something: a mutant in which the retrying follower's reservation skips its own user limit (for example, `reserveQuota` at `youtube-gateway.ts:889` checking the limit only when `taken === undefined`, so the wave's per-call path skips it) should make it fail with a Google call and a shared unit spent. If no such mutant turns it red, the existing solo user-limit tests already cover the rule and it can be deleted.

## Reviewed and Dismissed

- Double refund between the new catches and `reserveInScope` - units go into `taken` only after the shared reservation succeeds (`:904`, `:935`), and the catches run only when it throws, so each unit has one refund owner.
- `call()` (`:662`) passes no `taken`, so a caller transaction that rolls back after a granted reservation leaves the user's units spent - Google was called, and `reserveInScope`'s comment states the in-memory share is not undone by rollback. Test 2's setup (`user-quota.test.ts:503-512`) relies on this and needs the rollback so the outer test transaction holds no `quota_usage` row lock.
- `if (userGrant === 0) return 0` in `reserveUpTo` - `reserveSharedUpTo` already returns 0 for `want <= 0` (`:999`), and the old zero-unit `taken` entry refunded nothing.
- `RefusedCall` telling a `RateLimit` from `{ userLimit }` by `'retryAfterSeconds' in extra` - `RateLimit` has exactly that key (`:133-135`), every `rate_limited` construction passes it (`:704`, `:1156`), and no `RefusedCall` is built outside this file.
- Leader at its own limit - still gets `quota_reserved`: its result is set before `resolve({ retry: true })`.
- Later-page refusal repays page 1 - allowed by the issue's third criterion, which covers only reads where neither user is at a limit. Only the comment is wrong (finding 3).
- Retry cap duplicates a call - accepted design at the cap, the price of bounding the wait.
- Deadlock or infinite retry - `runOwned` resolves its flights without awaiting `runJoined`, and recursion stops at the cap.
- `lock_timeout = '20ms'` as a real-time wait - the competing lock is held until released, so the timeout always fires; no flake window.

## Minor / nits

- `youtube-gateway.ts:918` - `reserveUpTo`'s `taken` became optional, though its only caller (`:1506-1507`) always passes it. Required, it stops a later caller from silently losing the rollback refund.
- `user-quota.test.ts:407` - `role: 'member' as 'owner'` hides a role the schema type (`packages/database/src/channels.ts:57`) does not allow. The test has to seed a second member nothing can create yet; `as never` with no claim about the value reads more honestly.
- `user-quota.test.ts:422` (`scopes === 2`) and `:519` (`current === 3`) tie the tests to the gateway's internal scope order. If that order changes, test 2 waits on the held lock until Vitest's timeout instead of failing with a clear assertion.
- `user-quota.test.ts:616` - the multi-page test asserts neither Google's request count nor the shared units, so the repaid page 1 is not pinned.
- `user-quota.test.ts:564` - "Exhaust the leader's 2 Analytics units first." restates the loop below it.

## Test quality

Tests added: 9 · green against `$BASE`: 4 · tautology shapes found: 0 (no mocked unit, no self-computed expectation, no call-shaped or prose assertion, no removal test).

- "a shared wave reservation that throws inside reserveUpTo gives the user units back once, not zero or twice" (`:491`) passes at base because base already refunded the wave path through `reserveInScope` (`a1d039fe`, stillstats#804, merged after #668 was filed). So the `reserveUpTo` half of the issue's first criterion had no defect left to fail on; only `call()` leaked. The test does guard the new catch: removing it turns the test red. Keep it.
- "when neither joined user is at a limit..." (`:698`) and "a refusal by the shared quota stays shared..." (`:796`) pass at base by design, since the issue's third criterion asks to preserve that behaviour. Both go red under mutants of the new retry. Keep them.
- "when both joined users are at their limits..." (`:736`): see Needs Further Investigation A.

## Before opening the PR

- **CI readiness:** typecheck, lint, `check:private` and the full suite pass locally.
- **Commit hygiene:** one commit. The commit message's "each caller tried at most once as a leader" describes `seenFlights` wrongly (finding 1), and its first paragraph implies both functions leaked; the PR body should say only the caller-transaction path did, since #804 closed the wave path.
- **Likely reviewer asks:** why the cap is 8 and how it is tested (finding 2); why test 2 passes on main.

## Verdict

Ready to open a PR, with follow-ups. No finding is MEDIUM or higher. Findings 1 to 3 are LOW and can be fixed on this branch before the PR or carried by a follow-up collector. The issue's three criteria hold: criterion 1 is met on the path that still leaked, criterion 2 is proved red at base and green at HEAD, and criterion 3 holds under mutation.
