# Pre-PR review: stillstats#799 site and browser walk cleanup (adversarial)

**Branch:** `stillstats-799-site-walk-lines` vs `origin/main` (merge-base `1cf468d6b5be04cdb84217ee61366577e33fb73b`)
**Reviewed at:** HEAD `5bcc95b6912e08a6a5f74d3df0e43bc153ae791b` (`stillstats#799 pre-PR review 2, no findings in the template's form`), clean working tree, 27 files total (21 branch files + 6 prior review files), +2280 / −3887
**Reviewed against:** `nick-vogel/stillstats#799`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `.claude/rules/youtube-test-limits.md`, and global review rules (`whole-surface-of-a-change`, `tests-can-go-red`)
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                      | Method                                                                                                                                                                                                   | Result                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint and test-limits check                                                                                                                 | `pnpm lint`                                                                                                                                                                                              | Passed (0 errors; 125 pre-existing warnings)                                                                                                                                                                      |
| Site package typecheck                                                                                                                     | `pnpm --filter @creator-analytics/site typecheck`                                                                                                                                                        | Passed                                                                                                                                                                                                            |
| Public repository hygiene on branch range                                                                                                  | `pnpm check:private --range 1cf468d6b5be04cdb84217ee61366577e33fb73b..HEAD`                                                                                                                              | Passed                                                                                                                                                                                                            |
| Site unit and screenshot suites                                                                                                            | `pnpm exec vitest run apps/site/src/ apps/site/test/screenshot/`                                                                                                                                         | Passed (11 files, 92 tests)                                                                                                                                                                                       |
| Attack 1: Phone sideways-scroll checks under `mobile: true`                                                                                | Headless Chrome with `mobile: true` at `375x812` and `320x568`, injecting a `600px`-wide element, plus scan of `browser-walk.ts` (`repro/mobile-overflow-checks.ts`)                                     | **Broke:** 6 remaining `scrollWidth > innerWidth + 1` checks and 1 adjacent `own.right <= innerWidth` check cannot fail                                                                                           |
| Attack 2: Phone steps still running on retired pre-flag layouts                                                                            | Headless Chrome at `375x812` comparing `flags: {}` vs `productionFlags`, plus audit of `375px` steps in `browser-walk.ts` (`repro/phone-production-layout.ts`)                                           | **Broke:** 11+ `375px` checks still run with `release_phone_controls` off against retired table, toolbar, sticky-bar, and non-chart-first layouts                                                                 |
| Attack 3: `devtools.ts` `connect()` immediate socket close after handshake                                                                 | Node WebSocket server closing immediately after `101 Switching Protocols`                                                                                                                                | Held (`browser.closed` resolved, `isOpen()` false, `send()` rejected with closed error)                                                                                                                           |
| Attack 4: `devtools.ts` `answerInBackground()` against cancelled Chrome `Response`-stage requests                                          | Headless Chrome with `Fetch.enable` (`requestStage: 'Response'`), cancelling via `Fetch.disable` and navigation away before `Fetch.getResponseBody` / `Fetch.continueResponse`, plus non-matching errors | Held (Chrome returned `Fetch domain is not enabled` and `Invalid InterceptionId.`; unrelated errors still reported)                                                                                               |
| Attack 5: `take-screenshot.test.ts` `webpSizeOf` (`VP8X`-only) vs live Chrome capture                                                      | Headless Chrome `Page.captureScreenshot({ format: 'webp', quality: 90 })` on `/app`                                                                                                                      | Held (Chrome emitted `RIFF...WEBPVP8X`, 245,266 bytes)                                                                                                                                                            |
| Attack 6: `stub-api.ts` `reachSum()` refactor equivalence                                                                                  | Differential HTTP test comparing `$BASE` (`1cf468d6`) and HEAD across 13 `/summary`, `/videos`, and `/videos/:id` endpoints                                                                              | Held (0 byte differences across all 13 responses)                                                                                                                                                                 |
| Attack 7: `release-pages.ts` `escaped()` and `vite.config.ts` `extensionStoreUrls`                                                         | Node script checking XML entity output and `new URL(url).href` identity                                                                                                                                  | Held (`&#39;` is valid XML 1.0; store URLs match `new URL(url).href` verbatim)                                                                                                                                    |
| Attack 8: `apps/site/src/styles.css` reordered tool-page selectors                                                                         | Headless Chrome computed-style read on `/tools/thumbnail-preview`                                                                                                                                        | Held (all computed styles match expected cascade values)                                                                                                                                                          |
| Attack 9: `vite.config.ts` `structuredData()` removed description guard                                                                    | Code read of plugin order in `apps/site/vite.config.ts`                                                                                                                                                  | Cleared (`pagePreviews()` runs immediately before `structuredData()` and throws on empty/whitespace descriptions)                                                                                                 |
| Attack 10: Dark-mode leakage, `upgrade-link.ts`, `fake-youtube-iframe-api.js`, `sample-channel.ts`, `vite-env.d.ts`, removed test coverage | Full grep and code read of dark-mode cleanup, caller contracts, math bounds, and remaining test files                                                                                                    | Cleared (all dark-mode loops reset light mode; `startUpgradeLinks` return value and `dataset.cued` have zero callers; `Math.exp([-0.55, 0.55])` stays inside `[0.45, 2.3]`; remaining suites cover removed tests) |

