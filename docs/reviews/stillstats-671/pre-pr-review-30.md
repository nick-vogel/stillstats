# Pre-PR review: stillstats#671 settings truth (adversarial)

**Branch:** `stillstats-671-settings-truth` vs `origin/main` (merge-base `85e2f1c0aa2e537c32ce608527b5d224d8ebe3ae`, `Merge pull request #779 from nick-vogel/stillstats-671-user-lock`)
**Reviewed at:** HEAD `2dae275dc5bd3a060166e19f96086c411bd0378f` (`stillstats#671 pre-PR review 29`), 0 uncommitted changes, 12 files total (11 code/doc files and 1 prior review doc), +379 / −46
**Reviewed against:** `nick-vogel/stillstats#671`, `#50`, `#43`, `#72`; `AGENTS.md` and `.claude/rules/`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                           | Method                                                                                                                                                                 | Result                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Branch unit suites (default TZ)                                                                                                                 | `pnpm exec vitest run apps/web/src/can-upgrade.test.ts apps/web/src/settings.test.ts apps/web/src/admin-grants.test.ts --config vitest.config.ts`                      | Passed (3 files, 84 tests)                                                                                          |
| Initial JS bundle budget                                                                                                                        | `pnpm exec vitest run apps/web/test/initial-javascript.test.ts --config vitest.config.ts`                                                                              | Passed (9 tests)                                                                                                    |
| Web typecheck, lint and private-terms check                                                                                                     | `pnpm --filter @creator-analytics/web typecheck && pnpm lint && pnpm check:private`                                                                                    | Typecheck and `check:private` passed; `lint` exited 0 (pre-existing warnings in older `docs/reviews/*/repro/` only) |
| `app.test.ts` Pro/Settings/ended tests under `Pacific/Auckland`                                                                                 | `TZ=Pacific/Auckland pnpm exec vitest run apps/web/src/app.test.ts -t "Add a block\|Remove a block\|block removal\|Settings\|ended channel" --config vitest.config.ts` | Passed (112 tests)                                                                                                  |
| Attack 1: `settings.test.ts` under UTC+13 / UTC+14 (`Pacific/Auckland`, `Pacific/Kiritimati`)                                                   | `TZ=Pacific/Auckland pnpm exec vitest run apps/web/src/settings.test.ts --config vitest.config.ts`                                                                     | **Broke** (3 existing tests failed; Confirmed Issue 1)                                                              |
| Attack 2: `dayOf` and all 5 callers east (`Asia/Tokyo`) and west (`Pacific/Honolulu`, `en-GB`) of UTC                                           | Executed in Vitest (`happy-dom`) against `dayOf`, `addBlockQuestionOf`, `removalLineOf`, `losesProTextOf`, `blockRemovedTextOf`, `pendingRemovalTextOf`                | Held                                                                                                                |
| Attack 3: `Settings` -> `App.addBlock(questionOf)` under `America/Los_Angeles` (confirm text, cancel, `removal_pending` refusal)                | Executed in Vitest (`happy-dom`) via `renderApp('settings')`                                                                                                           | Held                                                                                                                |
| Attack 4: `AdminGrants` Remove on 404 when last grant is gone and a prior alert is visible                                                      | Executed in Vitest (`happy-dom`) via `renderApp('admin/grants')`                                                                                                       | Held                                                                                                                |
| Attack 5: `removeAdminGrant` when 404 is followed by `GET /api/admin/grants` 500 or network error                                               | Executed in Vitest with mocked `fetch`                                                                                                                                 | Held                                                                                                                |
| Attack 6: `AdminGrants` Remove after lost admin access (`DELETE` 404 + `GET` 404)                                                               | Executed in Vitest (`happy-dom`) via `renderApp('admin/grants')`                                                                                                       | Held                                                                                                                |
| Attack 7: `AdminGrants` concurrent Remove race (Grant 1 404 follow-up `GET` resolves after Grant 2 `DELETE`)                                    | Executed in Vitest (`happy-dom`) via `docs/reviews/stillstats-671/repro/admin-grants-404-race.test.ts`                                                                 | **Broke** (deleted Grant 2 reappeared; Confirmed Issue 2)                                                           |
| Attack 8: `upgradeOfferedFor` and `canUpgradeOf` edge inputs (multiple grants, `paidTierOffered: false`, null/unknown channel, no grants)       | Executed in Vitest against `apps/web/src/can-upgrade.ts`                                                                                                               | Held                                                                                                                |
| Attack 9: `stillstats#72` across narrow `HeaderMenu`, `Settings` (Pick for Pro + Subscribe buttons), and `Upgrade` (free vs full granted slots) | Executed in Vitest (`happy-dom`) via `renderApp`                                                                                                                       | Held                                                                                                                |
| Attack 10: `stillstats#72` live unpick freeing a granted slot hides Sidebar "Upgrade" without reload                                            | Executed in Vitest (`happy-dom`) via `renderApp('settings')`                                                                                                           | Held                                                                                                                |
| Attack 11: Date-only string (`YYYY-MM-DD`) passed to `dayOf`                                                                                    | Traced all 5 callers and API producers (`apps/api/src/routes/billing.ts`)                                                                                              | Cleared                                                                                                             |
| Attack 12: `removeAdminGrant` 404 returning `{ ok: true }` while the grant still exists in `GET`                                                | Traced `apps/api/src/routes/admin-grants.ts` and `packages/entitlements/src/entitlements.ts`                                                                           | Cleared                                                                                                             |
| Attack 13: Unchanged `ChannelEntitlement.canSubscribe` in `entitlementsAnswerOf` leaking a purchase offer                                       | Grepped all `canSubscribe` consumers across `apps/` and `packages/`                                                                                                    | Cleared                                                                                                             |

