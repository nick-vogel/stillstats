# Pre-PR review: stillstats#653 Tighten the average tables' cells so week, month and quarter fit at 1280px

**Branch:** `stillstats-653-averages-cell-padding` vs `origin/main` (merge-base `93ea917018f9560edfab31591f0363a5579af303`, Merge pull request #642 from nick-vogel/stillstats-636-average-viewed-columns)
**Reviewed at:** HEAD `d4018d05ba0ba3aed40d4bb0f4dd5744fc3317d7` (stillstats#653 Wait for Chrome to exit before the stillstats#636 width probes remove its profile) + 0 files with uncommitted changes, 0 untracked files at start, 5 files total, +273 / −7
**Reviewed against:** [stillstats#653](https://github.com/nick-vogel/stillstats/issues/653), parent epic [stillstats#632](https://github.com/nick-vogel/stillstats/issues/632), `docs/reviews/stillstats-636/pre-pr-review-3.md` (Approach decisions), `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`), and global review rules (`comments-must-be-load-bearing`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `nearest-in-repo-precedent`, `leave-the-code-better`)
**Date:** 2026-12-22
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                                   | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Diff hygiene & public-repo guard                        | `git diff 93ea917018f9560edfab31591f0363a5579af303 --check` and `pnpm check:private --range 93ea917018f9560edfab31591f0363a5579af303..HEAD`                                                                                                                                                                                                                                                                                                                                                             | Passed: 0 whitespace errors, 0 private-term hits, GitHub noreply author/committer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Lint                                                    | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and targeted `pnpm exec biome check` on all 5 changed files                                                                                                                                                                                                                                                                                                                                                                                  | Passed: 0 errors across the repo; 0 diagnostics on the changed lines of `apps/web/src/app.css`, `apps/site/test/screenshot/browser-walk.ts`, `docs/reviews/stillstats-632/repro/grouped-table-width.ts`, and `docs/reviews/stillstats-636/repro/wide-figures-width.ts` (pre-existing warnings only in untouched sections and `adversarial-table-width.ts`).                                                                                                                                                                                                                                        |
| Typecheck                                               | `pnpm typecheck` (`pnpm -r typecheck`) across all 19 workspace projects                                                                                                                                                                                                                                                                                                                                                                                                                                 | Passed across all 19 workspace projects.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Web build & initial JS budget                           | `RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build`, then Vitest without Postgres `globalSetup` (temp config in `mktemp -d`) on `apps/web/test/initial-javascript.test.ts`, `apps/web/src/average-columns.test.ts`, `apps/web/src/numbers-table.test.ts`, and `apps/web/src/components.test.ts`, under default unset `STILLSTATS_SUITE_FLAGS` and `apps/api/flags/production.json`               | Passed: 4/4 files, 294/294 tests in both runs; initial JS budget held unchanged (0 JS source files modified).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Repro & measurement probes                              | `node docs/reviews/stillstats-632/repro/grouped-table-width.ts`, `node docs/reviews/stillstats-636/repro/adversarial-table-width.ts`, and `node docs/reviews/stillstats-636/repro/wide-figures-width.ts`                                                                                                                                                                                                                                                                                                | Passed: `grouped-table-width.ts` printed `HELD` (exit 0); `adversarial-table-width.ts` printed `HELD` (exit 0); `wide-figures-width.ts` exited 0 with improved overflow vs `$BASE` (`130px`/`60px` at 1280px vs `146px`/`71px` on `$BASE`, `44px`/`0px` at 1366px vs `60px`/`0px` on `$BASE`, `neither` unchanged at `83px`/`0px`). Repeated runs of `grouped-table-width.ts` exposed a font-loading race in its `room` measurement (Finding 2).                                                                                                                                                   |
| Extended headless Chrome layout matrix                  | Scratch CDP probe in `mktemp -d` waiting for `document.fonts.ready` + `document.fonts.status === 'loaded'` + two animation frames, testing `1280px` (`sources: false` and `true`) and `375px` across Day (`last7`, `last28`), Week (`last28`, `last90`, `last365`, `lifetime`), Month (`last90`, `last365`, `last12months`, `lifetime`), Quarter (`last365`, `last12months`, `lifetime`), flag off vs on, and clicking every column sort button on `week last28`, `month last90`, and `quarter last365` | Mixed: all cases required by `stillstats#653` held (`week last28` `room=14.5px`, `month last90` `room=6.3px`, `quarter last365` `room=1.8px`, `day last7` `tall=0` / `tallRows=0` with sources off & on, `375px` `overflow=404–639px` / `page=0`). Surfaced pre-existing residual overflow on year-spanning Week/Month windows (`2–38px`) and non-date-sorted Month/Quarter tables (`1–9px`, Finding 1), plus pre-existing Date wrapping (`tall=56px`, `tallRows=7`) on `last7` with `revenueSources: true` and no average column (Finding 3).                                                     |
| Base-CSS oracle / tautology audit (Phase 4.5)           | Scratch CDP probe intercepting `*.css` via `Fetch.enable` and reverting the two `apps/web/src/app.css` rules to `$BASE` (`93ea9170`: `padding-inline: 0.5rem`, no `.numbers-table-averages tbody th { white-space: nowrap }`), without `git worktree add` (per non-Claude reviewer rules)                                                                                                                                                                                                               | Passed: every new assertion in `apps/site/test/screenshot/browser-walk.ts` failed against `$BASE` CSS (`overflow: 26`, `34`, `38` on Week/Month/Quarter; `tall: 55` / `tallRows: 7` on Last 7 days `sources=false`; `tall: 56` / `tallRows: 7` on Last 7 days `sources=true`; `tallRows: 19` and `28` on Last 28 days). Zero tautologies and zero removal tests.                                                                                                                                                                                                                                   |
| Full headless Chrome browser walk (`pnpm test:browser`) | `pnpm test:browser` (313 steps, 7m34s)                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 312/313 steps passed, including all `stillstats#636` / `stillstats#653` steps at 1280px and 375px in light and dark mode and the unchanged-padding step. 1 unrelated pre-existing step failed (`state: the charts hold the places of the grouping in force as the numbers land at 1440px`: `chartsTop` `721.4px` held vs `723.4px` landed, `tableTop` `1198.6px` held vs `1200.6px` landed on `/app/?window=last365&group=week`); an isolated probe confirmed `hasAvgClass: false` (default `release_average_viewed: false`), so none of this branch's CSS rules match any element on that screen. |
| Full Postgres-backed Vitest suite (`pnpm test`)         | Not run                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Vitest `globalSetup` boots a Postgres container via Testcontainers; container infrastructure was not started during review, and no API, database, or server code changed.                                                                                                                                                                                                                                                                                                                                                                                                                          |

**Overall:** All five acceptance criteria of `stillstats#653` hold, the CSS change matches the recorded `.numbers-table-averages` box-class pattern from `stillstats#636`, and every new browser-walk assertion goes red against `$BASE`. Zero CRITICAL, HIGH, or MEDIUM defects were found. Two LOW introduced items (a font-loading race in the new `grouped-table-width.ts` repro script and a one-line comment drift in `app.css`) and two LOW pre-existing follow-ups (residual overflow on year-spanning Week/Month tables and non-date sorts on Month/Quarter, and pre-existing Date wrapping when revenue sources are shown without an average column) are recorded below; none block opening the PR.

## Approach decisions

- The numbers table's cell padding for the average columns: a box class, `numbers-table-averages`, set by `NumbersTable` when its columns hold an average column, beside the existing `numbers-table-periods` box class, with its own rules after the base cell rule in `apps/web/src/app.css` (`padding-inline: 0.375rem` and `tbody th { white-space: nowrap }`). A table without an average column keeps the base rule (`0.75rem`) unchanged (carried forward from `docs/reviews/stillstats-636/pre-pr-review-3.md` and extended by `stillstats#653`).
- The tables that must not change are held in the browser walk by their cells' computed padding (`12px 12px`), not by a stylesheet value in a unit test (`.claude/rules/testing.md`; carried forward from `docs/reviews/stillstats-636/pre-pr-review-3.md`).

## Confirmed Issues

### 1. With both average columns at 1280px, year-spanning Week/Month tables and non-date-sorted Month/Quarter tables still run past their box — LOW

- **Location:** `apps/web/src/app.css:3479-3482`
- **Attribution:** Pre-existing, untouched (residual from `93ea917018f9560edfab31591f0363a5579af303`, Merge pull request #642 from nick-vogel/stillstats-636-average-viewed-columns, commit `6c6720c2`). Confirmed via `git show 93ea917018f9560edfab31591f0363a5579af303:apps/web/src/app.css` (`padding-inline: 0.5rem`, 40px wider across 10 columns) and Chrome comparison between `release_average_viewed: false` (all cases fit with `7.3–52.0px` room) and `release_average_viewed: true`. This branch reduced every grouped case's width by 40px and closed every case specified in `stillstats#653`'s brief (`last28&group=week`, `last90&group=month`, `last365&group=quarter` at default sort).
- **Real-world trigger:** Any Pro creator with stored history, the `Everything` layout, default `revenueSources: false`, and `release_average_viewed` on, at 1280px with both average columns shown, who either (a) selects Last 365 days, Last 12 months, or Lifetime grouped by Week (`overflow: 38px`) or Month (`overflow: 2–5px`), or (b) clicks to sort Month on Last 90 days (`overflow: 5px`) or Quarter on Last 365 days (`overflow: 1–9px`) by a column other than Date. Rated LOW because `.numbers-table` scrolls sideways cleanly inside its box (`page: 0`), nothing is lost, the defect is pre-existing from `#636` and materially reduced by this branch, and closing the remaining 38px on year-spanning Week tables requires a design or heading-copy choice rather than shrinking padding below 6px.

**Evidence**

```css
.numbers-table-averages table th,
.numbers-table-averages table td {
  padding-inline: 0.375rem;
}
```

Executed Chrome measurements at 1280px with fonts loaded (`sources: false`, both average columns, `release_average_viewed: true` vs `false`):

```text
flag=false:
  week last365      overflow=0   room=7.3    firstDay="Week of Oct 12, 2026, 2 of 7 days"
  month last365     overflow=0   room=43.6   firstDay="Oct 2026, 13 of 31 days"
  month lifetime    overflow=0   room=40.7   firstDay="Oct 2026, 13 of 31 days"
  month last90      overflow=0   room=52.0
  quarter last365   overflow=0   room=47.5
flag=true (HEAD):
  week last365      overflow=38  room=-38.4  firstDay="Week of Oct 12, 2026, 2 of 7 days"
  week last12months overflow=38  room=-38.4
  week lifetime     overflow=38  room=-38.4
  month last365     overflow=2   room=-2.1
  month last12months overflow=2  room=-2.1
  month lifetime    overflow=5   room=-5.0
  sort month last90:   Engaged views↓ (+5px), Estimated revenue↓ (+5px), Average view duration↓ (+5px), Average viewed↓ (+5px)
  sort quarter last365: Engaged views↓ (+9px), Estimated revenue↓ (+9px), RPM↓ (+1px), Average view duration↓ (+9px), Average viewed↓ (+9px)
```

**Failure mode** — At `padding-inline: 0.375rem`, `month last90` has `6.3px` of min-content headroom and `quarter last365` has `1.8px`. Moving the sort arrow (`↓`/`↑`) off the Date column (whose width is pinned by the long period label, saving `0px`) onto a narrower column adds up to ~11px to that column and overflows the 974px box by 1–9px. On year-spanning windows (`last365`, `last12months`, `lifetime`), `periodNameOf` appends the year to week labels (`"Week of Oct 12, 2026, 2 of 7 days"`), adding ~36px to the Date column and pushing the table 38px past its box; larger cumulative figures on `last365`/`lifetime` Month tables add 8–11px, pushing them 2–5px past the box.

**Recommended fix** — File a follow-up ticket rather than squeezing cell padding below `0.375rem` in this PR. Once Nick approves final column headings (`docs/reviews/stillstats-636/pre-pr-review-3.md`), decide between shortening the two draft average headings (e.g., recovering ~15–40px across those columns) or accepting `.numbers-table`'s horizontal scroll fallback on year-spanning grouped windows and non-date sorts.

**Remediation brief**

- **Design intent:** The numbers table fits its 974px box at 1280px at the walk's sample figures while keeping grouped body cells on one line (`white-space: nowrap`) so row height matches `numbersTableRowsOf`. Any horizontal width recovery must preserve readability (not shrinking cell padding below an approved floor) and keep `.numbers-table` `overflow: auto` as the fallback when real-channel figures still exceed 974px.
- **Full surface:** `apps/web/src/app.css:3479-3482` (`.numbers-table-averages` padding) or the average column heading strings in `apps/web/src/channel-summary.ts` (where `NumbersTableText.headings` is defined, once copy is approved), plus `apps/site/test/screenshot/browser-walk.ts:11408-11428` if year-spanning or sorted grouped checks are added to the walk.
- **Must preserve:** All tables without an average column keep `12px 12px` (`0.75rem`) cell padding (`apps/site/test/screenshot/browser-walk.ts:11338-11342` and `:11484-11527`); Day grouping with `revenueSources: false` and `true` fits at 1280px (`docs/reviews/stillstats-636/repro/adversarial-table-width.ts`); 375px scrolls sideways inside `.numbers-table` with `page: 0`; `.numbers-table-periods tbody th/td` stays `white-space: nowrap`.
- **Do not touch:** `.numbers-table` `overflow: auto` and `max-height`, and `NumbersTable.tsx:131` (`averagesShown` toggle).
- **Proof:** Build `apps/web` (`RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build`) and measure `/app/?window=last365&group=week&card=averageViewDuration,averageViewPercentage`, `/app/?window=last365&group=month&card=averageViewDuration,averageViewPercentage`, and clicking each `thead th button.sortable-heading` on `/app/?window=last365&group=quarter&card=averageViewDuration,averageViewPercentage` at 1280px with `document.fonts.ready` awaited (`overflow <= 0.5`, `page <= 0.5`).

---

### 2. `docs/reviews/stillstats-632/repro/grouped-table-width.ts` measures before fonts load, making its `room` readout non-deterministic — LOW

- **Location:** `docs/reviews/stillstats-632/repro/grouped-table-width.ts:116-139`
- **Attribution:** Introduced in `558775c146fd5301c49fa10ee0d32c716278176c` (`stillstats#653 Tighten the average tables' cells so week, month and quarter fit at 1280px`). `git show 93ea917018f9560edfab31591f0363a5579af303:docs/reviews/stillstats-632/repro/grouped-table-width.ts` does not exist.
- **Real-world trigger:** Any developer or reviewer running `node docs/reviews/stillstats-632/repro/grouped-table-width.ts` to inspect remaining pixel headroom (`room`) gets fluctuating values across consecutive runs (`month` printed `6.3` then `5.4` in back-to-back runs; `week` printed `13.7` vs `14.5` after fonts load; `quarter` printed `0.8` vs `1.8` after fonts load). Rated LOW because this is a standalone review repro script under `docs/reviews/`, not shipped code or CI, and its `HELD`/`BROKE` verdict on the 26–38px overflow is unaffected.

**Evidence**

```ts
        await send('Page.navigate', { url: `${stub.origin}/app/?${query}&card=${cards}` })
        let table: TableMeasure | null = null
        for (let i = 0; i < 100 && !table; i++) {
          await delay(50)
          const { result } = (await send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const box = document.querySelector('section.metric-charts .numbers-table')
              const table = box?.querySelector('table')
              if (!box || !table || !box.querySelector('tbody tr')) return null
```

Instrumenting `document.fonts.status` into `measure` and running the script printed:

```text
1280px flag=on  grouping=week    averages=both     sources=false: {"fonts":"loading","box":974,"overflow":0,"page":0,"columns":10,"room":14.5}
1280px flag=on  grouping=month   averages=both     sources=false: {"fonts":"loading","box":974,"overflow":0,"page":0,"columns":10,"room":5.4}
1280px flag=on  grouping=quarter averages=both     sources=false: {"fonts":"loading","box":974,"overflow":0,"page":0,"columns":10,"room":0.8}
```

**Failure mode** — The poll does not await `document.fonts.ready` (or check `document.fonts.status === 'loaded'`), so Chrome frequently measures the table while `Switzer` and `JetBrains Mono` are still `"loading"`, using fallback system font metrics (~0.8–1.0px wider). In addition, because `Page.navigate` returns before the previous document unloads and the poll does not navigate through `about:blank` or verify the landed column count, a slow navigation (>50ms) can measure the prior iteration's DOM.

**Recommended fix**

```diff
       for (const [columns, cards] of flagOn ? choices : choices.slice(0, 1)) {
+        const expectedColumns = !flagOn ? 8 : columns === 'both' ? 10 : 9
+        await send('Page.navigate', { url: 'about:blank' })
+        for (let i = 0; i < 40; i++) {
+          const { result } = (await send('Runtime.evaluate', {
+            returnByValue: true,
+            expression: 'location.href',
+          })) as { result?: { value?: string } }
+          if (result?.value === 'about:blank') break
+          await delay(20)
+        }
         await send('Page.navigate', { url: `${stub.origin}/app/?${query}&card=${cards}` })
         let table: TableMeasure | null = null
         for (let i = 0; i < 100 && !table; i++) {
           await delay(50)
           const { result } = (await send('Runtime.evaluate', {
+            awaitPromise: true,
             returnByValue: true,
-            expression: `(() => {
+            expression: `(async () => {
+              if (location.href === 'about:blank') return null
+              await document.fonts.ready
+              if (document.fonts.status !== 'loaded') return null
               const box = document.querySelector('section.metric-charts .numbers-table')
               const table = box?.querySelector('table')
               if (!box || !table || !box.querySelector('tbody tr')) return null
+              const cols = box.querySelectorAll('thead tr:first-child th').length
+              if (cols !== ${expectedColumns}) return null
+              await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
               const measure = {
                 box: box.clientWidth,
                 overflow: Math.round((box.scrollWidth - box.clientWidth) * 10) / 10,
                 page: Math.round((document.documentElement.scrollWidth - innerWidth) * 10) / 10,
-                columns: box.querySelectorAll('thead tr:first-child th').length,
+                columns: cols,
               }
```

**Remediation brief**

- **Design intent:** `grouped-table-width.ts` is a deterministic width-and-headroom repro for grouped tables at 1280px, matching the browser walk's font-loaded rendering state (`readyCheck` in `apps/site/test/screenshot/browser-walk.ts:560-565`). Clearing via `about:blank` and checking the expected column count also prevents reading a stale previous document after `Page.navigate`.
- **Full surface:** `docs/reviews/stillstats-632/repro/grouped-table-width.ts:112-139`.
- **Must preserve:** The script still tests all 12 cases (3 groupings with `flag=off`, 3 groupings × 3 average choices with `flag=on`), prints `box`, `overflow`, `page`, `columns`, and `room`, prints `HELD` and exits 0 when `overflow <= 0.5 && page <= 0.5`, and prints `BROKE` and exits 1 otherwise; Chrome exit is still awaited before removing `profile`.
- **Do not touch:** `apps/site/test/screenshot/browser-walk.ts`, which already awaits `document.fonts.ready` and `document.fonts.status === 'loaded'` in `readyCheck`.
- **Proof:** Run `node docs/reviews/stillstats-632/repro/grouped-table-width.ts` twice in a row after building `apps/web` and confirm identical `room` values across both runs (`14.5` by week, `6.3` by month, `1.8` by quarter for `averages=both`) and exit 0.

---

### 3. At 1280px with revenue sources shown and no average column, a day's date wraps to two lines and Last 7 days scrolls 56px vertically — LOW

- **Location:** `apps/web/src/app.css:3488-3490`
- **Attribution:** Pre-existing, untouched. Verified in headless Chrome with `release_average_viewed: false` (equivalent to `origin/main` / `$BASE`, where `.numbers-table-averages` is absent): `flag=off day last7 sources=true` measures `overflow: 0`, `tall: 56`, `tallRows: 7`, `paddings: ["12px 12px"]`, and `day last28 neither sources=true` measures `tallRows: 28` (`room: 69.3px`). Commit `d6bbc0e3` scoped `white-space: nowrap` to `.numbers-table-averages tbody th`, fixing the wrap for tables with an average column while leaving tables without an average column unchanged.
- **Real-world trigger:** Any Pro creator with stored history, the `Everything` layout, and `revenueSources: true`, viewing Last 7 days (or Last 28 days) at 1280px with neither average column shown or with `release_average_viewed` off: every date cell wraps (`"Oct 13,\n2026"`), causing Last 7 days to scroll 56px vertically even though the table has 90.1px of unused horizontal room. Rated LOW as a pre-existing, untouched layout issue; follow-up ticket material rather than a blocker for `#653`.

**Evidence**

```css
.numbers-table-averages tbody th {
  white-space: nowrap;
}
```

Executed Chrome measurements at 1280px with `revenueSources: true`:

```text
flag=off day last7  sources=true: {"overflow":0,"tall":56,"tallRows":7,"paddings":["12px 12px"]}
flag=on  day last7  neither src=1: {"box":974,"boxH":434,"scrollH":490,"overflow":0,"tall":56,"tallRows":7,"paddings":["12px 12px"],"room":90.1}
flag=on  day last28 neither src=1: {"box":974,"boxH":434,"scrollH":1602,"overflow":0,"tall":1168,"tallRows":28,"paddings":["12px 12px"],"room":69.3}
```

**Failure mode** — Without `.numbers-table-averages`, `tbody th` has no `white-space: nowrap`. When `revenueSources: true` adds three sub-columns (11 columns total at `0.75rem` padding), Chrome narrows the Date column enough to break `"Oct 13, 2026"` across two lines on all 7 rows of Last 7 days (and all 28 rows of Last 28 days), pushing the 7-day table 56px past its box height.

**Recommended fix** — File a follow-up ticket to evaluate moving `white-space: nowrap` from `.numbers-table-averages tbody th` to `.numbers-table tbody th` (keeping `.numbers-table-averages` solely for the `0.375rem` padding override) after verifying in Chrome that video detail and channel tables without average columns still fit at 1280px with `revenueSources: true`.

**Remediation brief**

- **Design intent:** Every numbers table's box height and placeholder (`numbersTableRowsOf`) count one line per body row, so keeping the Date column on one line prevents unexpected vertical scrollbars on short windows such as Last 7 days while leaving cell padding (`0.75rem` without averages, `0.375rem` with averages) unchanged.
- **Full surface:** `apps/web/src/app.css:3488-3490` (`.numbers-table-averages tbody th` → `.numbers-table tbody th`), `apps/web/src/app.css:3521-3526` (comment on Day wrapping), and `apps/site/test/screenshot/browser-walk.ts:11484-11527` (extend the non-average table check if Last 7 days uprightness is pinned there).
- **Must preserve:** Cell padding (`12px 12px`) on channel tables without averages and on one video's screen (`apps/site/test/screenshot/browser-walk.ts:11338-11342`, `:11484-11527`); `overflow: 0` at 1280px on channel and video tables with `revenueSources: true` (`docs/reviews/stillstats-636/repro/adversarial-table-width.ts`); 375px horizontal scroll inside `.numbers-table` with `page: 0`; `apps/web/src/app.css:3528-3530` (`.numbers-table-periods tbody th, .numbers-table-periods tbody td` keeps `td` non-wrapping under groupings).
- **Do not touch:** `.numbers-table-averages table th, .numbers-table-averages table td` (`0.375rem` padding).
- **Proof:** Build `apps/web` and verify at 1280px with `release_average_viewed: false` and `revenueSources: true` on `/app/?window=last7` and `/app/?window=last28` (and one video's screen) that `overflow <= 0.5`, `tall <= 0.5` on Last 7 days, `tallRows === 0`, and `paddings` stay `["12px 12px"]`, then run `pnpm test:browser`.

---

### 4. Comment hygiene — LOW (aggregated)

- `apps/web/src/app.css:3525` — `Under Day a row may wrap, as a table of days fills its box.` → `Under Day without an average column a row may wrap, as a table of days fills its box.`

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/site/test/screenshot/browser-walk.ts:11379-11428` (`landed()` waiting on `columns.at(-1)` across grouped transitions) — dismissed: every adjacent transition in the loop either flips `grouped`, flips `columns.at(-1)`, or changes the expected `averages` array that `tableChecked` asserts on (`:11333`), so a stale DOM cannot silently pass as a false green, and `goTo` mirrors the existing `sourced` loop immediately below (`:11442-11448`).
- `apps/site/test/screenshot/browser-walk.ts:11338-11342` (checking `getComputedStyle(cell)` padding `'12px 12px'` against `.claude/rules/testing.md` rule 2) — dismissed: follows the explicit Approach decision recorded in `docs/reviews/stillstats-636/pre-pr-review-3.md` to verify unchanged tables' computed padding in the real Chrome browser walk rather than asserting raw CSS in a unit test.
- `pnpm test:browser` failure on `state: the charts hold the places of the grouping in force as the numbers land at 1440px` (`chartsTop` `721.4px` held vs `723.4px` landed on `/app/?window=last365&group=week`) — dismissed as pre-existing / unrelated: an isolated Chrome probe confirmed `hasAvgClass: false` on that screen (default `release_average_viewed: false`), so neither CSS rule added by this branch matches any element there.
- `apps/web/src/app.css:3479-3490` leaking into `.since-publish`, `.traffic-reach`, video detail's numbers table, or non-average channel tables — dismissed: `git grep numbers-table-averages apps/web/src/` confirms the class is applied only in `apps/web/src/NumbersTable.tsx:131` when `averagesShown` is true, and `browser-walk.ts` plus our Chrome probe confirmed `12px 12px` padding on all non-average tables.
- `apps/web/src/app.css:3488-3490` (`tbody th { white-space: nowrap }`) breaking 375px layout or widening `wide-figures-width.ts` — dismissed: Chrome measurements confirmed `375px` scrolls cleanly inside `.numbers-table` (`overflow: 404–639px`, `page: 0`), and `wide-figures-width.ts` overflow _improved_ at both 1280px (`130px`/`60px` vs `146px`/`71px` on `$BASE`) and 1366px (`44px`/`0px` vs `60px`/`0px` on `$BASE`).

## Minor / nits

- `docs/reviews/stillstats-632/repro/grouped-table-width.ts:147-148`, `docs/reviews/stillstats-636/repro/adversarial-table-width.ts:107-108`, and `docs/reviews/stillstats-636/repro/wide-figures-width.ts:166-167`: `await new Promise((resolve) => chrome.once('exit', resolve))` in `finally` mirrors `docs/reviews/stillstats-608/repro/trigger-focus-chrome.ts:145`, but would hang if Chrome exited before `finally` ran; registering `const exited = new Promise((resolve) => chrome.once('exit', resolve))` right after `spawn(...)` (as `apps/extension/test/screenshot/chrome.ts:84` does) avoids missing an early exit.
- `apps/site/test/screenshot/browser-walk.ts:11311`: `box.querySelector('tfoot tr').getBoundingClientRect().height` is looked up inside the `.filter(...)` callback on every body row; hoisting `const totalRow = box.querySelector('tfoot tr')` once before `.filter(...)` is slightly cleaner and guards against a null `tfoot tr`.

## Test quality

- Browser-walk assertions added in `apps/site/test/screenshot/browser-walk.ts`: 4 new assertion classes (grouped 1280px width across Week/Month/Quarter × both/duration/viewed in light & dark; Last 7 days vertical scroll `upright` with sources off & on; `tallRows` one-line body row check at 1280px; `12px 12px` cell padding guard when neither average column shows).
- Green against `$BASE` (assert nothing new): 0 of the 4 new assertion classes (single-average Week/Month/Quarter checks are green at `$BASE` by design as regression guards required by AC 1; all `both`, `tallRows`, and `upright` checks failed red against `$BASE` CSS in our executed oracle, and the `12px 12px` check guards the non-average invariant).
- Tautology shapes / removal tests found: 0.

## Before opening the PR

- **CI readiness:** `pnpm check:private --range origin/main..HEAD`, `pnpm lint`, `pnpm typecheck`, and the web unit + initial-JS budget tests all pass. All `stillstats#636` / `stillstats#653` steps of `pnpm test:browser` pass (note the single unrelated pre-existing 2px `chartsTop` failure at 1440px on `/app/?window=last365&group=week`).
- **Commit hygiene:** 3 clean, focused commits (`558775c1`, `d6bbc0e3`, `d4018d05`), clean working tree, no stray scratch files. Note that `docs/reviews/stillstats-653/pre-pr-review-1.md` is untracked until committed.
- **Likely reviewer asks:** Whether to fix the font-loading race in `grouped-table-width.ts` and the one-line comment at `apps/web/src/app.css:3525` now or leave them, and whether to file follow-up tickets for residual overflow on year-spanning Week/Month tables / sorted Month & Quarter tables (Finding 1) and pre-existing Date wrapping when revenue sources are shown without average columns (Finding 3).

## Verdict

**Ready to open PR with follow-ups.** Zero CRITICAL, HIGH, or MEDIUM findings; every acceptance criterion of `stillstats#653` is verified in headless Chrome and passes the base-CSS red oracle. The two introduced LOW items (Finding 2 in `grouped-table-width.ts` and Finding 4 comment hygiene) are optional cleanups, and the two pre-existing LOW items (Findings 1 and 3) are follow-up ticket candidates rather than merge blockers.
