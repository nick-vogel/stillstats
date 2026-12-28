# Pre-PR review: stillstats#800 Web app screen tests line removal (second PR)

**Branch:** `stillstats-800-app-test-lines` vs `origin/main` (merge-base `cdcd52f673db873dabe37f62017d88915a032059`, `Merge pull request #818 from nick-vogel/stillstats-817-revenue-placeholder-change-line`)
**Reviewed at:** HEAD `0c4b2201e366b97701bd436ecc00d7c9be9fb904` (`stillstats#800 take repeated tests and helpers out of the web app's screen tests`), clean checkout, 13 files total, +386 / -1,508 (net -1,122 lines)
**Reviewed against:** `nick-vogel/stillstats#800`, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `youtube-test-limits.md`), global review rules, and prior review docs [pre-pr-review-1.md](pre-pr-review-1.md) through [pre-pr-review-4.md](pre-pr-review-4.md) (`--fresh`)
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check                                        | Method                                                                                                                                                                                                                                                                                                                                                                                 | Result                                                                                                                                                                                                    |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full web unit and screen suite               | `pnpm vitest run apps/web/src/`                                                                                                                                                                                                                                                                                                                                                        | Passed: 141 test files, 4,235 tests passed (179.12s).                                                                                                                                                     |
| Deferred LOW fix tests and proofs            | `pnpm exec vitest run apps/web/src/custom-range-focus.test.ts apps/web/src/lazy-chart-remount.test.ts apps/web/src/lazy-charts-grouping.test.ts apps/web/src/lazy-charts.test.ts apps/web/src/date-range-picker.test.ts apps/web/src/thumbnail.test.ts`, `node docs/reviews/stillstats-800/repro/coverage.mjs thumbnail`, and the `chunkGateOf()` Node proof from `pre-pr-review-1.md` | All passed: 6 files, 48/48 tests passed; `coverage.mjs thumbnail` exited 0 (`AssertionError: expected '1:02:03' to be '١:٠٢:٠٣'`); `chunkGateOf()` printed `isPending=true, resolved=false` and exited 0. |
| Isolated placeholder test check              | `pnpm exec vitest run apps/web/src/app-edit-mode.test.ts -t "while the summary is read, its placeholder holds the layout's places"`                                                                                                                                                                                                                                                    | Passed: 1/1 passed in isolation (confirms the added priming render removes cross-test cache dependence).                                                                                                  |
| Typecheck and web build                      | `pnpm --filter @creator-analytics/web typecheck` and `pnpm --filter @creator-analytics/web build`                                                                                                                                                                                                                                                                                      | Both exited 0 (`vite build` finished in 1.49s).                                                                                                                                                           |
| Lint, formatting, privacy, and diff hygiene  | `pnpm lint`, `pnpm exec biome check` on all 13 changed files, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `git diff --check cdcd52f6`                                                                                                                                                                                                                        | All exited 0 with zero Biome diagnostics and zero whitespace errors. Local Node was v26.3.0 (above the `>=24.22.1 <25` engine warning).                                                                   |
| Coverage-loss audit of deleted tests         | Audited every deleted test and deleted assertion across all 9 `app-*.test.ts` files against remaining unit, component, and app tests plus production call paths                                                                                                                                                                                                                        | No proven coverage loss: every deleted test was either covered by remaining tests or was a removal/copy assertion.                                                                                        |
| Tautology audit (Phase 4.5)                  | Read every added and modified test for removal-test and tautology shapes; base-checkout Vitest oracle at `$BASE` not run because this non-Claude review runs without `git worktree add`                                                                                                                                                                                                | Zero tautology shapes and zero removal tests added. `thumbnail.test.ts:56-58` proved red via `coverage.mjs thumbnail`.                                                                                    |
| API / integration / browser / tooling suites | Not run                                                                                                                                                                                                                                                                                                                                                                                | No files changed outside `apps/web/src/`; integration and browser suites need Postgres or Chrome infrastructure.                                                                                          |

**Overall:** Every deleted screen test was audited against the rest of the suite and production code, and no coverage regression was found. The branch also cleanly closes the three deferred LOW findings from PR #814's reviews (`chunk-gate.ts`, `date-range-picker.test.ts`, and `thumbnail.test.ts`) and fixes the cross-test cache dependence in `app-edit-mode.test.ts`. Only two LOW hygiene findings remain: walked-past inline copies of the newly extracted `app-test-kit.ts` helpers in touched files, and one restating comment left behind after an edit. Ready to open the PR with follow-ups.

