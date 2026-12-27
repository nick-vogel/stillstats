# Pre-PR review: stillstats#671 Settings and grants truth (#50, #43, #72)

**Branch:** `stillstats-671-settings-truth` vs `origin/main` (merge-base `85e2f1c0aa2e537c32ce608527b5d224d8ebe3ae`, `Merge pull request #779 from nick-vogel/stillstats-671-user-lock`)
**Reviewed at:** HEAD `f9fa51a42586cc09722eba11b78eda2bdf72da4d` (`stillstats#72 offer no purchase while a granted slot is free`) + 0 files with uncommitted changes, 0 untracked files at start, 11 files total, +172 / -46
**Reviewed against:** `nick-vogel/stillstats#671` (epic), sub-issues `stillstats#50`, `stillstats#43`, and `stillstats#72`, prior finding `docs/reviews/stillstats-17/pre-pr-review-1.md` Finding 4, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), global review rules (`tests-can-go-red`, `measured-claims`, `test-every-fallback-path`, `tests-state-a-rule`, `whole-surface-of-a-change`, `nearest-in-repo-precedent`, `comments-must-be-load-bearing`, `leave-the-code-better`, `card-is-one-link`), and `docs/adr/0024-pro-in-blocks-of-4-channels-on-the-users-subscription.md`
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high) + verify pass

## What was verified and how

| Check                                                         | Method                                                                                                                                                                                                                                                                                                      | Result                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace typecheck                                           | `pnpm typecheck`                                                                                                                                                                                                                                                                                            | Passed (19/19 workspace projects)                                                                                                                                                                                                                                                                                                                                 |
| Repo lint and Biome on changed files                          | `pnpm lint` and `pnpm exec biome check` on all 11 changed files                                                                                                                                                                                                                                             | `pnpm lint` exited 0; Biome reported 1 pre-existing warning on `apps/web/src/app.test.ts:72,74` (`noUnusedImports` for `LayoutCard`, `layoutFormatVersion`, already unused at `$BASE`)                                                                                                                                                                            |
| Public repository private-terms check                         | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                     | Passed (0 findings)                                                                                                                                                                                                                                                                                                                                               |
| Changed web unit and app suites                               | `pnpm exec vitest run apps/web/src/admin-grants.test.ts apps/web/src/app.test.ts apps/web/src/can-upgrade.test.ts apps/web/src/settings.test.ts`                                                                                                                                                            | Passed (4/4 files, 899/899 tests)                                                                                                                                                                                                                                                                                                                                 |
| Initial JavaScript budget and web component suites            | `pnpm exec vitest run apps/web/test/initial-javascript.test.ts` and `pnpm exec vitest run apps/web/src/components.test.ts apps/web/test/web.test.ts`                                                                                                                                                        | Passed (3/3 files, 203/203 tests; initial JS stays within budget after moving `addBlockQuestionOf` to `pro-section.ts`)                                                                                                                                                                                                                                           |
| Timezone portability check for `#43`                          | `TZ=UTC`, `TZ=Asia/Tokyo`, and `TZ=Pacific/Auckland` on `pnpm exec vitest run apps/web/src/settings.test.ts`, plus `TZ=Pacific/Auckland` on `apps/web/src/app.test.ts -t "block"`                                                                                                                           | `TZ=UTC` (45/45), `TZ=Asia/Tokyo` (45/45), and `app.test.ts -t "block"` (30/30) passed; `TZ=Pacific/Auckland` failed 3/45 existing tests in `settings.test.ts` (Finding 2)                                                                                                                                                                                        |
| Phase 4.5 base-code oracle (`$BASE` pure modules)             | Extracted `git show 85e2f1c0:<path>` copies of `subscribe.ts`, `block-removal.ts`, `processing.ts`, `upgrade.ts`, `can-upgrade.ts`, and `admin-grants.ts` into a temporary `mktemp -d` folder (no `git worktree add`, per non-Claude reviewer rules) and executed the `#43`, `#50`, and `#72` oracle checks | All 3 production changes proved red at `$BASE`: `#43` produced `December 18` for all 5 functions in `America/Los_Angeles`; `#50` returned `{ ok: false, alert: 'The grant was not removed. Try again.' }` on 404; `#72` stub (`canUpgradeOf`) returned `true` for `granted(3)`; also confirmed `$BASE` passed `TZ=Pacific/Auckland` on `2026-12-17T12:00:00.000Z` |
| Phase 5 fallback execution check (`#50`)                      | Executed `removeAdminGrant` at HEAD against stubbed `fetch` returning `DELETE 404` followed by `GET 500` and `GET 404`                                                                                                                                                                                      | Confirmed both fallback failures return `{ ok: false, alert: 'The grant was not removed. Try again.' }`, and confirmed `apps/web/src/admin-grants.test.ts` has no test covering either failure path (Finding 1)                                                                                                                                                   |
| Full `$BASE` checkout and Postgres/browser integration suites | Not run: non-Claude reviewer rules forbid `git worktree add`; branch changes touch only `apps/web/src/` and `README.md` (no database, API, or CSS changes)                                                                                                                                                  | Recorded as not run                                                                                                                                                                                                                                                                                                                                               |

