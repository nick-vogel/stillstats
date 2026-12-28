# Pre-PR review: stillstats#668 User quota after a database error, and joined reads at another user's limit (adversarial)

**Branch:** `stillstats-668-user-quota` vs `origin/main` (merge-base `b35c322f01886b8e086f7b05adb57b6c1ebb29af`, Merge pull request #820 from nick-vogel/stillstats-799-site-walk-lines)
**Reviewed at:** HEAD `df2a095804d9ffd470d6470eeef4d2baa797f361` (Merge branch 'main' into stillstats-668-user-quota), clean working tree at the start, 3 files total, +826 / -31 (`packages/youtube-gateway/src/youtube-gateway.ts`, `apps/api/src/user-quota.test.ts`, `docs/reviews/stillstats-668/pre-pr-review-1.md`)
**Reviewed against:** [stillstats#668](https://github.com/nick-vogel/stillstats/issues/668) and its three "Done when" criteria, `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`). Prior review docs were not read, as the adversarial pass requires.
**Date:** 2026-12-28
**Reviewer:** Claude Opus 5.5 (effort set by the dispatching session), adversarial pass

## What was verified and how

Every attack ran against real Postgres through the repo's test harness (`packages/database/test/harness.ts`) and `packages/fake-google`, from a vitest config beside the repro that reuses the repo's config and narrows `include` to the repro folder.

| Check                                                                             | Method                                                                                                                                                                                                                                                                         | Result                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Branch suite on HEAD                                                              | `pnpm exec vitest run apps/api/src/user-quota.test.ts`                                                                                                                                                                                                                         | 20 of 20 passed.                                                                                                                                                                                                                                                                     |
| A1: a mixed Data and Analytics wave whose Analytics shared reservation throws     | `readManyScoped` of `channelSnippet` and `channelTotals` with user limits `{ data: 1, analytics: 2 }`, the Analytics `quota_usage` row locked from another connection, `lock_timeout = '20ms'` on the reserving scope (3). Then the user's Data and Analytics shares read back | Held. The wave rejected with 55P03. Data then read `ok, quota_reserved` (1 of 1 left) and Analytics `ok, ok, quota_reserved` (2 of 2 left): both shares came back once, the Data share through `reserveInScope`'s `taken` and the Analytics share through `reserveUpTo`'s own catch. |
| A2: a wave's further-page reservation that throws inside `reserveSharedQuota`     | `uploads` with user limit `{ data: 3 }`; scope 4 (the second page's reservation) set to `transaction_read_only = on`, so its upsert throws 25006                                                                                                                               | Held. The read rejected with 25006. Afterwards `uploads` read `ok` and `channelSnippet` `quota_reserved`: exactly the page 1 unit stayed spent and the page 2 unit came back once.                                                                                                   |
| A3: one user asking for the same uncached read twice at once while at their limit | Held leader and tracked follower, both in the same user's scope, analytics limit 1 already spent                                                                                                                                                                               | Held. Both refused `quota_reserved`, no Google call, the shared count unchanged.                                                                                                                                                                                                     |
| A4: a follower joined to two reads of a leader with one unit left                 | The leader `readManyScoped` two `channelTotals` with 1 of 2 units left; a second user joins both                                                                                                                                                                               | Held. The leader got one `ok` and one `quota_reserved`. The follower got both, with 2 Google calls and 2 shared units in total. Afterwards the follower had exactly 1 of its 2 units left, so it paid only for the read the leader could not.                                        |
| A5: a leader at its own limit while the shared quota is spent                     | Leader at its limit, shared count set to 90,000 (the usable limit), follower with units joins                                                                                                                                                                                  | Held. Both refused, no Google call, the shared count stayed at 90,000. With the shared quota cleared, the follower's own share was intact and its next read was `ok`.                                                                                                                |
| A6: users with units left queued behind users at their limits, past the retry cap | 10 users on one channel with analytics limit 1. Users 0 to 7 spent their unit and users 8 and 9 have theirs. User 0 leads the same uncached read, held, then users 1 to 7 and 8 and 9 join it in that order                                                                    | **Broke.** The outcomes were right (8 refusals, 2 `ok`), but Google was asked twice and 2 shared units were spent for the one read. Finding 1.                                                                                                                                       |
| Attribution of A6                                                                 | `git log --oneline --reverse -S'maxCoalescedRetries' b35c322f..HEAD`, `git show b35c322f:packages/youtube-gateway/src/youtube-gateway.ts` at `runWave`                                                                                                                         | `maxCoalescedRetries` first appears in `e5c8634a` (stillstats#668 give a user's quota back after an error, and refuse nobody for another's limit). At the base a joined read never retried after a user-limit refusal.                                                               |

**Overall:** Both reservation functions give back a user's units exactly once when the shared reservation throws, on the caller's transaction path, in a wave's up-front reservation, and on a wave's further page. A follower with units gets its read behind a leader at its own limit, and nothing shared is spent on a user-limit refusal. One break: the cap of 8 coalesced retries lets two users with units, each queued behind 8 users at their limits, each pay for the same read. It needs ten users on one channel at the same moment, and no channel has a second user today, so it is LOW and a follow-up.

## Confirmed Issues

### 1. Past 8 coalesced retries, two followers with units left each pay for the same read — LOW

- **Location:** `packages/youtube-gateway/src/youtube-gateway.ts:1295` (`const allowCoalesce = retries < maxCoalescedRetries`), with `:1305` to `:1318` (the join or own loop, `if (allowCoalesce) inFlight.set(...)` at `:1316`), `:1597` (`callerScopedRefusal` with `outcome.userLimit`) and `:1638` (the retry)
- **Attribution:** Introduced by `e5c8634a` (stillstats#668 give a user's quota back after an error, and refuse nobody for another's limit). The cap and the user-limit retry are new. At the base `runWave(retryFromJoined, false)` already ran every retry uncoalesced, but only after a leader lost authority (`not_connected`, `consent_missing`). A user-limit refusal was then shared with the followers, which is the ticket's bug 2.
- **Real-world trigger:** None today. It needs at least ten users on one channel asking for the same uncached read at the same moment, eight of them at their own daily limit and joined ahead of the other two. The ticket says nothing adds a second person to a channel yet. LOW, capped: upgrade to MEDIUM if shared channels ship with many members per channel and per-user limits low enough that several members reach them on the same day. Check by counting members per channel (`select channel_id, count(*) from memberships group by 1 order by 2 desc limit 5`) and the share of users refused at their limit per day (the warn log "Refused a YouTube analytics API call at a user's daily limit").

**Evidence**

```ts
const allowCoalesce = retries < maxCoalescedRetries
...
const existing = allowCoalesce ? inFlight.get(flightKey) : undefined
if (existing && !seenFlights.has(existing)) {
  ...
} else {
  ...
  if (allowCoalesce) inFlight.set(flightKey, promise)
```

**Failure mode** - Each retry round, the first follower to resume becomes the new leader and the rest join it. When that leader is itself at its limit, it is refused and every follower retries again. A follower at its limit therefore costs every follower behind it one round. After 8 rounds `allowCoalesce` is false, so each remaining follower neither joins a flight nor registers one, and each pays for its own Google call. In A6 users 8 and 9, neither at a limit, each asked Google: 2 calls and 2 shared units for one read, against the ticket's third criterion ("a read is still never paid for twice when neither user is at a limit"). The cost is one unit per extra follower, and it repeats for each such read.

**Recommended fix** - A retrying follower whose own user has no units left for the read's API is refused on the spot and does not become the next leader. Users at their limit then stop forming the chain, and the cap stays as the backstop for a stream of leaders that lose authority. Sketch:

```diff
--- a/packages/youtube-gateway/src/user-quota.ts
+++ b/packages/youtube-gateway/src/user-quota.ts
@@ export interface UserQuota {
   refund(userId: string, api: YouTubeApi, quotaDay: string, units: number): void
+  left(userId: string, api: YouTubeApi, quotaDay: string): number
 }
@@ export function createUserQuota(limits: UserDailyLimits): UserQuota {
+    left(userId, api, quotaDay) {
+      const limit = limits[api]
+      if (limit === undefined) return Number.POSITIVE_INFINITY
+      if (day !== undefined && quotaDay < day) return 0
+      if (quotaDay !== day) return limit
+      return Math.max(0, limit - (spent.get(keyOf(userId, api)) ?? 0))
+    },
```

```diff
--- a/packages/youtube-gateway/src/youtube-gateway.ts
+++ b/packages/youtube-gateway/src/youtube-gateway.ts
@@ readManyThrough: the cache lookup scope
-      return { refusals, cachedByKey, now: tx.now }
+      const quotaDay = quotaDayOf(tx.now)
+      return { refusals, cachedByKey, now: tx.now, quotaDay, quotaOwner: await quotaOwnerOf(tx, quotaDay) }
@@ runWave: the join or own loop
         if (existing && !seenFlights.has(existing)) {
           seenFlights.add(existing)
           joined.push({ entry, flight: existing })
+        } else if (retries > 0 && atOwnLimit(entry[1].item.name)) {
+          const refused: AnyResult = { ok: false, refusal: 'quota_reserved' }
+          waveResults.set(entry[0], refused)
+          for (const index of entry[1].indices) {
+            const indexedItem = items[index]
+            results[index] = refused
+            if (indexedItem) {
+              timings[index] = { name: indexedItem.name, cache: 'miss', googleMs: 0, databaseMs: perItemDbMs }
+            }
+          }
         } else {
```

with, inside `readManyThrough`:

```ts
const atOwnLimit = (name: keyof Reads) =>
  cacheLookup.quotaOwner !== undefined &&
  userQuota.left(cacheLookup.quotaOwner, dataApiReads.has(name) ? 'data' : 'analytics', cacheLookup.quotaDay) < 1
```

The diff was laid against the current code line by line. It removes no line: the joined and owned branches are untouched, and the new branch runs only for `retries > 0` with no flight to join. The added `quotaOwnerOf` in the cache lookup costs one `accounts` query per user per quota day (it is cached in `quotaOwners`), and none in a channel scope, where it returns `undefined` with no query.

**Remediation brief**

- **Design intent:** A user's share is counted in memory (`createUserQuota`), checked first, and never refuses another user. Concurrent reads of one key share one Google call through `inFlight`, and a follower retries only when its leader's refusal belonged to the leader alone (lost authority, or its own limit). The retry must not let a follower at its own limit lead the next round, since its refusal ends that round for every follower behind it. `left` is a read of the in-memory count, never a reservation: the real check stays `reserveUpTo` / `reserveQuota` in the leader's wave.
- **Full surface:** `packages/youtube-gateway/src/user-quota.ts:10` to `:18` (interface) and `:23` onward (`createUserQuota`); `packages/youtube-gateway/src/youtube-gateway.ts:1188` to `:1210` (cache lookup scope, which returns what `runWave` reads), `:1305` to `:1318` (join or own loop), `:487` (`dataApiReads`, the API of a read). `packages/youtube-gateway/src/user-quota.test.ts` gets a unit case for `left` (limit unset, earlier day, new day, partly spent). `apps/api/src/user-quota.test.ts` gets the A6 case.
- **Must preserve:** Everything in `apps/api/src/user-quota.test.ts`, the describe "stillstats#668: database errors give user quota back once, and joined reads never inherit another user limit" above all: a follower with units still gets its read behind an at-limit leader (one Google call, one shared unit), a refusal by the shared quota is still shared with no second reservation (`follower.scopes()` stays 1), and two followers both at their limits are both refused with nothing shared spent. The first wave (`retries === 0`) never refuses on `left`: a user at their limit is refused by the reservation itself, so the existing refusal path and its warn log stay as they are. `maxCoalescedRetries` stays as the bound for a stream of leaders that lose authority. Background refreshes (`mode === 'refresh'`) run the same path.
- **Do not touch:** The `seenFlights` guard at `:1308` and the reservation functions `reserveQuota` and `reserveUpTo` (see Reviewed and Dismissed).
- **Failure of the fix itself:** `left` can be stale. A follower that read one unit left and then lost it to its own other request is refused by its reservation, its followers retry, and the cap still bounds the rounds. A follower refused on `left` is never wrongly refused, since a read needs at least one unit of its API. A multi-page read can still pass `left` and be refused on a later page, which falls back to the current retry path.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-668/repro/vitest.config.ts --root . retry-cap` from the repo root fails now with `{ googleCalls: 2, sharedSpent: 2 }` against `{ googleCalls: 1, sharedSpent: 1 }`, and must pass after the fix. Move the case into `apps/api/src/user-quota.test.ts` when it lands.

## Reviewed and Dismissed

- held: A1, a mixed Data and Analytics wave whose Analytics shared reservation throws gives back both shares once (repro run, then deleted).
- held: A2, a wave's further-page reservation that throws inside `reserveSharedQuota` gives back that page's unit once, and only that one (repro run, then deleted).
- held: A3, one user asking twice at once at their limit is refused twice with no Google call and nothing shared spent (repro run, then deleted).
- held: A4, a follower joined to two reads of a leader with one unit left pays only for the read the leader could not (repro run, then deleted).
- held: A5, a leader at its own limit while the shared quota is spent leaves the follower refused, the shared count unmoved and the follower's own share intact (repro run, then deleted).
- cleared: `youtube-gateway.ts:1308`, the `seenFlights` check. A leader removes its `inFlight` entries (`:1572`, `:1606`) before it resolves a flight, so a flight a follower has already seen is never in `inFlight` again, and the overwrite in the `else` branch cannot orphan a live leader.
- cleared: `youtube-gateway.ts:460`, the `RefusedCall` constructor telling a `RateLimit` from `{ userLimit }`. The only `rate_limited` construction (`:699`) passes an object literal with the `retryAfterSeconds` key, so `'retryAfterSeconds' in extra` holds even when Google sent no Retry-After.
- cleared: `youtube-gateway.ts:99`, the `CallQuota.reserve` return type change. Its only caller is `callsWithin` (`:663`), which maps all three answers. `reserveUpTo`'s optional `taken` has one caller, which always passes it (`:1447` and the line after).
- cleared: `youtube-gateway.ts:938`, the new `if (userGrant === 0) return 0`. It matches the base, where `reserveSharedUpTo` returns 0 for `want <= 0`. The `grant > 0` guard on `taken.push` at `:947` drops only a zero-unit entry whose refund was a no-op.
- cleared: `youtube-gateway.ts:1638`, a gate or probe entry that was joined and retried. `runWave` writes the retried results into the map it returns (`:1639`), so `gateMap` and `primaryMap` (`:1703`, `:1672`) see the follower's own result.
- cleared: worker reads in a channel's scope. `gateway.read` never touches `inFlight`, and `quotaOwnerOf` (`:581`) returns no owner for a channel scope, so the worker is never at a user limit and never leads or follows a user-limit retry.
- cleared: a rollback of the caller's transaction after a granted reservation on the `googleCalls` path keeps the user's units. The Google call was made by then, so the units were spent. The ticket covers a reservation that throws, and the branch's own test "a shared wave reservation that throws inside reserveUpTo..." relies on this behaviour to spend a unit.
- cleared: the quota day turning between a wave's reservation and its refund. `createUserQuota.refund` (`user-quota.ts:43`) ignores another day's units, unchanged by this branch.

## Verdict

One proven break, LOW: past the retry cap, two users with units left can each pay for one read (finding 1). It is a follow-up, not a merge blocker. No MEDIUM or higher break was found.
