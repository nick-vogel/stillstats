# Pre-PR review: stillstats#52 Stop using the channel deletion's subscription cancellation

**Branch:** `stillstats-52-stop-channel-cancellations` vs `origin/main` (merge-base `2d70187de5488b456f88f322ca46740fbad1a919`, Merge pull request #843 from nick-vogel/stillstats-837-split-payment-refund)
**Reviewed at:** HEAD `6d69b12022f009551477d5fadfc141344cca51ad` (Merge remote-tracking branch 'origin/main' into stillstats-52-stop-channel-cancellations), clean tree, no untracked files, 14 files total, +4272 / -132 (4171 of the added lines are `0067_snapshot.json`). The one change commit is `1dc72469` (stillstats#52 Stop using the channel deletion's subscription cancellation); the other three are merges.
**Reviewed against:** [stillstats#52](https://github.com/nick-vogel/stillstats/issues/52) and its 2026-12-28 comment "The drop, in a later release", which splits the issue: this branch is the first release (stop using the queue and the table, guard the release on pending rows); the drop of the tables, functions and queue, with `removes: true`, is a later release. No plan docs or prior review docs for #52.
**Date:** 2026-12-28
**Reviewer:** 1 code-review agent + verify pass (fresh run)

## What was verified and how

| Check                                           | Method                                                                                                                                                                               | Result                                                                                                                                                                            |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full suite                                      | `pnpm test` in the live worktree, local Postgres through testcontainers                                                                                                              | 364 files passed, 8,338 tests passed, 2 expected failures, exit 0                                                                                                                 |
| Type check                                      | `pnpm typecheck`                                                                                                                                                                     | Passed                                                                                                                                                                            |
| Lint                                            | `pnpm lint`, and `biome check` on the 11 changed `.ts`/`.json`/`.md` files                                                                                                           | Exit 0; no diagnostic in a changed file (the 134 repo-wide warnings are on files this branch does not touch)                                                                      |
| Public repository                               | `pnpm check:private` with the private list present, and `--range 2d70187d..HEAD`                                                                                                     | Both exit 0; every author and committer is the GitHub noreply address                                                                                                             |
| Snapshot                                        | `diff` of `jq -S 'del(.id,.prevId)'` over the 0066 and 0067 snapshots                                                                                                                | Identical; 0067's `prevId` is 0066's `id`. The migration changes no schema                                                                                                        |
| Migration transaction                           | Read `packages/database/src/migrate.ts` and drizzle's node-postgres migrator                                                                                                         | All pending migrations run in one transaction, then `forceRowLevelSecurity` and `installJobs`; a RAISE rolls back the NO FORCE and every other pending migration                  |
| 0067's NO FORCE is load-bearing (mutation)      | Scratch worktree at HEAD with the `NO FORCE ROW LEVEL SECURITY` line deleted, then `vitest run packages/database/test/channel-cancellation-migration.test.ts`; control run unmutated | Mutated: red (`stopped` is undefined, so `toContain('1 pending row')` fails). Control: green. Scratch worktree removed                                                            |
| Writers of `subscription_cancellations` at base | `git grep` at `2d70187d` over `apps` and `packages`, tests excluded                                                                                                                  | None: only 0032's CREATE, 0041's comment and the Drizzle table                                                                                                                    |
| Enqueues of `cancelSubscription` at base        | `git grep "enqueue('cancelSubscription'"` at `2d70187d`; `git log -S`                                                                                                                | None at base; the last enqueue went in `bd6ba64f` (stillstats#20 A user buys one block of Pro, and it covers up to 4 of their channels)                                           |
| Readers of refund metadata                      | Finder traced `apps/api/src/stripe-events.ts`                                                                                                                                        | `stillstats_channel_id` is read only from session and subscription metadata (`stripe-events.ts:109`); the refund webhook reads only the refund's ID. Nothing reads it on a refund |
| Rollback safety                                 | Read `installJobs` (`packages/database/src/jobs.ts:208-235`), `docs/deploy.md` "Rollback", `docs/release-notes.md` step 4                                                            | `installJobs` never deletes a queue, so the old worker finds `cancelSubscription` as it left it; the table and its policy stay. No case that needs `removes: true` applies        |
| Whole surface                                   | `git grep` for `cancelSubscription`, `stillstats_channel_id`, `channelMetadataKey`, `subscriptionCancellations`, "paid channel", "deletion's alarm"                                  | Code and tests consistent; two operator comments outside the diff stay stale (finding 1)                                                                                          |
| Tautology audit                                 | Read the one new test and every removed or edited test                                                                                                                               | See Test quality                                                                                                                                                                  |

**Overall:** The branch does what the issue's first step asks, and nothing it removes can strand a cancellation: nothing has written the table since blocks, nothing has enqueued the queue since stillstats#20, and 0067 refuses to run while a row is pending, proved red without its NO FORCE. A rollback past it is safe with `removes: false`. One LOW confirmed finding, an aggregated comment hygiene batch: two operator comments the branch did not touch still say the deletion's alarm reports a failed cancellation, plus two overstated lines in its own edits. Nothing gates the PR.

## Approach decisions

- Reading a forced-RLS table in a migration: `NO FORCE`, read, `FORCE` again inside the migration's transaction, as 0051 and 0061 do. 0067 follows it.
- Removing a table that the previous release's images read: two releases (docs/deploy.md "The release step"). This branch is the first and keeps every table, function and queue; the issue's 2026-12-28 comment holds the second.

## Confirmed Issues

### 1. Comment hygiene — LOW (aggregated)

Attribution: entries 1 and 2 are pre-existing, exposed (the files are not in the diff, and the alarm they name stopped reporting a cancellation in this branch's `retention-engine.ts` change, which made the README and deploy.md edits but missed these two). Entries 3 and 4 are introduced by `1dc72469`.

- `apps/worker/Dockerfile:31-33` — "for the cancellation and refund of a deleted paid channel's subscription; with none, the deletion still deletes the channel's rows and the cancellation fails until the deletion's alarm reports it." → "for the cancellation and refund of a deleted account's subscription; with none, the account deletion still goes ahead and its cancellation fails on every run until its alarm reports it."
- `apps/worker/src/worker.ts:35-37` — "With none, a paid channel's deletion still deletes its rows, and its cancellation fails until the alarm reports it." → "With none, an account's deletion still goes ahead, and its cancellation fails until its alarm reports it."
- `packages/database/src/retention.ts:111` — "the previous release's worker still reads it during and after a deploy" → "the previous release's worker still reads it during a deploy, after a failed one and after a rollback" (docs/deploy.md:135 says the old images run "for the length of a deploy, and for longer if the deploy fails").
- `README.md:93` — "No code uses either any more" → "No product code runs either any more" (the Drizzle schema still exports the table, tests name it, 0067 reads it and the queue stays in pg-boss).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- A row or job stranded by this release — nothing writes `subscription_cancellations` at base and nothing enqueues `cancelSubscription` since `bd6ba64f`, so once 0067 counts 0 no row can appear, during the deploy or after a rollback. A row an old worker is deleting in an uncommitted transaction is still counted, which stops the release: the safe side.
- 0067's HINT order ("Cancel and refund each one in Stripe, delete its row") letting an old worker's live retry refund a second time between the two steps — needs a live `cancelSubscription` job, and none has been enqueued since `bd6ba64f`, with retries ending 11 hours after a job starts. No path produces it, so no finding. Do not reorder the hint on this account alone.
- The trailing `ALTER TABLE subscription_cancellations FORCE ROW LEVEL SECURITY` in 0067 being untested — `migrate()` runs `forceRowLevelSecurity` after the migrations anyway, and 0051 and 0061 end the same way. Keep it, for the precedent.
- Dropping `channelId` from `cancelAndRefund` changing an in-flight cancellation's Stripe idempotency — account cancellations never passed it, their comment, metadata and keys (`cancel-${id}`, `refund-${id}-${amount}${after}`) are unchanged, and this release runs no channel cancellation.
- The release needing `removes: true` — it removes no schema, refuses no write, and leaves the queue for an older worker; `removes: false` is correct. The later drop release needs `true`, per the issue comment.
- The spec asking for the drop now — the issue's 2026-12-28 comment narrows this release to the first step and keeps the issue open for the drop.
- `channel-owned.test.ts:18`, `channel-rows.ts:21` and `feedback.test.ts:467` still naming `subscription_cancellations` — the table still exists and still outlives its channel; the issue comment's step 4 takes them out with the drop.

## Minor / nits

None beyond finding 1.

## Test quality

Tests added: 1 (`packages/database/test/channel-cancellation-migration.test.ts`). It is red at base (no 0067, so the release goes through), and the mutation above proves it guards the NO FORCE, the line most likely to be "cleaned up". Its row-still-there and `forced: true` assertions check that a stopped release changed nothing. Removal tests added: none. Tautology shapes found: none. Removed tests (`jobs.test.ts`'s `cancelSubscription` retry test, `subscription-cancellation.test.ts`'s old-worker drain test, `disconnect.test.ts`'s empty `cancelSubscription` assertion) each asserted behaviour of code this branch removes, and the base held no test of the deletion alarm's cancellation report.

## Before opening the PR

- **CI readiness:** full suite, type check, lint and `check:private` (with the list) all pass at HEAD.
- **Commit hygiene:** one change commit plus merges of `origin/main`; nothing to drop. Commit this doc as `stillstats#52 pre-PR review 1`.
- **Likely reviewer asks:** what to do if 0067 stops a production release (its HINT says); whether production holds any pending row now (a count as the migration role with NO FORCE, or as admin, before the release); the release note's `removes: false`.

## Verdict

Ready to open a PR as-is. Finding 1 is LOW comment hygiene and can go in one batch commit before the PR or as a follow-up; it gates nothing.