**Overall:** All three production fixes (`stillstats#50` refreshing the Grants list on a 404 removal, `stillstats#43` formatting paid period ends in the reader's local timezone and moving `addBlockQuestionOf` into the lazy `pro-section.ts` chunk, and `stillstats#72` hiding Checkout offers via `upgradeOfferedFor` while keeping `"Open Settings"` on ended channels) work as intended and pass all 1,102 executed web tests, typecheck, lint, initial-JS budget, and private-terms checks. One MEDIUM test-coverage defect blocks opening the PR: `removeAdminGrant`'s newly added 404 fallback (`readAdminGrants()`) has no test in which the fallback itself fails (`test-every-fallback-path`). Two LOW items remain (3 existing tests in `settings.test.ts` fail under `TZ=Pacific/Auckland` after switching `dayOf` to local time, plus two stale comments on purchase offers). Fix Finding 1 before opening the PR; Findings 2 and 3 can be fixed alongside it or tracked as follow-ups.

## Approach decisions

- **Keep `channel.canSubscribe` untouched and gate purchase offers in `upgradeOfferedFor` (`stillstats#72`):** Although `docs/reviews/stillstats-17/pre-pr-review-1.md` Finding 4 (2026-11-28) originally proposed setting `channel.canSubscribe = false` in `apps/api/src/routes/billing.ts`, commit `59d14255` (`stillstats#54`, 2026-12-26) subsequently turned the ended-channel link in `ChannelSummaryFigures.tsx:303` from `"Subscribe again"` into `"Open Settings"`. Splitting `upgradeOfferedFor` (sidebar "Upgrade", header Menu "Upgrade", `/app/upgrade` pricing cards) from `canUpgradeOf` (`CanUpgradeContext` for `"Open Settings"`) prevents hiding `"Open Settings"` from an owner with a free granted slot who needs Settings to pick the channel back for Pro.

## Confirmed Issues

### 1. `removeAdminGrant`'s new 404 fallback (`readAdminGrants()`) has no test in which the fallback itself fails — MEDIUM

- **Location:** `apps/web/src/admin-grants.ts:126-129`, `apps/web/src/admin-grants.test.ts:356-367` (`test-every-fallback-path`)
- **Attribution:** Introduced by `9ea3ca5ccd5e353eb8c2797cc5af9d1f3b7f09e0` (`stillstats#50 read the grants again when the one removed is already gone`). Verified via `git show 85e2f1c0:apps/web/src/admin-grants.ts`: `$BASE` had no `response.status === 404` branch and never called `readAdminGrants()` from `removeAdminGrant`.
- **Real-world trigger:** On `/app/admin/grants`, Nick clicks "Remove" on a grant already removed in another tab or ended by `proGrantEnd` (`DELETE` answers 404), and the follow-up `GET /api/admin/grants` fails due to a transient 500 or dropped connection; or Nick's session expired / admin access was revoked while the tab stayed open, so both `DELETE` and `GET` answer 404 (`view.kind === 'not-found'`).

**Evidence** — `apps/web/src/admin-grants.ts:121-136`:

```ts
export async function removeAdminGrant(id: string): Promise<AdminGrantsChange> {
  try {
    const response = await fetch(`${adminGrantsPath}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
    if (response.status === 404) {
      const view = await readAdminGrants()
      if (view.kind === 'list') return { ok: true, grants: view.grants }
    }
    if (!response.ok) return { ok: false, alert: removeFailedText }
    const { grants } = (await response.json()) as AdminGrantsAnswer
    return { ok: true, grants }
  } catch {
    return { ok: false, alert: removeFailedText }
  }
}
```

**Failure mode** — The production fallback currently returns `{ ok: false, alert: removeFailedText }` on both `view.kind === 'failed'` and `view.kind === 'not-found'` (verified by direct execution against stubbed `fetch`), keeping the displayed grant list intact and surfacing the failure alert. However, `apps/web/src/admin-grants.test.ts:356-367` only covers the happy path where `readAdminGrants()` returns `{ kind: 'list' }`. No test in the repository exercises `readAdminGrants()` failing (500 or network error) or returning `not-found` (404 when off the allowlist or signed out) after `DELETE` returns 404, violating `test-every-fallback-path`. Without that test, a regression that drops the `view.kind === 'list'` guard or clears the list on fallback failure would go undetected on an admin entitlements route.

**Recommended fix** — Add a parameterized test in `apps/web/src/admin-grants.test.ts` immediately after the `#50` happy-path test (line 367) that drives `DELETE` -> `404` followed by `GET /api/admin/grants` failing via 500, failing via network error, and returning 404 (off allowlist / signed out), asserting that the fallback `GET` ran, the failure alert surfaces, and the displayed rows are preserved:

