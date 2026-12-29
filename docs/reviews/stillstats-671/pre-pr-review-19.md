# Pre-PR review: stillstats#671 removal settings and keep retry (adversarial)

**Branch:** `stillstats-671-removal-settings` vs `origin/main` (merge-base `29754c8226ded8918260933d02838d947877d8de`, Merge pull request #775 from nick-vogel/stillstats-671-add-block-answers)
**Reviewed at:** HEAD `33928f29ef59a55f6825b40e86ad898c6f407564` (stillstats#671 pre-PR review 18), clean working tree, 6 files changed, +226 / −9 (`README.md`, `apps/api/src/billing.ts`, `apps/api/src/remove-block.test.ts`, `apps/api/test/stripe.ts`, `packages/fake-stripe/src/index.ts`, plus prior review doc `docs/reviews/stillstats-671/pre-pr-review-18.md` skipped per skill)
**Reviewed against:** `nick-vogel/stillstats#671`, `nick-vogel/stillstats#48`, `nick-vogel/stillstats#65`, `AGENTS.md`, `.claude/rules/{public-repository,testing,row-level-security-tests,youtube-test-limits}.md`, and Stripe Subscription Schedules API docs (`docs.stripe.com`, rung 3 web search)
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                                | Method                                                                                                                                                                          | Result                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Existing removal and fake-stripe suites                                                                                                                                                              | `pnpm exec vitest run apps/api/src/remove-block.test.ts packages/fake-stripe/src/fake-stripe.test.ts`                                                                           | Passed (2 files, 48 tests)                                      |
| Public-repository hygiene, typecheck, lint, em-dash check                                                                                                                                            | `pnpm check:private`, `pnpm --filter @creator-analytics/api typecheck`, `pnpm --filter @creator-analytics/fake-stripe typecheck`, `pnpm exec biome check`, diff scan for U+2014 | Passed (0 errors, 0 em-dashes)                                  |
| Attack 1: `keepBlock` TOCTOU when Stripe enters phase 1 between `retrieve` and `release`                                                                                                             | Vitest repro `keep-block-phase-entered-before-release.test.ts` via HTTP proxy `stripeFront`                                                                                     | **Broke** (Finding 2)                                           |
| Attack 2: Concurrent `DELETE /api/me/block-removal` releasing between `retrieve` and `release`                                                                                                       | Vitest repro `keep-block-concurrent-release-500.test.ts` via HTTP proxy `stripeFront`                                                                                           | **Broke** (Finding 3)                                           |
| Attack 3: 3-block to 2-block keep retry at `periodEnd + 5s` before cut                                                                                                                               | Vitest against `startApi` + `interposedDatabase`                                                                                                                                | Held (`[500, 200]`, `blocks: 3, removal: null`)                 |
| Attack 4: 3-block to 2-block keep after Stripe entered cut (`quantity: 2 <= cutTo: 2`) and stale release                                                                                             | Vitest against `startApi` + `fakeStripe`                                                                                                                                        | Held (`409 block_ended`)                                        |
| Attack 5: Exact boundary `released_at === last.start_date` before cut                                                                                                                                | Vitest against `startApi` + `interposedDatabase`                                                                                                                                | Held (`[500, 200]`)                                             |
| Attack 6: `blockOf(released)` fails with Stripe 500 during post-period-end keep retry, then recovers                                                                                                 | Vitest against `startApi` + `interposedDatabase`                                                                                                                                | Held (`500`, DB intact, next retry `200`)                       |
| Attack 7: Full lifecycle after post-period-end keep retry (renewal at 2 blocks + second removal)                                                                                                     | Vitest against `startApi` + `interposedDatabase`                                                                                                                                | Held (all channels stayed paid, second removal scheduled `200`) |
| Attack 8: `removeBlock` `trial_end` with API host clock ahead of Stripe `Date` header                                                                                                                | Vitest repro `remove-block-trial-end-host-clock-skew.test.ts` (case 1)                                                                                                          | **Broke** (Finding 4)                                           |
| Attack 9: `settingsOf` edge inputs (both `discount` and `coupon`, expanded objects, string tax rates, empty entries, `trial_end === now`)                                                            | Vitest against `startApi` + `fakeStripe`                                                                                                                                        | Held (precedence, ID extraction, omission all correct)          |
| Attack 10: `removeBlock` failure path (`subscriptionSchedules.update` fails with discounts/tax/trial set)                                                                                            | Vitest against `startApi` + `fakeStripe`                                                                                                                                        | Held (`500`, orphan schedule released, DB untouched)            |
| Attack 11: Concurrent `POST /api/me/blocks` raises quantity between `blockOf` and `subscriptionSchedules.create` in `removeBlock`                                                                    | Vitest repro `remove-block-concurrent-add-overwritten.test.ts` via HTTP proxy `stripeFront`                                                                                     | **Broke** (Finding 1)                                           |
| Attack 12: `removeBlock` `trial_end` with API host clock behind Stripe `Date` header                                                                                                                 | Vitest repro `remove-block-trial-end-host-clock-skew.test.ts` (case 2)                                                                                                          | **Broke** (Finding 4)                                           |
| Cleared attacks (`released_subscription === null`, `settingsOf` with `coupon`/`promotion_code` on phase 1, canceled subscription after release, `fake-stripe` caller contract, `README.md` accuracy) | Code inspection and Stripe docs check                                                                                                                                           | Cleared (see Reviewed and Dismissed)                            |

**Overall:** The core `#48` settings-forwarding logic (`settingsOf`) and the `#65` retry check on an already-released schedule hold across boundary values, multi-block cuts, edge shapes, and Stripe failures. Execution proved 4 MEDIUM defects across the payments/removal surface: 1 introduced by this branch (`removeBlock` checking `trial_end` against the API host clock instead of Stripe's clock) and 3 pre-existing untouched concurrency races in `removeBlock` and `keepBlock` that either silently overwrite a newly paid block, drop the wrong channels after confirming a keep, or fail a concurrent keep with 500. All 4 touch payments and entitlements with real user or operator paths and must be fixed before merge.

## Confirmed Issues

### 1. `removeBlock` overwrites a concurrent block add with `proration_behavior: 'none'` instead of refusing `blocks_changed` — MEDIUM

- **Location:** `apps/api/src/billing.ts:935-961`
- **Attribution:** pre-existing, untouched — `git show 29754c82:apps/api/src/billing.ts | sed -n '894,915p'` shows `removeBlock` already passed `quantity: block.quantity` and `quantity: blocks` to `subscriptionSchedules.update` without verifying `current.items[0]?.quantity === block.quantity`.
- **Real-world trigger:** A creator with 2 blocks has two Settings tabs open. Tab A confirms `POST /api/me/block-removal` (`blocks: 1`), passes `blockOf` (`quantity: 2`), and before `subscriptionSchedules.create` runs, Tab B confirms `POST /api/me/blocks` (`blocks: 3`), which immediately charges the creator's card for the prorated 3rd block and updates Stripe to `quantity: 3`. Tab A then creates the schedule from the 3-block subscription (`current.items[0].quantity === 3`), ignores that quantity, and calls `subscriptionSchedules.update` with `proration_behavior: 'none'`, `phases[0].items[0].quantity = 2`, and `phases[1].items[0].quantity = 1`, immediately stripping the newly paid 3rd block with no proration credit and scheduling a cut to 1 block.
  **Evidence** — `apps/api/src/billing.ts:935-960`:
```ts
      const [current] = created.phases
      try {
        if (!current) throw new Error(`Stripe's schedule ${created.id} carries no phase`)
        const kept = settingsOf(current)
        const { trial_end: trialEnd } = current
        await stripe.subscriptionSchedules.update(
          created.id,
          {
            metadata: { [removalMetadataKey]: 'true' },
            end_behavior: 'release',
            proration_behavior: 'none',
            phases: [
              {
                start_date: current.start_date,
                end_date: current.end_date,
                items: [{ price: block.priceId, quantity: block.quantity, ...kept.item }],
```
**Failure mode** — Tab A calls `POST /api/me/block-removal` (`blocks: 1`) while Tab B completes `POST /api/me/blocks` (`blocks: 3`) between `blockOf` and `subscriptionSchedules.create`. Executed proof returned `addStatus: 200`, `removeStatus: 200`, and sent `phases[0][items][0][quantity]=2` and `phases[1][items][0][quantity]=1` with `proration_behavior=none`, instead of releasing the schedule and answering `409 blocks_changed`.
**Recommended fix** — Check `current.items[0]` right after `if (!current)` in `apps/api/src/billing.ts`:

```diff
       const [current] = created.phases
       try {
         if (!current) throw new Error(`Stripe's schedule ${created.id} carries no phase`)
+        const [currentItem] = current.items
+        const currentPrice =
+          currentItem &&
+          (typeof currentItem.price === 'string' ? currentItem.price : currentItem.price.id)
+        if (currentItem?.quantity !== block.quantity || currentPrice !== block.priceId) {
+          await stripe.subscriptionSchedules
+            .release(created.id)
+            .catch((releaseError: unknown) =>
+              reportLeft({ schedule: created.id, error: releaseError }),
+            )
+          return { kind: 'blocks_changed' }
+        }
         const kept = settingsOf(current)
```
**Remediation brief**

- **Design intent:** `removeBlock` attaches a schedule to lower the subscription's quantity by 1 at the end of the current period without changing the current phase's billing or undoing another block change. Because `subscriptionSchedules.create({ from_subscription })` captures the subscription's live item and quantity at the moment the schedule locks it, `current.items[0]` is the authoritative snapshot that must still match `block.quantity` and `block.priceId` before `subscriptionSchedules.update` writes phases. If releasing `created.id` on mismatch also fails, `reportLeft` must report the orphaned schedule ID so an operator can release it, and `removeBlock` still returns `{ kind: 'blocks_changed' }` so no stale removal is recorded.
- **Full surface:** `apps/api/src/billing.ts:935-942` (`removeBlock`). Single caller: `apps/api/src/routes/billing.ts:405` (`POST /me/block-removal`), which already maps `{ kind: 'blocks_changed' }` to `409 blocks_changed` via `refuse`.
- **Must preserve:** All existing removal flows and tests in `apps/api/src/remove-block.test.ts` (39 tests), including orphan-schedule release on `update` failure and `reportLeft` reporting when `release` fails. When `currentItem` matches `block.quantity` and `block.priceId`, zero extra Stripe requests are made.
- **Do not touch:** `packages/fake-stripe/src/index.ts` schedule creation (already returns `items: [{ price: subscription.price, quantity: subscription.quantity }]`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/remove-block-concurrent-add-overwritten.test.ts`

### 2. `keepBlock` ignores the schedule returned by `release()`, so a phase transition between `retrieve` and `release` clears the removal and drops the wrong channels — MEDIUM

- **Location:** `apps/api/src/billing.ts:459-478`
- **Attribution:** pre-existing, untouched — `git show 29754c82:apps/api/src/billing.ts | sed -n '456,478p'` shows `keepBlock` already ran `retrieve`, checked `isFinishedRemoval` and `status === 'released'`, and then called `await stripe.subscriptionSchedules.release(scheduleId)` and returned `'kept'` unconditionally. Commit `fff8a386` added the `blockOf(released).quantity <= cutTo` check only on the already-released branch (`lines 463-473`) and not on the schedule returned by `release()`.
- **Real-world trigger:** A creator with a pending block removal clicks "Keep the block" (`DELETE /api/me/block-removal`) at or just after `periodEnd`, and Stripe enters phase 1 (cutting the subscription quantity from 2 to 1 while keeping `schedule.status === 'active'`) between `subscriptionSchedules.retrieve` and `subscriptionSchedules.release`. Because the schedule is still `active`, `release()` succeeds, `keepBlock` discards the released schedule and returns `'kept'`, and `DELETE /api/me/block-removal` calls `cancelBlockRemoval(tx)` (clearing `removal_schedule_id`, `removal_quantity`, and every `leaves_with_removal` mark) and returns `200` telling the creator they kept the block. When Stripe's `customer.subscription.updated` event for the cut lands, `record_user_subscription` finds no `leaves_with_removal` marks and drops the newest picks (`owned[5], owned[4]`) instead of the creator's chosen channels (`owned[0], owned[2]`), putting the wrong channels on the 30-day history purge clock.
  **Evidence** — `apps/api/src/billing.ts:460-478`:
```ts
    const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId)
    if (isFinishedRemoval(schedule)) return 'block_ended'
    const last = schedule.phases.at(-1)
    if (
      schedule.metadata?.[removalMetadataKey] === 'true' &&
      schedule.status === 'released' &&
      last !== undefined &&
      schedule.released_at !== null &&
      schedule.released_at >= last.start_date
    ) {
      const released = schedule.released_subscription
      const cutTo = last.items[0]?.quantity ?? 1
      if (released === null || (await blockOf(released)).quantity <= cutTo) return 'block_ended'
    }
    if (schedule.status === 'not_started' || schedule.status === 'active') {
      await stripe.subscriptionSchedules.release(scheduleId)
    }
    return 'kept'
```
**Failure mode** — Creator schedules removal of 1 block choosing `[owned[0], owned[2]]` to leave; at `periodEnd + 5s`, Stripe enters phase 1 after `retrieve` and before `release`. Executed proof returned `200` (`removal: null`) instead of `409 block_ended`, and after delivering the cut webhook the channel tiers were `['paid', 'paid', 'paid', 'paid', 'free', 'free']` instead of `['free', 'paid', 'free', 'paid', 'paid', 'paid']`.
**Recommended fix** — Extract `isCutReleased` and run it on both the retrieved schedule and the released schedule returned by `release()` (unified with Finding 3):

```diff
+  async function isCutReleased(schedule: Stripe.SubscriptionSchedule): Promise<boolean> {
+    const last = schedule.phases.at(-1)
+    if (
+      schedule.metadata?.[removalMetadataKey] !== 'true' ||
+      schedule.status !== 'released' ||
+      last === undefined ||
+      schedule.released_at === null ||
+      schedule.released_at < last.start_date
+    ) {
+      return false
+    }
+    const released = schedule.released_subscription
+    const cutTo = last.items[0]?.quantity ?? 1
+    return released === null || (await blockOf(released)).quantity <= cutTo
+  }
+
   async function keepBlock(scheduleId: string): Promise<'kept' | 'block_ended'> {
     const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId)
-    if (isFinishedRemoval(schedule)) return 'block_ended'
-    const last = schedule.phases.at(-1)
-    if (
-      schedule.metadata?.[removalMetadataKey] === 'true' &&
-      schedule.status === 'released' &&
-      last !== undefined &&
-      schedule.released_at !== null &&
-      schedule.released_at >= last.start_date
-    ) {
-      const released = schedule.released_subscription
-      const cutTo = last.items[0]?.quantity ?? 1
-      if (released === null || (await blockOf(released)).quantity <= cutTo) return 'block_ended'
-    }
+    if (isFinishedRemoval(schedule) || (await isCutReleased(schedule))) return 'block_ended'
     if (schedule.status === 'not_started' || schedule.status === 'active') {
-      await stripe.subscriptionSchedules.release(scheduleId)
+      const released = await stripe.subscriptionSchedules
+        .release(scheduleId)
+        .catch(async (error: unknown) => {
+          const latest = await stripe.subscriptionSchedules.retrieve(scheduleId).catch(() => null)
+          if (
+            latest &&
+            (latest.status === 'released' ||
+              latest.status === 'completed' ||
+              latest.status === 'canceled')
+          ) {
+            return latest
+          }
+          throw error
+        })
+      if (await isCutReleased(released)) return 'block_ended'
     }
     return 'kept'
   }
```
**Remediation brief**

- **Design intent:** `keepBlock` must never clear `removal_schedule_id` or `leaves_with_removal` marks once Stripe has applied the cut to the subscription. Stripe's `subscriptionSchedules.release` returns the released schedule carrying `released_at` and `released_subscription`. When `released_at < last.start_date` (normal keeps before period end), `isCutReleased` returns `false` without calling `blockOf`. When `released_at >= last.start_date`, `isCutReleased` checks `blockOf(released_subscription).quantity <= cutTo`, returning `'block_ended'` if the cut landed between `retrieve` and `release`. If `blockOf` fails after `release()` succeeded, `keepBlock` throws (500), leaves the DB removal intact, and the creator's retry enters `isCutReleased(schedule)` on the already-released schedule.
- **Full surface:** `apps/api/src/billing.ts:459-478` (`keepBlock`). Single caller: `apps/api/src/routes/billing.ts:441` (`DELETE /me/block-removal`).
- **Must preserve:** All existing keep tests in `apps/api/src/remove-block.test.ts` (pre-period-end keep, lost-record retry before and after `periodEnd`, active phase-1 `block_ended`, stale-webhook-released `block_ended`, and zero extra `subscriptions.retrieve` calls when `released_at < last.start_date`).
- **Do not touch:** `packages/entitlements/src/entitlements.ts` (`cancelBlockRemoval`) and `apps/api/src/billing.ts:428-439` (`clearSchedule`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/keep-block-phase-entered-before-release.test.ts`

### 3. Concurrent `DELETE /api/me/block-removal` (or a webhook releasing the schedule between `retrieve` and `release`) crashes with 500 — MEDIUM

- **Location:** `apps/api/src/billing.ts:474-476`
- **Attribution:** pre-existing, untouched — `git show 29754c82:apps/api/src/billing.ts | sed -n '470,476p'` shows `keepBlock` already called `await stripe.subscriptionSchedules.release(scheduleId)` without catching a concurrent release, unlike `clearSchedule` at `apps/api/src/billing.ts:433-438`.
- **Real-world trigger:** A creator triggers "Keep the block" in two open tabs concurrently, or a stale webhook calls `releaseFinishedRemoval` on the schedule between `keepBlock`'s `retrieve` and `release`. The losing `DELETE /api/me/block-removal` receives Stripe's 400 (`The subscription schedule ... is released`), fails unhandled with 500, and alerts GlitchTip instead of returning `200` (if kept) or `409 block_ended` (if the cut landed).
  **Evidence** — `apps/api/src/billing.ts:474-477`:
```ts
    if (schedule.status === 'not_started' || schedule.status === 'active') {
      await stripe.subscriptionSchedules.release(scheduleId)
    }
    return 'kept'
```
**Failure mode** — Two concurrent `DELETE /api/me/block-removal` requests both retrieve `schedule.status === 'active'` and race into `release(scheduleId)`. Executed proof returned HTTP statuses `[200, 500]` instead of `[200, 200]`.
**Recommended fix** — Mirror `clearSchedule` (`apps/api/src/billing.ts:433-438`) by catching a failed `release(scheduleId)`, re-retrieving `latest`, and passing any ended schedule (`released`, `completed`, `canceled`) into `isCutReleased(latest)` (exact diff shown in Finding 2 above; if `release` failed due to an outage and `latest` is still active or `retrieve` also fails, rethrow the original `release` error).
**Remediation brief**

- **Design intent:** A concurrent release of the removal schedule is a normal race between two tabs or between a keep and a webhook delivery. Re-retrieving on `release` error and passing the ended schedule through `isCutReleased` makes the losing request converge to the exact right outcome (`'kept'` when released before the cut, `'block_ended'` when released after the cut, rethrow on a genuine Stripe outage).
- **Full surface:** `apps/api/src/billing.ts:459-478` (`keepBlock`), unified with Finding 2. Caller `apps/api/src/routes/billing.ts:441-448` (`cancelBlockRemoval` is already idempotent when the winning request cleared the DB row first).
- **Must preserve:** Genuine Stripe 500 / network errors on `release` must still throw (500) without calling `cancelBlockRemoval(tx)`; pinned by `apps/api/src/remove-block.test.ts`.
- **Do not touch:** `apps/api/src/billing.ts:444-449` (`releaseRemoval`, called only from `abandonRemoval` where errors are caught and reported via `reportLeft`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/keep-block-concurrent-release-500.test.ts`

### 4. `removeBlock` checks `trial_end` against the API host clock `now()` instead of Stripe's clock (`answeredAt(created)`) — MEDIUM

- **Location:** `apps/api/src/billing.ts:952-953`
- **Attribution:** introduced — `git log --oneline --reverse -S'trial_end' 29754c82..HEAD` resolves to `fff8a386` ("stillstats#48 stillstats#65 keep a subscription's discounts, tax rates and trial through a block removal, and let a lost 'Keep the block' be retried").
- **Real-world trigger:** An operator grants or extends a trial on a subscription in Stripe Dashboard (the operator path `#48` addresses, since Checkout sets no trials), and the creator removes a block while the API host clock skews relative to Stripe's clock (the same host-vs-Stripe clock skew `#40` solved with `answeredAt` at `apps/api/src/billing.ts:408-412`). If the host clock is ahead of Stripe's clock near `trial_end`, `removeBlock` drops a still-running `trial_end`; if behind Stripe's clock right after the trial ends (when the subscription has just turned `active`), `removeBlock` sends a past `trial_end` to Stripe's `subscriptionSchedules.update`. MEDIUM, capped: upgrade if Stillstats adds self-serve trials or admits `trialing` in `paidStatuses` (check `packages/entitlements/src/entitlements.ts:35` and `apps/api/src/billing.ts:733-748`).
  **Evidence** — `apps/api/src/billing.ts:939-954`:
```ts
        const kept = settingsOf(current)
        const { trial_end: trialEnd } = current
        await stripe.subscriptionSchedules.update(
          created.id,
          {
            ...
            phases: [
              {
                start_date: current.start_date,
                end_date: current.end_date,
                items: [{ price: block.priceId, quantity: block.quantity, ...kept.item }],
                ...kept.phase,
                ...(trialEnd !== null &&
                  trialEnd * 1000 > now().getTime() && { trial_end: trialEnd }),
              },
```
**Failure mode** — (1) Stripe `Date` header is `T`, `trial_end = T + 10s`, API host clock is `T + 15s`: executed proof sent no `phases[0][trial_end]` (`null` instead of `String(trialEnd)`), dropping an active trial. (2) Stripe `Date` header is `T`, `trial_end = T - 10s`, API host clock is `T - 15s`: executed proof sent `phases[0][trial_end] = String(trialEnd)` for an already-ended trial instead of omitting it.
**Recommended fix** — Use `answeredAt(created)` in `apps/api/src/billing.ts`, set the `Date` header in `packages/fake-stripe/src/index.ts` when `stripe.setNow(...)` is active, and set `stripe.setNow(now)` in the `#48` test in `apps/api/src/remove-block.test.ts`:

```diff
--- a/apps/api/src/billing.ts
+++ b/apps/api/src/billing.ts
@@ -937,6 +937,7 @@
         if (!current) throw new Error(`Stripe's schedule ${created.id} carries no phase`)
         const kept = settingsOf(current)
         const { trial_end: trialEnd } = current
+        const stripeNow = answeredAt(created).getTime()
         await stripe.subscriptionSchedules.update(
           created.id,
           {
@@ -949,8 +950,7 @@
                 end_date: current.end_date,
                 items: [{ price: block.priceId, quantity: block.quantity, ...kept.item }],
                 ...kept.phase,
-                ...(trialEnd !== null &&
-                  trialEnd * 1000 > now().getTime() && { trial_end: trialEnd }),
+                ...(trialEnd !== null && trialEnd * 1000 > stripeNow && { trial_end: trialEnd }),
               },
--- a/packages/fake-stripe/src/index.ts
+++ b/packages/fake-stripe/src/index.ts
@@ -1312,6 +1312,7 @@
   const replays = new Map<string, { route: string; params: string; status: number; body: string }>()
 
   const server = createServer((req, res) => {
+    if (now !== null) res.setHeader('date', now.toUTCString())
     const url = new URL(req.url ?? '/', 'http://fake')
--- a/apps/api/src/remove-block.test.ts
+++ b/apps/api/src/remove-block.test.ts
@@ -290,6 +290,7 @@
       const now = new Date(periodEnd.getTime() - 5 * 86_400_000)
       const api = await startApi(web, { billing: testBilling, clock: () => now })
       const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
+      stripe.setNow(now)
```
**Remediation brief**

- **Design intent:** `answeredAt` (`apps/api/src/billing.ts:408-412`) reads Stripe's own HTTP `Date` header (floored to the second) and falls back to `now()` when no readable `Date` header is present. Comparing `current.trial_end` against `answeredAt(created)` aligns the `trial_end` guard with Stripe's clock, matching `addBlock` (`stillstats#40`). When `stripe.setNow(...)` is used in tests, `fake-stripe` must emit that clock in its `Date` response header so `answeredAt` does not read the test runner's real wall clock instead of the fake Stripe clock.
- **Full surface:** `apps/api/src/billing.ts:939-954`, `packages/fake-stripe/src/index.ts:1314-1316`, and `apps/api/src/remove-block.test.ts:290-295`.
- **Must preserve:** `apps/api/src/remove-block.test.ts` (including the `#48` parameterized test for running vs ended trials), `apps/api/src/add-block.test.ts` (`stillstats#40` `Date` header and missing-`Date` fallback tests), `apps/api/src/checkout.test.ts`, `apps/api/src/delete-user-checkout.test.ts`, and `packages/fake-stripe/src/fake-stripe.test.ts`.
- **Do not touch:** `apps/api/src/billing.ts:408-412` (`answeredAt` already falls back to `now()` when `Date` is absent or unparseable).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/remove-block-trial-end-host-clock-skew.test.ts`

## Reviewed and Dismissed

- held: 3-block to 2-block removal keep retry at `periodEnd + 5s` before Stripe enters phase 1 clears the removal (`[500, 200]`, `blocks: 3, removal: null`).
- held: 3-block to 2-block removal keep after Stripe entered phase 1 (`quantity: 2 <= cutTo: 2`) and a stale event released the schedule refuses with `409 block_ended`.
- held: Exact boundary `released_at === last.start_date` before the cut runs `blockOf(released)`, sees `quantity: 2 > 1`, and clears the removal on retry (`[500, 200]`).
- held: `blockOf(released)` failing with Stripe 500 during a post-period-end keep retry returns 500, preserves the DB pending removal, and succeeds `200` on the next retry after Stripe recovers.
- held: Full post-retry lifecycle after a post-period-end keep retry clears the removal, accepts renewal at 2 blocks with all channels paid, and allows a fresh second removal (`200`).
- held: `settingsOf` edge inputs (entry with both `discount` and `coupon` prefers `discount`, expanded objects `{ id }` extract `.id`, string tax rates and `TaxRate` objects both map cleanly, all-null discount entry is skipped, and `trial_end === now` is omitted and never copied to phase 1).
- held: `removeBlock` failure path when `subscriptionSchedules.update` returns 400 with discounts, tax rates, and running trial set releases the orphaned schedule (`['create', 'release']`) and leaves DB untouched.
- cleared: `apps/api/src/billing.ts:472`, when `schedule.released_subscription` is `null` on a schedule released at or after `last.start_date`, `released === null` short-circuits to `'block_ended'` without calling `blockOf`.
- cleared: `apps/api/src/billing.ts:491-512` and `948-960`, copying `coupon` or `promotion_code` from `current.discounts` into both phase 0 and phase 1 would only trigger if `from_subscription` returned `discount: null` with a raw `coupon` or `promotion_code`, whereas on an existing Stripe subscription active discounts already carry `discount: 'di_...'` and `settingsOf` checks `if (discount)` first (`apps/api/src/billing.ts:494`), so the double-redemption case has no real user path (manufactured input only).
- cleared: `apps/api/src/billing.ts:467-473`, a subscription canceled in Stripe (`status: 'canceled'`, `quantity: 2`) after a pre-cut schedule release at `periodEnd + 5s` returns `'kept'` and clears the pending removal, which causes no wrong drop because no cut happened and `customer.subscription.deleted` ends all paid slots anyway.
- cleared: `packages/fake-stripe/src/index.ts:851-866`, adding default empty `discounts`, `default_tax_rates`, `trial_end: null`, `items[].discounts`, and `items[].tax_rates` to `scheduleObject` broke no callers across `apps/api/src/remove-block.test.ts` or `packages/fake-stripe/src/fake-stripe.test.ts`.
- cleared: `README.md:101`, updated prose accurately matches the implemented kept settings (`discounts`, `tax rates`, phase 0 `trial`) and `keepBlock` retry check, with 0 em-dashes and passing `pnpm check:private`.

## Verdict

Not ready to merge: 4 proven MEDIUM breaks (0 CRITICAL, 0 HIGH, 4 MEDIUM, 0 LOW). All 4 are merge blockers under the payments rule (1 introduced by this branch in `removeBlock`'s `trial_end` clock check; 3 pre-existing untouched concurrency races in `removeBlock` and `keepBlock` on the exact functions this branch modifies).

## Remediation — 2026-12-27

| Finding    | Commit                                                                               | Proof                                                                                                                                                                                      | Comments added                            | Verify verdict      |
| ---------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | ------------------- |
| 1 (MEDIUM) | `5f1cf09d`, `344ab43d` Refuse a removal whose schedule took a changed count or price | red→green: a test in two cases in `apps/api/src/remove-block.test.ts`, the second with a release that fails; a third test holds the switched plan, seen red with the price check taken out | 2 lines                                   | proved by execution |
| 2 (MEDIUM) | `6a0e21a1` Judge the schedule as its release answers it                              | red→green: one test in `apps/api/src/remove-block.test.ts`                                                                                                                                 | the old comment, split over two functions | proved by execution |
| 3 (MEDIUM) | `6209f247` Read the schedule again when its release is refused                       | red→green: a test in two cases, before and after the cut; another holds the failure of both calls, seen red with the failure swallowed                                                     | 1 sentence                                | proved by execution |
| 4 (MEDIUM) | `cd28b5c5` Compare the trial's end with Stripe's clock                               | red→green: the two cases of the `stillstats#48` test, now with the two clocks 15 seconds apart                                                                                             | 0                                         | proved by execution |

## Approach decisions

- Finding 1: the check reads the schedule's first phase and makes no further request, so the normal removal sends the same two requests. The shared helper that stands in front of the fake Stripe moved from `add-block.test.ts` to `apps/api/test/stripe.ts`.
- Findings 2 and 3: one check judges a released schedule, whoever released it: this call, another keep or the webhook.
- Finding 4: `answeredAt`, which the add uses, is reused as it is. The fake Stripe now stamps its set clock on every answer.
- The settings a schedule holds in its `default_settings` stay with it, and are not passed again.

## Left as LOW

- Review 18, item A: a discount that ends at the period end is still named for the phase after it. Stripe's docs do not say how it answers that. Stillstats sells no coupon and its Checkout takes no promotion code, so only a discount given by hand in the Dashboard could meet it, and a refusal would release the schedule and leave the subscription as it was.
- Review 18, nit: a removal's schedule that ran out completely while no event arrived for a whole billing period reads as kept. It is older than this change.