**Overall:** The unit refactors (`devtools.ts`, `stub-api.ts`, `release-pages.ts`, `vite.config.ts`, `styles.css`) held under execution, and the site suites, lint, typecheck, and private-term check are green. However, two of the six walk bug fixes promised by `stillstats#799` landed only partially: six more phone sideways-scroll checks in `browser-walk.ts` still compare against `innerWidth` under `mobile: true` and cannot fail, and over a dozen `375px` phone steps still run with `release_phone_controls` off against layouts production no longer renders. Fix both before merging.

## Confirmed Issues

### 1. Six remaining phone sideways-scroll checks under `mobile: true` compare against `innerWidth`, so they cannot fail — MEDIUM

- **Location:** `apps/site/test/screenshot/browser-walk.ts:11478`, `11646`, `13997`, `14279`, `14695`, `15406-15407`
- **Attribution:** Pre-existing, exposed (incomplete fix of `stillstats#799` acceptance criterion "a sideways scroll check that cannot fail", and violates `whole-surface-of-a-change`). `git show 1cf468d6:apps/site/test/screenshot/browser-walk.ts | grep -n 'scrollWidth > innerWidth'` shows seven identical `scrollWidth > innerWidth + 1` checks on `$BASE` (lines 11984, 12592, 12760, 15478, 15896, 16323, 17153). Commit `1d30e5f5` (`stillstats#799 remove the unneeded lines in the site and its browser walk, and fix six walk faults`) fixed only the first one (old line 11984 -> HEAD lines `10895`/`10947`/`10999`/`11018`) and left the other six untouched inside blocks the branch edited.
- **Real-world trigger:** Any CSS or content regression introduces horizontal overflow on a phone screen (`320px`, `360px`, or `375px`) in the phone video list (collapsed or expanded), chart-first channel summary, "What's new" phone notice, 320px Chart options heading row, or phone video list Sort by toolbar. Because `pnpm test:browser` is the sole rendered-layout check (`.claude/rules/testing.md`), the walk passes green and lets the broken phone layout ship to creators.

**Evidence** — `apps/site/test/screenshot/browser-walk.ts:11478`, `11646`, `13997`, `14279`, `14695`, `15406-15407` (each evaluated after `Emulation.setDeviceMetricsOverride({ ..., mobile: true })`):

```ts
// 11478 (readPhoneList, called at 11505, 11617, 11737), 11646 (expanded row),
// 13997 (readChartFirst, called at 14028), 14279 ("What's new" notice), 14695 (320px heading):
overflow: document.documentElement.scrollWidth > innerWidth + 1,

// 15406-15407 (phone video list Sort by toolbar):
overflow: document.documentElement.scrollWidth > innerWidth + 1,
inside: Boolean(own && own.left >= 0 && own.right <= innerWidth),
```

**Failure mode** — Under `Emulation.setDeviceMetricsOverride({ width: 375, height: 812, deviceScaleFactor: 2, mobile: true })` (and `320x568`), appending a `600px`-wide element to `main` causes Chrome to widen `window.innerWidth` from `375` (or `320`) to `621`, matching `document.documentElement.scrollWidth` (`621`). Every one of the six `document.documentElement.scrollWidth > innerWidth + 1` checks returns `false`, and `own.right <= innerWidth` returns `true` for an element extending to `620px`. Comparing against the requested viewport width (`scrollWidth > metrics.width + 1` and `own.right <= metrics.width`) returns `true` and `false` respectively. Executed via `node docs/reviews/stillstats-799/repro/mobile-overflow-checks.ts`.