**Overall:** The three product fixes (`stillstats#50`, `#43`, `#72`) held against every production-path attack. Two LOW breaks were proved by execution: commit `9f687567` made three existing tests in `apps/web/src/settings.test.ts` fail in UTC+13 and UTC+14 timezones (such as `Pacific/Auckland` during New Zealand daylight time), and the 404 follow-up read in `apps/web/src/admin-grants.ts` widens a pre-existing out-of-order response race in `apps/web/src/AdminGrants.tsx` that can restore a deleted row in the admin UI until reload. Neither blocks merge.

## Confirmed Issues

### 1. Three existing tests in `settings.test.ts` fail in UTC+13 and UTC+14 timezones — LOW

- **Location:** `apps/web/src/settings.test.ts:294` and `apps/web/src/settings.test.ts:529`
- **Attribution:** **Introduced** by `9f687567` (`stillstats#43 write a paid period's end as the reader's own day`).
  - `git show 85e2f1c0aa2e537c32ce608527b5d224d8ebe3ae:apps/web/src/subscribe.ts | grep -n -A8 'export function dayOf'` shows `dayOf` previously called `longDateOf(iso.slice(0, 10), locale)` (pinned to `timeZone: 'UTC'`), and `addBlockQuestionOf` at line 58 did the same, so `'2026-12-17T12:00:00.000Z'` formatted as `'December 17, 2026'` in every timezone at `$BASE`.
  - `git log --oneline --reverse -S'toLocaleDateString(locale, { dateStyle:' 85e2f1c0aa2e537c32ce608527b5d224d8ebe3ae..HEAD` prints `9f687567 stillstats#43 write a paid period's end as the reader's own day`.
- **Real-world trigger:** A contributor or test runner in UTC+13 or UTC+14 (such as `Pacific/Auckland` during December daylight time, `Pacific/Apia`, `Pacific/Tongatapu`, or `Pacific/Kiritimati`) runs `pnpm test`. Production `dayOf` behaviour is correct; only the test fixtures fail.