```diff
--- a/apps/web/src/admin-grants.test.ts
+++ b/apps/web/src/admin-grants.test.ts
@@ -365,6 +365,25 @@ describe('the Grants tab (stillstats#24)', () => {
     ])
   })
 
+  test.for([
+    ['a refusal on the reload', (api: FakeApi) => { api.adminGrants = grants().slice(1); api.failNext('GET /api/admin/grants', 'status') }],
+    ['a dropped connection on the reload', (api: FakeApi) => { api.adminGrants = grants().slice(1); api.failNext('GET /api/admin/grants', 'network') }],
+    ['a 404 on the reload after leaving the allowlist', (api: FakeApi) => { api.adminGrants = undefined }],
+  ] as const)(
+    '"Remove" on a 404 grant keeps the list and alerts when the follow-up read hits %s (stillstats#50)',
+    async ([, setup]) => {
+      const api = adminApi()
+      const { container } = await render('admin/grants')
+      const readsBefore = api.requests.filter(({ method, path }) => method === 'GET' && path === '/api/admin/grants').length
+      setup(api)
+
+      await click(buttonNamed(container, 'Remove'))
+
+      expect(api.requests.filter(({ method, path }) => method === 'GET' && path === '/api/admin/grants')).toHaveLength(readsBefore + 1)
+      expect(alertsIn(container)).toEqual(['The grant was not removed. Try again.'])
+      expect(grantsIn(container)).toHaveLength(2)
+    },
+  )
+
   test('with no grant, says so', async () => {
```

**Remediation brief**

- **Design intent:** `removeAdminGrant` (`apps/web/src/admin-grants.ts:121-136`) treats `DELETE /api/admin/grants/:id` returning `404` as potentially meaning the grant was already removed elsewhere, so it falls back to `readAdminGrants()` (`GET /api/admin/grants`) to refresh the list. Because `404` on `/api/admin/*` is also returned for unauthenticated or non-allowlisted callers (`apps/api/src/routes/admin.ts:44`), only `view.kind === 'list'` is treated as success; any other result (`'failed'` or `'not-found'`) must keep the existing rows untouched and surface `removeFailedText`.
- **Full surface:** `apps/web/src/admin-grants.test.ts:356-370` (production code in `apps/web/src/admin-grants.ts:121-136` is already sound).
- **Must preserve:** All 15 existing tests in `apps/web/src/admin-grants.test.ts` (including the `#50` happy-path test at line 356 and the allowlist 404 test at line 386), plus the assertion that the fallback `GET /api/admin/grants` request actually executed so the new test cannot pass vacuously without the 404 fallback branch.
- **Do not touch:** `apps/web/src/admin-grants.ts:126-130`'s fallback logic (falling through to `removeFailedText` on `not-found` matches `createAdminGrant` at `admin-grants.ts:110`, see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run apps/web/src/admin-grants.test.ts` (must pass with the 3 new fallback-failure cases green, and fail if the `if (response.status === 404)` branch or the `if (view.kind === 'list')` guard in `apps/web/src/admin-grants.ts:126-129` is removed).

### 2. Three existing tests in `apps/web/src/settings.test.ts` fail in timezones east of UTC+11 — LOW