**Recommended fix** — Return `scrollWidth: document.documentElement.scrollWidth` from each mobile-emulated read and compare against the requested `metrics.width + 1` (or `phone320.width + 1`), matching the branch's own fix in `readBar` (`10895`, `10947`, `10999`, `11018`), and compare `own.right` against `${metrics.width}` at `15407`:

```diff
--- a/apps/site/test/screenshot/browser-walk.ts
+++ b/apps/site/test/screenshot/browser-walk.ts
@@ -11424,7 +11424,7 @@
           type ListRead = {
-            overflow: boolean
+            scrollWidth: number
             hasTable: boolean
@@ -11475,7 +11475,7 @@
               return {
-                overflow: document.documentElement.scrollWidth > innerWidth + 1,
+                scrollWidth: document.documentElement.scrollWidth,
                 hasTable: list.querySelector('table') !== null,
@@ -11509,7 +11509,7 @@
-                if (initial.overflow)
+                if (initial.scrollWidth > metrics.width + 1)
                   problems.push(`${where} horizontal overflow on initial render`)
@@ -11618,7 +11618,7 @@
                 if (
                   !byEngaged ||
-                  byEngaged.overflow ||
+                  byEngaged.scrollWidth > metrics.width + 1 ||
                   byEngaged.sortValue !== '-engagedViews' ||
@@ -11643,13 +11643,13 @@
                   return {
-                    overflow: document.documentElement.scrollWidth > innerWidth + 1,
+                    scrollWidth: document.documentElement.scrollWidth,
                     figureCount: details?.querySelectorAll('.video-list-phone-figure').length ?? 0,
                     insideRow: Boolean(dRect && rRect && dRect.right <= rRect.right + 1),
                   }
-                })()`)) as { overflow: boolean; figureCount: number; insideRow: boolean }
+                })()`)) as { scrollWidth: number; figureCount: number; insideRow: boolean }
                 if (
-                  expandedCheck.overflow ||
+                  expandedCheck.scrollWidth > metrics.width + 1 ||
                   expandedCheck.figureCount === 0 ||
                   !expandedCheck.insideRow
                 ) {
@@ -11738,13 +11738,13 @@
               if (
                 !localized ||
-                localized.overflow ||
+                localized.scrollWidth > metrics.width + 1 ||
                 !firstLocalized?.row ||
                 firstLocalized.figureTextRight === null ||
                 firstLocalized.figureTextRight > firstLocalized.row.right + 1
               ) {
                 problems.push(
-                  `pt-BR at ${label}: localized sort figure overflowed (${JSON.stringify({ overflow: localized?.overflow, figureText: firstLocalized?.figureText, figureTextRight: firstLocalized?.figureTextRight, rowRight: firstLocalized?.row?.right })})`,
+                  `pt-BR at ${label}: localized sort figure overflowed (${JSON.stringify({ scrollWidth: localized?.scrollWidth, width: metrics.width, figureText: firstLocalized?.figureText, figureTextRight: firstLocalized?.figureTextRight, rowRight: firstLocalized?.row?.right })})`,
                 )
               }
@@ -13971,7 +13971,7 @@
         heading: Box | null
-        overflow: boolean
+        scrollWidth: number
       }
@@ -13994,7 +13994,7 @@
             heading: boxOf(grid.querySelector('.summary-add-chart')),
-            overflow: document.documentElement.scrollWidth > innerWidth + 1,
+            scrollWidth: document.documentElement.scrollWidth,
           }
@@ -14055,7 +14055,7 @@
-                      if (read.overflow)
+                      if (read.scrollWidth > metrics.width + 1)
                         problems.push(`${where} the page runs past the window's width`)
@@ -14276,16 +14276,16 @@
                       plotTop: grid.querySelector('[data-card-type="charts"] .metric-chart .chart').getBoundingClientRect().top,