**Evidence** — `apps/web/src/settings.test.ts:288-311` and `apps/web/src/settings.test.ts:527-555`:

```ts
const preview = {
  blocks: 2,
  plan: 'monthly',
  price: { amount: 700, currency: 'usd' },
  prorated: { amount: 350, currency: 'usd' },
  prorationDate: Date.UTC(2026, 11, 2, 12) / 1000,
  periodEnd: '2026-12-17T12:00:00.000Z',
} as const
```
```ts
const preview = {
  blocks: 1,
  periodEnd: '2026-12-17T12:00:00.000Z',
  leave: 2,
  channels: ['c-6', 'c-5', 'c-4', 'c-3', 'c-2', 'c-1'],
}
```

**Failure mode** — `2026-12-17T12:00:00.000Z` is `2026-12-18 01:00:00 NZDT` in `Pacific/Auckland` (UTC+13) and `2026-12-18 02:00:00` in `Pacific/Kiritimati` (UTC+14). With `dayOf` now formatting in the host local timezone, `addBlockQuestionOf`, `removalLineOf`, and `pendingRemovalTextOf` return `'December 18, 2026'` while lines 309, 541, 544, 547, and 553 assert `'December 17, 2026'`, causing 3 tests in `apps/web/src/settings.test.ts` to fail.

**Recommended fix** — Use local noon (`new Date(2026, 11, 17, 12).toISOString()`), matching the existing `consentGivenTextOf` test in the same file (`apps/web/src/settings.test.ts:132`):

```diff
--- a/apps/web/src/settings.test.ts
+++ b/apps/web/src/settings.test.ts
@@ -291,7 +291,7 @@ describe('the strings of an add of a block (stillstats#22)', () => {
     price: { amount: 700, currency: 'usd' },
     prorated: { amount: 350, currency: 'usd' },
     prorationDate: Date.UTC(2026, 11, 2, 12) / 1000,
-    periodEnd: '2026-12-17T12:00:00.000Z',
+    periodEnd: new Date(2026, 11, 17, 12).toISOString(),
   } as const
 
   // The charge is the preview's (stillstats#17), and Stripe adds tax on top as the merchant of
@@ -526,7 +526,7 @@ describe('a block removal in the Pro section (stillstats#23)', () => {
 
   const preview = {
     blocks: 1,
-    periodEnd: '2026-12-17T12:00:00.000Z',
+    periodEnd: new Date(2026, 11, 17, 12).toISOString(),
     leave: 2,
     channels: ['c-6', 'c-5', 'c-4', 'c-3', 'c-2', 'c-1'],
   }
```

**Remediation brief**

- **Design intent:** `dayOf` intentionally formats a Stripe `periodEnd` timestamp in the reader's local timezone (`stillstats#43`). Unit tests that assert a fixed English calendar date without stubbing `TZ` must construct a local-noon timestamp so the instant lands on that calendar day in every timezone from UTC-12 to UTC+14, as `apps/web/src/settings.test.ts:132` already does for `consentGivenTextOf`. If a future test in the file stubs `TZ` without `onTestFinished(() => vi.unstubAllEnvs())`, local noon constructed at `describe` evaluation time would still use the initial process TZ, so keeping `vi.unstubAllEnvs()` in TZ-stubbing tests remains required.
- **Full surface:** `apps/web/src/settings.test.ts:294` and `apps/web/src/settings.test.ts:529`. (`apps/web/src/settings.test.ts:490,503,513,516` only test passthrough of raw ISO strings in `proSectionOf` and do not format via `dayOf`; `apps/web/src/channel-summary.test.ts` and `apps/web/src/history.test.ts` format UTC `purgeDate` via `longDateOf`.)
- **Must preserve:** All 45 tests in `apps/web/src/settings.test.ts`, including the `stillstats#43` test at `apps/web/src/settings.test.ts:316` (which overrides `periodEnd` with `'2026-12-18T03:00:00.000Z'` under `TZ=America/Los_Angeles`).
- **Do not touch:** `apps/web/src/subscribe.ts:92` (`dayOf`) and `apps/web/src/pro-section.ts:47` (`addBlockQuestionOf`) — production behaviour is right; see Reviewed and Dismissed attacks 2, 3, and 11.
- **Proof:** `TZ=Pacific/Auckland pnpm exec vitest run apps/web/src/settings.test.ts --config vitest.config.ts` (currently fails 3 of 45 tests; must pass all 45 in `Pacific/Auckland`, `Pacific/Kiritimati`, `America/Los_Angeles`, and `UTC`).