## Approach decisions

- Carried forward from PR #814's reviews (`pre-pr-review-1.md` and `pre-pr-review-3.md`): em-dash guards stay explicit, `// Limits:` headers stay untouched unless the test behaviour they describe changed, and `thumbnail.test.ts` pins Arabic-digit hour formatting directly via `lengthTextOf(3723, 'ar-EG')`.
- Shared screen-test DOM readers live in `apps/web/src/app-test-kit.ts` (`columnHeadingsIn`, `chartHeadingsIn`, `notesIn`, `linkTextsIn`, `summaryTypesIn`), and touched `app-*.test.ts` files use them in place of identical local helpers or inline selectors.

## Confirmed Issues

### 1. Walked-past inline copies of the newly extracted `app-test-kit.ts` helpers remain in touched test files — LOW

- **Location:** `apps/web/src/app-paid-channel.test.ts:1299` (plus lines `257, 1382, 1555, 1568`), `apps/web/src/app-video.test.ts:481`, `apps/web/src/app-cards-and-layouts.test.ts:117, 212, 216`, and `apps/web/src/app-edit-mode.test.ts:144`
- **Attribution:** pre-existing, exposed. Each expression existed on `cdcd52f6` (`git show cdcd52f6:apps/web/src/app-paid-channel.test.ts` line 1508 for `gridTypesIn`, `app-video.test.ts` line 490 for `p.note`, `app-cards-and-layouts.test.ts` lines 268 and 272 for `tableHeadings` and `chartHeadings`, `app-edit-mode.test.ts` line 151 for `.numbers-table thead th`), and `0c4b2201` extracted `summaryTypesIn`, `notesIn`, `columnHeadingsIn`, and `chartHeadingsIn` into `app-test-kit.ts` and partially migrated those same files and tests without replacing these identical copies on its path (`whole-surface-of-a-change`, `leave-the-code-better`).
- **Real-world trigger:** No user-facing failure; test-maintenance hygiene only (LOW). A reader of these test files sees both the shared kit helper and an identical local/inline copy a few lines apart (including `gridTypesIn` in `app-paid-channel.test.ts`, which already imports `summaryTypesIn`, and an inline `p.note` map three lines above `chartHeadingsIn` and `columnHeadingsIn` in `app-video.test.ts`).

**Evidence**

```ts
// apps/web/src/app-paid-channel.test.ts:1299 (file already imports summaryTypesIn at line 48)
const gridTypesIn = (container: HTMLElement) => summaryGridIn(container).map(({ type }) => type)

// apps/web/src/app-video.test.ts:480-485 (file already imports notesIn at line 35)
    expect(
      [...container.querySelectorAll('p.note')].map(({ textContent }) => textContent),
    ).toContain(revenueText.currencyNote)
    expect(container.querySelector('.figures-smaller')).toBeNull()
    expect(chartHeadingsIn(container)).toEqual(['Estimated revenue'])
    expect(columnHeadingsIn(container, '.numbers-table')).toEqual(['Date', 'Estimated revenue'])
```

**Failure mode**

Duplicated local definitions and inline query expressions remain alongside the shared `app-test-kit.ts` helpers in the exact files and tests the branch refactored to deduplicate them. Verified by `grep` across all 9 `app-*.test.ts` files.

**Recommended fix**

Replace the 9 identical copies with the existing `app-test-kit.ts` exports (`summaryTypesIn`, `notesIn`, `columnHeadingsIn(container, '.numbers-table')`, `chartHeadingsIn`), adding `chartHeadingsIn` to the import lists of `app-cards-and-layouts.test.ts` and `app-paid-channel.test.ts`:

