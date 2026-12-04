# Pre-PR review: stillstats#17 Pro in blocks of 4 channels, with Pro grants

**Branch:** `stillstats-17-pro-channel-blocks` vs `origin/main` (merge-base `9136cc2a` Merge pull request #31 from nick-vogel/stillstats-30-quota-request)
**Reviewed at:** HEAD `a2bb4a45` (stillstats#17 pre-PR review 1 remediation closure table), no uncommitted changes, no untracked files before this doc. 135 files total against the merge-base, +41542 / −1426.
**Delta under review:** since `f5239069` (stillstats#25 State the price per block of 4 channels on every page), the HEAD that pre-PR review 1 reviewed. 6 files, +4392 / −0: `584a46c7` (the review 1 doc and its repro), `bf6886f3` (finding 1's fix: `packages/database/drizzle/0046_end_replaces_stale_purge_dates.sql`, its snapshot and journal entry, one test in `packages/database/test/subscriptions.test.ts`), `a2bb4a45` (the closure table).
**Reviewed against:** pre-PR review 1 (`docs/reviews/stillstats-17/pre-pr-review-1.md`), its finding 1 brief, Approach decisions and remediation closure table; the epic stillstats#17 as review 1 distilled it; the global rules in `~/.claude/rules/` and the repo rule `public-repository`.
**Date:** 2026-11-28
**Reviewer:** 1 code-review agent + verify pass

## What was verified and how

| Check                                           | Method                                                                                                                                                                                                      | Result                                                                                                                                                                                                             |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Full checks at `a2bb4a45`                       | `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, at load 4 to 11 on 14 cores               | all exit 0; 251 test files, 6446 passed, 1 expected fail (one more than review 1, the new test)                                                                                                                    |
| Not run                                         | `pnpm run --if-present test:browser`                                                                                                                                                                        | the delta touches no web, site or build code; review 1 ran it green at `f5239069`                                                                                                                                  |
| 0046's function body against 0045's             | the `record_user_subscription` definition extracted from both files and diffed                                                                                                                              | identical except the one guard line, and 0046 drops the trailing `--> statement-breakpoint` after `$$;`, which matches every last statement in 0040 to 0045                                                        |
| Owner and grants after 0046                     | finder read `pg_proc` after migrating                                                                                                                                                                       | owner `app_billing`, `SECURITY DEFINER`, EXECUTE for `app_billing` and `app_web`, as 0043 set them. 0044 and 0045 redefine with no ALTER OWNER or GRANT either; `app_migrator` is a member of `app_billing` (0030) |
| Snapshot and journal                            | `0046_snapshot.json` compared with 0045's minus `id` and `prevId`; journal read; `migrations.test.ts`                                                                                                       | bodies equal, `prevId` chains to 0045, idx 46 with a later `when`, test green                                                                                                                                      |
| Prior finding 1 closed                          | the new test copied into a scratch worktree at `f5239069` and run; review 1's repro copied into a scratch worktree at `a2bb4a45` and run                                                                    | the new test is red at `f5239069` (the only red of 65) and green at HEAD; repro test 1 green at HEAD, repro test 2 still red (prior finding 2, deferred)                                                           |
| Callers of the outcome                          | finder read `apps/api/src/routes/stripe-events.ts:87-120`                                                                                                                                                   | only `no_user` and `other_subscription` are read; `turned_pro` is empty in the end branch; a redelivered end still answers `unchanged` with dates byte-identical (finder probe)                                    |
| A pending block removal under the widened guard | `schedule_block_removal` and `cancel_block_removal` read (0045:315-393)                                                                                                                                     | the marks are `pro_picks.leaves_with_removal`, never a `pro_ends` row, so an end before the cut overwrites nothing of theirs                                                                                       |
| Finding 1                                       | `repro/end-higher-quantity.case.ts`, copied into `packages/database/test/` of a scratch worktree at `a2bb4a45`                                                                                              | red at HEAD; green with 0045's guard restored, so the remediation introduced it                                                                                                                                    |
| The recommended fix for finding 1               | the diff below applied in the scratch worktree, then the repro, `pnpm exec vitest run packages/database apps/api/src/pro-picks.test.ts apps/api/src/block-removals.test.ts apps/api/src/pro-grants.test.ts` | 24 files, 248 of 248 pass, the repro green, the test `bf6886f3` added still green                                                                                                                                  |
| Tautology audit of the delta                    | see Test quality                                                                                                                                                                                            | 0 shapes                                                                                                                                                                                                           |

**Overall:** Prior finding 1, the only MEDIUM, is fixed, and its test was red before the fix. The migration redefines the function the way 0044 and 0045 did and keeps its owner and grants. The widened guard has one side effect, a LOW: an end that carries a higher quantity than the stored row now moves the purge dates of picks that were free before it. Nothing gates the PR. That LOW and prior finding 2 sit in the same SQL statement, so one migration should fix both.

## Approach decisions

- Carried from review 1: the end path of `record_user_subscription` dates every pick that was Pro just before the end. A disconnect stays a plain membership delete with no function. Each fix to the function goes in a new migration that redefines it from the newest body with `CREATE OR REPLACE`, the way `0043_fill_on_block_added.sql` did, and leaves applied migrations untouched. 0045 and 0046 are committed and stay untouched.
- New in round 2: the end replaces a stored date only on the picks that were Pro just before it. That set is `pro_before`, computed in the end branch exactly as the cut branch computes it (0046:205-214, `rank <= granted_slots + slots_per_block * stored.quantity`), and only when `was_paid`. The guard becomes `pro_ends.purge_after IS NULL OR pro_ends.channel_id = ANY (pro_before)`. It replaces `OR was_paid`. Prior finding 2's `CASE` line (dating `greatest(stored.quantity, next.quantity)` ranks when `was_paid`) changes the same statement, so it belongs in the same migration, 0047, which redefines the function from 0046's body.

## Confirmed Issues

### 1. An end event carrying a higher quantity than the stored row moves the purge date of picks that were already free — LOW

- **Location:** `packages/database/drizzle/0046_end_replaces_stale_purge_dates.sql:275-279`
- **Attribution:** introduced by the remediation, `bf6886f3` (stillstats#17 pre-PR review 1 finding 1). With 0045's guard restored in the scratch worktree the repro is green. The range itself, `slots_per_block * next.quantity`, is older (`bd6ba64f`, stillstats#20). Before `bf6886f3` it could only add a date to a pick with none.
- **Real-world trigger:** a user with 1 paid block and a 1-block grant has 8 picks. The grant ends, so picks 5 to 8 get its purge date D and stay picked as free channels. The user adds a block in Settings (Stripe quantity 2). The synchronous record fails, and the raise's webhook is delayed (review 1 dismissed "a failed synchronous record after an add answers 500", since the webhook records the raise later). The user then cancels and the deletion arrives first, carrying quantity 2. The end covers ranks 1 to 8, and picks 5 to 8 get the end's date in place of D. Usually that date is later, so a free channel's history is kept longer than its stored date promised. It is earlier only when the grant end was processed after the subscription's own end and its event arrived late. Then the purge comes early. LOW, capped: it needs a lost or late raise followed by an end. Upgrade to MEDIUM if a raise is ever seen recorded after its subscription's deletion: count `customer.subscription.updated` events whose `created` precedes a `customer.subscription.deleted` for the same subscription that the API received first, in the Stripe event log.

**Evidence**

```sql
      WHERE rank > granted_slots AND rank <= granted_slots + slots_per_block * next.quantity
      ORDER BY channel_id
    ON CONFLICT (channel_id) DO UPDATE
      SET ended_at = excluded.ended_at, purge_after = excluded.purge_after
      WHERE pro_ends.purge_after IS NULL OR was_paid;
```
**Failure mode:** `repro/end-higher-quantity.case.ts`. Stored row active at quantity 1, a 1-block grant, 8 picks. The grant end dates picks 5 to 8 at 2026-12-01, so Pro reads `[T,T,T,T,F,F,F,F]`. A `canceled` end at quantity 2 with purge date 2027-01-16 leaves picks 5 to 8 at 2027-01-16. Expected 2026-12-01, which 0045's guard kept.

**Recommended fix:** in a new migration 0047 that redefines `record_user_subscription` from 0046's body, with prior finding 2's line in the same statement:

```diff
   ELSIF ends_purge_after IS NOT NULL THEN
+    IF was_paid THEN
+      SELECT coalesce(array_agg(channel_id), array[]::uuid[]) INTO pro_before
+        FROM (
+          SELECT p.channel_id,
+            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
+          FROM pro_picks p
+            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
+              AND o.role = 'owner'
+          WHERE p.user_id = user_key
+        ) counted
+        WHERE rank <= granted_slots + slots_per_block * stored.quantity;
+    END IF;
     INSERT INTO pro_ends (channel_id, ended_at, purge_after)
 ...
-      WHERE rank > granted_slots AND rank <= granted_slots + slots_per_block * next.quantity
+      WHERE rank > granted_slots AND rank <= granted_slots + slots_per_block
+        * CASE WHEN was_paid THEN greatest(stored.quantity, next.quantity) ELSE next.quantity END
       ORDER BY channel_id
     ON CONFLICT (channel_id) DO UPDATE
       SET ended_at = excluded.ended_at, purge_after = excluded.purge_after
-      WHERE pro_ends.purge_after IS NULL OR was_paid;
+      WHERE pro_ends.purge_after IS NULL OR pro_ends.channel_id = ANY (pro_before);
```
The `pro_before` half alone was run in the scratch worktree, with the suites in the table green. The `CASE` half is prior finding 2's, which review 1 ran green with the old guard.
**Remediation brief**

- **Design intent:** `pro_ends` holds when a channel stopped being Pro and its purge date. A channel's stored date never moves (README), except where the row is stale, because the channel turned Pro again after it was written (review 1 finding 1). An end replaces a stored date only on the picks that were Pro just before it. Those are ranks 1 to `granted_slots + 4 × stored.quantity` when the stored row was paid, and none when it was not. The granted ranks among them get no row, since the INSERT keeps `rank > granted_slots`. `pro_before` is declared `array[]::uuid[]` (0046:39) and is only assigned in the paid branch, so it is empty in the end branch until this fix assigns it.
- **Full surface:** `packages/database/drizzle/0046_end_replaces_stale_purge_dates.sql:264-282` (the `ELSIF ends_purge_after IS NOT NULL` branch), redefined in a new `packages/database/drizzle/0047_*.sql` with its `meta/_journal.json` entry and a snapshot that is 0046's with new ids, as 0046 was made. The precedent for `pro_before` is the cut branch, 0046:205-214. Update 0047's header to say what the guard now replaces. Add a test in `packages/database/test/subscriptions.test.ts`'s "the granted slots come first in the capacity a subscription counts (stillstats#24)" describe, beside the test `bf6886f3` added, and one for prior finding 2's lower-quantity case.
- **Must preserve:** `subscriptions.test.ts` "an end gives a pick that a disconnect turned Pro again its own purge date, replacing the grant end's" (prior finding 1's proof), "a later end keeps the purge date each picked channel holds" (unpaid then canceled keeps the unpaid date), and "a granted user whose subscription ends keeps the granted 4 Pro, and the paid 4 get the purge date". A redelivered end over a canceled row changes nothing and answers `unchanged`: `was_paid` is false, so `pro_before` stays empty. The whole `block-removals.test.ts`, `pro-grants.test.ts`, `pro-picks.test.ts` and `migrations.test.ts`. Picks above the stored capacity with no row still get the end's date, as before `bf6886f3`.
- **Do not touch:** the disconnect path and `purgeDueOf`'s Pro check (review 1, Reviewed and Dismissed). The cut branch's own `pro_before` and quantity logic (0046:200-262). 0045 and 0046 themselves.
- **Proof:** `cp docs/reviews/stillstats-17/repro/end-higher-quantity.case.ts packages/database/test/end-higher-quantity.test.ts && pnpm exec vitest run packages/database/test/end-higher-quantity.test.ts`. It is red now and green after the fix. Then port it into the describe above and delete the copy. For the `CASE` half, review 1's `repro/end-path-purge-dates.case.ts` test 2, run the same way, goes from red to green.

## Prior-review closure

Review 1 confirmed 9 findings. 1 MEDIUM, 8 LOW.

- **Fully fixed: 1.** Finding 1 (MEDIUM), by `bf6886f3`. Its test goes red at `f5239069` and green at HEAD, and its fix keeps every suite review 1 named. The fix is behavioural, not a comment edit. Its side effect is this round's finding 1.
- **Partially fixed: 0.**
- **Untouched: 8**, all LOW and deferred to Nick by the closure table. Finding 2 (repro test 2 still red at HEAD; its fix joins this round's finding 1 in 0047), and findings 3 to 9, which this delta does not touch. They stand as review 1 wrote them, and they are not repeated here.
- No MEDIUM or higher finding stays open. The closure table lists no known regression.

## Needs Further Investigation

- None new. Review 1's items A to E (the Stripe sandbox items and the double click) stand as written. The delta touches none of their code.

## Reviewed and Dismissed

- A pending block removal's marks overwritten by an end — the marks are a flag on `pro_picks`, not a `pro_ends` row (0045:315-393). The end clears the removal and the marks, since its status is not paid.
- An earlier date replacing a later stale one on a pick that was Pro — the channel was Pro until the end, so 30 days from the end is the policy date even when the stale date was later.
- `past_due` then an end replacing dates — `past_due` is paid, and the ranks in range are exactly the picks that were Pro.
- A grant end while paid, followed by an end — `end_pro_grant` lowers `granted_slots` first, so its dated picks rank above the end's stored range until a disconnect pulls them in, which is the case the fix targets.
- `ends_written` or `outcome` changing meaning for a caller — `receiveSubscription` reads only `no_user` and `other_subscription`, and a first end that replaces rows also changes the status, so it was `recorded` already.
- Migration mechanics — owner, `SECURITY DEFINER` and grants survive `CREATE OR REPLACE`; 0044 and 0045 add nothing around their redefinitions that 0046 omits; the missing trailing breakpoint matches 0040 to 0045's last statements.

## Minor / nits

- The new test tells the fixed and unfixed code apart on one element, `rest[3]`. The first three of `rest` had no row, so they get the end's date either way. It went red without the fix, so it states its rule. A remediator porting this round's repro beside it could assert the pick's date before the end, as review 1's repro did.

## Test quality

Delta tests added: 1 (`subscriptions.test.ts` "an end gives a pick that a disconnect turned Pro again its own purge date, replacing the grant end's"). Green against `f5239069`: 0; it is the only red of 65 there. Tautology shapes found: 0. Its expected values are literal fixture dates, it mocks nothing, and it seeds through the real functions. Review 1's audit of the branch's other test files stands.

## Before opening the PR

- **CI readiness:** lint, typecheck, build and the test suite pass at `a2bb4a45`. The browser walk passed at `f5239069`, and the delta touches nothing it loads. A 0047 for finding 1 needs its journal entry and snapshot, made as 0046 was.
- **Commit hygiene:** this doc and `repro/end-higher-quantity.case.ts` are the only additions. The repro is linted, and as a `.case.ts` the vitest include does not pick it up.
- **Likely reviewer asks:** why 0046 and a possible 0047 are separate migrations rather than one (each was committed before the next review); review 1's copy and Stripe sandbox items.

## Verdict

Ready to open the PR with follow-ups. The one MEDIUM from review 1 is fixed, for real and with a test that was seen red. This round's only confirmed finding is LOW, and the remediation introduced it. It shares one SQL statement with review 1's deferred finding 2, so the two should land together in migration 0047, before the PR or as its first follow-up. Of review 1's 9 findings: 1 fixed, 0 partly fixed, 8 LOW left open by decision, and none "resolved" by editing only a comment or a doc. The confirmed count went from 9 to 1, as a remediation round of one finding should. The end path's statement has now been changed once in response to a review, which is below the three rewrites that call for a split ticket.

## Remediation, 2026-11-28

Scope: Nick chose two items before the epic's PR, this round's finding 1 with review 1's finding 2, which share one SQL statement, and review 1's finding 7, with ticket 25's review F1.2 to F1.4 folded in. Review 1's findings 3 to 6, 8 and 9 stay deferred.

| Finding                                               | Commit                                                                                                                                                                | Proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Verify verdict                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Review 2, 1 (LOW)                                     | `f7b3f70c` stillstats#17 pre-PR review 1 finding 2, pre-PR review 2 finding 1: A subscription end dates every pick that was Pro, and moves no other pick's purge date | red→green: `packages/database/test/subscriptions.test.ts` "an end that carries more blocks than the stored row keeps the purge date of each pick that was already free", ported from `repro/end-higher-quantity.case.ts`, red against 0046 (picks 5 to 8 got 2027-01-16 for 2026-12-01) and green with 0047; the repro copied in also green; `pnpm exec vitest run packages/database apps/api/src/pro-picks.test.ts apps/api/src/block-removals.test.ts apps/api/src/pro-grants.test.ts` 24 files, 249 of 249 | fixed. 0047 redefines the function from 0046's body. The end computes `pro_before` when `was_paid`, as the cut does, and its guard is `pro_ends.purge_after IS NULL OR pro_ends.channel_id = ANY (pro_before)`. `pg_proc` after migrating: owner `app_billing`, `SECURITY DEFINER`, EXECUTE for `app_billing` and `app_web`                                                                                                              |
| Review 1, 2 (LOW)                                     | `f7b3f70c`, the same change                                                                                                                                           | red→green: `subscriptions.test.ts` "an end that carries fewer blocks than the stored row, ahead of the cut it follows, gives every pick that was Pro the purge date", red against 0046 (picks 5 to 8 got null) and green with 0047; `repro/end-path-purge-dates.case.ts` test 2 copied in also green                                                                                                                                                                                                          | fixed. When `was_paid`, the end counts `greatest(stored.quantity, next.quantity)` blocks of ranks. An end over a row that was not paid still counts `next.quantity`                                                                                                                                                                                                                                                                      |
| Review 1, 7 (LOW), with ticket 25 review F1.2 to F1.4 | `710ccbd5` stillstats#17 pre-PR review 1 finding 7: The price copy's tests hold the block size and the purge days to the code, not the sentences                      | the 7 rewritten tests were each red with the copy from `124a7b33^` and green at HEAD, and stay green with a one-word edit to the price note and the FAQ                                                                                                                                                                                                                                                                                                                                                       | fixed. The `toBe` and phrase pins in `upgrade.test.ts`, `app.test.ts` and `site.test.ts` are gone. In their place: the block size held to `slotsPerBlock`, the FAQ's purge days held to `purgeDateOf`, the rendered note held to `upgradeText.pricesNote`, plus the per-channel, change-notice and footnote checks. The duplicate em-dash checks and the copy object's key check are gone. The terms' `affirms` and `denies` checks stay |

### Known regressions, deferred

- None.
