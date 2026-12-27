# Pre-PR review: stillstats#804 Answer truthfully when adding scopes stores nothing, and give quota back once

**Branch:** `stillstats-804-scopes-and-refund` vs `origin/main` (merge-base `220741bfee4530381874c1c7ca98c8950a693b93`, "Merge pull request #807 from nick-vogel/stillstats-671-log-values")
**Reviewed at:** HEAD `a1d039fe369b6c3d5a2954973848425ac3c9f5ef` ("stillstats#804 say when added scopes were not stored, and refund a user once") + 0 files with uncommitted changes, 0 untracked files, 5 files total, +406 / −18
**Reviewed against:** [stillstats#804](https://github.com/nick-vogel/stillstats/issues/804), `AGENTS.md`, global rules in `~/.claude/rules/`, reviewer rubric in `~/.claude/docs/review/rules/`, repository rules in `.claude/rules/` (`public-repository`, `testing`, `row-level-security-tests`, `youtube-test-limits`), `CONTEXT.md`, and ADRs 0002 and 0003. Fresh review (`--fresh`); no earlier review or separate plan doc exists for this ticket.
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                           | Method                                                                                                                                                                                                                                                                                                                                               | Result                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Working surface & SHAs          | Verified remote (`nick-vogel/stillstats`), merge-base `220741bf`, HEAD `a1d039fe`, clean tree, full diff across all 5 files, and `git cat-file -t` on both SHAs.                                                                                                                                                                                     | 1 commit, 5 files (+406 / −18), 0 uncommitted or untracked files before writing this review.                                                                                                                                                                                                                        |
| Token vault & callers           | Audited `addScopes`, all callers (`giveRevenueConsent`, `/api/channels/connect/callback`, web landing handling), RLS policies on `connections` and `connection_identifiers`, and every other write to `connections` in `packages/token-vault/src/token-vault.ts`.                                                                                    | `addScopes` and its callers hold. Sibling `attach` (`token-vault.ts:991`) has the same silent-ok race on concurrent revocation (Finding 1).                                                                                                                                                                         |
| Quota reservation & refund      | Audited `reserveInScope`, `reserveQuota`, `reserveUpTo`, `refundQuota`, `refundSharedQuota`, `refundUserOnce`, `mapBounded`, `createUserQuota`, and every caller of `gateway.read`/`readScoped`/`readManyScoped`/`existingVideos`/reporting methods across `apps/` and `packages/`.                                                                  | Wave reservation rollbacks, post-wave flush failures, fallback refund failures, and multi-page rollbacks all refund the user's share once and keep shared quota consistent.                                                                                                                                         |
| Type check, lint, private terms | Ran `pnpm typecheck`, `pnpm lint` (`biome check . && node lint/test-limits.mjs`), and `pnpm check:private --range origin/main..HEAD` on Node `v26.3.0` (outside `package.json`'s `>=24.22.1 <25`; Node 24 is not installed in this environment).                                                                                                     | All three exited 0. Biome reported 136 pre-existing warnings and 3 infos across untouched files; 0 diagnostics on this branch's 5 files and on `docs/reviews/stillstats-804/repro/`. `youtube-test-limits` manual check caught a missing human step in `apps/api/src/revenue-consent-race.test.ts:1-4` (Finding 2). |
| Targeted Postgres suites        | Ran `pnpm exec vitest run` over `revenue-consent-race.test.ts`, `user-quota.test.ts`, `revenue-consent.test.ts`, `token-vault.test.ts`, `packages/youtube-gateway/src/user-quota.test.ts`, `scoped-reads.test.ts`, `scoped-quota-concurrency.test.ts`, `connect.test.ts`, and `fake-google.test.ts` on Testcontainers Postgres (Node `v26.3.0`).     | 9 files passed: 142 passed, 1 expected fail (`token-vault.test.ts` pre-existing `test.fails`), 0 failures.                                                                                                                                                                                                          |
| Tautology audit (Phase 4.5)     | Loaded `$BASE` versions of `packages/token-vault/src/token-vault.ts` and `packages/youtube-gateway/src/youtube-gateway.ts` via a scratch Vitest `load` plugin in `mktemp -d` and ran `revenue-consent-race.test.ts` and `user-quota.test.ts`; then mutated HEAD to drop `mine.units = 0` in `reserveQuota` and ran the single base-passing new case. | 8 of 9 new cases failed with assertion errors against `$BASE`. The 9th (`refused by the shared quota`) passed at `$BASE` and failed under the `mine.units = 0` mutation (`['ok', 'ok']` vs `['ok', 'quota_reserved']`). 0 removal tests, 0 tautologies.                                                             |
| Reconnect `attach` race repro   | Executed `pnpm exec vitest run --config docs/reviews/stillstats-804/repro/attach-race.config.mts` against real Postgres on HEAD.                                                                                                                                                                                                                     | Failed as predicted: reconnect landed on `connected=1` instead of `connect_error=channel_disconnecting` while `connections.status` remained `revoked` with old tokens and identifiers unchanged.                                                                                                                    |
| Not run                         | Full base checkout (`git worktree add` stays out of non-Claude runs; base files read via `git show`), full workspace `pnpm test`, `pnpm test:tooling`, `pnpm test:evals`, `pnpm build` (only `apps/web`, `apps/site`, `apps/extension` have build scripts; none were touched), `pnpm test:browser`, and Node `24.22.1` runtime verification.         | Record before merge: run the full suite, typecheck, lint, and build on Node `24.22.1`.                                                                                                                                                                                                                              |

**Overall:** Both fixes requested by stillstats#804 (`addScopes` answering `connection_revoked` on a concurrent revocation, and wave quota rollbacks/failures refunding a user's in-memory share once) hold under inspection, real-Postgres tests, and base-oracle mutation checks. However, auditing the whole surface in `packages/token-vault/src/token-vault.ts` exposed the exact same silent-ok race in sibling `attach` 13 lines above `addScopes`, proved by execution to land a revoked reconnect on `connected=1` with nothing stored (Finding 1, MEDIUM). One new fake-Google test file also omits the human step in its `// Limits:` header (Finding 2, LOW). Fix Finding 1 before opening the PR.

## Approach decisions

- Return `{ ok: true } | { ok: false; refusal: 'connection_revoked' }` from `TokenVault.attach` when `written.length === 0`, mirroring `TokenVault.addScopes` at `packages/token-vault/src/token-vault.ts:1005-1007`. Map that refusal in `Accounts.claimChannel` (`packages/accounts/src/accounts.ts:121-125`) to `{ ok: false, refusal: 'channel_disconnecting' }` before enqueuing `ensureReportingJob`, matching the non-racy path in `apps/api/src/connect.test.ts:141-156`.
- The reconnect race tests sit in `apps/api/src/revenue-consent-race.test.ts` beside the revenue consent ones and share its `revokedDuring` helper, which now takes the write to wait for (`insert into` or `update`), so the suite migrates no second database.

## Confirmed Issues

### 1. `attach` silently succeeds when a concurrent revocation makes its upsert match no row, landing a reconnect on `connected=1` with nothing stored — MEDIUM

- **Location:** `packages/token-vault/src/token-vault.ts:242-248,967-992` and `packages/accounts/src/accounts.ts:115-127`
- **Attribution:** Pre-existing, untouched. `git show 220741bf:packages/token-vault/src/token-vault.ts | grep -n -C 3 'written.length'` shows line 991 (`if (written.length > 0) await storeIdentifiers(tx, channelId, tokensOf(grant))`) already present at `$BASE`, and `git log --oneline --reverse -S'written.length' 220741bf..HEAD` is empty. Flagged here under `whole-surface-of-a-change` (same file, 13 lines above `addScopes`, identical `if (<rows>.length > 0) await storeIdentifiers(...)` silent-ok pattern) and rated MEDIUM because it is an auth/revocation defect with a real user path (auth findings with a real user path are never LOW).
- **Real-world trigger:** A creator reconnects an already-connected channel (`GET /api/channels/connect/callback`) while a Google RISC security event (`markRevokedByGoogle`) or an in-app disconnect commits concurrently between `claim_channel` and `vault.attach`'s `INSERT ... ON CONFLICT DO UPDATE`. The creator is redirected to `/app?connected=1` and `ensureReportingJob` is enqueued even though the connection stayed `revoked`, nothing was stored, and the channel is queued for deletion.

**Evidence**

`packages/token-vault/src/token-vault.ts:981-992`:

```ts
      const written = await tx.sql
        .insert(connections)
        .values({ channelId, ...connection })
        // A revoked connection stays revoked: its channel is waiting for its deletion (#14).
        .onConflictDoUpdate({
          target: connections.channelId,
          set: connection,
          setWhere: eq(connections.status, 'active'),
        })
        .returning({ channelId: connections.channelId })
      if (written.length > 0) await storeIdentifiers(tx, channelId, tokensOf(grant))
    },
```

`packages/accounts/src/accounts.ts:120-126`:

```ts
      if (claimed.channelId === null) return { ok: false, refusal: claimed.outcome }
      await vault.attach(tx, claimed.channelId, grant)
      // A job, not a Google call here, so a Reporting API outage never fails a connect; the job
      // exists only if the connection commits, and the daily roster retries a failed one.
      await tx.enqueue('ensureReportingJob', { channelId: claimed.channelId })
      return { ok: true, channelId: claimed.channelId, created: claimed.outcome === 'created' }
```

**Failure mode**

In `docs/reviews/stillstats-804/repro/attach-race.test.ts`, a worker transaction runs `markRevokedByGoogle` (taking the row lock on `connections`, setting `status = 'revoked'`, creating a deletion request, and deleting `memberships`), while a reconnect (`connect(browser)`) passes `claim_channel` (`outcome = 'held'`) and blocks on `INSERT INTO "connections" ... ON CONFLICT DO UPDATE ... WHERE connections.status = 'active'`. Once revocation commits, Postgres EvalPlanQual evaluates `status = 'active'` as false and returns `written = []`. `attach` skips `storeIdentifiers` and returns `void`; `claimChannel` enqueues `ensureReportingJob` and returns `{ ok: true, channelId, created: false }`; `/api/channels/connect/callback` redirects to `/app?connected=1` instead of `/app?connect_error=channel_disconnecting`, while the stored connection stays `revoked` with the previous tokens and identifiers untouched.

**Recommended fix**

```diff
--- a/packages/token-vault/src/token-vault.ts
+++ b/packages/token-vault/src/token-vault.ts
@@ -245,7 +245,11 @@ export interface TokenVault {
    * connection scopes, and a revenue scope only when the active connection already held it. Each
    * scope the connection held keeps the time it was granted. A refusal changes nothing.
    */
-  attach(tx: Scoped<'user'>, channelId: string, grant: IdentifiedGrant): Promise<void>
+  attach(
+    tx: Scoped<'user'>,
+    channelId: string,
+    grant: IdentifiedGrant,
+  ): Promise<{ ok: true } | { ok: false; refusal: 'connection_revoked' }>
@@ -988,7 +992,9 @@ export function createTokenVault({
           setWhere: eq(connections.status, 'active'),
         })
         .returning({ channelId: connections.channelId })
-      if (written.length > 0) await storeIdentifiers(tx, channelId, tokensOf(grant))
+      if (written.length === 0) return { ok: false, refusal: 'connection_revoked' }
+      await storeIdentifiers(tx, channelId, tokensOf(grant))
+      return { ok: true }
     },
--- a/packages/accounts/src/accounts.ts
+++ b/packages/accounts/src/accounts.ts
@@ -118,7 +118,8 @@ export function createAccounts({ vault }: { vault: TokenVault }): Accounts {
       const [claimed] = rows
       if (!claimed) throw new Error('claim_channel returned no row')
       if (claimed.channelId === null) return { ok: false, refusal: claimed.outcome }
-      await vault.attach(tx, claimed.channelId, grant)
+      const attached = await vault.attach(tx, claimed.channelId, grant)
+      if (!attached.ok) return { ok: false, refusal: 'channel_disconnecting' }
       // A job, not a Google call here, so a Reporting API outage never fails a connect; the job
       // exists only if the connection commits, and the daily roster retries a failed one.
       await tx.enqueue('ensureReportingJob', { channelId: claimed.channelId })
```

**Remediation brief**

- **Design intent:** `TokenVault.attach` stores a connect grant for a new channel or replaces tokens on an active connection during reconnect, never reviving a revoked connection whose channel is awaiting deletion. When `INSERT ... ON CONFLICT DO UPDATE ... WHERE connections.status = 'active'` matches no row, `attach` must report `{ ok: false, refusal: 'connection_revoked' }` without writing identifiers, mirroring `addScopes`. `Accounts.claimChannel` treats that refusal as `channel_disconnecting` (the same outcome `claim_channel` already produces when revocation committed slightly earlier), skips enqueuing `ensureReportingJob`, and lets `/api/channels/connect/callback` redirect to `/app?connect_error=channel_disconnecting`.
- **Full surface:**
  - `packages/token-vault/src/token-vault.ts:242-248` (`TokenVault.attach` type and JSDoc)
  - `packages/token-vault/src/token-vault.ts:967-992` (`attach` implementation)
  - `packages/accounts/src/accounts.ts:115-127` (`claimChannel`, the only production caller of `attach`)
  - `packages/token-vault/src/token-vault.test.ts:136-143,967-983` (assert `{ ok: true }` in `connect` helper if desired, and assert `{ ok: false, refusal: 'connection_revoked' }` in "a new grant does not make a revoked connection active again")
  - `apps/api/src/revenue-consent-race.test.ts` (or a sibling reconnect race test in real Postgres covering both `attach` returning `connection_revoked` with unchanged `connections`/`connection_identifiers` and `connect(browser)` landing on `connect_error=channel_disconnecting` without enqueuing `ensureReportingJob`)
  - Verified no other implementations or stubs of `TokenVault.attach` exist (`apps/worker/test/reporting-harness.ts:124` calls `await vault.attach(...)` and remains valid).
- **Must preserve:** First-time connects (`written.length === 1`), active reconnects preserving earlier scope grant times and existing revenue scope, `apps/api/src/app.ts:530-534` (`fillFreeSlot` runs only when `claimed.ok && claimed.created`), and RLS isolation across creators. Run `apps/api/src/connect.test.ts`, `packages/token-vault/src/token-vault.test.ts`, and `apps/api/src/revenue-consent-race.test.ts`.
- **Do not touch:** `claim_channel` SQL function (`packages/database/drizzle/0056_claim_channel_scope_clock.sql`), `withScopedAuthority` refresh persistence (`packages/token-vault/src/token-vault.ts:790-807`), and `ClaimRefusal` union (`packages/accounts/src/accounts.ts:23`, which already contains `'channel_disconnecting'`).
- **Proof:** Run `pnpm exec vitest run --config docs/reviews/stillstats-804/repro/attach-race.config.mts` from the repo root. It currently fails at `docs/reviews/stillstats-804/repro/attach-race.test.ts:96` (`expected { connected: '1' } to deeply equal { connect_error: 'channel_disconnecting' }`). After remediation it must pass, along with `pnpm exec vitest run apps/api/src/connect.test.ts packages/token-vault/src/token-vault.test.ts apps/api/src/revenue-consent-race.test.ts`.

### 2. `apps/api/src/revenue-consent-race.test.ts` does not name the human step for what only real Google shows — LOW

- **Location:** `apps/api/src/revenue-consent-race.test.ts:1-4`
- **Attribution:** Introduced by `a1d039fe` (new file).
- **Real-world trigger:** Test-governance violation of `.claude/rules/youtube-test-limits.md` (no runtime defect; `lint/test-limits.mjs` checks header placement only, leaving content to review). Rated LOW matching repository precedent (`docs/reviews/creator-analytics-936/pre-pr-review-1.md:283`).

**Evidence**

```ts
// Limits: Google is the fake Google server, so these tests cannot prove the consent screen or when
// Google sends a security event. The database harness's `test` runs every scope on one connection,
// one at a time, so it cannot end a connection while a consent is storing its grant. These tests
// commit, on connections of their own, in a database of their own.
```

**Failure mode**

The file imports `startApi` (which starts `packages/fake-google`) and states what the fake cannot show ("the consent screen or when Google sends a security event"), but names no human step that observes those behaviours on real Google, failing `.claude/rules/youtube-test-limits.md`.

**Recommended fix**

Extend the `// Limits:` header at `apps/api/src/revenue-consent-race.test.ts:1-4` to name the human step mirroring `apps/api/src/revenue-consent.test.ts:1-3` and `packages/token-vault/src/token-vault.test.ts:1-7`: Nick giving revenue consent for his own channel on the deployed product covers the real consent screen, and revoking access in his Google account settings on the deployed product covers Google's revocation event.

**Remediation brief**

- **Design intent:** Every test file standing in for Google names both what the stand-in cannot observe and the human step on the deployed product that covers it (`.claude/rules/youtube-test-limits.md`).
- **Full surface:** `apps/api/src/revenue-consent-race.test.ts:1-4`.
- **Must preserve:** Keep the existing `// Limits:` prefix on line 1 (checked by `lint/test-limits.mjs`), the existing explanation of why this file uses `migrationDatabase` instead of the single-connection `test` harness, and all test assertions.
- **Do not touch:** `apps/api/src/user-quota.test.ts:1-4` (already states both limits and the human step).
- **Proof:** Run `pnpm lint` and verify `apps/api/src/revenue-consent-race.test.ts:1-6` names both the limits and the human step, with zero Biome or `test-limits.mjs` errors.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`reserveQuota` called from `googleCalls` without `taken` (`packages/youtube-gateway/src/youtube-gateway.ts:652,867-886`)** — every production caller of `gateway.read`, `ensureReportingJob`, `listReachReports`, `downloadReachReport`, and `existingVideos` lives in `apps/worker/src/` and runs in a `channel` scope where `quotaOwnerOf` returns `undefined`, so `userQuota` is never touched on that path; all API user-scoped reads go through `readScoped`/`readManyScoped` (`reserveInScope`). Do not add unused rollback plumbing to `googleCalls`.
- **Concurrent sibling reads during a wave error (`packages/youtube-gateway/src/youtube-gateway.ts:1488-1542,1624-1648`)** — `mapBounded` (`:466-491`) awaits `Promise.allSettled(workers)` before rethrowing the first unexpected error, so `waveBudget` and `waveRefunds` are final before `catch` calls `pendingRefunds()` and `refundUserOnce(refunds)`.
- **Pacific midnight rollover during a wave (`packages/youtube-gateway/src/user-quota.ts:39-44`, `youtube-gateway.ts:1445-1449`)** — `userQuota.refund` exits immediately when `quotaDay !== day`, so a late refund from the prior quota day never corrupts the new day's counts.
- **Base-passing test case `the transaction that reserves a further page of a read rolls back, its unit refused by the shared quota` (`apps/api/src/user-quota.test.ts:311-350`)** — passes at `$BASE` only because `$BASE` had no `reserveInScope` rollback refund; proved live by mutating HEAD to remove `mine.units = 0` at `youtube-gateway.ts:884`, which turns it red (`['ok', 'ok']` vs `['ok', 'quota_reserved']`). Do not delete or weaken this test.
- **Other `connections` write sites in `packages/token-vault/src/token-vault.ts` (`markRevoked` `:408`, `renewedTokens` `:586`, key re-encryption `:721`, refresh persistence `:790`)** — refresh persistence already handles `updated.length === 0` by re-reading status and returning the refusal; key re-encryption is an opportunistic rotation safe to skip on conflict; the other two do not silently report a scope grant as stored.
- **`dropAnalyticsApi(only?)` in `packages/fake-google/src/index.ts:174,487,755,983`** — default `only = () => true` preserves every 0-argument caller across the repo and mirrors `failAnalytics(status, error, only)`.

## Minor / nits

None.

## Test quality

Tests added: 9 (2 in `apps/api/src/revenue-consent-race.test.ts`, 7 in `apps/api/src/user-quota.test.ts`) · green against `$BASE`: 1 (`the transaction that reserves a further page of a read rolls back, its unit refused by the shared quota`, proved live by the `mine.units = 0` mutation on HEAD) · removal tests: 0 · tautology shapes found: 0.

- `apps/api/src/revenue-consent-race.test.ts` (2 cases): both failed with assertion errors against `$BASE` (`{ ok: true }` vs `{ ok: false, refusal: 'connection_revoked' }`, and `{ revenue_consented: '1' }` vs `{ revenue_error: 'connection_revoked' }`). Runs in real Postgres as the non-owner `app` role (`database.asApp`) with another creator's channel seeded beside it (`row-level-security-tests` holds). Missing human step in `// Limits:` tracked as Finding 2.
- `apps/api/src/user-quota.test.ts` (7 cases): 6 failed with assertion errors against `$BASE` (double refund on post-wave rollback, leaked user units on reserve rollback, missing user refund when both post-wave and retry scopes fail to start, double refund when both roll back, partial shared-quota rollback leak, and multi-page reserve rollback leak). The 7th guards against double-refunding a shared-quota refusal on rollback (`mine.units = 0` in `reserveQuota`).

## Before opening the PR

- **CI readiness:** Fix Finding 1 (and optionally Finding 2), re-run the preserved repro and targeted suites, then run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `pnpm check:private --range origin/main..HEAD` on Node `24.22.1`.
- **Commit hygiene:** Keep this review doc and `docs/reviews/stillstats-804/repro/` cleanly committed on the branch (subject `stillstats#804 pre-PR review 1`). No scratch files remain in the tree.
- **Likely reviewer asks:** Confirm `claimChannel` does not enqueue `ensureReportingJob` when `attach` returns `connection_revoked`, and confirm all checks passed on Node `24.22.1`.

## Verdict

**Not ready.** One **MEDIUM** finding (Finding 1: `TokenVault.attach` silent-ok on concurrent revocation during reconnect) blocks the PR. One **LOW** finding (Finding 2: missing human step in `apps/api/src/revenue-consent-race.test.ts`'s `// Limits:` header) can be fixed alongside it or deferred. Zero CRITICAL or HIGH findings.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                    | Proof                                                                                                                                                                                                                                                                                            | Comments added                 | Verify verdict                              |
| ---------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | ------------------------------------------- |
| 1 (MEDIUM) | `32b3a43b` a reconnect whose connection ended meanwhile said connected and stored nothing | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-804/repro/attach-race.config.mts`, the two reconnect cases in `apps/api/src/revenue-consent-race.test.ts`, and "a new grant does not make a revoked connection active again" in `packages/token-vault/src/token-vault.test.ts` | 0 new, 3 existing ones updated | proved by execution                         |
| 2 (LOW)    | not worked                                                                                |                                                                                                                                                                                                                                                                                                  |                                | deferred: this pass covers MEDIUM and above |

- The landing case also checks that only the first connect enqueued `ensureReportingJob` for the channel. Before the fix that case stopped at its landing check, so the job check was proved separately: with the refusal moved below the enqueue in `claimChannel`, it failed with 2 jobs in place of 1.
- On Node 24.22.1 the full suite passed (8,969 passed and 2 expected failures), as did `pnpm test:tooling`, `pnpm test:evals`, `pnpm typecheck`, `pnpm lint` and `pnpm build`. One comment line was then removed from `revenue-consent-race.test.ts`, and only that file was rerun (4 passed). The browser walk was not run.

### Known regressions, deferred

None.