```diff
--- a/apps/web/src/app-paid-channel.test.ts
+++ b/apps/web/src/app-paid-channel.test.ts
@@ -20,6 +20,7 @@ import {
   buttonNamed,
   buttonsNamed,
   cardNumberOf,
+  chartHeadingsIn,
   choose,
   chooseFormat,
   click,
@@ -253,9 +254,7 @@ describe("a paid channel's impressions and CTR in the channel summary (creator-a
         detail: undefined,
       },
     ])
-    expect(
-      [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent),
-    ).toEqual(['Engaged views and views'])
+    expect(chartHeadingsIn(container)).toEqual(['Engaged views and views'])
   })
 })
@@ -1296,7 +1295,6 @@ describe('the Average viewed card (stillstats#634)', () => {
     ].map((day) => ({ ...day, averageViewDuration: 200, averageViewPercentage: 41.3 }))
     return api
   }
-  const gridTypesIn = (container: HTMLElement) => summaryGridIn(container).map(({ type }) => type)
   /** A summary card's grid child by its type, or null with none. */
   const gridCardOf = (container: HTMLElement, type: string) =>
     container.querySelector<HTMLElement>(`.summary-grid > [data-card-type="${type}"]`)
@@ -1379,9 +1377,7 @@ describe('the Average viewed card (stillstats#634)', () => {
       const { container } = await render('?card=watchTime,views,averageViewPercentage')
-      expect([...container.querySelectorAll('.metric-chart h2')].map((h) => h.textContent)).toEqual(
-        headings,
-      )
+      expect(chartHeadingsIn(container)).toEqual(headings)
@@ -1393,7 +1389,7 @@ describe('the Average viewed card (stillstats#634)', () => {
-    expect(gridTypesIn(container)).toEqual(
+    expect(summaryTypesIn(container)).toEqual(
@@ -1427,7 +1423,7 @@ describe('the Average viewed card (stillstats#634)', () => {
-    expect(gridTypesIn(container)).not.toContain('averageViewPercentage')
+    expect(summaryTypesIn(container)).not.toContain('averageViewPercentage')
@@ -1552,16 +1548,13 @@ describe('Average viewed without a release flag (stillstats#638)', () => {
-    expect([...container.querySelectorAll('.metric-chart h2')].map((h) => h.textContent)).toEqual([
-      'Watch hours',
-      'Average viewed',
-    ])
+    expect(chartHeadingsIn(container)).toEqual(['Watch hours', 'Average viewed'])
@@ -1565,9 +1558,7 @@ describe('Average viewed without a release flag (stillstats#638)', () => {
-    expect([...container.querySelectorAll('.metric-chart h2')].map((h) => h.textContent)).toEqual([
-      'Average viewed',
-    ])
+    expect(chartHeadingsIn(container)).toEqual(['Average viewed'])
--- a/apps/web/src/app-video.test.ts
+++ b/apps/web/src/app-video.test.ts
@@ -478,9 +478,7 @@ describe("a video's detail screen in Revenue only (stillstats#104)", () => {
-    expect(
-      [...container.querySelectorAll('p.note')].map(({ textContent }) => textContent),
-    ).toContain(revenueText.currencyNote)
+    expect(notesIn(container)).toContain(revenueText.currencyNote)
--- a/apps/web/src/app-cards-and-layouts.test.ts
+++ b/apps/web/src/app-cards-and-layouts.test.ts
@@ -20,6 +20,7 @@ import {
   buttonLabelled,
   buttonNamed,
   buttonsNamed,
+  chartHeadingsIn,
   choose,
   click,
   columnHeadingsIn,
@@ -114,9 +115,7 @@ describe('the rest of the metric cards (stillstats#133)', () => {
-    table: [...container.querySelectorAll('.numbers-table thead th')].map(({ textContent }) =>
-      (textContent ?? '').replace(/[↑↓]/g, ''),
-    ),
+    table: columnHeadingsIn(container, '.numbers-table'),
@@ -209,15 +208,9 @@ describe('the rest of the metric cards (stillstats#133)', () => {
-    const tableHeadings = [...container.querySelectorAll('.numbers-table thead th')].map(
-      ({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, ''),
-    )
-    expect(tableHeadings).not.toContain('Impressions')
-    const chartHeadings = [...container.querySelectorAll('.metric-chart h2')].map(
-      ({ textContent }) => textContent,
-    )
+    expect(columnHeadingsIn(container, '.numbers-table')).not.toContain('Impressions')
+    const chartHeadings = chartHeadingsIn(container)
--- a/apps/web/src/app-edit-mode.test.ts
+++ b/apps/web/src/app-edit-mode.test.ts
@@ -141,11 +141,7 @@ describe('the current layout', () => {
-      expect(
-        [...container.querySelectorAll('.numbers-table thead th')].map(({ textContent }) =>
-          (textContent ?? '').replace(/[↑↓]/g, ''),
-        ),
-      ).toEqual(['Date', 'Views'])
+      expect(columnHeadingsIn(container, '.numbers-table')).toEqual(['Date', 'Views'])
```

**Remediation brief**

