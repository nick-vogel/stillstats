# Pre-PR review: stillstats#653 average tables' cell padding (adversarial)

**Branch:** `stillstats-653-averages-cell-padding` vs `origin/main` (merge-base `93ea917018f9560edfab31591f0363a5579af303`, Merge pull request #642 from nick-vogel/stillstats-636-average-viewed-columns)
**Reviewed at:** HEAD `111f3ae98f2924fef75aaf743e1d8372c6db09f4` (stillstats#653 pre-PR review 1), 0 uncommitted files, 0 untracked files at the start, 6 files total, +507 / −7
**Reviewed against:** nick-vogel/stillstats#653 (its acceptance criteria) and nick-vogel/stillstats#632 (parent epic), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`. Prior review doc (`docs/reviews/stillstats-653/pre-pr-review-1.md`) skipped, as the adversarial pass requires.
**Date:** 2026-12-22
**Reviewer:** Gemini through Antigravity (Gemini Neon, high), adversarial pass

## What was verified and how

| Check                                                                                                                                                                            | Method                                                                                                                                                                                                            | Result                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: lint, typecheck and private terms check                                                                                                                                   | `pnpm lint && pnpm typecheck && pnpm check:private`                                                                                                                                                               | passed (0 errors; 86 pre-existing warnings in unrelated files)                                                                                           |
| Setup: first-load JS budget and numbers table unit tests                                                                                                                         | narrowed Vitest (`apps/web/test/initial-javascript.test.ts`, `apps/web/src/average-columns.test.ts`, `apps/web/src/numbers-table.test.ts`, `globalSetup` cleared)                                                 | 3 files, 129 tests passed; first-load JS budget held                                                                                                     |
| Setup: existing width probes on branch head                                                                                                                                      | `node docs/reviews/stillstats-632/repro/grouped-table-width.ts`, `node docs/reviews/stillstats-636/repro/adversarial-table-width.ts`, `node docs/reviews/stillstats-636/repro/wide-figures-width.ts`              | all 3 exited 0 (`HELD` on the two assertions)                                                                                                            |
| A1 All 15 built-in window × grouping combinations at 1280px (`sources=false`, `flag=off` vs `flag=on`, light & dark)                                                             | `repro/multi-year-grouped-width.ts` + scratch Chrome probe across `last28`, `last90`, `last365`, `last12months`, `last24months`, `lifetime` × `week`, `month`, `quarter` with both and each single average column | **Broke**: 8 of 15 multi-year combinations still overflow with both average columns (38–39px by week, 2–6px by month); all 15 fit at 0px with `flag=off` |
| A2 Sorting every column on `last28` week, `last90` month, `last365` quarter and `last28` day (`sources=true`) at 1280px                                                          | scratch Chrome probe clicking all 43 `thead button.sortable-heading` controls                                                                                                                                     | held (0px overflow, 0 tall rows across all 43 sorts)                                                                                                     |
| A3 Vertical scrollbar and body row height on `Last 7 days`, 7-day and 10-day custom ranges, and `Last 28 days` with both and single averages, `sources=false/true`, light & dark | scratch Chrome probe measuring `scrollHeight - clientHeight` and `tbody tr` vs `tfoot tr` height                                                                                                                  | held (0px vertical scroll on every 7-day view, 0 tall rows across all views)                                                                             |
| A4 Tables without an average column (`flag=off`, neither average chart, video detail, cached answer missing average fields) and 375px narrow viewport                            | scratch Chrome probe measuring computed `paddingLeft`/`paddingRight`, `tbody th` `white-space`, box overflow and page scroll                                                                                      | held (`12px 12px` and `normal` preserved on every unchanged Day table; 375px scrolls inside box with `page=0`)                                           |
| A5 Non-USD currencies (`EUR`, `GBP`, `CAD`, `CHF`, `SEK`, `JPY`, `INR`) wrapping check on `Last 7 days` (`sources=true`) and `last365` quarter (`sources=false`) at 1280px       | scratch Chrome probe rewriting `revenue.currency` via CDP Fetch                                                                                                                                                   | held (0 tall rows and 0px vertical scroll on `Last 7 days` for every currency; `CAD`/`CHF`/`SEK` fall back to box sideways scroll with `page=0`)         |
| A6 Intermediate desktop widths (`1024px`, `1152px`, `1280px`, `1366px`) on `last365` quarter                                                                                     | scratch Chrome probe at each width                                                                                                                                                                                | held (`page=0` at every width; fits at 1280px and 1366px, scrolls inside box below 1280px)                                                               |
| A7 Placeholder height vs landed table height on `Last 7 days`, `last28` day/week, `last90` month and `last365` quarter at 1280px (`flag=off` vs `flag=on`)                       | scratch Chrome probe holding `/api/channels/*/summary*` via CDP Fetch, measuring `.placeholder-table` then landed `.numbers-table`                                                                                | held (`last28` day matches placeholder with 0px diff; shorter tables' header wrapping matches pre-existing documented behaviour)                         |
| A8 Consecutive `Page.navigate` polling loop in `docs/reviews/stillstats-632/repro/grouped-table-width.ts`                                                                        | scratch Chrome probe mirroring the repro's 50ms poll immediately after `Page.navigate`                                                                                                                            | held (new URL, grouping and 10 columns read cleanly on the local stub)                                                                                   |
| A9 Early Chrome exit before `finally` in all three width probes touched by this branch                                                                                           | `repro/probe-exit-deadlock.ts` running all three scripts with `CHROME_PATH=/usr/bin/false` and a 12s timeout                                                                                                      | **Broke**: all 3 probes hung indefinitely in `finally` waiting on `chrome.once('exit')`                                                                  |

**Overall:** Single-year grouped tables (`last28` week, `last90` month), all four quarter windows, Day with revenue sources on/off, `Last 7 days` vertical scroll, unchanged tables' padding, 375px scrolling and the first-load JS budget all held. Two breaks were proved by execution: one MEDIUM merge blocker where multi-year built-in windows (`last365`, `last12months`, `last24months`, `lifetime`) still run 38–39px past the box by week and 2–6px past it by month at 1280px on the walk's sample figures (while fitting at 0px with the flag off), and one LOW follow-up where all three width repro scripts hang forever in `finally` if Chrome exits before cleanup.

## Confirmed Issues

### 1. Multi-year built-in windows still run past the numbers table's box at 1280px by week (38–39px) and by month (2–6px) with both average columns — MEDIUM

- **Location:** `apps/web/src/app.css:3479-3482` and `apps/site/test/screenshot/browser-walk.ts:11408-11420` (and `docs/reviews/stillstats-632/repro/grouped-table-width.ts:92-96`)
- **Attribution:** pre-existing, exposed (incomplete fix). Verified at `$BASE` (`93ea917018f9560edfab31591f0363a5579af303`, where `.numbers-table-averages` used `padding-inline: 0.5rem`): with `release_average_viewed` on and both average columns, `last365`/`lifetime` by week overflowed by `78px` and `last365`/`lifetime` by month overflowed by `42–45px`. Commit `558775c1` (`stillstats#653 Tighten the average tables' cells so week, month and quarter fit at 1280px`) reduced cell `padding-inline` to `0.375rem` and added browser-walk coverage only for `last28` (week), `last90` (month) and `last365` (quarter), leaving the four multi-year built-in windows still overflowing by week and by month at the walk's sample figures. With `release_average_viewed` off, all 15 built-in window × grouping combinations fit with `0px` overflow (`room`: `6.4px` to `60.3px`).
- **Real-world trigger:** Any Pro creator with stored history, the Everything layout, the default `revenueSources: false` preference, `release_average_viewed` on, and both average charts shown at 1280px beside the open sidebar, viewing `Last 365 days`, `Last 12 months`, `Last 24 months`, or `Lifetime` grouped by Week or Month (and also `Last 28 days` or `Last 90 days` by Week whenever the window crosses New Year's so `acrossYears` adds `, YYYY` to each week label). Rated MEDIUM on the same acceptance criterion and precedent as `stillstats#653` itself ("At 1280px, at the walk's sample figures, the table fits its box by week, month and quarter with both average columns and with either one, with the revenue sources off").

**Evidence**

`apps/web/src/app.css:3479-3482`:

```css
.numbers-table-averages table th,
.numbers-table-averages table td {
  padding-inline: 0.375rem;
}
```

Executed output from `node docs/reviews/stillstats-653/repro/multi-year-grouped-width.ts`:

```text
1280px flag=off window=last365      grouping=week  sources=false: {"box":974,"overflow":0,"page":0,"columns":8,"first":"Week of Oct 12, 2026, 2 of 7 days","room":7.3}
1280px flag=off window=lifetime     grouping=month sources=false: {"box":974,"overflow":0,"page":0,"columns":8,"first":"Oct 2026, 13 of 31 days","room":40.7}
1280px flag=on  window=last365      grouping=week  sources=false: {"box":974,"overflow":38,"page":0,"columns":10,"first":"Week of Oct 12, 2026, 2 of 7 days","room":-38.4}
1280px flag=on  window=last12months grouping=week  sources=false: {"box":974,"overflow":38,"page":0,"columns":10,"first":"Week of Oct 12, 2026, 2 of 7 days","room":-38.4}
1280px flag=on  window=last24months grouping=week  sources=false: {"box":974,"overflow":38,"page":0,"columns":10,"first":"Week of Oct 12, 2026, 2 of 7 days","room":-38.4}
1280px flag=on  window=lifetime     grouping=week  sources=false: {"box":974,"overflow":38,"page":0,"columns":10,"first":"Week of Oct 12, 2026, 2 of 7 days","room":-38.4}
1280px flag=on  window=last365      grouping=month sources=false: {"box":974,"overflow":2,"page":0,"columns":10,"first":"Oct 2026, 13 of 31 days","room":-2.1}
1280px flag=on  window=last12months grouping=month sources=false: {"box":974,"overflow":2,"page":0,"columns":10,"first":"Oct 2026, 13 of 31 days","room":-2.1}
1280px flag=on  window=last24months grouping=month sources=false: {"box":974,"overflow":3,"page":0,"columns":10,"first":"Oct 2026, 13 of 31 days","room":-3}
1280px flag=on  window=lifetime     grouping=month sources=false: {"box":974,"overflow":6,"page":0,"columns":10,"first":"Oct 2026, 13 of 31 days","room":-6}
```

**Failure mode:** Under `last365`, `last12months`, `last24months` and `lifetime`, `periodsOf` sets `acrossYears = true` (`apps/web/src/chart-grouping.ts:144,185`), appending `, 2026` / `, 2025` to each week's name (`"Week of Oct 12, 2026  2 of 7 days"`, widening the first column to `221.2px`, ~58px wider than `last28`'s `"Week of Oct 12"`). Together with `HeldDays` (`"5 of 7 days"` / `"5 of 30 days"`) in `Impressions` (`138.1px`–`154.6px`) and `CTR` (`121.3px`–`129.4px`) and the wider multi-year totals in `tfoot` (`338,413`–`462,169` engaged views, `$1,479.81`–`$2,132.56` revenue), the 10-column table's min-content reaches `1012px` by week (`38–39px` past the `974px` box, in both light and dark mode) and `976–980px` by month (`2–6px` past the box), hiding the rightmost `CTR` column behind a horizontal scrollbar.

**Recommended fix:** Tighten the muted secondary `.numbers-table-held` annotation (`"2 of 7 days"`, `"5 of 30 days"`) inside `.numbers-table-averages` to `0.75rem` (the same secondary label size already used by `.history-start-label` at `apps/web/src/app.css:2852`) with `0.25rem` leading margin, and extend the browser walk's grouped check to include multi-year week (`window=last365&group=week`) and month (`window=lifetime&group=month`) views.

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -3488,6 +3488,11 @@
 .numbers-table-averages tbody th {
   white-space: nowrap;
 }
+
+.numbers-table-averages .numbers-table-held {
+  margin-inline-start: 0.25rem;
+  font-size: 0.75rem;
+}
```

In `apps/site/test/screenshot/browser-walk.ts:11408-11412`, add `['week across years', 'window=last365&group=week']` and `['month over lifetime', 'window=lifetime&group=month']` to the grouped loop (with both average columns at minimum, or across `averaged`), and update the step's header and inline comments to match.

**Remediation brief**

- **Design intent:** Every grouped numbers table at 1280px keeps its rows on one line (`.numbers-table-periods tbody th, .numbers-table-periods tbody td { white-space: nowrap }`, `stillstats#336`) so row height matches the placeholder, and `.numbers-table-averages` narrows spacing only when an average column is present (`stillstats#636`, `stillstats#653`) so tables without an average column keep their `0.75rem` padding and `0.875rem` held-days text. Because `.numbers-table-held` appears in three of the widest columns on a grouped table (`Date`, `Impressions`, `CTR`), sizing it to `0.75rem` with `0.25rem` margin inside `.numbers-table-averages` reclaims ~40px across those three columns without changing data cell font size, row height, or Day table padding. Measured in Chrome via `CSSStyleSheet.insertRule`, this single rule brings all 15 built-in window × grouping combinations (and all 150 column sorts across them) to `0px` overflow and `0` tall rows (`room`: `2.2px` on `last365`/`last12months`/`last24months`/`lifetime` week, `40.2–51.5px` on month, `47.0px` on quarter, `55.1px` on `last28` week). Limit of the fix: multi-year week retains `2.2px` of headroom at the walk's sample figures, so wider real-channel figures fall back to the box's horizontal scroll (`page=0`), as accepted in `stillstats#636`. If more headroom on multi-year week is desired without shrinking data cells further, combining `.numbers-table-averages` `padding-inline: 0.3125rem` with `.numbers-table-held { margin-inline-start: 0.375rem; font-size: 0.75rem; }` lifts multi-year week room to `16.2px` and month/quarter to `54–69px` (also measured in Chrome).
- **Full surface:** `apps/web/src/app.css:3479-3491` (add the `.numbers-table-averages .numbers-table-held` rule right after `.numbers-table-averages tbody th`); `apps/site/test/screenshot/browser-walk.ts:11408-11420` (add multi-year week and lifetime month to the 1280px grouped check), plus its header comment at `apps/site/test/screenshot/browser-walk.ts:199-210` and inline comment at `apps/site/test/screenshot/browser-walk.ts:11252-11261`.
- **Must preserve:** `0.75rem` (`12px`) cell padding and default `.numbers-table-held` styling on all tables without an average column (`flag=off`, neither average chart shown, video detail screen); `0px` vertical scroll on `Last 7 days` with `revenueSources` off and on; `0` tall body rows at 1280px (`.numbers-table-held` is an inline `<span>` smaller than the `0.875rem` cell text, so line height and row height stay unchanged); 375px horizontal scroll inside `.numbers-table` with `page=0`; placeholder-vs-landed height match on `Last 28 days`; first-load JS budget (`apps/web/test/initial-javascript.test.ts`); `pnpm test:browser`.
- **Do not touch:** `.numbers-table-periods tbody th, .numbers-table-periods tbody td { white-space: nowrap }` (`apps/web/src/app.css:3528-3530`), the base `.numbers-table-held` rule (`apps/web/src/app.css:3516-3521`), and the base `.numbers-table` `font-size`/`line-height`/`max-height` formula (`apps/web/src/app.css:3381,3458,3468`).
- **Proof:** From the repo root, after building `apps/web`:
  `RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-653/repro/multi-year-grouped-width.ts`
  At HEAD `111f3ae9`, it prints `BROKE: a multi-year grouped numbers table runs past its box at 1280px` and exits 1 (with `overflow: 38` on all four multi-year week views and `overflow: 2`–`6` on all four multi-year month views). After the fix, it must print `HELD` and exit 0, alongside `node docs/reviews/stillstats-632/repro/grouped-table-width.ts`, `node docs/reviews/stillstats-636/repro/adversarial-table-width.ts`, and `pnpm test:browser`.

### 2. Width repro scripts hang forever in `finally` if Chrome exits before cleanup — LOW

- **Location:** `docs/reviews/stillstats-632/repro/grouped-table-width.ts:146-148`, `docs/reviews/stillstats-636/repro/adversarial-table-width.ts:107-109`, and `docs/reviews/stillstats-636/repro/wide-figures-width.ts:166-168`
- **Attribution:** introduced. Verified via `git show 93ea9170:docs/reviews/stillstats-636/repro/adversarial-table-width.ts` and `git show 93ea9170:docs/reviews/stillstats-636/repro/wide-figures-width.ts`: neither file awaited `chrome.once('exit', ...)` at `$BASE`. Commit `558775c1` added `grouped-table-width.ts` with the unconditional wait, and commit `d4018d05` (`stillstats#653 Wait for Chrome to exit before the stillstats#636 width probes remove its profile`) added the same unconditional wait to both `stillstats#636` probes.
- **Real-world trigger:** A developer or review agent running any of the three repro scripts when `CHROME_PATH` points to an invalid/fast-exiting binary or when headless Chrome crashes during startup before `finally` runs: instead of closing the stub server, removing the temp profile, and exiting non-zero with the underlying error, the script hangs indefinitely. Rated LOW: developer/review repro scripts only, no end-user path.

**Evidence**

`docs/reviews/stillstats-632/repro/grouped-table-width.ts:145-150` (identical pattern in `adversarial-table-width.ts:106-110` and `wide-figures-width.ts:165-169`):

```ts
} finally {
  chrome.kill()
  await new Promise((resolve) => chrome.once('exit', resolve))
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
```

Executed output from `node docs/reviews/stillstats-653/repro/probe-exit-deadlock.ts`:

```text
HUNG past 12000ms: docs/reviews/stillstats-632/repro/grouped-table-width.ts
HUNG past 12000ms: docs/reviews/stillstats-636/repro/adversarial-table-width.ts
HUNG past 12000ms: docs/reviews/stillstats-636/repro/wide-figures-width.ts
BROKE: 3 of 3 width probes hung when Chrome exited before finally
```

**Failure mode:** When the spawned `chrome` child exits before `finally` runs (for example, Chrome crashes on launch before writing `DevToolsActivePort`, or `CHROME_PATH` exits immediately), its `'exit'` event has already fired (`chrome.exitCode !== null || chrome.signalCode !== null`), or on `ENOENT` `'error'` fires and `'exit'` never fires. In `finally`, `await new Promise((resolve) => chrome.once('exit', resolve))` never settles; because `await stub.close()` sits on the next line, the HTTP server stays open, keeps Node's event loop alive forever, and leaks the temporary profile directory in `tmpdir()`.

**Recommended fix:** Track child termination from spawn time on both `'exit'` and `'error'`, and await the exit promise in `finally` only while the child is still running. Apply the same change to all three scripts:

```diff
--- a/docs/reviews/stillstats-632/repro/grouped-table-width.ts
+++ b/docs/reviews/stillstats-632/repro/grouped-table-width.ts
@@ -39,6 +39,13 @@ const chrome = spawn(
   ],
   { stdio: 'ignore' },
 )
+let chromeDone = false
+chrome.once('exit', () => {
+  chromeDone = true
+})
+chrome.once('error', () => {
+  chromeDone = true
+})
 
 let failed = false
 try {
@@ -144,7 +151,12 @@ try {
   }
 } finally {
   chrome.kill()
-  await new Promise((resolve) => chrome.once('exit', resolve))
+  if (!chromeDone) {
+    await new Promise((resolve) => {
+      chrome.once('exit', resolve)
+      chrome.once('error', resolve)
+    })
+  }
   await stub.close()
   await rm(profile, { recursive: true, force: true })
 }
```

**Remediation brief**

- **Design intent:** Waiting for Chrome to exit before calling `rm(profile, { recursive: true, force: true })` prevents `ENOTEMPTY` races on macOS when Chrome is still writing to its profile directory (`d4018d05`). Guarding that wait with a `chromeDone` flag updated on both `'exit'` and `'error'` preserves the exit wait whenever Chrome is alive, avoids an unhandled `'error'` event on bad `CHROME_PATH`, and guarantees `stub.close()` and `rm(profile)` still execute when Chrome exits early or fails to spawn. Failure of the fix itself: if Chrome ignores `SIGTERM`, `chrome.kill()` still waits for exit as before; that is unchanged from the current code and acceptable for a local repro script.
- **Full surface:** `docs/reviews/stillstats-632/repro/grouped-table-width.ts:31-42,145-150`; `docs/reviews/stillstats-636/repro/adversarial-table-width.ts:19-30,106-111`; `docs/reviews/stillstats-636/repro/wide-figures-width.ts:57-68,165-170`.
- **Must preserve:** Waiting for Chrome's exit before `rm(profile)` in normal runs so none of the three probes throws `ENOTEMPTY`; exiting 0 (`HELD`) on normal runs of `grouped-table-width.ts`, `adversarial-table-width.ts`, and `wide-figures-width.ts`.
- **Do not touch:** The measurement loops and assertions in `adversarial-table-width.ts` and `wide-figures-width.ts`.
- **Proof:** From the repo root, `node docs/reviews/stillstats-653/repro/probe-exit-deadlock.ts`. At HEAD `111f3ae9`, it prints `BROKE: 3 of 3 width probes hung when Chrome exited before finally` and exits 1. After the fix, all three must exit non-zero cleanly within the timeout so the repro prints `HELD` and exits 0; then run each of the three scripts normally (without `CHROME_PATH` overridden) to verify all three still exit 0 without `ENOTEMPTY`.

## Reviewed and Dismissed

- held: A2, clicking all 43 sortable column headings across `last28` week, `last90` month, `last365` quarter and `last28` day (`sources=true`) at 1280px kept `overflow=0` and `tallRows=0` on every sort (scratch Chrome probe).
- held: A3, `Last 7 days`, 7-day custom (`Sep 22–28`) and `Last 28 days` with both and each single average column, `sources=false/true`, in light and dark mode showed `tallRows=0` everywhere and `tall=0` on every 7-day view; a 10-day custom range scrolled 18px vertically due to 2-line column headings, matching the documented rule in `apps/web/src/app.css:3451` (scratch Chrome probe).
- held: A4, tables without an average column (`flag=off` day & week, `flag=on` neither average chart, video detail screen, cached summary response missing average fields) kept `12px 12px` cell padding and `white-space: normal` on Day `tbody th`; at 375px every Day and grouped view with both average columns scrolled sideways inside `.numbers-table` with `page=0` and `tallRows=0` (scratch Chrome probe).
- held: A5, non-USD currencies (`EUR`, `GBP`, `CAD`, `CHF`, `SEK`, `JPY`, `INR`) produced `tallRows=0` and `tall=0` on `Last 7 days` (`sources=true`) because `Intl.NumberFormat` uses non-breaking spaces; `CAD`/`CHF`/`SEK` scrolled sideways inside `.numbers-table` with `page=0`, which is the accepted fallback for strings wider than the walk's USD sample (scratch Chrome probe).
- held: A6, intermediate widths (`1024px`, `1152px`, `1280px`, `1366px`) on `last365` quarter kept `page=0`, fitting at 1280px and 1366px and scrolling inside `.numbers-table` below 1280px (scratch Chrome probe).
- held: A7, placeholder-vs-landed table height on `Last 28 days` matched with `0px` diff (`sources=false` and `sources=true`); shorter tables (`Last 7 days`, week, month, quarter) grew by wrapped header lines, matching pre-existing `flag=off` behaviour documented at `apps/web/src/app.css:3451` (scratch Chrome probe).
- held: A8, consecutive `Page.navigate` calls followed by a 50ms poll in `grouped-table-width.ts` resolved to the new query's grouping and 10 columns on the local stub API (scratch Chrome probe).
- cleared: `tableChecked` null dereference on `box.querySelector('tfoot tr')` (`apps/site/test/screenshot/browser-walk.ts:11311`), `apps/web/src/NumbersTable.tsx:177-184` unconditionally renders `<tfoot><tr>` whenever `.numbers-table` renders.
- cleared: `landed()` in `apps/site/test/screenshot/browser-walk.ts:11386-11398` reading stale DOM across consecutive navigations, `goTo({ path, page: false })` at `apps/site/test/screenshot/browser-walk.ts:860-864` awaits `ready()` after `Page.navigate` before `waitFor` runs, and `tableChecked` verifies the exact list of average column headings.
- cleared: first-load JS budget regression, `apps/web/src/app.css` adds CSS rules only and `apps/web/test/initial-javascript.test.ts` passed in setup.
- not run: full `pnpm test:browser` walk, which takes several minutes and has no step filter; the targeted Chrome probes exercised the branch's exact stub API, built web app, flags, viewports and layouts directly.

## Verdict

Two proven breaks: **1 MEDIUM** (merge blocker — multi-year built-in windows still overflow the numbers table at 1280px by week and by month with both average columns at the walk's sample figures) and **1 LOW** (follow-up — the three width repro scripts hang in `finally` if Chrome exits early). Finding 1 must be fixed before merging.

## Remediation, 2026-12-22

| Finding    | Commit                                                                                                                     | Proof                                                                                                                                                                                                                                                                                                                                                                 | Comments added                                                  | Verify verdict                            |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------- |
| 1 (MEDIUM) | `2891de6c` stillstats#653 pre-PR review 2 finding 1: multi-year windows by week and month still ran past the box at 1280px | red to green: `pnpm test:browser` (red at the parent with 38.0px by week and 5.0px by month over Lifetime, light and dark) and `node docs/reviews/stillstats-653/repro/multi-year-grouped-width.ts` (BROKE to HELD); the grouped repro and the stillstats#636 width probe print HELD; full suite green with the registry's defaults and with production's flag values | 0 (5 changed lines of the walk's own description of its checks) | proved by execution                       |
| 2 (LOW)    | not worked                                                                                                                 |                                                                                                                                                                                                                                                                                                                                                                       |                                                                 | deferred: LOW, in the branch's end report |

Measured after the fix with the multi-year repro, at 1280px with both average columns and the revenue sources hidden, on the walk's sample figures: 2.2px of room on every multi-year window by week, 40.2px to 43.1px by month. Wider figures than the sample's scroll sideways inside the box, the accepted fallback.

The walk checks Lifetime by week and by month, the widest of the multi-year windows in the repro's output (39.3px and 5.0px past the box before the fix), rather than all four multi-year windows, to keep the walk's run time down.

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- The multi-year overflow is closed by the muted "N of M days" label inside `.numbers-table-averages` (0.75rem text, 0.25rem before it), as the brief recommended, rather than narrower cell padding, which stays at 0.375rem as the stillstats#632 orchestrator set. The label size mirrors `.history-start-label`'s 0.75rem secondary label.