- **Location:** `apps/web/src/settings.test.ts:294-311`, `apps/web/src/settings.test.ts:529-557`
- **Attribution:** Introduced by `9f687567de842cb00e8d1d8444132b3abecea31b` (`stillstats#43 write a paid period's end as the reader's own day`). Proved against `$BASE` (`85e2f1c0`): at `$BASE`, `dayOf` and `addBlockQuestionOf` pinned `timeZone: 'UTC'` via `longDateOf`, so `'2026-12-17T12:00:00.000Z'` formatted as `'December 17, 2026'` under `TZ=Pacific/Auckland`. At HEAD, `dayOf` formats in the host's local timezone (`apps/web/src/subscribe.ts:93`), so those 3 existing tests fail in UTC+12 to UTC+14.
- **Real-world trigger:** No production user path is affected (`dayOf` behaves correctly for users). A contributor or runner in New Zealand during DST (`Pacific/Auckland`, UTC+13 in December), Fiji, Samoa, Tonga, or Kiribati running `pnpm test` hits 3 red assertions in `apps/web/src/settings.test.ts`.

**Evidence** — `apps/web/src/settings.test.ts:294,309` and `529,540-554`:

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

**Failure mode** — Executed `TZ=Pacific/Auckland pnpm exec vitest run apps/web/src/settings.test.ts`: 3 of 45 tests failed because `'2026-12-17T12:00:00.000Z'` is `2026-12-18 01:00+13:00` in `Pacific/Auckland`, formatting as `'December 18, 2026'` instead of `'December 17, 2026'` at lines 309 (`addBlockQuestionOf`), 540 (`removalLineOf`), and 552 (`pendingRemovalTextOf`).

**Recommended fix** — Pin `TZ` to `'UTC'` via `vi.stubEnv('TZ', 'UTC')` with `onTestFinished(() => vi.unstubAllEnvs())` (mirroring line 317) in the 3 tests that assert `'December 17, 2026'` against `'2026-12-17T12:00:00.000Z'`:

```diff
--- a/apps/web/src/settings.test.ts
+++ b/apps/web/src/settings.test.ts
@@ -297,6 +297,10 @@ describe('the strings of an add of a block (stillstats#22)', () => {
   // The charge is the preview's (stillstats#17), and Stripe adds tax on top as the merchant of
   // record, which a price shown before a charge has to say.
   test("the question names the preview's prorated amount as the charge now, plus any tax, the block's price and period, and the paid period's end", () => {
+    vi.stubEnv('TZ', 'UTC')
+    onTestFinished(() => {
+      vi.unstubAllEnvs()
+    })
     const question = addBlockQuestionOf(
       { ...preview, prorated: { amount: 1234, currency: 'usd' } },
       'en-US',
@@ -537,6 +541,10 @@ describe('a block removal in the Pro section (stillstats#23)', () => {
   })
 
   test("the chooser's line names the slots left, paid and granted, their day, and how many channels to choose", () => {
+    vi.stubEnv('TZ', 'UTC')
+    onTestFinished(() => {
+      vi.unstubAllEnvs()
+    })
     expect(removalLineOf(preview, 2, 'en-US')).toBe(
       'Your Pro slots drop to 4 on December 17, 2026. Choose the 2 channels that lose Pro then.',
     )
@@ -549,6 +557,10 @@ describe('a block removal in the Pro section (stillstats#23)', () => {
   })
 
   test('the pending line names the day the block ends and the slots then', () => {
+    vi.stubEnv('TZ', 'UTC')
+    onTestFinished(() => {
+      vi.unstubAllEnvs()
+    })
     expect(pendingRemovalTextOf({ blocks: 1, endsAt: preview.periodEnd }, 2, 'en-US')).toBe(
       '1 block ends on December 17, 2026. You then have 4 Pro slots.',
     )
```

**Remediation brief**

- **Design intent:** `dayOf` (`apps/web/src/subscribe.ts:92-94`) intentionally formats paid period end timestamps in the reader's local timezone. Tests that pin a hardcoded calendar day against a UTC noon timestamp must fix their test environment's `TZ` so the suite stays deterministic across all host timezones.
- **Full surface:** `apps/web/src/settings.test.ts:299`, `apps/web/src/settings.test.ts:539`, and `apps/web/src/settings.test.ts:551`. (`apps/web/src/app.test.ts` already passes under `TZ=Pacific/Auckland` because it compares rendered text against `blockRemovedTextOf(fakePeriodEnd)` / `addBlockQuestionOf(...)`.)
- **Must preserve:** All 45 tests in `apps/web/src/settings.test.ts`, including the `America/Los_Angeles` test at line 316, passing under `TZ=UTC`, `TZ=America/Los_Angeles`, `TZ=Asia/Tokyo`, and `TZ=Pacific/Auckland`.
- **Do not touch:** `apps/web/src/subscribe.ts:92-94` (`dayOf`) and `apps/web/src/pro-section.ts:47-54` (`addBlockQuestionOf`).
- **Proof:** `TZ=Pacific/Auckland pnpm exec vitest run apps/web/src/settings.test.ts` (fails 3/45 now; must pass 45/45 after) and `TZ=UTC pnpm exec vitest run apps/web/src/settings.test.ts`.