-                      overflow: document.documentElement.scrollWidth > innerWidth + 1,
+                      scrollWidth: document.documentElement.scrollWidth,
                       missed: [...${notice}.querySelectorAll('a, button')].filter((target) => {
@@ -14283,10 +14283,10 @@
                     }
-                  })()`)) as { plotTop: number; overflow: boolean; missed: string[] }
+                  })()`)) as { plotTop: number; scrollWidth: number; missed: string[] }
                   if (label !== '320x568' && read.plotTop >= metrics.height) {
                     problems.push(
                       `At ${label} the plot starts at ${Math.round(read.plotTop)} of ${metrics.height}px under the notice`,
                     )
                   }
-                  if (read.overflow) problems.push(`At ${label} the page scrolls sideways`)
+                  if (read.scrollWidth > metrics.width + 1) problems.push(`At ${label} the page scrolls sideways`)
@@ -14692,16 +14692,16 @@
                     rowHeight: row.getBoundingClientRect().height,
-                    overflow: document.documentElement.scrollWidth > innerWidth + 1,
+                    scrollWidth: document.documentElement.scrollWidth,
                   }
                 })()`)) as {
                   name: string | null
                   words: Box[]
                   button: Box
                   labelInside: boolean
                   icon: { width: number; height: number }
                   rowHeight: number
-                  overflow: boolean
+                  scrollWidth: number
                 } | null
@@ -14731,7 +14731,7 @@
                 if (
                   meets ||
                   squashed ||
                   !read.labelInside ||
-                  read.overflow ||
+                  read.scrollWidth > phone320.width + 1 ||
                   Math.abs(read.rowHeight - 44) > 0.5
                 ) {
@@ -15403,8 +15403,8 @@
               return {
                 names: buttons.map((b) => b.getAttribute('aria-label')),
-                overflow: document.documentElement.scrollWidth > innerWidth + 1,
-                inside: Boolean(own && own.left >= 0 && own.right <= innerWidth),
+                overflow: document.documentElement.scrollWidth > ${metrics.width} + 1,
+                inside: Boolean(own && own.left >= 0 && own.right <= ${metrics.width}),
               }
```

**Remediation brief**

- **Design intent:** Under Chrome DevTools mobile emulation (`mobile: true`), Chrome expands the layout viewport (`window.innerWidth`) whenever content overflows the emulated device width, making `document.documentElement.scrollWidth > innerWidth + 1` and `rect.right <= innerWidth` tautologically pass. Every mobile-emulated horizontal overflow and right-edge check must compare against the emulated viewport width passed to `Emulation.setDeviceMetricsOverride`, as `readBar` (`10895`/`10947`) already does. If tightening any of these checks exposes a real overflow on `320px`–`375px`, surface and fix the underlying CSS/layout bug rather than relaxing the check.
- **Full surface:** `apps/site/test/screenshot/browser-walk.ts:11427`, `11478`, `11512`, `11621`, `11646-11653`, `11741`, `11747`, `13974`, `13997`, `14058`, `14279`, `14286`, `14292`, `14695`, `14704`, `14734`, `15406-15407`. All callers of `readPhoneList` (`11505`, `11617`, `11737`) and `readChartFirst` (`14028`, `14086`, `14101`) were checked.
- **Must preserve:** All existing assertions in the `#573`, `#571`, `#625`, `#572`, and `#593` walk steps, `pnpm --filter @creator-analytics/site typecheck`, `pnpm lint`, and `pnpm test:browser`.
- **Do not touch:** `readBar` at `10895`/`10947`/`10999`/`11018` (already fixed to compare against `metrics.width + 1` and `narrow.width + 1`), and desktop (`mobile: false`) checks that compare against `innerWidth` or `clientWidth`.
- **Proof:** `node docs/reviews/stillstats-799/repro/mobile-overflow-checks.ts` (fails now with exit 1 listing the 7 remaining lines; must exit 0 after the fix, followed by a green `pnpm test:browser`).

---

### 2. Remaining `375px` phone steps in `browser-walk.ts` still run with `release_phone_controls` off against layouts production no longer shows — MEDIUM