### 2. Concurrent `Remove` on `/app/admin/grants` can restore a deleted row when a slower 404 follow-up read lands last — LOW

- **Location:** `apps/web/src/AdminGrants.tsx:96-128` (interacted with by `apps/web/src/admin-grants.ts:126-129`)
- **Attribution:** **Pre-existing, exposed (wider window on the 404 follow-up read)**.
  - `git show 85e2f1c0aa2e537c32ce608527b5d224d8ebe3ae:apps/web/src/AdminGrants.tsx | grep -n -A16 'function land('` shows `AdminGrants.tsx` already updated `view` unconditionally from every `remove` / `grant` response with no request-ordering guard, while `removing` only disabled the clicked row's button.
  - `git log --oneline --reverse -S'response.status === 404' 85e2f1c0aa2e537c32ce608527b5d224d8ebe3ae..HEAD` prints `9ea3ca5c stillstats#50 read the grants again when the one removed is already gone`, which turns a 404 on `DELETE` into a second HTTP round-trip (`GET /api/admin/grants`) that now returns `{ ok: true, grants }` and overwrites `view` (at `$BASE`, 404 returned `{ ok: false, alert }` and left `view` unchanged).
- **Real-world trigger:** On `/app/admin/grants`, the admin clicks Remove on a grant already deleted in another tab, confirms `window.confirm`, then clicks Remove on a second grant and confirms its `window.confirm` before the first request's `DELETE` + follow-up `GET` finishes, while the first `GET` snapshots Postgres before the second `DELETE` commits and arrives after the second `DELETE` response. Consequence is a cosmetic stale row in the admin UI until reload or another click; Postgres state and user entitlements are unaffected.

**Evidence** — `apps/web/src/AdminGrants.tsx:96-105` and `:117-128`:

```tsx
  function land(change: AdminGrantsChange): boolean {
    if (!change.ok) {
      setAlert(change.alert)
      return false
    }
    setAlert(null)
    setView({ kind: 'list', grants: change.grants })
    return true
  }
```
```tsx
  async function remove(grant: AdminGrant) {
    if (!window.confirm(removeQuestionOf(grant))) return
    setRemoving((before) => new Set(before).add(grant.id))
    const change = await removeAdminGrant(grant.id)
    setRemoving((before) => {
      const after = new Set(before)
      after.delete(grant.id)
      return after
    })
    land(change)
  }
```

**Failure mode** — With two grants `[first, second]`, clicking Remove on `first` receives `404` and starts `GET /api/admin/grants` (returning `[second]`). Before that `GET` settles, clicking Remove on `second` sends `DELETE /api/admin/grants/<second>`, which succeeds with `{ grants: [] }` and clears the list to 0 rows. When `first`'s slower `GET` then resolves with `[second]`, `land(change)` calls `setView({ kind: 'list', grants: [second] })`, restoring the already-deleted `second` grant row on screen.

**Recommended fix** — Track the latest mutation sequence with a `useRef` counter in `AdminGrants.tsx` so stale successful responses never overwrite newer list state, while still surfacing failures and clearing the form when a `grant()` succeeds:

```diff
--- a/apps/web/src/AdminGrants.tsx
+++ b/apps/web/src/AdminGrants.tsx
@@ -1,5 +1,5 @@
 import { type AdminGrant, adminGrantMaxBlocks } from '@creator-analytics/api-types'
-import { type FormEvent, useEffect, useId, useState } from 'react'
+import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
 import { AdminTabs } from './AdminTabs.tsx'
 import {
   type AdminGrantForm,
@@ -80,6 +80,7 @@ export function AdminGrants({ route, navigate }: { route: Route; navigate: Navig
   const [removing, setRemoving] = useState<ReadonlySet<string>>(new Set())
   const [alert, setAlert] = useState<string | null>(null)
   const ids = useId()
+  const mutation = useRef(0)
 
   useEffect(
     () =>
@@ -94,28 +95,32 @@ export function AdminGrants({ route, navigate }: { route: Route; navigate: Navig
   )
 
   /** Shows the list the change answered, or its alert. Answers whether the change landed. */
-  function land(change: AdminGrantsChange): boolean {
+  function land(change: AdminGrantsChange, token: number): boolean {
     if (!change.ok) {
       setAlert(change.alert)
       return false
     }
+    if (token !== mutation.current) return true
     setAlert(null)
     setView({ kind: 'list', grants: change.grants })
     return true
   }
 
   async function grant(event: FormEvent<HTMLFormElement>) {
     event.preventDefault()
+    const token = (mutation.current += 1)
     setGranting(true)
     const change = await createAdminGrant(adminGrantRequestOf(form))
     setGranting(false)
-    if (land(change)) setForm(emptyAdminGrantForm)
+    if (land(change, token)) setForm(emptyAdminGrantForm)
   }
 
   async function remove(grant: AdminGrant) {
     if (!window.confirm(removeQuestionOf(grant))) return
+    const token = (mutation.current += 1)
     setRemoving((before) => new Set(before).add(grant.id))
     const change = await removeAdminGrant(grant.id)
     setRemoving((before) => {
       const after = new Set(before)
       after.delete(grant.id)
       return after
     })
-    land(change)
+    land(change, token)
   }
```

**Remediation brief**