### 3. Comment hygiene — LOW (aggregated)

- `apps/web/src/App.tsx:797-798` — `// The sidebar's "Upgrade" item, for the channel on view: its owner's while it is free and the` / `// Pro is offered, until the item is hidden (creator-analytics#907).` -> `// The sidebar's "Upgrade" item, for the channel on view: its owner's while it is free, Pro is` / `// offered and no granted slot is free, until the item is hidden (creator-analytics#907, stillstats#72).`
- `apps/web/src/Upgrade.tsx:200` — `/** Whether the user may subscribe the channel: its owner, while it is free and Pro is offered. */` -> `/** Whether a purchase is offered for the channel: its owner, while it is free, Pro is offered and no granted slot is free. */`

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Leaving `apps/api/src/routes/billing.ts:139` (`channel.canSubscribe`) unchanged and gating purchase offers in `apps/web/src/can-upgrade.ts:28-37` (`upgradeOfferedFor`) instead of following `stillstats-17/pre-pr-review-1.md` Finding 4 verbatim — **dismissed**: commit `59d14255` (`stillstats#54`, 2026-12-26) replaced the ended-channel `"Subscribe again"` link in `ChannelSummaryFigures.tsx:303` with `"Open Settings"`. Setting `channel.canSubscribe = false` in `billing.ts` while `CanUpgradeContext` still reads `canUpgradeOf` would have hidden `"Open Settings"` from a grant-only owner with a free granted slot who needs Settings to pick the channel back for Pro. No other client (including `apps/extension/`) reads `/api/me/entitlements`, and all three purchase-offer surfaces (Sidebar `"Upgrade"`, Header Menu `"Upgrade"`, and `/app/upgrade` pricing cards) read `upgradeOfferedFor`, while Settings' user-level `pro.canSubscribe` intentionally remains `true` per ADR 0024.
- `removeAdminGrant` falling through to `{ ok: false, alert: removeFailedText }` when `readAdminGrants()` returns `{ kind: 'not-found' }` (`apps/web/src/admin-grants.ts:126-130`) — **dismissed**: matches `createAdminGrant`'s handling of a 404 allowlist/session expiry (`admin-grants.ts:110`, returning `grantFailedText`) and preserves pre-branch behaviour without falsely clearing the grant list.
- `subscribe.ts:90` stating `"A purge date and a grant's end are UTC days, which longDateOf writes"` — **dismissed**: verified `apps/api/src/channel-history.ts:99` truncates `purgeDate` to `purgeDate.toISOString().slice(0, 10)` and `apps/api/src/routes/admin-grants.ts:90` stores grant end dates at `00:00:00.000Z`, so both are intentionally formatted as UTC calendar days via `longDateOf`, while all 5 paid-period-end strings (`addBlockQuestionOf`, `removalLineOf`, `losesProTextOf`, `blockRemovedTextOf`, `pendingRemovalTextOf`) consistently use `dayOf`.
- `vi.stubEnv('TZ', 'America/Los_Angeles')` in `apps/web/src/settings.test.ts:317` potentially not taking effect on UTC CI runners — **dismissed**: proved by execution under `TZ=UTC` and `TZ=Asia/Tokyo`; Node v26 / V8 honors runtime `TZ` updates in `Date.prototype.toLocaleDateString`, and all 45 tests pass in both timezones.
- Moving `addBlockQuestionOf` from `subscribe.ts` to `pro-section.ts` and passing `questionOf` through `onAddBlock` (`App.tsx:1049,1815`, `Settings.tsx:132,307`) — **dismissed**: removes `moneyOf` (`upgrade.ts`) and `longDateOf` (`processing.ts`) from the initial JS chunk (`subscribe.ts`), keeps `apps/web/test/initial-javascript.test.ts` green, and all callers typecheck cleanly (19/19 workspace projects).
- Pre-existing Biome warning on `apps/web/src/app.test.ts:72,74` (`type LayoutCard`, `layoutFormatVersion` unused) — **dismissed**: confirmed via `git show 85e2f1c0:apps/web/src/app.test.ts` that both imports were already unused at `$BASE` and untouched by this branch.