- **Location:** `apps/site/test/screenshot/browser-walk.ts:6085`, `7151`, `8006`, `8015`, `12740`, `13258`, `13312`, `13337`, `13450`, `13518`, `13605`, `14914`, `14955`, `15124`, `15200`, `15342`, `15579`, `15621`, `15669`, `16065`
- **Attribution:** Pre-existing, exposed (incomplete fix of `stillstats#799` acceptance criterion "phone steps on a layout production no longer shows", and violates `whole-surface-of-a-change`). `apps/api/flags/production.json` enables `release_phone_controls: true` and `release_phone_retention: true`. Commits `1d30e5f5` and `c11a06e1` (`stillstats#799 pre-PR review 1 finding 1: several phone checks drew the desktop list and controls`) converted 14 steps and the final mode loop to `productionFlags`, leaving the 19 `375px` phone steps above running with `flags: {}` (`withFlags({}, ...)`, bare `withNoChartChoice`, or default stub flags).
- **Real-world trigger:** On every `pnpm test:browser` run, these `375px` checks exercise the retired desktop-on-phone table, inline chart toolbar, inline "Show numbers as" fieldset, sticky controls bar, and desktop card order while leaving production's actual phone chart-first layout untested for those invariants (summary gaps, reordered layout charts, net subscribers placeholder, grouped numbers table placeholder, earlier-line paint order, "Get more views" placement, and change-line single-line fit).

**Evidence** — `apps/site/test/screenshot/browser-walk.ts:13337-13465`, `14914-14958`, `15124-15202`, `15621-15628`, `16065`:

```ts
// 13337 & 13450 (in `for (const [width, metrics] of widths)` including 375px, no productionFlags):
await walk(`state: the charts hold the places of the grouping in force as the numbers land at ${width}`, () =>
  withNoChartChoice(async () => { /* asserts .metric-charts-toolbar height at 375px */ }))
await walk(`state: "Show numbers as" holds its place only beside a chart it changes at ${width}`, () =>
  withNoChartChoice(async () => { /* asserts fieldset[aria-label="Show numbers as"] at 375px */ }))

// 14914, 14955, 15124, 15200, 15621, 16065 (all iterate 375px with explicit `withFlags({})`):
await walk(`state: the Impressions heading's toggletip on the stored history opens and closes at ${width}`, () =>
  withFlags({}, async () => { /* queries .video-list table at 375px */ }))
await walk(`state: the bar's processed toggletip opens over the page at ${width}`, () =>
  withFlags({}, async () => { /* asserts barBox().stuck at 375px */ }))
await walk(`state: the summary's gaps at ${width}`, () => withFlags({}, check))
```

**Failure mode** — Running real headless Chrome at `375x812` against `/app/?window=last365&group=day&chart=aggregate&card=watchTime,rpm` with `apps/api/flags/production.json` proves that production's phone layout renders `videoListTable: false` (`phoneVideoRows: 10`), `chartsToolbar: false`, `showNumbersAsFieldset: false` (`chartOptionsButton: true`), `controlsBarPosition: "relative"` (`controlsBarStuck: false`), and chart-first summary order `["watchTime","revenue","charts","+"]` — the exact opposite of what `flags: {}` renders (`videoListTable: true`, `chartsToolbar: true`, `showNumbersAsFieldset: true`, `controlsBarStuck: true`, `["engagedViews","watchTime","revenue","views"]`). Executed via `node docs/reviews/stillstats-799/repro/phone-production-layout.ts`.

**Recommended fix** — Move every remaining `375px` phone check onto `withFlags(productionFlags, ...)` where the behaviour still exists on production phones, and scope checks whose DOM element was explicitly replaced on phones (`stillstats#570`, `#572`, `#573`, `#593`) to desktop widths only:

1. Wrap `8006`/`8015` (`"Get more views"`), `12740` (change-line single-line fit), `13258` (reordered layout charts), `13312` (net subscribers placeholder), `13518` (grouped numbers table placeholder), `13605` (earlier line paint order), and `16065` (summary gaps) in `withFlags(productionFlags, ...)`, passing the chart-first phone card order at `8006` when `mode.phone` is true (as `revenueOnlyPhoneCards` does at `16725`).
2. Keep `14914` (other sources heading toggletip), `15342` (section heading toggletips), `15579` (bar popup and account menu), and `15621` (processed toggletip) running at `375px` under `withFlags(productionFlags, ...)`, skipping only the retired desktop-only subchecks at `375px` (`.video-list table` in `14914`, sticky-bar scroll-under in `15342`, `barBox().stuck` in `15579`/`15621`).
3. Scope the retired desktop-on-phone checks to desktop widths only: drop `['375px', narrow]` from `6085` (stuck bar RPM overlap, keeping `1280px by 640px`), drop the `375px` `.video-list table` fixed-column check at `7151`, run the `.metric-charts-toolbar` height check (`13337`) and inline `Show numbers as` fieldset check (`13450`) at `1440px` only (wrapping `13337`'s chart-landing check at `375px` in `productionFlags`), and run `14955` (`.video-list table` Impressions heading toggletip), `15124`/`15200` (popups under/below stuck controls bar), and `15669` (desktop controls-bar processed line) at desktop widths only (their production phone equivalents are already covered by `#570` at `10865`, `#572` at `14441`, and `#593` at `15380`).

**Remediation brief**

- **Design intent:** `apps/api/flags/production.json` ships `release_phone_controls: true` and `release_phone_retention: true`. Every phone step in `browser-walk.ts` should test the phone layout production actually serves, and desktop-only UI (sticky controls bar, video list `<table>`, inline chart toolbar, inline "Show numbers as" fieldset) should only be asserted at desktop widths (`>= 40rem`). If switching any `375px` check (`8006`, `12740`, `13258`, `13312`, `13518`, `13605`, `16065`) to `productionFlags` surfaces a real layout shift or gap bug in production's chart-first phone layout, diagnose and fix that layout or update the expected phone card order honestly rather than reverting to `withFlags({})`.
- **Full surface:** `apps/site/test/screenshot/browser-walk.ts:6085-6089`, `7151-7160`, `7999-8049`, `12740-12832`, `13257-13652`, `14908-14975`, `15123-15215`, `15340-15372`, `15575-15760`, `16019-16067`.
- **Must preserve:** Every desktop-width (`1440px`, `1280px`, `768px`) assertion in the listed steps, the existing production-flag phone steps (`#570`, `#571`, `#572`, `#573`, `#593`, `#625`, `#634`, `#636`, `#677`, `#680`, `#688`, `#695`, and the `c11a06e1` conversions), `pnpm --filter @creator-analytics/site typecheck`, `pnpm lint`, and `pnpm test:browser`.
- **Do not touch:** The `withFlags(productionFlags, ...)` steps already converted by `c11a06e1` (`5624`, `10725`, `11977`, `12034`, `12580`, `12642`, `13046`, `13183`, `13394`, `13680`, `13801`, `14794`, `15838`, `16772`, `16825`), and the desktop-only `withFlags({}, ...)` checks (`8966`, `10620`, `10800`, `12596`, `12847`, `12901`, `16356`, `16380`).
- **Proof:** `node docs/reviews/stillstats-799/repro/phone-production-layout.ts` (fails now with exit 1 listing the 11 retired phone checks; must exit 0 after the fix, followed by a green `pnpm test:browser`).

## Reviewed and Dismissed

- held: `devtools.ts` `connect()` immediately closed after `101 Switching Protocols` resolves `browser.closed`, reports `browser.isOpen() === false`, and rejects `browser.send()` with `The DevTools connection to Chrome closed`.
- held: `devtools.ts` `answerInBackground()` against real Chrome `Fetch.enable` (`requestStage: 'Response'`) cancellations via `Fetch.disable` and navigation away receives Chrome's `Fetch domain is not enabled` and `Invalid InterceptionId.` messages and ignores them, while unrelated Chrome errors (`Can only get response body on requests captured after headers received`, `No dialog is showing`) still reach the failure callback.
- held: `take-screenshot.test.ts` `webpSizeOf` (`VP8X`-only) parses a freshly captured Chrome `Page.captureScreenshot({ format: 'webp', quality: 90 })` buffer on `/app` (Chrome produces a `RIFF...WEBPVP8X` file, matching `apps/site/public/app-screenshot.webp`).
- held: `stub-api.ts` `reachSum()` refactor produces byte-identical JSON to `$BASE` (`1cf468d6`) across 13 `/summary`, `/videos`, and `/videos/:id` queries covering `last7`, `last28`, `last90`, `last365`, `lifetime`, and `custom` windows before and across `historyStartDay`.
- held: `release-pages.ts` `escaped()` encodes `&<>"'` to valid XML 1.0 / HTML character references (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`), and `vite.config.ts` `extensionStoreUrls` strings are byte-identical to `extensionStoreUrls.map((url) => new URL(url).href)`.
- held: `apps/site/src/styles.css` consolidated `.tool-page h1`, `.tool-prose h2`, `.tool-prose p`, and `main` rules resolve to the exact expected computed styles on `/tools/thumbnail-preview` in headless Chrome with no later conflicting rule.
- cleared: `apps/site/vite.config.ts:289-292`, removing the empty-description guard in `structuredData()` cannot emit a blank description because `pagePreviews()` (`vite.config.ts:121-125`) runs immediately before `structuredData()` (`vite.config.ts:378-379`) and already throws on missing or whitespace-only `<meta name="description">`.
- cleared: `apps/site/test/screenshot/browser-walk.ts:435-437`, `apps/site/src/upgrade-link.ts:26`, `apps/site/test/screenshot/fake-youtube-iframe-api.js:35`, `apps/site/test/screenshot/sample-channel.ts:198`, `apps/site/src/vite-env.d.ts`, `apps/site/src/main.test.ts:593`, and `apps/site/test/site.test.ts:735-1105` — every dark-mode step resets light mode on exit and `walk()` catches unnamed dark-mode leaks; `startUpgradeLinks`'s sole caller (`apps/site/src/main.ts:40`) ignores its return value; `dataset.cued` has zero callers; `Math.exp(between(-0.55, 0.55))` lies strictly inside `[0.45, 2.3]`; `openPanelClientId: null` remains tested in `main.test.ts`; and `site.test.ts` still verifies canonical URLs, preview tags, and structured data graphs on every page including `/tools/thumbnail-preview`.

## Verdict

**Not ready to merge.** Two MEDIUM breaks proved by execution in real Chrome block the merge (both are incomplete implementations of bug fixes promised by `stillstats#799`):

- **Merge blockers:** Finding 1 (MEDIUM) and Finding 2 (MEDIUM).
- **Follow-ups:** None (0 LOW).

## Remediation — 2026-12-27

| Finding    | Commit                                                                           | Proof                                                                                                                                                         | Comments added                                   | Verify verdict      |
| ---------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------- |
| 1 (MEDIUM) | `2b8e839b` phone sideways-scroll checks could not fail                           | red→green: `node docs/reviews/stillstats-799/repro/mobile-overflow-checks.ts`; with a 600px element put in every page, four steps that passed before now fail | 0                                                | proved by execution |
| 2 (MEDIUM) | `ad4346ca` 375px steps still drew the phone layout from before the release flags | red→green: `node docs/reviews/stillstats-799/repro/phone-production-layout.ts`, 11 checks to 0                                                                | 3 new notes, the rest corrected with their steps | proved by execution |

No verify agents ran: both are MEDIUM and each proof ran red, then green.

Finding 1 covers more lines than its brief lists. The date picker's sheet, the Filters, Columns and
Chart options sheets, the toggletips and the plot's place on the first screen also compared an edge
with `innerWidth` or `innerHeight` in phone emulation, which the brief's design intent covers.

The first full walk after finding 2 failed: "Get more views" at a phone width, light and dark, took
the charts an earlier step had saved. The step now names its chart in the address. The second full
walk passed all 325 steps, with no policy violation.

`pnpm test` passed 8,548 tests in 357 files with 2 expected failures, and `pnpm test:tooling`,
`pnpm lint` and `pnpm typecheck` passed, on Node v24.16.0, under the declared 24.22.1. All four ran
before the "Get more views" correction, which changes only the walk. Neither suite collects the walk,
and Biome on that file and the site's typecheck ran again after it.

### Open: phone steps outside this brief

Finding 2 converted the steps its brief lists. Review 1's remediation counted up to 76 steps that
read the flag-off layout under 640px, and this pass did not count again, so others may remain.

## Approach decisions

- Page width in phone emulation: compare `scrollWidth` with the width the step asked for, as
  `readBar` does. A shared helper with no metrics reads the document's `clientWidth` and
  `clientHeight`, as `insideTheWidth` does. Never `innerWidth` or `innerHeight`.
- Phone steps: `withFlags(productionFlags, ...)`, with `withNoChartChoice` inside it, as the charts
  steps already do.
- Controls a phone no longer draws: read at desktop widths alone, the video list's table from 640px.
- Chart-first order: a step that checks card order names its chart in the address, never the choice
  an earlier step saved.