- **Design intent:** `apps/web/src/app-test-kit.ts` owns the shared DOM query helpers (`columnHeadingsIn`, `chartHeadingsIn`, `notesIn`, `summaryTypesIn`) so every `app-*.test.ts` screen test reads the DOM through one definition instead of maintaining inline copies.
- **Full surface:**
  - `apps/web/src/app-paid-channel.test.ts:23` (import `chartHeadingsIn`), `:257`, `:1299` (remove `gridTypesIn`), `:1382`, `:1396`, `:1430`, `:1555`, `:1568`
  - `apps/web/src/app-video.test.ts:481`
  - `apps/web/src/app-cards-and-layouts.test.ts:23` (import `chartHeadingsIn`), `:117`, `:212`, `:216`
  - `apps/web/src/app-edit-mode.test.ts:144`
- **Must preserve:** Every assertion across the four modified test files (`app-paid-channel.test.ts`, `app-video.test.ts`, `app-cards-and-layouts.test.ts`, `app-edit-mode.test.ts`) must pass unchanged, and `pnpm lint` + `pnpm --filter @creator-analytics/web typecheck` must stay green.
- **Do not touch:** `apps/web/src/app-list.test.ts:705` (`notesOf` scopes to `.video-list p.note`, not page-wide `p.note`) and `apps/web/src/app-video.test.ts:1317` (`numbersTableRpmOf` queries `thead tr:first-child th` to handle two-row headers); see Reviewed and Dismissed below.
- **Proof:** `pnpm exec vitest run apps/web/src/app-paid-channel.test.ts apps/web/src/app-video.test.ts apps/web/src/app-cards-and-layouts.test.ts apps/web/src/app-edit-mode.test.ts && pnpm lint && pnpm --filter @creator-analytics/web typecheck`

### 2. Comment hygiene — LOW (aggregated)

