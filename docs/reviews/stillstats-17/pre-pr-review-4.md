# Pre-PR review: stillstats#17 Pro in blocks of 4 channels, with Pro grants

**Branch:** `stillstats-17-pro-channel-blocks` vs `origin/main` (merge-base `9136cc2a` Merge pull request #31 from nick-vogel/stillstats-30-quota-request)
**Reviewed at:** HEAD `38a1cddd` (stillstats#17 pre-PR review 3), no uncommitted changes, no untracked files before this doc. 140 files total against the merge-base, +45855 / −1429.
**Reviewed against:** the epic stillstats#17 (user stories 1 to 48, Implementation Decisions and Testing Decisions), its closed tickets #19 to #25, ADR 0024, ADR 0022, CONTEXT.md, prior reviews 1 to 3 (`docs/reviews/stillstats-17/pre-pr-review-{1,2,3}.md`), the global rules in `~/.claude/rules/`, and the repo rules `public-repository`, `row-level-security-tests`, `youtube-test-limits`. Fresh whole-branch second-opinion pass (`--fresh`). Already-filed follow-up tickets (`stillstats#32` sub-issues #33 to #62, plus #64 to #73) and review 1's deferred LOW findings (3 to 6, 8, 9) and NFI items (A to E) are not repeated as new findings here. No `AGENTS.md` or `CLAUDE.md` exists in the repo.
**Date:** 2026-11-28
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                       | Method                                                                                                                                                       | Result                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint, typecheck, build, private-term checks | `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`                                            | all exit 0; Biome checked 936 files cleanly, 19/20 workspace projects built and typechecked                                                                                                                                                                                                                                                                    |
| Full test suite                             | `pnpm test` against local Postgres on 5432                                                                                                                   | exit 0; 251 test files, 6448 passed, 1 expected fail (53.70s)                                                                                                                                                                                                                                                                                                  |
| Not run                                     | `pnpm run --if-present test:browser`                                                                                                                         | not re-run in this pass; review 3 ran it green at `bedf0890` and only review 3's doc commit (`38a1cddd`) landed since                                                                                                                                                                                                                                          |
| Not run                                     | Base-checkout tautology check (`git worktree add` at `9136cc2a`)                                                                                             | not run: non-Claude second-opinion runs stay out of `git worktree add` (`SKILL.md`, "When the reviewer is not Claude"); static read of the new test suites and RLS policy tests ran instead, and review 1 ran the base-checkout pass at `f5239069`                                                                                                             |
| Not run                                     | Live Stripe sandbox checks (review 1 NFI A to C)                                                                                                             | needs Nick's sandbox key; fake Stripe checks none of Stripe's Managed Payments rules                                                                                                                                                                                                                                                                           |
| Finding 1                                   | `repro/disconnect-stale-entitlements.case.ts` executed in a scratch runner in happy-dom over `App` and `fake-api.ts`                                         | red at `38a1cddd`: 0 new `GET /api/me/entitlements` calls after disconnect, slot line stuck at `5 of 8 slots in use`, `.block-removal` stays open showing raw channel ID `c1`                                                                                                                                                                                  |
| Finding 2                                   | `repro/over-capacity-picks.case.ts` executed in a scratch runner against real Postgres and the HTTP API, plus happy-dom probe on `Settings` / `proSectionOf` | red at `38a1cddd`: after a grant ends with 1 paid block remaining, C5 and C6 stay `{ tier: 'free', picked: true }`; Settings renders `Free`, `"unless you pick it for Pro again."`, and `"Take out of Pro"`; unpicking C1 silently promotes C5 (`slotsInUse: 4`); `PUT` on C6 leaves it Free; `PUT` on C7 returns `409 no_free_slot`                           |
| Findings 3, 4, 5, 6                         | Scratch Vitest probes against the real Postgres + HTTP API + fake Stripe (probes C, D, F-api) and happy-dom `App` / `proSectionOf` (probes E, F-web)         | all 4 reproduced at `38a1cddd`: C returned `{ blocks: 2, leave: 4 }` and scheduled the cut; D returned `leavesAt: '2026-12-17T12:00:00.000Z'` on a `free` channel; E made 0 `GET /api/me/entitlements` calls after grant submit; F returned `paid` channels on `GET /me/entitlements` while `DELETE /pro-pick` returned 404 and `proSectionOf` returned `null` |

**Overall:** The branch's core billing, migration, RLS, and test infrastructure are well engineered, and every check in `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, and `pnpm check:private` passes. Two previously unfiled MEDIUM defects cross ticket boundaries and should be fixed before opening the PR: disconnecting a channel in Settings never refreshes `entitlements` or closes an open block-removal chooser, and over-capacity rows left in `pro_picks` when capacity shrinks while live blocks remain make Settings display `"Take out of Pro"` on Free channels and prevent swapping a chosen channel in. Four LOW defects were also proved and can ship as follow-up tickets or alongside the MEDIUM fixes.

## Approach decisions

- Carried from reviews 1 to 3: the end path of `record_user_subscription` dates every pick that was Pro just before the end, computing `pro_before` when `was_paid`, counting `greatest(stored.quantity, next.quantity)` blocks of ranks, and guarding updates with `pro_ends.purge_after IS NULL OR pro_ends.channel_id = ANY (pro_before)`. A disconnect stays a plain membership delete with no function. Each fix to a Postgres function goes in a new migration that redefines it from the newest body with `CREATE OR REPLACE`, leaving applied migrations (`0040` to `0047`) untouched.
- Carried from review 1 finding 7: copy is held by Nick's approval on the PR, not the suite; copy tests assert only code-backed facts (`slotsPerBlock`, `purgeDateOf`, `upgradeText.pricesNote`) and stale-phrase bans.
- New in round 4 (for Finding 1): `disconnect()` in `apps/web/src/App.tsx` refreshes `entitlements` in the background/awaited safe path after `readChannels()` (dropping errors quietly as `App.tsx:529` and `:767` do, and guarding on `sessionNumber.current`), and clears `removalPreview` so an open block-removal chooser never outlives a channel list change.
- New in round 4 (for Finding 2): over-capacity rows stay in `pro_picks` only when remaining capacity is 0 (a subscription ended or the last grant ended with no paid blocks, so a return remembers earlier picks). Whenever capacity shrinks or resumes to a positive count (`end_pro_grant` with `capacity_after > 0`, `record_user_subscription`'s cut overflow, and `record_user_subscription`'s turn-to-paid when stored picks exceed the new capacity), picks ranked above the live capacity are unpicked (`DELETE FROM pro_picks`) in a new migration `0048`, and `proSectionOf` in `apps/web/src/subscribe.ts` gates the `unpick`/`pick` control on `tier === 'paid'` rather than `picked`. This aligns grant ends and cut overflows with normal block-removal cuts (`0047:221-225`) and ADR 0024's rule that an unpick frees its slot and fills it with nothing.

## Confirmed Issues

### 1. Disconnecting a channel in Settings never refreshes entitlements or closes an open block-removal chooser — MEDIUM

- **Location:** `apps/web/src/App.tsx:620-635`
- **Attribution:** pre-existing, exposed. `git show 9136cc2a:apps/web/src/App.tsx` shows `disconnect()` already called only `setChannels(await readChannels())` on the base, where subscriptions belonged to individual channels and removing the channel hid its row. This branch (`bd6ba64f`, `c8b9ee50`, `1bbcb51a`, `040b29dc`) moved slot counts, `slotsFull`, `canSubscribe`, promoted picks, and the block-removal chooser onto user-level `entitlements`, which now change on disconnect without being re-read.
- **Real-world trigger:** Any creator on Pro (paid or granted) opens Settings and clicks Disconnect on one of their channels (story 33). The channel disappears from "Your channels", yet Settings still shows the old `N of M slots in use` count, keeps showing `"Every slot is in use, so this channel stays Free."` on an unpicked free channel, keeps showing Subscribe buttons if the creator disconnected their last owned channel, keeps any promoted pick labeled Free, and if the block-removal chooser was open, leaves it open showing the disconnected channel's raw internal ID.

**Evidence**

```ts
  async function disconnect(channelId: string) {
    track({ name: 'disconnect_channel_clicked' })
    if (!window.confirm(disconnectWarning)) return
    const answer = await disconnectChannel(channelId).catch((reason: unknown) => {
      if (disconnected.current.has(channelId)) return null
      throw reason
    })
    if (answer !== null) {
      disconnected.current.add(channelId)
      clearAlertFrom(disconnectAlertOf(channelId))
      showSuccess(answer.text, answer.asksToAct)
    }
    setChannels(await readChannels())
    // Any failure that passed the set check before the add has written its alert by now.
    clearAlertFrom(disconnectAlertOf(channelId))
  }
```
**Failure mode:** `repro/disconnect-stale-entitlements.case.ts`. With 5 Pro channels on 2 blocks in Settings and the "Remove a block" chooser open, confirming Disconnect on Channel 1 sends `POST /api/channels/c1/disconnect` and `GET /api/channels`, but makes 0 new `GET /api/me/entitlements` calls (`readsBefore = 1`, `readsAfter = 1`). Settings still displays `5 of 8 slots in use` with only 4 channels left, and `.block-removal` stays open rendering raw `c1` as a checkbox label.

**Recommended fix**

```diff
   async function disconnect(channelId: string) {
     track({ name: 'disconnect_channel_clicked' })
     if (!window.confirm(disconnectWarning)) return
+    const started = sessionNumber.current
     const answer = await disconnectChannel(channelId).catch((reason: unknown) => {
       if (disconnected.current.has(channelId)) return null
       throw reason
     })
     if (answer !== null) {
       disconnected.current.add(channelId)
       clearAlertFrom(disconnectAlertOf(channelId))
       showSuccess(answer.text, answer.asksToAct)
     }
     setChannels(await readChannels())
+    setRemovalPreview(null)
+    await readEntitlements().then(
+      (next) => {
+        if (sessionNumber.current === started) setEntitlements(next)
+      },
+      () => {},
+    )
     clearAlertFrom(disconnectAlertOf(channelId))
   }
```
**Remediation brief**

- **Design intent:** Every Settings action that mutates a user's channels or Pro state must leave the Pro section and channel badges consistent with the server (`pickChannel`, `unpickChannel`, `addBlock`, `confirmRemoval`, and `keepBlock` all call `setEntitlements`). Disconnecting a channel frees its Pro slot at once on the server (`packages/accounts/src/accounts.ts:152-161` deletes its membership) and invalidates any open `BlockRemoval` preview. If the follow-up `readEntitlements()` fails, it must not throw or raise a Disconnect error alert after the disconnect already succeeded and showed its success toast (mirroring `App.tsx:767` `readSupport().then(setSupport, () => {})`); if the session ended while the read was in flight, the `sessionNumber.current === started` guard drops the stale response.
- **Full surface:** `apps/web/src/App.tsx:620-635` (`disconnect`). Also update `apps/web/src/fake-api.ts:864-868` so a fake disconnect removes the channel from `api.entitlements.channels` and recomputes `slotsInUse` and `canSubscribe`, and add a test in `apps/web/src/app.test.ts` verifying that disconnecting a Pro channel refreshes entitlements (updating the displayed `slotsInUse` count) and closes an open `.block-removal` chooser, plus a fallback test where `GET /api/me/entitlements` fails after disconnect without raising a disconnect error alert or hiding the success toast (`test-every-fallback-path`).
- **Must preserve:** All existing Disconnect tests in `apps/web/src/app.test.ts` (including concurrent disconnect alert clearing at `app.test.ts:1415-1510`) and `apps/api/src/disconnect.test.ts`. `clearAlertFrom(disconnectAlertOf(channelId))` must remain after the awaits so late failures of an earlier concurrent disconnect stay cleared.
- **Do not touch:** The server-side disconnect path (`packages/accounts/src/accounts.ts:152-161`, review 1 Reviewed and Dismissed) and `apps/web/src/Settings.tsx:155-158` (`titleOf`).
- **Proof:** `cp docs/reviews/stillstats-17/repro/disconnect-stale-entitlements.case.ts apps/web/src/disconnect-stale-entitlements.test.ts && pnpm exec vitest run apps/web/src/disconnect-stale-entitlements.test.ts` (red at `38a1cddd`, green after the fix; port into `apps/web/src/app.test.ts` and delete the copy).

### 2. Over-capacity picks left in `pro_picks` after capacity shrinks show "Take out of Pro" on Free channels and block swapping another channel in — MEDIUM

- **Location:** `packages/database/drizzle/0044_pro_grants.sql:611-627` (`end_pro_grant`), `packages/database/drizzle/0047_end_replaces_only_pro_purge_dates.sql:176-203` and `:237-266` (`record_user_subscription`), `apps/web/src/subscribe.ts:254-262` (`proSectionOf`)
- **Attribution:** introduced by `040b29dc` (stillstats#24, `end_pro_grant` leaving over-capacity picks in `pro_picks`), `1bbcb51a` (stillstats#23, cut overflow leaving over-capacity picks in `pro_picks`), and `c8b9ee50` (stillstats#21, `proSectionOf` deriving the pick/unpick control from `picked` rather than `tier === 'paid'`).
- **Real-world trigger:** A creator with 1 paid block (or 2 grants) and a temporary 1-block Pro grant has 6 to 8 channels on Pro. When the grant ends (or Nick removes it), capacity drops to 4 and channels 5 to 8 become `tier: 'free'` with a 30-day purge date while remaining in `pro_picks` (`picked: true`). The same state occurs when a channel was connected or picked after a block removal was confirmed and loses Pro at the cut (`remove-block.test.ts:357`), or when a 2-block subscriber cancels (8 picks kept) and returns via Checkout with 1 block (4 slots). In Settings, each affected channel displays `Free`, `"Its stored history is deleted on <date> unless you pick it for Pro again."`, and a **`Take out of Pro`** button whose confirmation warns `"Take this channel out of Pro? It turns Free, and its stored history is deleted in 30 days..."`. Worse, if the creator tries to keep channel 6's history (story 16) or swap in a 7th channel (story 11) by taking channel 1 out of Pro, `unpick_pro_channel(C1)` silently promotes channel 5 instead of freeing a slot (`slotsInUse` stays `4 of 4`), `PUT /api/channels/C6/pro-pick` returns `200 unchanged` while leaving C6 Free, and `PUT /api/channels/C7/pro-pick` fails with `409 no_free_slot`.

**Evidence**
`apps/web/src/subscribe.ts:254-261`:

```ts
        const control: PickControl | null = total === 0 ? null : picked ? 'unpick' : 'pick'
        const channel = {
          tier,
          picked,
          purgeDate,
          control,
          slotsFull: slotsFull && tier === 'free' && !picked,
          leavesAt,
        }
```
`packages/database/drizzle/0044_pro_grants.sql:611-627` writes `pro_ends` for `rank > capacity_after AND rank <= capacity_before` and deletes the grant without deleting those over-capacity rows from `pro_picks` when `capacity_after > 0`; `0047:237-253` does the same for cut overflow picks, and `0047:176-203` does the same when a returning subscriber has more stored picks than `granted_slots + slots_per_block * next.quantity`.

**Failure mode:**

- API/DB (`repro/over-capacity-picks.case.ts`): With 1 paid block + 1 granted block and 6 picks (`C1..C6`) plus unpicked `C7`, removing the grant leaves `C5` and `C6` as `{ tier: 'free', picked: true, purgeDate: '2026-12-27T12:01:00.000Z' }`. Calling `DELETE /api/channels/C1/pro-pick` leaves `slotsInUse: 4` and silently promotes `C5` to `paid`; `PUT /api/channels/C6/pro-pick` answers `200` with `C6` still `free`; `PUT /api/channels/C7/pro-pick` answers `409 { refusal: 'no_free_slot' }`.
- Web (happy-dom probe against `Settings`): Channel 5 renders `"Channel 5 ... Free Its stored history is deleted on December 28, 2026 unless you pick it for Pro again. Take out of Pro"`.

**Recommended fix**

1. In a new migration `packages/database/drizzle/0048_unpick_over_capacity_picks.sql` redefining `end_pro_grant` (from `0044:567-629`) and `record_user_subscription` (from `0047:14-309`) with `CREATE OR REPLACE`:
   - In `end_pro_grant`, after inserting `pro_ends` and before `DELETE FROM pro_grants`:
```diff
   ON CONFLICT (channel_id) DO UPDATE
     SET ended_at = excluded.ended_at, purge_after = excluded.purge_after;

+  IF capacity_after > 0 THEN
+    DELETE FROM pro_picks
+    WHERE user_id = user_key AND channel_id IN (
+      SELECT channel_id
+      FROM (
+        SELECT p.channel_id,
+          row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
+        FROM pro_picks p
+          JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
+            AND o.role = 'owner'
+        WHERE p.user_id = user_key
+      ) counted
+      WHERE rank > capacity_after
+    );
+  END IF;
+
   DELETE FROM pro_grants WHERE id = ended_grant;
```

- In `record_user_subscription`, at the end of the turn-to-paid/raise branch (`0047:203`, after `DELETE FROM pro_ends WHERE channel_id = ANY (turned_pro);`) and at the end of the cut branch (`0047:266`, after `DELETE FROM pro_ends WHERE channel_id = ANY (turned_pro);`), delete picks of `user_key` ranking above `granted_slots + slots_per_block * next.quantity`:
```diff
       DELETE FROM pro_ends WHERE channel_id = ANY (turned_pro);
+      DELETE FROM pro_picks
+      WHERE user_id = user_key AND channel_id IN (
+        SELECT channel_id
+        FROM (
+          SELECT p.channel_id,
+            row_number() OVER (ORDER BY p.picked_at, o.created_at, p.channel_id) AS rank
+          FROM pro_picks p
+            JOIN memberships o ON o.channel_id = p.channel_id AND o.user_id = p.user_id
+              AND o.role = 'owner'
+          WHERE p.user_id = user_key
+        ) counted
+        WHERE rank > granted_slots + slots_per_block * next.quantity
+      );
```

2. In `apps/web/src/subscribe.ts:254-262`:
```diff
-        const control: PickControl | null = total === 0 ? null : picked ? 'unpick' : 'pick'
+        const control: PickControl | null =
+          total === 0 ? null : tier === 'paid' ? 'unpick' : 'pick'
         const channel = {
           tier,
           picked,
           purgeDate,
           control,
-          slotsFull: slotsFull && tier === 'free' && !picked,
+          slotsFull: slotsFull && tier === 'free',
           leavesAt,
         }
```
**Remediation brief**

- **Design intent:** `pro_picks` remembers a user's channels across a full end (capacity 0 -> returning subscriber or new grant restores them in rank order, ADR 0024). While the user holds live capacity (`> 0`), every counting pick must sit inside capacity (`picked === (tier === 'paid')`) so that Free channels show `"Pick for Pro"` and unpicking any Pro channel truly frees a slot without silently promoting another channel (ADR 0024: "An unpick frees the slot and fills it with nothing"). Both `app_pro_grant` (`0044:49`) and `app_billing` (`0045:20`) already hold `DELETE ON pro_picks`. `CREATE OR REPLACE` preserves function owners (`app_pro_grant`, `app_billing`) and `EXECUTE` grants, as `0044` to `0047` do.
- **Full surface:** New `packages/database/drizzle/0048_unpick_over_capacity_picks.sql` with `meta/0048_snapshot.json` (copy of `0047_snapshot.json` with new `id` and `prevId`) and `meta/_journal.json` idx 48; `apps/web/src/subscribe.ts:254-262`; update the 4 existing tests that previously asserted over-capacity rows stayed in `pro_picks` while `capacity > 0` (`apps/api/src/admin-grants.test.ts:219`, `packages/database/test/subscriptions.test.ts:1012-1045`, `packages/database/test/subscriptions.test.ts:1222-1268`, and `packages/database/test/pro-picks.test.ts:384-411`: for `subscriptions.test.ts:1222, 1249` and `pro-picks.test.ts:384`, seed the over-capacity `pro_picks` row directly in the test setup so `0047`'s end-path SQL guard and `unpick_pro_channel`'s defensive promotion path stay tested); add a `settings.test.ts` case for `{ tier: 'free', picked: true }` confirming `control: 'pick'` and `slotsFull: true`.
- **Must preserve:** All capacity-0 return behavior: ending a subscription (`0047:268-298`) and ending the last grant when `capacity_after = 0` must keep `pro_picks` rows so a subsequent purchase or grant restores the user's earlier channels (`packages/database/test/pro-grants.test.ts:160`, `packages/database/test/subscriptions.test.ts` return tests). Also preserve `apps/api/src/remove-block.test.ts`, `packages/database/test/block-removals.test.ts`, `packages/database/test/migrations.test.ts`, and `apps/web/src/settings.test.ts`.
- **Do not touch:** Applied migrations `0044` to `0047` (Approach decisions). `pro_state` (`0044:68-107`). The `0047` end-path `pro_before` guard (`0047:268-298`).
- **Proof:** `cp docs/reviews/stillstats-17/repro/over-capacity-picks.case.ts apps/api/src/over-capacity-picks.test.ts && pnpm exec vitest run apps/api/src/over-capacity-picks.test.ts` (red at `38a1cddd`, green after the fix; port into `apps/api/src/pro-picks.test.ts` and `packages/database/test/pro-grants.test.ts`, then delete the copy).

### 3. Block-removal preview and confirm compute `leave` from stored quantity while checking `blocks` against Stripe's quantity — LOW

- **Location:** `apps/api/src/routes/billing.ts:321-356`
- **Attribution:** introduced by `1bbcb51a` (stillstats#23).
- **Real-world trigger:** Stripe holds a higher quantity than `user_subscriptions.quantity` (for example, `addBlock` succeeded on Stripe, its synchronous DB record failed with 500, and the raise webhook has not landed yet) when the owner clicks "Remove a block". `GET /api/me/block-removal` returns `blocks` from Stripe (`3 - 1 = 2`, 8 slots) paired with `leave` computed from the stale stored quantity (`8 - (2 - 1) * 4 = 4`), asking the user to pick 4 channels to lose Pro even though 2 blocks hold all 8. Confirming schedules the 3-to-2 cut on Stripe while marking 4 channels to be unpicked. **LOW, capped:** requires a failed synchronous record after `addBlock` (or an out-of-band Stripe quantity change) followed by a block removal before the webhook lands. Upgrade to MEDIUM if GlitchTip records a failed `POST /api/me/blocks` write after a Stripe update.

**Evidence**
`apps/api/src/routes/billing.ts:323-335` and `:343-355`:

```ts
    const removal = await database.asUser(c.get('user').id, blockRemovalOf)
    ...
    const preview = await billing.previewRemoval({ subscriptionId: removal.subscription })
    if (preview.kind !== 'preview') return refuse(c, preview.kind)
    return c.json({
      blocks: preview.blocks,
      periodEnd: preview.periodEnd.toISOString(),
      leave: removal.leave,
      channels: removal.proPicks,
    } satisfies BlockRemovalPreviewAnswer)
```
**Failure mode:** Executed against the real API, Postgres, and fake Stripe with DB `quantity = 2` (8 picks) and Stripe `quantity = 3`: `GET /api/me/block-removal` returned `200 { blocks: 2, leave: 4, channels: [8 picks] }`, and `POST /api/me/block-removal` with `{ blocks: 2, leaving: [4 channels] }` returned `200`, scheduling a 3-to-2 cut while marking 4 channels to leave.

**Recommended fix**

```diff
     const preview = await billing.previewRemoval({ subscriptionId: removal.subscription })
     if (preview.kind !== 'preview') return refuse(c, preview.kind)
+    if (preview.blocks !== removal.quantity - 1) return refuse(c, 'blocks_changed')
```
and in `POST /me/block-removal` before `choiceHolds`:

```diff
     if (removal.quantity <= 1) return refuse(c, 'last_block')
+    if (requested.blocks !== removal.quantity - 1) return refuse(c, 'blocks_changed')
     if (!choiceHolds(requested.leaving, removal.proPicks, removal.leave)) {
```
**Remediation brief**

- **Design intent:** `blockRemovalOf` computes `leave` and `proPicks` for a cut to `removal.quantity - 1` paid blocks. Both `GET` and `POST /api/me/block-removal` must refuse with `409 blocks_changed` whenever Stripe's quantity (or the confirmed `requested.blocks`) disagrees with `removal.quantity - 1`, so `leave` and the scheduled Stripe target quantity always refer to the same block count. `apps/web/src/App.tsx:692-724` already maps `blocks_changed` via `removalRefusalTexts`.
- **Full surface:** `apps/api/src/routes/billing.ts:328-335` and `:346-350`. Add a test in `apps/api/src/remove-block.test.ts` seeding Stripe at quantity 3 while DB holds quantity 2 and asserting `GET` and `POST` both answer `409 blocks_changed` with no schedule created.
- **Must preserve:** All existing tests in `apps/api/src/remove-block.test.ts` (including `"a stale block count is refused with blocks_changed, and no schedule is made"` at line 625).
- **Do not touch:** `packages/entitlements/src/entitlements.ts:334-361` (`blockRemovalOf`) and `apps/api/src/billing.ts:563-631`.
- **Proof:** `pnpm exec vitest run apps/api/src/remove-block.test.ts` with the new case red before and green after.

### 4. `proAccountOf` still flags an already-Free channel as leaving at the cut after a grant ends during a pending removal — LOW

- **Location:** `packages/entitlements/src/entitlements.ts:251, 271-275`
- **Attribution:** introduced by `1bbcb51a` (stillstats#23) and exposed with `040b29dc` (stillstats#24).
- **Real-world trigger:** A user with at least 2 paid blocks and a Pro grant schedules a block removal (marking channel 9 to leave), and the grant ends before the paid period ends. Channel 9 turns Free with the grant end's purge date, yet `GET /api/me/entitlements` still returns `leavesAt: <periodEnd>` on it, so Settings displays `Free`, its purge date, and `"Loses Pro on <periodEnd>."` together. (Note: Finding 2's fix also removes the mark on grant end when `capacity_after > 0`; fixing `proAccountOf` directly keeps the invariant in `losingAtCut` alone even if any marked non-Pro row exists.)

**Evidence**
`packages/entitlements/src/entitlements.ts:271-275`:

```ts
    ownedChannels: owned.map(({ channelId, pickedAt, leaving }) => ({
      channelId,
      picked: pickedAt !== null,
      leaving: leaving === true || losing.has(channelId),
    })),
```
`losingAtCut` (`entitlements.ts:289-310`) already includes every marked pick inside `blocksNow * slotsPerBlock` (`...pro.filter(({ marked }) => marked)`), so `leaving === true ||` only adds channels outside `pro` (already Free) or when `removalBlocks === null`.

**Failure mode:** Executed against the real API and Postgres (2 paid blocks + 1 grant, 9 channels, removal scheduled marking channel 9, then grant deleted): `GET /api/me/entitlements` returned `{ tier: 'free', picked: true, purgeDate: '2026-12-27T12:01:00.000Z', leavesAt: '2026-12-17T12:00:00.000Z' }` for channel 9.

**Recommended fix**

```diff
   const owned = await tx.sql
     .select({
       channelId: memberships.channelId,
       pickedAt: proPicks.pickedAt,
-      leaving: proPicks.leavesWithRemoval,
     })
 ...
-    ownedChannels: owned.map(({ channelId, pickedAt, leaving }) => ({
+    ownedChannels: owned.map(({ channelId, pickedAt }) => ({
       channelId,
       picked: pickedAt !== null,
-      leaving: leaving === true || losing.has(channelId),
+      leaving: losing.has(channelId),
     })),
```
**Remediation brief**

- **Design intent:** `ownedChannels[].leaving` names only channels that are currently Pro and will lose Pro at the pending removal's cut (`losingAtCut`). A channel that is already Free cannot lose Pro at the cut, and when no removal is pending (`removalBlocks === null`), `losing` is empty.
- **Full surface:** `packages/entitlements/src/entitlements.ts:247-276`. Add a unit/API test in `apps/api/src/remove-block.test.ts` (or `packages/entitlements`) asserting `leavesAt` is `null` for a non-Pro marked pick.
- **Must preserve:** `apps/api/src/remove-block.test.ts` (all pending-removal `leavesAt` assertions, including lines 318-325 and 373-380).
- **Do not touch:** `losingAtCut` (`packages/entitlements/src/entitlements.ts:289-310`), which already matches `record_user_subscription`'s cut logic.
- **Proof:** `pnpm exec vitest run apps/api/src/remove-block.test.ts` with the new case red before and green after.

### 5. Creating or removing a Pro grant on `/app/admin/grants` never refreshes `App`'s entitlements — LOW

- **Location:** `apps/web/src/App.tsx:1011-1013`, `apps/web/src/AdminGrants.tsx:82-108`
- **Attribution:** introduced by `040b29dc` (stillstats#24).
- **Real-world trigger:** Nick grants his own account a block from `/app/admin/grants` to walk Pro on production (story 45) or removes his own grant, then clicks Settings or a channel screen in the sidebar (SPA navigation). Because `App.tsx:529` reads `GET /api/me/entitlements` only once when `session.state` turns `'signed-in'`, Settings and the video screens still show the pre-grant (or pre-removal) Pro state until a full browser reload.

**Evidence**
`apps/web/src/App.tsx:1011-1013`:

```tsx
                  ) : route.adminGrants ? (
                    // Before the no-channel branch too: a grant belongs to no channel.
                    <AdminGrants route={route} navigate={navigate} />
```
`AdminGrants.tsx:99-107` updates only its own `view` state on `land(change)`.

**Failure mode:** Executed in happy-dom over `App` and `fake-api.ts`: after rendering `admin/grants` (`readsBefore = 1`) and submitting a grant for the signed-in user's email, `GET /api/me/entitlements` count remained `1` (`readsAfter = 1`).

**Recommended fix**
In `apps/web/src/AdminGrants.tsx`:

```diff
-export function AdminGrants({ route, navigate }: { route: Route; navigate: Navigate }) {
+export function AdminGrants({
+  route,
+  navigate,
+  onChanged,
+}: {
+  route: Route
+  navigate: Navigate
+  onChanged?: () => void
+}) {
```
and in `land(change)` when `change.ok`:

```diff
     setAlert(null)
     setView({ kind: 'list', grants: change.grants })
+    onChanged?.()
     return true
```
In `apps/web/src/App.tsx:1011-1013`:

```diff
                   ) : route.adminGrants ? (
-                    <AdminGrants route={route} navigate={navigate} />
+                    <AdminGrants
+                      route={route}
+                      navigate={navigate}
+                      onChanged={() => {
+                        const started = sessionNumber.current
+                        readEntitlements().then(
+                          (next) => {
+                            if (sessionNumber.current === started) setEntitlements(next)
+                          },
+                          () => {},
+                        )
+                      }}
+                    />
```
**Remediation brief**

- **Design intent:** `App` owns the signed-in user's `entitlements`. Because the admin may grant or remove blocks on their own account (story 45), a successful mutation on `AdminGrants` should trigger a quiet refresh of `App`'s `entitlements` (ignoring read failures and guarding against sign-out via `sessionNumber.current`) so navigating back to Settings or a channel reflects the new Pro state immediately.
- **Full surface:** `apps/web/src/AdminGrants.tsx:82-108`, `apps/web/src/App.tsx:1011-1013`, and a new case in `apps/web/src/admin-grants.test.ts` verifying that creating and removing a grant each trigger a fresh `GET /api/me/entitlements`, plus that a failed refresh does not alert or undo the grant list update.
- **Must preserve:** All existing tests in `apps/web/src/admin-grants.test.ts` (including `"a grant and a removal send no product event"` at line 417).
- **Do not touch:** `apps/web/src/admin-grants.ts` or `/api/admin/grants` routes.
- **Proof:** `pnpm exec vitest run apps/web/src/admin-grants.test.ts` with the new case red before and green after.

### 6. When Stripe billing is unset, a granted user gets `tier: 'paid'` from `GET /api/me/entitlements` yet Settings hides the Pro section and `pro-pick` routes answer 404 — LOW

- **Location:** `apps/api/src/routes/billing.ts:265-275`, `apps/web/src/subscribe.ts:235-248`
- **Attribution:** introduced by `c8b9ee50` (stillstats#21, gating `changePick` on `!billing`) and exposed by `040b29dc` (stillstats#24, adding Pro grants under `adminGrantsRoutes` with no `billing` dependency).
- **Real-world trigger:** In any environment where Stripe env vars are unset (local development or a staging/self-hosted instance without Stripe keys), Nick can still create a Pro grant on `/app/admin/grants`. `GET /api/me/entitlements` returns the granted blocks and `tier: 'paid'` on the user's channels, yet `proSectionOf` returns `null` (so Settings hides the Pro section, the granted-blocks line, the end date, and all pick/unpick controls) and `PUT`/`DELETE /api/channels/:channelId/pro-pick` returns `404 not_found`. **LOW, capped:** production and staging configure Stripe billing. Upgrade to MEDIUM if grants are used in any deployment without Stripe settings.

**Evidence**
`apps/api/src/routes/billing.ts:265-266`:

```ts
  async function changePick(c: Context<SignedIn>, change: typeof pickProChannel) {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
```
`apps/web/src/subscribe.ts:235-248`:

```ts
export function proSectionOf(answer: EntitlementsAnswer | null): ProSection | null {
  if (!answer?.paidTierOffered) return null
  ...
  const total = totalBlocksOf(answer)
  if (!canSubscribe && !canManage && total === 0) return null
```
**Failure mode:** Executed against the real API (`startApi(web)` with `billing` unset) and `proSectionOf`: `GET /api/me/entitlements` returned `{ paidTierOffered: false, grants: [{ blocks: 1, endsAt: null }], slotsInUse: 4 }` with `c1.tier === 'paid'`, yet `DELETE /api/channels/<c1>/pro-pick` returned `404 { error: 'not_found' }` and `proSectionOf(answer)` returned `null`.

**Recommended fix**
In `apps/api/src/routes/billing.ts:265-267`:

```diff
   async function changePick(c: Context<SignedIn>, change: typeof pickProChannel) {
-    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
     const channelId = channelIdOf(c)
```
In `apps/web/src/subscribe.ts:235-237`:

```diff
 export function proSectionOf(answer: EntitlementsAnswer | null): ProSection | null {
-  if (!answer?.paidTierOffered) return null
+  if (!answer) return null
```
**Remediation brief**

- **Design intent:** Picking and unpicking channels depend only on Postgres (`pick_pro_channel`, `unpick_pro_channel`), never on Stripe. A user holding a Pro grant in an environment without Stripe configuration still holds live Pro blocks and must see their granted blocks, end date, and pick/unpick controls in Settings. When `paidTierOffered` is false and the user holds no grants, `canSubscribe`, `canManage`, and `total` are all false/0, so `proSectionOf`'s existing check (`subscribe.ts:248`) still returns `null` and Settings renders identically to before Pro.
- **Full surface:** `apps/api/src/routes/billing.ts:265-275` (and update its route comment at line 199), `apps/web/src/subscribe.ts:235-248` (and update its doc comment at line 228). Add an API test in `apps/api/src/pro-picks.test.ts` with `startApi(web)` (no `billing`) and a granted user unpicking and picking a channel, and a unit test in `apps/web/src/settings.test.ts` with `paidTierOffered: false` verifying `proSectionOf` returns `null` without grants and returns the Pro section with grants.
- **Must preserve:** `apps/api/src/checkout.test.ts:393`, `apps/api/src/add-block.test.ts:377`, `apps/web/src/can-upgrade.test.ts:51`, `apps/web/src/app.test.ts:10221`, and `apps/web/src/settings.test.ts`. Stripe-backed routes (`/me/checkout`, `/me/portal`, `/me/block-preview`, `/me/blocks`, `/me/block-removal`) must keep returning `404` when `!billing`.
- **Do not touch:** `canUpgradeOf` (`apps/web/src/can-upgrade.ts:17`), which rightly stays false when `paidTierOffered` is false since Checkout requires Stripe.
- **Proof:** `pnpm exec vitest run apps/api/src/pro-picks.test.ts apps/web/src/settings.test.ts` with the two new cases red before and green after.

## Prior-review closure

Reviews 1 to 3 left 0 open CRITICAL/HIGH/MEDIUM findings (review 1 finding 1 fixed in `bf6886f3`, review 1 finding 2 and review 2 finding 1 fixed in `f7b3f70c`, review 1 finding 7 fixed in `710ccbd5`). Review 1's remaining 6 LOW findings (3 to 6, 8, 9) were deferred by Nick, and follow-up tickets #33 to #73 track the deferred per-ticket and review 1 items. This `--fresh` second-opinion pass found 6 new, previously unfiled findings (2 MEDIUM, 4 LOW) and confirmed all 6 by execution.

## Needs Further Investigation

- None new beyond review 1's items A to E (Stripe sandbox checks and removal double-click).

## Reviewed and Dismissed

- `apps/site/privacy.html` still promising Disconnect cancels and refunds, and `apps/site/test/site.test.ts:2054` pinning that old rule — real mismatch, already filed and explicitly deferred by Nick as `stillstats#66` ("Bring the privacy policy in line with blocks of Pro") to coordinate with `creator-analytics#6`. Not re-reported as a new finding.
- `apps/web/src/App.tsx:670` missing `removal_pending` refusal text (showing raw `"Reading Pro failed: removal_pending"`) and `apps/api/src/billing.ts:500` (`previewBlock`) not checking Stripe's attached schedule — both real, already filed as `stillstats#64` and `stillstats#68`. Not re-reported.
- Review 1 deferred LOWs (`lastBlock` with grant, grant-only `canSubscribe`, `BlockRemoval` focus/fieldset, `terms.html` last-block wording, `2026.11.19.md` disconnect line) — already filed as `stillstats#69` to `#73`. Not re-reported.
- `ON CONFLICT (channel_id) DO UPDATE` in `pick_pro_channel` (`0044:385`), `create_pro_grant` (`0044:544`), and `record_user_subscription` (`0047:190`) not resetting `leaves_with_removal = false` — unreachable today: `claim_channel` (`0015_claim_channel_disconnecting.sql`) never transfers ownership of an existing `channels` row (`channel_held_elsewhere` or `channel_disconnecting` until `deleteChannel` cascades `pro_picks`). Mentioned as a nit for agency ownership transfer (#7).
- `Upgrade.tsx` showing no explicit "only an owner can buy" copy to non-owners (story 8) — unchanged from base `9136cc2a` (`Upgrade.tsx` already hides `PricingCards` for non-owners, and story 8 notes "Only the owner buys, as today").
- `BlockRemoval.tsx:34` `useState` initializer if `preview` prop changes while mounted — `Settings.tsx:282` hides "Remove a block" while `removal !== null`, so `BlockRemoval` unmounts before any new preview can mount.
- `signOut()` (`App.tsx:838`) not clearing `entitlements` — signing back in redirects through Google OAuth and reloads the page cleanly.
- `admin-grants.ts` validation and RLS policies (`pro-grant-policies.test.ts`, `pro-pick-policies.test.ts`) — every policy test runs in Postgres as the non-owner role with refused rows seeded beside admitted rows (`row-level-security-tests`), and `admin.use` + `admin.all('*', notFound)` gates every `/api/admin/*` route behind the allowlist.
- `0047` `record_user_subscription` end-path guard and migration chain (`0040`–`0047`) — verified `0047` computes `pro_before` when `was_paid`, uses `greatest(stored.quantity, next.quantity)`, keeps `pro_ends` dates of already-free picks, and preserves `app_billing` ownership and grants.

## Minor / nits

- `ON CONFLICT (channel_id) DO UPDATE SET user_id = excluded.user_id, picked_at = excluded.picked_at` in `0044:385`, `0044:544`, and `0047:190` should also set `leaves_with_removal = false` whenever agency ownership transfer (#7) makes an earlier owner's `pro_picks` row reachable in production.
- `apps/web/src/settings.test.ts:272-281` and `:391-403` still assert full sentences with `toBe` on `addBlockQuestionOf`, `blockAddedTextOf`, and `grantedBlocksTextOf`, and `apps/web/src/admin-grants.test.ts:178-185` and `:287-289` pin full alert/question strings (`tests-state-a-rule` borderline copy assertions, as review 1 noted).
- `packages/fake-stripe/src/fake-stripe.test.ts:575` ("a Portal session records the configuration it names") still stands as review 1 flagged in Test quality (passes unchanged at `9136cc2a`).

## Test quality

Base-checkout test execution (`git worktree add` at `9136cc2a`) was not re-run because non-Claude runs stay out of `git worktree add` (review 1 ran it across all 51 new/changed test files at `f5239069`, finding 1 test passing unchanged at base: `packages/fake-stripe/src/fake-stripe.test.ts:575`). Static audit of the new and modified test files (`pro-picks.test.ts`, `pro-grants.test.ts`, `pro-pick-policies.test.ts`, `pro-grant-policies.test.ts`, `block-removals.test.ts`, `add-block.test.ts`, `remove-block.test.ts`, `admin-grants.test.ts`, `settings.test.ts`):

- Tautology shapes found: 0 in the new database and API tests; RLS tests (`pro-pick-policies.test.ts`, `pro-grant-policies.test.ts`) run in Postgres with refused rows seeded beside admitted rows and assert returned rows and Postgres errors (`row-level-security-tests`).
- Test coverage gap that let Finding 2 slip through: every web helper in `apps/web/src/settings.test.ts:172, 317` and `apps/web/src/app.test.ts:251` hard-codes `picked: channel.tier === 'paid'`, so no web test ever exercised `{ tier: 'free', picked: true }` that the real API returns after a grant end (`apps/api/src/admin-grants.test.ts:219`).
- Fallback-path coverage (`test-every-fallback-path`): `remove-block.test.ts:763-896` covers schedule-update and record-loss compensations including failed releases; `disconnect()`'s new entitlements refresh (Finding 1) should add a failed-refresh case.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` (251 files, 6448 passed, 1 expected fail), `pnpm check:private`, and `pnpm check:private --range origin/main..HEAD` all pass at `38a1cddd`.
- **Commit hygiene:** This doc (`docs/reviews/stillstats-17/pre-pr-review-4.md`) and its two `.case.ts` repro files (`docs/reviews/stillstats-17/repro/disconnect-stale-entitlements.case.ts`, `docs/reviews/stillstats-17/repro/over-capacity-picks.case.ts`) are the only additions. Both repro files pass `pnpm lint`.
- **Likely reviewer asks:** Nick's word-for-word approval on the draft copy (`upgrade.ts`, `settings.ts`, `subscribe.ts`, `admin-grants.ts`, `index.html`, `footer.html`, `terms.html`); sequencing `stillstats#66` (privacy policy) before or right after launch since `privacy.html` currently contradicts `terms.html` on Disconnect refunds; Stripe sandbox verification of review 1's NFI A to C.

## Verdict

Not ready to open as-is. Gate before opening the PR: **Finding 1 (MEDIUM)** and **Finding 2 (MEDIUM)**, both proved by execution against the live code paths (`repro/disconnect-stale-entitlements.case.ts` and `repro/over-capacity-picks.case.ts`). Findings 3 to 6 are LOW and can ship as follow-up tickets (or alongside Findings 1 and 2). Once Findings 1 and 2 are remediated and re-verified, the branch is ready to open the PR.

## Remediation — 2026-11-28

Scope: CRITICAL, HIGH and MEDIUM (findings 1 and 2). LOW findings 3 to 6 are deliberately deferred, unfixed, for Nick to triage.

| Finding    | Commit                                                                                                                                             | Proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Comments added                                                                                                                                                               | Verify verdict                                           |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 1 (MEDIUM) | `ad5a80a7` stillstats#17 pre-PR review 4 finding 1: A Disconnect in Settings re-reads Pro and closes an open block-removal chooser                 | red→green: `pnpm exec vitest run apps/web/src/app.test.ts -t "a Disconnect in the Pro section"` (3 new tests, the repro ported into `app.test.ts`, including the failed-refresh fallback)                                                                                                                                                                                                                                                                                                                                                                                                                                         | 0                                                                                                                                                                            | proved by execution (MEDIUM, not a shared core)          |
| 2 (MEDIUM) | `05ab4cf4` stillstats#17 pre-PR review 4 finding 2: A shrinking capacity unpicks the picks outside it, and a Free channel's control is always pick | red→green: `pnpm exec vitest run packages/database/test/pro-grants.test.ts packages/database/test/subscriptions.test.ts packages/database/test/pro-picks.test.ts apps/api/src/pro-picks.test.ts apps/api/src/admin-grants.test.ts apps/web/src/settings.test.ts` (8 database/API cases and 1 web case red with 0048 left out of the journal, green with it; the repro ported into `apps/api/src/pro-picks.test.ts` and `pro-grants.test.ts`). Mutation checks in a scratch worktree: dropping the `capacity_after > 0` gate, either half of the end path's `pro_before` guard, or the end-with-grant unpick each turns a test red | 0 in code; the migration carries a 12-line header (why), and one copied 0047 comment rewritten to match the new cut rule; test helpers carry doc lines like their neighbours | fixed (1 `pr-review-finder` agent, 0 introduced defects) |

The new test "the end of the last grant of a user with no paid block keeps every pick, so a later block takes them back" passes without 0048. It pins the capacity-0 Must preserve line (the `> 0` gate mutant turns it red), and is not a red-before proof, as commit `05ab4cf4`'s message implies. The `sessionNumber` guard in finding 1's refresh mirrors `alertOnFailure` and the brief. It has no observable effect today, because signing in again reloads the page, so no test pins it.

### Known regressions, deferred

- None introduced. The verify pass noted these behaviour changes, which follow from the brief's invariant, and they are not defects. They are filed as proposals in `.epic-loop/stage2/proposals.md`:
  - A return, or a grant, while a grant holds slots now fills by connection order rather than taking back the paid picks the end unpicked. This narrows ADR 0024's "a return keeps the channels picked before it" to users with no grant.
  - A grant end during a pending removal can leave free slots the owner did not choose once the cut also removes the marked picks.
  - Unpick's turn of a pick outside the capacity is now reachable only through the seeded tests.

### Rework briefs

- None: no half-fix or introduced defect was reported, so no rework pass ran.

## Approach decisions (round 4 remediation)

- Finding 1: `disconnect()` closes `removalPreview` and re-reads entitlements after the channel list. A failed re-read is dropped quietly (precedent `readSupport().then(setSupport, () => {})`), and the answer is dropped when the session changed (precedent `alertOnFailure`). The fake API's disconnect drops the channel from its entitlements and recounts the slots.
- Finding 2: the invariant "while capacity is above 0, every counting pick sits inside it" is enforced at every site where capacity changes, not only the three the brief listed. The brief's three were `end_pro_grant` with `capacity_after > 0`, the turn to paid or raise, and the cut. 0048 adds two more: `create_pro_grant`, when the kept picks outnumber the new capacity, and the end path when `granted_slots > 0`. The latter is placed after the `pro_before`-guarded insert, which is unchanged. Each site uses one shape, a `DELETE FROM pro_picks` of ranks above the capacity, with the functions' existing rank, mirroring the cut's delete of the chosen picks. Purge dates stay on `pro_ends`. With capacity 0 every pick stays.
- Finding 2 web: `proSectionOf` derives the pick control and `slotsFull` from `tier`, never from `picked`.
- Proofs that need a pick outside a capacity above 0 (the end path's `pro_before` guard, and unpick's promotion path) seed it through `withPicksUncounted` in `packages/database/test/pro.ts`. The helper holds the channels' memberships as a member's across the capacity drop. The test role cannot insert `pro_picks` rows directly.