## Minor / nits

- `apps/web/src/pro-section.ts:10` still defines a local `const slotsPerBlock = 4` even though line 3 now imports from `./subscribe.ts`, which exports `slotsPerBlock` (as `block-removal.ts:2` and `can-upgrade.ts:3` import it).
- `apps/web/src/admin-grants.test.ts:363` uses `expect.soft(alertsIn(container)).not.toContain('The grant was not removed. Try again.')` rather than `expect(alertsIn(container)).toEqual([])` (which also guards against any unexpected alert such as `listFailedText`).

## Test quality

Tests added: 5 (`admin-grants.test.ts`: 1, `settings.test.ts`: 1, `can-upgrade.test.ts`: 2, `app.test.ts`: 1) · green against `$BASE` (assert nothing new): 0 (every new rule assertion proved red at `$BASE` via extracted `$BASE` pure-module oracle; `can-upgrade.test.ts:86` pins the positive/preservation half alongside line 81's red-at-base assertion) · removal tests: 0 · tautology shapes found: 0 · fallback-path gap found: 1 (`removeAdminGrant`'s 404 -> `readAdminGrants()` fallback has no failing-fallback test, Finding 1) · timezone-dependent regression in existing tests: 3 tests in `settings.test.ts` fail under `TZ=Pacific/Auckland` (Finding 2).

## Before opening the PR

- **CI readiness:** `pnpm typecheck` (19/19), `pnpm lint`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `apps/web/test/initial-javascript.test.ts` (9/9), `apps/web/src/components.test.ts` (166/166), `apps/web/test/web.test.ts` (28/28), and the 4 changed web test suites (899/899) are all green on HEAD.
- **Commit hygiene:** Clean working tree (only this review doc added under `docs/reviews/stillstats-671/`). Fix Finding 1 (and optionally Findings 2 and 3) before opening the PR.
- **Likely reviewer asks:** Why `#72` was gated in `upgradeOfferedFor` on the client rather than in `apps/api/src/routes/billing.ts` as originally noted in the issue body — answer directly in the PR description citing `59d14255` (`stillstats#54`, `"Open Settings"` link on ended channels).

## Verdict

**Not ready to open a PR yet.** One **MEDIUM** defect gates the PR:

- **Must fix before opening PR:** Finding 1 (MEDIUM) — add the missing failing-fallback test(s) for `removeAdminGrant`'s 404 `readAdminGrants()` fallback in `apps/web/src/admin-grants.test.ts` (`test-every-fallback-path`).
- **Optional / follow-up:** Finding 2 (LOW — pin `TZ` in the 3 `settings.test.ts` tests that fail under `TZ=Pacific/Auckland`) and Finding 3 (LOW — two comment hygiene updates in `App.tsx:797-798` and `Upgrade.tsx:200`).

## Remediation — 2026-12-27

| Finding                             | Commit                                                                                   | Proof                                                                                                                                             | Comments added | Verify verdict      |
| ----------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| 1 (MEDIUM)                          | `9c3b38a2` Three cases where the read after the 404 fails, never answers, or answers 404 | green on the code as it is, which was right; all three red with the 404 branch off, and all three red without the check that the read gave a list | 0              | proved by execution |
| 2 (LOW), and finding 1 of review 30 | `5b6de8ff` The two fixtures end at noon on the reader's own clock                        | `settings.test.ts` passes in UTC, Los Angeles, Auckland and Kiritimati; three tests failed in Auckland before                                     | 0              | proved by execution |
| 3 (LOW)                             | `01be35d8` Two comments name the current rule                                            | read against `upgradeOfferedFor`                                                                                                                  | 0              | read                |

## Approach decisions

- Finding 2: a fixture at local noon, as review 30 asks and as the file does elsewhere, in place of a pinned time zone.
- #72: the free granted slot is read in the web app and not in the API's `canSubscribe`, which an ended channel's "Open Settings" link reads too. Settings is where the free slot is picked, so the link has to stay.

## Left as LOW

- Finding 2 of review 30: with two removals close together, the slower answer can bring the other's row back until the next reload or click. The Grants screen did this before too. The second read of the list makes that moment longer. The database is right throughout.