- `apps/web/src/app-edit-mode.test.ts:218` — `// The link is the summary's one.` → _(delete line; it restates the `summaryUploadLinkIn` assertion on lines 219-221 and is a leftover fragment from the deleted card-labels block, per `comments-must-be-load-bearing`)_

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/web/src/app-cards-and-layouts.test.ts:1118` and `apps/web/src/app-upgrade-and-feedback.test.ts:145, 386, 492, 503` (reducing StrictMode `failNext`/`hold` counts from 2 to 1) — `App.tsx:869-874` runs `readEntitlements`, `readSavedLayouts`, and `readPreferences` inside the `session.state === 'signed-in'` effect after `GET /api/me` resolves, so StrictMode's initial remount has already run and each read fires once per `render()`; `app-cards-and-layouts.test.ts:1118` and `app-upgrade-and-feedback.test.ts:386` would fail if a second request ran.
- `apps/web/src/app-paid-channel.test.ts:578-595` (Upgrade screen test referencing `upgradeText` and `upgradeFeatures`) — removes fixed-copy assertions per `tests-state-a-rule` while still checking `Upgrade.tsx:240-247` wiring, card ordering, the two hardcoded channel comparison count strings under `comparisons` alone, and `dashed: true` under `next` alone; `upgrade.test.ts:165-205` guards `upgradeFeatures` and `upgradeText`.
- `apps/web/src/app-list.test.ts:705` (`notesOf`) and `apps/web/src/app-video.test.ts:1317` (`thead tr:first-child th`) — not identical to `notesIn` or `columnHeadingsIn`: `notesOf` scopes to `.video-list p.note`, and `numbersTableRpmOf` targets only the first header row on tables that may have a second header row.
- `apps/web/src/app-video.test.ts` (removed Revenue only date-range options test) — `date-range-picker.test.ts:215-242` tests `revenueOnlySaved` on `?window=last28` (no `After publish`), `?window=first7`, and `videos/video-1?window=last28`, and `controls-bar.test.ts:89` tests `barWindowOptionsOf`.
- `apps/web/src/app-cards-and-layouts.test.ts` (removed 6 metric/Subscribers card and `"Add card"` tests) — `app-cards-and-layouts.test.ts:125-158` checks the Views, Subscribers gained, and Average view duration figures; `app-cards-and-layouts.test.ts:253-263` and `app-edit-mode.test.ts:692-740` cover all 5 `"Add card"` groups and all 13 disabled items on Everything; `app-cards-and-layouts.test.ts:340-430` covers subscriber totals `0` through `123_000_000` and `undefined`; `cards.test.ts:36` and `components.test.ts:2931` cover `.card-message`; `app-edit-mode.test.ts:200-217` and `summary-grid.test.ts` cover grid widths and row placement.
- `apps/web/src/app-edit-mode.test.ts:327-332` (priming render in the placeholder test) — passes in isolation (`vitest run apps/web/src/app-edit-mode.test.ts -t "while the summary is read, its placeholder holds the layout's places"`), eliminating cross-test module-cache dependence while keeping every assertion intact.
- `apps/web/src/app-navigation.test.ts`, `apps/web/src/app-screens.test.ts`, `apps/web/src/app-upgrade-and-feedback.test.ts`, `apps/web/src/app-paging.test.ts`, `apps/web/src/app-list.test.ts`, and `apps/web/src/app-paid-channel.test.ts` (deleted screen tests) — every deleted rule remains covered by another test in the suite (`app-navigation.test.ts:1322-1350`, `:1407-1424`, `:1525-1535`; `sidebar.test.ts:57-145`; `Sidebar.tsx:206-225`; `app-upgrade-and-feedback.test.ts:960`; `App.tsx:1724,1782`; `channel-summary.test.ts:789`; `history.test.ts:113`; `video-list.test.ts:567`; `VideoList.tsx:603-622,1011`; `app-list.test.ts:87-105,410,441,1500`; `apps/site/test/site.test.ts:352`), or was a removal/copy assertion (`no Channel label shows above the button`, `profile_opened`, `Settings holds no "View" select`, `not.toMatch(/sample/i)`, and `noFormatNote`/`otherSourcesNote` as `p.note`).
- `apps/web/src/app-list.test.ts` and `apps/web/src/app-video.test.ts` (replacing `plot.dispatchEvent` with `press`) — every call site focuses the plot element immediately before calling `press(...)`.
- `apps/web/src/app-list.test.ts:914-920` (keeping `expect(toastCloseLabel).toBe('Close')` after removing redundant `tagName`/`aria-label` checks) — `toastClose()` already locates `button[aria-label="${toastCloseLabel}"]`, and `expect(toastCloseLabel).toBe('Close')` pins the accessible name string.
- `apps/web/src/chunk-gate.ts`, `apps/web/src/date-range-picker.test.ts`, and `apps/web/src/thumbnail.test.ts` (deferred LOW fixes from PR #814's reviews 1 and 3) — all three match their remediation briefs and pass their proofs and suites.

## Minor / nits

- `apps/web/src/app-test-kit.ts:219, 233`: `labelTextOf` and `selectNameOf` carry `export` with zero external callers (pre-existing, untouched; used only internally within `app-test-kit.ts`).
- Commit `0c4b2201` includes the three deferred LOW fixes from PR #814 (`chunk-gate.ts`, `date-range-picker.test.ts`, `thumbnail.test.ts`) without naming them in its commit message.

## Test quality

Tests added: 2 (`apps/web/src/thumbnail.test.ts:56-58`, `apps/web/src/app-cards-and-layouts.test.ts:253-263`) · green against `$BASE`: not run via base-checkout worktree (non-Claude review skips `git worktree add`; `thumbnail.test.ts:56-58` proved red against mutated `thumbnail.ts` via `node docs/reviews/stillstats-800/repro/coverage.mjs thumbnail`, and `app-cards-and-layouts.test.ts:253-263` asserts hardcoded item count `13` and empty enabled list against real rendered menu items) · tautology shapes found: 0 · removal tests added: 0 (the branch deletes existing removal tests and removal assertions).

## Before opening the PR

- **CI readiness:** Web unit and screen tests (141 files, 4,235 tests), web typecheck, web build, `pnpm lint`, Biome on all 13 changed files, and `pnpm check:private` (tree and `--range origin/main..HEAD`) are all green.
- **Commit hygiene:** State the net lines removed (`-1,122` across 13 files), name any audit findings in the `app-*.test.ts` area left in place with reasons (per issue #800), and mention the three deferred LOW fixes from PR #814's reviews (`chunk-gate.ts`, `date-range-picker.test.ts`, `thumbnail.test.ts`).
- **Likely reviewer asks:** Confirmation that the full root test suite (`pnpm test`) and CI checks pass alongside the web-only run verified here.

## Verdict

Ready to open PR with follow-ups. Zero CRITICAL, zero HIGH, zero MEDIUM, and two LOW findings (walked-past inline helper copies in touched test files, and one restating comment). Neither LOW finding blocks the PR; both can be folded in before opening or tracked as follow-ups.