- **Design intent:** Every mutation on `/app/admin/grants` returns the full grants list from the server and replaces `view`. Because multiple mutations (`grant` and `remove` on different rows) can be in flight at once and a `404` removal adds a second round-trip (`GET /api/admin/grants`), only the latest mutation's `ok: true` list should replace `view`. Returning `true` from `land` when `change.ok` is true but stale ensures a completed `grant()` still resets the form; keeping `setAlert(change.alert)` for `!change.ok` ensures an earlier failure is still surfaced rather than silently dropped. If an earlier mutation actually committed on the server after a later one finished, the UI may miss that earlier write until the next action or reload, which is bounded by reloading the tab or clicking again.
- **Full surface:** `apps/web/src/AdminGrants.tsx:2,80-128`. No other component calls `removeAdminGrant` or `createAdminGrant`.
- **Must preserve:** All 24 tests in `apps/web/src/admin-grants.test.ts` (including single-row `removing` disable state, alert clearing on 404 recovery, failed removal alert, and form reset after `Grant`). `setGranting(false)` and `setRemoving` cleanup must stay outside `land` so buttons never remain disabled when a stale response arrives.
- **Do not touch:** `apps/web/src/admin-grants.ts:121-136` (`removeAdminGrant`) — its 404 recovery and error handling held; see Reviewed and Dismissed attacks 4, 5, 6, and 12.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.web.config.ts --root .` running `docs/reviews/stillstats-671/repro/admin-grants-404-race.test.ts` (currently fails with `expected <article …> to have a length of +0 but got 1`; must pass after the fix).

## Reviewed and Dismissed

- held: Attack 2 (`dayOf` and all 5 callers east and west of UTC) — `Asia/Tokyo` (`2026-12-17T20:00:00.000Z` -> `December 18, 2026`) and `Pacific/Honolulu` (`2026-12-18T09:00:00.000Z` -> `17 December 2026` in `en-GB`) formatted the reader's local day across `addBlockQuestionOf`, `removalLineOf`, `losesProTextOf`, `blockRemovedTextOf`, and `pendingRemovalTextOf`.
- held: Attack 3 (`Settings` -> `App.addBlock(questionOf)` under `America/Los_Angeles`) — clicking "Add a block" with `periodEnd: '2026-12-18T03:00:00.000Z'` passed `'December 17, 2026'` to `window.confirm`, cancelling posted nothing and re-enabled the button, and a `removal_pending` preview refusal skipped `confirm` and re-enabled the button.
- held: Attack 4 (`AdminGrants` 404 when last grant was removed with a prior error alert showing) — clicking Remove after a prior failed Remove cleared the stale alert and rendered `"No grants."`.
- held: Attack 5 (`removeAdminGrant` when 404 is followed by `GET /api/admin/grants` 500 or network error) — both paths caught cleanly and returned `{ ok: false, alert: 'The grant was not removed. Try again.' }` with no unhandled rejection.
- held: Attack 6 (`AdminGrants` Remove after admin session/allowlist loss, where both `DELETE` and `GET` return 404) — `removeAdminGrant` saw `view.kind === 'not-found'`, did not falsely report success, and returned `removeFailedText`, matching `$BASE` and `createAdminGrant`.
- held: Attack 8 (`upgradeOfferedFor` and `canUpgradeOf` edge inputs) — multiple grants summing to 12 slots returned `false` at 11 in use and `true` at 12 while keeping `canUpgradeOf` `true`; `paidTierOffered: false`, `null` channel, and unknown channel all returned `false`; no grants with 0 in use returned `true`.
- held: Attack 9 (`stillstats#72` across narrow `HeaderMenu`, `Settings`, and `Upgrade`) — with a free granted slot (`3/4`), the mobile `HeaderMenu` omitted "Upgrade" while `Settings` kept "Pick for Pro" and both subscribe buttons; at `4/4` slots in use, both `HeaderMenu` and `Upgrade` offered Checkout again.
- held: Attack 10 (`stillstats#72` live unpick transition) — unpicking a Pro channel in Settings dropped `slotsInUse` from 4 to 3 and immediately removed the Sidebar "Upgrade" link for the selected free channel without a reload.
- cleared: Attack 11 (date-only `YYYY-MM-DD` passed to `dayOf`) — `apps/api/src/routes/billing.ts:127,328,382` serialize every `periodEnd`, `removal.endsAt`, and `leavesAt` with `.toISOString()`, while UTC-day fields (`purgeDate` at `apps/api/src/channel-history.ts:99` and `apps/web/src/pro-section.ts:63`, and `grant.endsAt` at `apps/api/src/routes/admin-grants.ts:86` and `apps/web/src/pro-section.ts:35`) stay on `longDateOf`.
- cleared: Attack 12 (`removeAdminGrant` 404 returning `{ ok: true }` while the grant still exists in `GET`) — `apps/api/src/routes/admin-grants.ts:95-102` only answers 404 for an invalid UUID, missing admin auth (where `GET` also answers 404), or `end_pro_grant` answering `'no_grant'` (row already absent from `pro_grants`, so `pro_grants_list()` cannot return it).
- cleared: Attack 13 (unchanged `ChannelEntitlement.canSubscribe` in `apps/api/src/routes/billing.ts:139`) — `git grep` shows `apps/web/src/can-upgrade.ts` is the sole consumer of `ChannelEntitlement.canSubscribe`, and leaving it true in `entitlementsAnswerOf` preserves `CanUpgradeContext` (`"Open Settings"` on ended channels at `apps/web/src/ChannelSummaryFigures.tsx:299`) while `upgradeOfferedFor` gates every purchase offer.

## Verdict

Ready with follow-ups: **0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW** proven breaks. Neither LOW break blocks merge; both are follow-up material.
