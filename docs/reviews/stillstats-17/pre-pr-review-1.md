# Pre-PR review: stillstats#17 Pro in blocks of 4 channels, with Pro grants

**Branch:** `stillstats-17-pro-channel-blocks` vs `origin/main` (merge-base `9136cc2a` Merge pull request #31 from nick-vogel/stillstats-30-quota-request)
**Reviewed at:** HEAD `f5239069` (stillstats#25 State the price per block of 4 channels on every page), no uncommitted changes, no untracked files before this doc. 131 files total, +37150 / −1426; 124 files and +16437 / −1426 without the six drizzle snapshots.
**Reviewed against:** the epic stillstats#17 (its user stories 1 to 48, Implementation Decisions and Testing Decisions), its closed tickets #19 to #25, ADR 0024, ADR 0022, CONTEXT.md, the global rules in `~/.claude/rules/`, and the repo rules `public-repository`, `row-level-security-tests`, `youtube-test-limits`. The follow-up collector stillstats#32 and its sub-issues #33 to #68 list what the per-ticket reviews already filed; none of them is reported again here. No AGENTS.md or CLAUDE.md exists in the repo.
**Date:** 2026-11-28
**Reviewer:** 3 code-review agents + verify pass. This is the whole-epic pass after each ticket's own review, so it looks for what crosses tickets.

## What was verified and how

| Check                                                                                                                                                     | Method                                                                                                                                                                                                                        | Result                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Full checks                                                                                                                                               | `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm run --if-present test:browser`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, at load 3 on 14 cores | all exit 0; 251 test files, 6445 tests passed, 1 expected fail; the browser walk passed                  |
| Each `record_user_subscription` redefinition (0041, 0043, 0044, 0045), `pick_pro_channel` and `unpick_pro_channel` (0042, 0044), `pro_state` (0041, 0044) | finder A diffed each body against the one before                                                                                                                                                                              | each only adds; nothing an earlier ticket added is lost                                                  |
| One capacity rule everywhere                                                                                                                              | finder A read pro_state, pick, fill, end, cut, `create_pro_grant`, `end_pro_grant`, `losingAtCut`, `blockRemovalOf`                                                                                                           | all count 4 × (live paid + granted) with one rank order                                                  |
| Every path that turns a pick Pro clears its `pro_ends` row                                                                                                | `grep -n "DELETE FROM pro_ends" packages/database/drizzle/004[2-5]*.sql`                                                                                                                                                      | pick, unpick, fill, raise, grant fill and the cut do; a disconnect does not (finding 1)                  |
| Finding 1 and 2                                                                                                                                           | `repro/end-path-purge-dates.case.ts`, copied into `packages/database/test/` of a scratch worktree at `f5239069`                                                                                                               | both red at HEAD                                                                                         |
| The recommended fix for findings 1 and 2                                                                                                                  | the two-line change below, applied in the scratch worktree, then the repro plus `subscriptions`, `block-removals`, `pro-grants`, `pro-picks`, `user-subscriptions-migration` suites                                           | 110 of 110 pass, both repro tests green                                                                  |
| Findings 3 and 4                                                                                                                                          | `node` on `apps/web/src/subscribe.ts` `proSectionOf` and `apps/web/src/can-upgrade.ts` `canUpgradeOf` with a hand-built entitlements answer                                                                                   | `lastBlock` true for 1 paid block plus a grant; `canUpgradeOf` true for a grant-only user's free channel |
| Add a block while the subscription is set to cancel                                                                                                       | docs.stripe.com/billing/subscriptions/cancel, read 2026-11-28 (rung 3: Stripe's own docs, no Stripe skill or MCP here)                                                                                                        | dismissed: "any pending prorations are left in place and still collected at the end of the period"       |
| Test audit                                                                                                                                                | the branch's 51 new and changed test files copied into a scratch worktree at `9136cc2a` and run there                                                                                                                         | see Test quality                                                                                         |
| Not run                                                                                                                                                   | a Stripe sandbox run of the NFI items below                                                                                                                                                                                   | needs Nick's sandbox key; the fake Stripe server checks none of Stripe's rules                           |

**Overall:** The epic holds together. Later migrations keep what earlier tickets added, every Pro check counts the same capacity, and the full checks are green. One MEDIUM finding gates the PR: in the subscription-end path, a pick that a disconnect turned Pro keeps an old purge date, so its history can be purged with no 30-day window. One LOW finding in the same SQL statement goes with it. The other findings are LOW and can follow.

## Approach decisions

- The end path of `record_user_subscription` dates every pick that was Pro just before the end. When the stored row was paid, the end overwrites a stored purge date. When it was not, for example unpaid then canceled, the end keeps the earlier date. The fix goes in a new migration that redefines the function, the way `0043_fill_on_block_added.sql` did, and leaves the applied 0045 untouched. A disconnect stays a plain membership delete with no function. The end path is where the harm lands, and every other capacity gain already clears `pro_ends` for the picks it turns Pro.
- Remediation round 1 (2026-11-28) applied finding 1's guard change alone, `WHERE pro_ends.purge_after IS NULL OR was_paid`, in `0046_end_replaces_stale_purge_dates.sql`, which redefines `record_user_subscription` from 0045's body with `CREATE OR REPLACE`, as 0045 did. Its snapshot is 0045's with new ids, since it changes no table. Finding 2's `CASE` line is LOW and was deferred, so its fix needs its own migration (0047) that redefines the function from 0046's body; 0046 is committed and must stay untouched.

## Confirmed Issues

### 1. A pick that a disconnect turns Pro keeps an old purge date, and a later subscription end keeps it, so its history is purged with no 30-day window — MEDIUM

- **Location:** `packages/database/drizzle/0045_block_removal.sql:299-301`
- **Attribution:** introduced. The `WHERE pro_ends.purge_after IS NULL` guard came with `bd6ba64f` (stillstats#20). The state it mishandles became reachable later. A grant end (`040b29dc`, stillstats#24) and a cut (`1bbcb51a`, stillstats#23) both leave picks over capacity still picked with a `pro_ends` row. Then a disconnect frees a slot under them without clearing that row.
- **Real-world trigger:** A user holds 1 paid block and a 1-block Pro grant, with 8 channels picked. The grant ends, so picks 5 to 8 get its purge date D and stay picked. The user disconnects channel 1, and pick 5 moves into the paid slots and turns Pro again. Months later the user cancels in the Portal. At the end, pick 5 keeps D, which has passed, so the next 03:00 UTC purge deletes its history at once. A cut that leaves extra picks picked sets up the same state ("one picked after the removal was confirmed", 0045:252). MEDIUM, capped. Upgrade to HIGH if any user holds a grant beside a paid subscription with more picks than capacity: `SELECT count(*) FROM pro_grants g JOIN user_subscriptions s USING (user_id) WHERE s.status IN ('active','past_due');` and the same count of users with more `pro_picks` rows than 4 × (quantity + granted blocks).

**Evidence**

```sql
    ON CONFLICT (channel_id) DO UPDATE
      SET ended_at = excluded.ended_at, purge_after = excluded.purge_after
      WHERE pro_ends.purge_after IS NULL;
```
`purgeDueOf` (`packages/entitlements/src/entitlements.ts:108`) refuses to purge a channel that is Pro. So the stale D does nothing while pick 5 is Pro, and it decides the purge once the end makes the channel free.

**Failure mode:** `repro/end-path-purge-dates.case.ts`, test 1. After the grant end, pick 5 holds D = 2026-12-01. The disconnect of channel 1 makes pick 5 Pro. A `canceled` end with purge date 2027-03-01 leaves pick 5 at 2026-12-01. Expected 2027-03-01, received 2026-12-01.

**Recommended fix:** in a new migration 0046 that redefines `record_user_subscription` from 0045's body, with the line from finding 2:

```diff
-      WHERE rank > granted_slots AND rank <= granted_slots + slots_per_block * next.quantity
+      WHERE rank > granted_slots AND rank <= granted_slots + slots_per_block
+        * CASE WHEN was_paid THEN greatest(stored.quantity, next.quantity) ELSE next.quantity END
       ORDER BY channel_id
     ON CONFLICT (channel_id) DO UPDATE
       SET ended_at = excluded.ended_at, purge_after = excluded.purge_after
-      WHERE pro_ends.purge_after IS NULL;
+      WHERE pro_ends.purge_after IS NULL OR was_paid;
```
**Remediation brief**

- **Design intent:** `pro_ends` holds when a channel stopped being Pro and its purge date. It holds a row only for a channel that is free or about to be. Every path that turns a pick Pro deletes its row: pick, unpick's turned_pro, the fill, the raise, the grant fill, and the cut's turned_pro. The disconnect is a plain membership delete under RLS (`packages/accounts/src/accounts.ts:152`), runs no function, and so leaves the row. The end branch runs on every non-paid event, redeliveries included. Its guard keeps the first date. For example, an `unpaid` end followed by `canceled` keeps the unpaid date (README, "a channel's purge date, once stored, never moves"). Every rank the end covers was Pro just now when the stored row was paid (`was_paid`, 0045:110), so a row on it then is stale.
- **Full surface:** `packages/database/drizzle/0045_block_removal.sql:286-302` (the `ELSIF ends_purge_after IS NOT NULL` branch), redefined in a new `packages/database/drizzle/0046_*.sql` with its `meta/_journal.json` entry and snapshot, made as 0043 was. `stored` and `next` are `%ROWTYPE` (0045:58-59), so `stored.quantity` reads null with no row, and `was_paid` is false then. The sibling guards in the cut branch (0045:249, 0045:262-268) overwrite already and need no change.
- **Must preserve:** `packages/database/test/subscriptions.test.ts` "a later end keeps the purge date each picked channel holds" (unpaid then canceled keeps the unpaid date). "a granted user whose subscription ends keeps the granted 4 Pro, and the paid 4 get the purge date" (granted ranks get no row). The whole `block-removals.test.ts`, `pro-grants.test.ts` and `pro-picks.test.ts`. A redelivered end must still change nothing: the stored row is then canceled, so `was_paid` is false.
- **Do not touch:** the disconnect path (Reviewed and Dismissed, "route the disconnect through a definer"). `purgeDueOf`'s Pro check.
- **Proof:** `cp docs/reviews/stillstats-17/repro/end-path-purge-dates.case.ts packages/database/test/end-path-purge-dates.test.ts && pnpm exec vitest run packages/database/test/end-path-purge-dates.test.ts`. It is red now and green after the fix. Then port test 1 into `subscriptions.test.ts`'s "the granted slots come first" describe and delete the copy.

### 2. An end event carrying a lower quantity than the stored row dates only the lower quantity's ranks, so the rest never get a purge date — LOW

- **Location:** `packages/database/drizzle/0045_block_removal.sql:297`
- **Attribution:** introduced. The end path counts `next.quantity` from `bd6ba64f` (stillstats#20). A quantity that moves came with `4790e249` (#22) and `1bbcb51a` (#23).
- **Real-world trigger:** a removal's cut (quantity 2 to 1) is followed by `customer.subscription.deleted` (quantity 1). Stripe does not promise to deliver them in order, and the deletion arrives first. The cut's event then arrives, is older than the stored row, and returns early. This needs an end within Stripe's retry window of the cut, such as an immediate cancel from the dashboard. LOW, capped. Upgrade to MEDIUM if the webhook endpoint is ever down across a renewal: picks 5 to 8 then read as free with no purge date, so their history is hidden at once and never purged (ADR 0006).

**Evidence**

```sql
      WHERE rank > granted_slots AND rank <= granted_slots + slots_per_block * next.quantity
```
**Failure mode:** `repro/end-path-purge-dates.case.ts`, test 2. The stored row is active at quantity 2 with 8 picks, all Pro. A `canceled` event at quantity 1 dates picks 1 to 4, and picks 5 to 8 get null.

**Recommended fix:** the `CASE` line in finding 1's diff. Both changes go in one migration, since they are the same statement.
**Remediation brief**

- **Design intent:** an end dates every pick that was Pro just before it. That is 4 × the stored quantity when the stored row was paid, whatever quantity the end event carries.
- **Full surface:** same as finding 1.
- **Must preserve:** same as finding 1. An end over a row that was not paid keeps counting `next.quantity`.
- **Do not touch:** the cut branch's own quantity logic (0045:222-285).
- **Proof:** the same command as finding 1, test 2.

### 3. A user with 1 paid block and a Pro grant is told that cancelling stops Pro — LOW

- **Location:** `apps/web/src/subscribe.ts:272`, drawn at `apps/web/src/Settings.tsx:292`
- **Attribution:** introduced by `1bbcb51a` (stillstats#23). The grants it leaves out landed earlier, in `040b29dc` (#24).
- **Real-world trigger:** one of Nick's testers holds a grant, then subscribes (story 41). Settings shows "To stop Pro, cancel your subscription in the Customer Portal." under the Pro section. Cancelling ends only the paid block, and the granted channels stay Pro.

**Evidence** — `lastBlock: canManage && blocks === 1,` where `blocks` is the paid blocks alone. Executed: `proSectionOf` with `blocks: 1, grants: [{ blocks: 1 }]` answers `lastBlock: true`.
**Recommended fix:** draw the line only when no grant is held (`lastBlock: canManage && blocks === 1 && grants.length === 0`), or draw a second line for a user with grants. The copy is Nick's to approve on the PR.
**Remediation brief**

- **Design intent:** the last-block line tells a user why "Remove a block" is missing. It is the paid block that only the Portal cancels (ADR 0024). Granted blocks are never cancelled in the Portal.
- **Full surface:** `apps/web/src/subscribe.ts:272` (`proSectionOf`), `apps/web/src/subscribe.ts` `lastBlockText`, `apps/web/src/Settings.tsx:292`. Add a `settings.test.ts` case beside the existing last-block case, with a grant.
- **Must preserve:** the line for a paid-only user with 1 block, which the existing `settings.test.ts` last-block case covers.
- **Do not touch:** `canRemoveBlock`, which rightly counts paid blocks only (API `quantity >= 2`).
- **Proof:** `pnpm exec vitest run apps/web/src/settings.test.ts` with the new case red before the fix.

### 4. A user who holds only a grant, with a free granted slot, is offered Checkout for a free channel they could pick at no cost — LOW

- **Location:** `apps/api/src/routes/billing.ts:113` and `:130`, read by `apps/web/src/can-upgrade.ts:19`
- **Attribution:** introduced by `bd6ba64f` (#20), which gave the channel's `canSubscribe` its form, and exposed by `040b29dc` (#24): a grant gives slots without a subscription, so `account.subscribed` stays false.
- **Real-world trigger:** a tester with a 1-block grant and 3 owned channels takes one out of Pro. That channel's upgrade screen and the sidebar's "Upgrade" item offer a $7 Checkout, while Settings' "Pick for Pro" would make it Pro for free.

**Evidence**

```ts
  const canSubscribe =
    billing !== undefined && account.ownedChannels.length > 0 && !account.subscribed
  ...
      canSubscribe: canSubscribe && owner && tier === 'free',
```
`can-upgrade.ts`'s own doc says the gate is false "for a free channel of their own while their subscription is live (a slot of it is the way to Pro)", and a grant's free slot is the same way. Executed: `canUpgradeOf` answers true for that answer.
**Recommended fix:** in `entitlementsAnswerOf`, make a channel's `canSubscribe` false while the user's grant capacity has a free slot (`slotsInUse < 4 × granted blocks`). Settings' user-level `canSubscribe` stays as it is, since buying a block beside a grant is allowed (story 41).
**Remediation brief**

- **Design intent:** the per-channel `canSubscribe` decides the upgrade screen's pricing cards, the sidebar's "Upgrade" item and the subscribe-again link. It should not push a purchase while a free slot is the way to Pro.
- **Full surface:** `apps/api/src/routes/billing.ts:113-130`, the `canSubscribe` doc in `packages/api-types/src/billing.ts`, the `canUpgradeOf` doc in `apps/web/src/can-upgrade.ts`. Add an API case in `apps/api/src/pro-picks.test.ts`'s "seam 1" describe.
- **Must preserve:** `can-upgrade.test.ts`, and `canSubscribe: true` at user level for a grant-only user, which Settings' subscribe buttons need.
- **Do not touch:** the paid-subscription case of the same gate.
- **Proof:** the new API case asserts the free channel's `canSubscribe` is false while a granted slot is free, and true once every granted slot is in use.

### 5. The removal chooser drops keyboard focus on open and close, and its checkboxes have no group label — LOW

- **Location:** `apps/web/src/BlockRemoval.tsx:47-80`, `apps/web/src/Settings.tsx:282-294`
- **Attribution:** introduced by `1bbcb51a` (#23).
- **Real-world trigger:** a keyboard or screen reader user presses "Remove a block". That button unmounts, and focus falls to the document body. The chooser's instruction sits in a bare `<p>`, so the checkboxes are read with no question. "Cancel" and the confirm unmount the chooser the same way.

**Evidence** — the component renders `<p>{removalLineOf(...)}</p>` then a bare `<ul>` of checkboxes. `grep -n "focus" apps/web/src/BlockRemoval.tsx` finds nothing. The repo moves focus elsewhere: `App.tsx:616` (`opener.current?.focus()`), `Feedback.tsx:74`, `HeaderMenu.tsx:45`.
**Recommended fix:** wrap the list in `<fieldset>` with the removal line as its `<legend>`. Focus the fieldset's first checkbox on mount, and return focus to "Remove a block" (or "Keep the block") on close, mirroring `App.tsx:616`.
**Remediation brief**

- **Design intent:** the chooser stands in place of the "Remove a block" control until a confirm or a cancel.
- **Full surface:** `apps/web/src/BlockRemoval.tsx`, `apps/web/src/Settings.tsx:282-294`, a case in `apps/web/src/app.test.ts` asserting `document.activeElement` after open and after cancel.
- **Must preserve:** the default newest-picks choice (`defaultLeavingOf`) and the disabled confirm until `leave` channels are chosen.
- **Do not touch:** the chooser's copy.
- **Proof:** the new app.test case is red before and green after.

### 6. The web app's refusal paths for "Remove a block" and "Keep the block" have no test — LOW

- **Location:** `apps/web/src/App.tsx:692-700` (`removeBlock`), `:728-738` (`keepBlock`)
- **Attribution:** introduced by `1bbcb51a` (#23).
- **Real-world trigger:** a second tab removed the block first, so the preview answers 409 `removal_pending` or `last_block`, or the keep answers `no_removal`. The alert and the refetch that follow run in no test, so a regression there ships silently (rule `test-every-fallback-path`).

**Evidence** — `grep -l "last_block\|no_removal\|removal_pending\|cancellation_pending\|block_ended" apps/web/src/*.test.ts` prints nothing. The confirm's `picks_changed` and the add's `blocks_changed` are covered.
**Recommended fix:** two `app.test.ts` cases with the fake API answering the refusal. Remove answers 409 `last_block`: the alert shows its text and the chooser stays closed. Keep answers 409 `no_removal`: the alert shows and Settings redraws from a fresh entitlements read.
**Remediation brief**

- **Design intent:** a refusal shows why in the Pro section's alert and redraws from a fresh read where the state may have moved.
- **Full surface:** `apps/web/src/app.test.ts`, and `apps/web/src/fake-api.ts` if it cannot answer those refusals yet.
- **Must preserve:** the existing removal and keep cases in `app.test.ts`.
- **Do not touch:** `App.tsx` itself, unless a test goes red.
- **Proof:** each case asserts the alert text through its branch and the entitlements read count.

### 7. Three new tests pin fixed copy — LOW

- **Location:** `apps/web/src/upgrade.test.ts:226-229`, `apps/site/test/site.test.ts:1508` and `:1530-1545`
- **Attribution:** introduced by `124a7b33` (#25).
- **Real-world trigger:** Nick rewords the price note or the FAQ on the PR, which its own comments invite ("A draft for Nick's approval"), and these go red with no behaviour broken (rule `tests-state-a-rule`, copy tests).

**Evidence**

```ts
    expect(upgradeText.pricesNote).toBe(
      'Prices are for every block of 4 channels. Checkout sells 1 block, and you add more in Settings. ...',
```
The FAQ test matches phrase fragments such as `/\bpicked most recently by default\b/` and `/\bpicking it for Pro again before then keeps it\b/`.
**Recommended fix:** delete the `toBe` and the full-sentence `toMatch`, and keep the assertions that state a rule from outside the copy. That means the block size equal to `slotsPerBlock`, no "for each channel", no "changing soon", no footnote and no em-dash. The FAQ facts list is a copy test. Delete it, or cut it down to facts the code supplies (`$7`, `$70`, `4`, `30`).
**Remediation brief**

- **Design intent:** copy is held by Nick's approval, not the suite. A text assertion stays only where it observes a branch or a rule from elsewhere.
- **Full surface:** `apps/web/src/upgrade.test.ts:225-233`, `apps/site/test/site.test.ts:1497-1546`.
- **Must preserve:** the `sizes` check against `slotsPerBlock`, the `perChannel`, `changingSoon` and `footnote` checks, and every em-dash check.
- **Do not touch:** the copy itself.
- **Proof:** `pnpm exec vitest run apps/web/src/upgrade.test.ts apps/site/test/site.test.ts` stays green, and a one-word edit to the FAQ answer no longer turns it red.

### 8. `docs/deploy.md` still describes the worker's Stripe key and its alarm as channel deletion's — LOW

- **Location:** `docs/deploy.md:152` (the worker entry). The API entry on the line before it still says "with none no channel may subscribe".
- **Attribution:** pre-existing, exposed. The text is on `9136cc2a`. The branch moved the cancellation to account deletion (`cancelAccountSubscription`, `account_cancellations`, alarm "A subscription cancellation is still pending 12 hours after its account deletion", `packages/retention-engine/src/retention-engine.ts:311`) and updated README, but not this entry.
- **Real-world trigger:** the operator meets the account-deletion alarm, or wonders whether an unset key matters, and the doc sends them to `subscription_cancellations` and channel deletions.

**Evidence** — "For the cancellation and refund of a deleted paid channel's subscription, `STRIPE_SECRET_KEY` ... Unset, a paid channel's deletion still deletes the channel's rows on time, and its `cancelSubscription` job fails on every retry".
**Recommended fix:** say the key cancels and refunds a deleted account's subscription (and the channel cancellations a release before blocks left pending). Name both alarms and both tables, and change "no channel may subscribe" to "no one may subscribe" as README has it.
**Remediation brief**

- **Design intent:** deploy.md is the operator's reference for each env value and the alarm it feeds.
- **Full surface:** `docs/deploy.md:151-152`. Leave the Cloudflare Access team domain on line 151 alone (Nick kept it, run 1 close-out decision 4).
- **Must preserve:** the key's permission list (stillstats#63 owns any change to it).
- **Do not touch:** the `ADMIN_USER_IDS` sentence, which stillstats#58 owns.
- **Proof:** a read against `apps/worker/src/jobs.ts` and `packages/retention-engine/src/retention-engine.ts:303-340`.

### 9. Comment hygiene — LOW (aggregated)

- `packages/database/src/access.ts:30` — "Owns the pick_pro_channel and unpick_pro_channel functions and nothing else" → "Owns pick_pro_channel, unpick_pro_channel, schedule_block_removal and cancel_block_removal (migrations 0042, 0045)".
- `packages/database/src/subscriptions.ts:174-180` — "4 slots for each live paid block" → "4 slots for each live paid block and each granted block"; "Three paths write it" → name the cut's delete of the chosen picks and the removal's marks as well.
- `packages/entitlements/src/entitlements.ts:60` (`isPro`) — "4 slots for each live paid block" → "4 slots for each live paid or granted block".
- `packages/entitlements/src/entitlements.ts:72` (`entitlementOf`) — "picked inside its owner's capacity of a live paid subscription" → "of their live paid subscription and Pro grants".
- `packages/entitlements/src/entitlements.ts:409` and `:445` (`pickProChannel`, `fillFreeSlot` docs) — "a free slot of a live paid subscription" → "a free slot of their capacity, paid or granted".
- `packages/entitlements/src/entitlements.ts:93-95` — "the one place the window is written in code" → "the one place in TypeScript; the block removal's cut writes it in SQL too (0045, `cut_at + purge_window`)".
- `packages/api-types/src/billing.ts:83-90` (`canAddBlock`) — add "and no block removal is pending", as `routes/billing.ts:116` and README say.
- `docs/adr/0024-pro-in-blocks-of-4-channels-on-the-users-subscription.md:19` and `CONTEXT.md` "Purge date" — list the same causes in both: the Subscription ended, a Pro grant ended or was removed, the channel was taken out, or it was left over when a Block was removed.

## Needs Further Investigation

### A. A removal cleared by an `unpaid` turn leaves its Stripe schedule attached — confirm in the Stripe sandbox

For a Stripe account set to mark a subscription unpaid once its retries run out (README supports that setting), 0045:152 clears the stored removal and its marks, and nothing releases the schedule. If the user then pays in the Portal and the subscription returns to `active`, Settings offers "Remove a block". The preview and the confirm answer `removal_pending` from Stripe's schedule, "Keep the block" answers `no_removal`, and an add is refused, until the cut lands with no chosen channels. Confirm: in the sandbox, check that a schedule stays attached through `unpaid` and back to `active`. Then add an API test that delivers both events over a pending removal and reads `GET /me/block-removal` and `DELETE /me/block-removal`. If it holds, release the schedule when the status leaves the paid set, or keep the stored removal through `unpaid`.

### B. An account deleted after a block add refunds part of the previous period's proration — confirm in the Stripe sandbox

`packages/retention-engine/src/subscription-cancellation.ts:136-139` refunds `amount_paid × unused / period` of the latest invoice. An add puts its proration on the next invoice (`apps/api/src/billing.ts:551`), so a renewal invoice also carries the previous period's add, and the refund returns a share of it. That is a few dollars in the customer's favour, from the plan-switch precedent on the base. Confirm with a sandbox add, a renewal and a deletion. The fix would refund from the current period's subscription line only.

### C. Account deletion with a block removal pending — confirm Stripe's cancel succeeds with a schedule attached

`stripe.subscriptions.cancel` (`subscription-cancellation.ts:70`) runs with no regard for `subscription.schedule`, and the fake Stripe server cancels regardless (`packages/fake-stripe/src/index.ts`, `cancelSubscription`). Stripe documents that a dispute's automatic cancel releases a schedule first. The docs read on 2026-11-28 do not say what the cancel endpoint does. Fold into stillstats#56.

### D. A schedule create that times out after Stripe made it leaves a schedule nobody stored

`apps/api/src/billing.ts` `removeBlock` creates the schedule before its `try`. When stripe-node's retries end in an error after Stripe made it, no ID is known and `reportLeft` is never called, so adds and removals answer `removal_pending` until the period end. Confirm whether the create carries an idempotency key that makes the retry safe, and what `from_subscription` does at its end.

### E. A double click on "Remove the block" or "Keep the block" sends two requests

`apps/web/src/App.tsx:709` and `:728` set no pending flag. `AdminGrants` sets one (`granting`). Confirm with an app.test that clicks twice before the answer, and then decide how the server answers the second.

## Reviewed and Dismissed

- Later migrations losing earlier behaviour — each redefinition of `record_user_subscription`, the pick pair and `pro_state` only adds (finder A diff).
- A grant end while a removal is pending double-counting — the cut keeps the grant end's dates for marked picks outside `pro_before` and dates the rest, which leaves 4 Pro, the right capacity.
- The `proGrantEnd` job for a removed grant or a deleted user — `pro_grant_end_of` answers null and `end_pro_grant` answers `no_grant`.
- pg-boss dropping a far-future grant-end job — `keep_until` is `start_after` plus retention in 12.36.0.
- Add a block while the subscription is set to cancel at the period end — Stripe collects the pending proration at the period end (docs.stripe.com/billing/subscriptions/cancel, read 2026-11-28), so the user pays for the block they used, as the confirm says. Hiding Add while cancelling would need the stored cancellation stillstats#57 proposes.
- Remove the last paid block while holding a grant — refused `last_block`, since the route, `removableBlockOf` and `canRemoveBlock` all count paid blocks only.
- Route the disconnect through a definer that clears `pro_ends` for the picks it turns Pro — finding 1's end-path fix covers the harm, and a stale row on a Pro channel is otherwise inert (`purgeDueOf` checks Pro first, `entitlementOf` answers paid with no date).
- A failed synchronous record after an add answers 500 — the webhook records the raise later, and no fallback was added.
- Admin grants routes — every route sits behind the allowlist middleware with `admin.all('*', notFound)`, and blocks, end day and email are validated (`admin-grants.test.ts:108`, `:270`).
- Em-dashes in shipped copy — none in any added line of the web app, the site, the highlight or the release note.
- Public repository — no home path, real ID, host or secret in the added lines, and `pnpm check:private --range` passes.

## Minor / nits

- `proGrantEnd` runs on pg-boss's default two retries with no delay (`packages/database/src/jobs.ts:62-66`), and nothing sweeps a grant whose job failed, so it would keep counting past `ends_at`.
- The cut writes the 30-day window in SQL (`0045:245`, `:256`, `cut_at + purge_window`), where the epic names `purgeDateOf` as the one place. Comment entry above.
- `schedule_block_removal` accepts any `next_quantity >= 1` (0045:349), and only the API computes `quantity - 1`.
- `pro_ends_web` (0040:16) is `FOR ALL` for any member of the channel, not SELECT. No API code writes `pro_ends` in the user scope today.
- The new definer functions set `search_path = pg_catalog, public` without `pg_temp` last. This pattern is older than the branch.
- A grant created while a removal is pending still unpicks the marked channels at the cut, though the larger capacity could hold them. "Keep the block" undoes it.
- Settings can show a marked pick as leaving at the cut after a grant end already took it out (`entitlements.ts:274`).
- The removal's `leave` is counted from the stored quantity, while `blocks` is checked against Stripe's.
- `GET /me/block-removal` can release a finished schedule on Stripe (`releaseFinishedRemoval`). The release is idempotent, but a read route mutates.
- The fake Stripe server never answers a repeated idempotency key from the first answer, and never yields a `completed` or `canceled` schedule.
- The chooser can label a channel by its internal ID after a disconnect while it is open (`Settings.tsx:157`), since `removalPreview` is not cleared.
- Every owned channel's "Pick for Pro" and "Take out of Pro" share one accessible name (`Settings.tsx:235`), as "Disconnect" did before.
- `block_added` and `block_removed` carry paid blocks, and `pro_channel_selected` carries paid plus granted (`App.tsx` `pickChannel`). A dashboard reading `blocks` mixes the two.
- Copy for Nick's review on the PR: `apps/site/terms.html:84` ("since your subscription also pays for your other channels") reads oddly for a one-channel owner. `packages/releases/notes/2026.11.19.md:21` still says a disconnect cancels and refunds. `apps/web/src/upgrade.ts:19` "deeper analytics for this channel".

## Test quality

The branch adds or changes 51 test files. Copied into a scratch worktree at `9136cc2a` and run there, 1388 tests passed and 379 failed or did not import. Of the passing ones, every title new to its file comes from a `test.each` table or a renamed case already on the base, except one: `packages/fake-stripe/src/fake-stripe.test.ts:575` "a Portal session records the configuration it names". It passes unchanged at the base, since the base fake already recorded the session's form body. Its commit, `4790e249`, fixed no finding. It asserts nothing the branch added, so delete it, or point it at a behaviour the branch did add to the fake.

- Tautology shapes found: 0 in the new database and API tests. They seed through the real functions and assert rows and answers through the harness as `app`, and the RLS tests seed refused rows.
- Copy tests: finding 7. Borderline: `apps/web/src/settings.test.ts:280` (`blockAddedTextOf(2)` toBe a whole sentence) and `:401` (`grantedBlocksTextOf(2, null)`). Each states a count or a plural rule, so assert the computed part (`8`, `blocks`) rather than the sentence.
- Untested branches: finding 6.

## Before opening the PR

- **CI readiness:** lint, typecheck, build, test and the browser walk all pass at `f5239069`. The fix for findings 1 and 2 adds migration 0046, which needs its journal entry and snapshot, made as 0043 was.
- **Commit hygiene:** this doc and `repro/end-path-purge-dates.case.ts` are the only additions. The repro is linted, and it is a `.case.ts`, which the vitest include does not pick up.
- **Likely reviewer asks:** the copy, which Nick approves word for word on the PR (the upgrade note, the FAQ, the terms); the Stripe sandbox items A to C; the release that ships this (stillstats#53, `removes: true`).

## Verdict

Not ready as-is. The gate is finding 1, with finding 2 in the same migration, since together they fix one SQL statement. Once those land, the branch is ready to open, and findings 3 to 9 can follow as tickets or in the same round. No prior pre-PR review of the whole branch exists, so there is no prior closure to count.

## Remediation — 2026-11-28

Scope: CRITICAL, HIGH and MEDIUM, the default. Finding 1 is the only one in scope; findings 2 to 9 are LOW and deferred to Nick.

| Finding                  | Commit                                                                                                                                  | Proof                                                                                                                                                                                                                                                                                                                                                                                                                                                | Comments added                                                                                                                                                                                                                                                          | Verify verdict                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM)               | `bf6886f3` stillstats#17 pre-PR review 1 finding 1: A subscription end keeps the old purge date of a pick a disconnect turned Pro again | red→green: `repro/end-path-purge-dates.case.ts` test 1 (red at `584a46c7`, green after), ported as `packages/database/test/subscriptions.test.ts` "an end gives a pick that a disconnect turned Pro again its own purge date, replacing the grant end's" (red before the migration, green after); `pnpm exec vitest run packages/database` 240 of 240 and `pnpm exec vitest run apps/api` 1128 of 1128 pass; `pnpm typecheck` and `pnpm lint` exit 0 | 26, all in the migration's SQL: 9 header lines stating why the guard widens (a stale `pro_ends` row on a Pro pick is reachable and inert until the end), as 0043 and 0045 head theirs, and 17 copied verbatim from 0045's function body, which the redefinition repeats | proved by execution: a one-line guard in the end branch, red before and green after in the real runner, with every Must preserve suite green (`subscriptions`, `block-removals`, `pro-grants`, `pro-picks`, `user-subscriptions-migration`). Audit of the line: a first row and a redelivered end over a canceled row leave `was_paid` false, so they keep the first date; `past_due` then an end overwrites, as intended; `ends_written` can now count an overwrite with the same date, which only happens when `was_paid` and so `row_changed` already answer `recorded` |
| 2 (LOW)                  | — deferred                                                                                                                              | repro test 2 still red after `bf6886f3`, as expected                                                                                                                                                                                                                                                                                                                                                                                                 | —                                                                                                                                                                                                                                                                       | deferred: LOW tail. Needs migration 0047 (see Approach decisions)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 3 (LOW)                  | — deferred                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                       | deferred: LOW tail; the copy is Nick's to approve                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 4 (LOW)                  | — deferred                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                       | deferred: LOW tail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 5 (LOW)                  | — deferred                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                       | deferred: LOW tail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 6 (LOW)                  | — deferred                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                       | deferred: LOW tail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 7 (LOW)                  | — deferred                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                       | deferred: LOW tail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 8 (LOW)                  | — deferred                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                       | deferred: LOW tail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 9 (LOW, comment hygiene) | — deferred                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                       | deferred: LOW tail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

### Known regressions, deferred

- None. No verify agent ran, and the round introduced no open item.

### Rework briefs

- None. No rework pass was needed.
