# Pre-PR review: stillstats#680 Save the Year report as a PDF

**Branch:** `stillstats-680-year-report-pdf` vs `origin/main` (merge-base `e7aa953f95391e242ce5214ec41248e8ec52de2f`, "Merge pull request #686 from nick-vogel/stillstats-679-year-report-checklist")
**Reviewed at:** HEAD `eb64c97feb6b696579c63a43ba7d6a0894df4741` (stillstats#680 Save the Year report as a PDF) + 0 files with uncommitted changes, 11 files total, +627 / −35
**Reviewed against:** stillstats#680, its epic stillstats#675, `.claude/rules/` and the global rule layer. No earlier review of this branch.
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6, 2 code-review agents + verify pass

## What was verified and how

| Check                                | Method                                                                                                                                                                                                                                                   | Result                                                                                                                                                                                                                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One sheet, Chrome 159                | The built page printed at every count from 1 to 11 metrics, A4 and Letter, in four setups: 1280px light and 1280px dark and 390px dark with five years, a 100-character channel name and long amounts, and 1280px light with the sample channel as it is | 88 of 88 prints take one sheet                                                                                                                                                                                                                                            |
| One sheet, Firefox 162               | The five-year report over WebDriver BiDi, 1, 3, 5, 6, 9 and 11 metrics, A4 and Letter, with and without a year the channel started partway through                                                                                                       | 24 of 24 take one sheet                                                                                                                                                                                                                                                   |
| Light on white, bars, lines          | Rendered sheets read by eye from a dark-theme page, with background graphics off                                                                                                                                                                         | Light, bars filled, all three added lines present, no control                                                                                                                                                                                                             |
| Other pages print as before          | PDF streams at the base and at HEAD for the sponsor report, video list, a video, Audience, Retention and Settings, light and dark, both papers. The sponsor report's answer was injected, as the walk's stub has none                                    | Identical                                                                                                                                                                                                                                                                 |
| The consent screen's print           | `repro/page-states.mjs consent`, and the same state at the base                                                                                                                                                                                          | Changed: finding 2                                                                                                                                                                                                                                                        |
| Places held while the report is read | Positions before and after the answer lands, 1280px to 320px                                                                                                                                                                                             | The button holds its place. A past year opened cold on a narrow phone moves: finding 3                                                                                                                                                                                    |
| The walk's print step can go red     | One print rule broken at a time, `repro/walk-catches.sh`                                                                                                                                                                                                 | Red without the bars' colour rule. Green on five other breaks: finding 1                                                                                                                                                                                                  |
| New unit tests at the base           | Run in a scratch checkout of the merge-base                                                                                                                                                                                                              | 6 of 6 cases red on an assertion                                                                                                                                                                                                                                          |
| The event                            | A property added, two prints, and a print before the event, each in a scratch copy                                                                                                                                                                       | Each turns the event test red                                                                                                                                                                                                                                             |
| Types and lint                       | `typecheck` for web and site, `pnpm lint`                                                                                                                                                                                                                | Pass. 95 warnings, one more than the base: `noDescendingSpecificity` in `app.css`                                                                                                                                                                                         |
| Private terms                        | `node scripts/check-private-terms.mjs --range origin/main..HEAD`                                                                                                                                                                                         | Pass                                                                                                                                                                                                                                                                      |
| Unit tests                           | `apps/web/src` and `apps/site` with the Postgres setup removed                                                                                                                                                                                           | 4,344 passed. 12 failed, all in `site.test.ts` and all for want of the database                                                                                                                                                                                           |
| `web.test.ts`                        | The same way                                                                                                                                                                                                                                             | 24 passed, 3 failed for want of the database                                                                                                                                                                                                                              |
| Browser walk                         | A first full run was stopped by its 30-minute limit with no result. Rerun as two halves in parallel, split at the first Year report step                                                                                                                 | All 109 steps of the first half pass. 209 of 212 of the second pass. The other 3 (stillstats#608, stillstats#572 and the card heights at 1440px) fail the same way at the base, and pass at HEAD once the walk's first 34 steps run before them, so the split caused them |
| First-load JavaScript                | The index chunk at the base and at HEAD                                                                                                                                                                                                                  | 466.45 kB and 466.46 kB                                                                                                                                                                                                                                                   |
| Not run                              | Postgres-backed tests, `test:tooling` and `test:evals`: no infrastructure was started                                                                                                                                                                    | CI runs them                                                                                                                                                                                                                                                              |
| Not run                              | Safari, a real print dialog and a physical printer                                                                                                                                                                                                       | See A                                                                                                                                                                                                                                                                     |

**Overall:** The feature does what the issue asks in Chrome and Firefox. The gate is the browser walk: its print step passes with a dark sheet or with the selected year's bar gone, two things the issue asks for and the walk says it checks. The fix is written and tested. The other findings are small.

## Approach decisions

- Whether a sheet is light, and what stands out on it, is read from computed colours over a white start, in `yearSheetChecked`. Equal ink with and without backgrounds proves only that nothing depends on the browser's background setting.
- A shell-level print rule for one page reads that page inside `.signed-in-view:not([hidden])`, as the sidebar offset rules in `apps/web/src/app.css` already do.

## Confirmed Issues

### 1. The browser walk's print step passes with a dark sheet, no selected bar, a cut channel name, or five metrics on two sheets — MEDIUM

- **Location:** `apps/site/test/screenshot/browser-walk.ts:8387` (counts), `:8475` (`greyOf`), `:8374` (the claim), `:8513` (the only light check)
- **Attribution:** introduced. The step is new in `eb64c97f`.
- **Real-world trigger:** a later change to `app.css` or to the shared print block that breaks the printed page. No user meets this today. It is MEDIUM as a claim of coverage the branch does not have, on two acceptance criteria (light from the dark theme, and the selected year standing out).

**Evidence**

```js
const greyOf = (colour) => {
  canvas.fillStyle = colour
  canvas.fillRect(0, 0, 1, 1)
```

> with the same ink whether or not the browser prints backgrounds, so the bars never need them and the sheet is white

**Failure mode** — Each break was run alone against the walk at HEAD, and the walk stayed green:

| Break                                                                            | Why the walk misses it                                                                                     |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `bar-gone`: the selected bar is transparent                                      | The canvas is never cleared, so a transparent fill reads as the dark heading ink painted just before it    |
| `dark-page` and `dark-cards`: a dark background with `print-color-adjust: exact` | It prints the same with backgrounds on and off, and only the heading's ink is checked for lightness        |
| `five-cards`: 18px type up to five metrics                                       | Five metrics make three rows, the most the 14px size prints, and the walk prints only 1 and 3 at that size |
| `name-cut`: the channel's name clipped to one line                               | `innerText` holds the clipped text, and only its first 37 characters are looked for                        |

`bars-plain`, the control, does turn the step red.

**Recommended fix** — Apply `repro/walk-fix.patch`. It paints white before each colour, reads the darkest fill among `html`, `body`, `.app`, the page and the cards and fails below 240, fails when the channel's line is wider than its box, adds 5 to the counts, and corrects the two comments that list the counts and the one that infers a white sheet. With it, `none` stays green and all five breaks go red.

**Remediation brief**

- **Design intent:** the walk prints the real built page in Chrome, and it is the only check of the printed sheet. `printed()` counts sheets and compares ink. `yearSheetChecked()` reads the page under emulated print media at A4's printable width and pushes each fault to `problems`, so one run reports them all.
- **Full surface:** `apps/site/test/screenshot/browser-walk.ts`: the header comment that lists the counts (`:179`), the step's comment (`:8369` to `:8375`), the count list (`:8387`), and `yearSheetChecked` (`:8466` to `:8519`): `greyOf`, `barsOf`, the returned object, its type and the checks.
- **Must preserve:** the check that no control is on the sheet, the five lines looked for, the `ink > 80` check, the 100-grey gap between selected and other bars, and the `finally` that resets the stub, the media, the window and the sidebar.
- **Do not touch:** `printed()`'s page count and stream comparison, and the sidebar cleanup. Both were checked (Reviewed and Dismissed).
- **Proof:** from the repo root, with `pnpm fonts` done, run `sh docs/reviews/stillstats-680/repro/walk-catches.sh <break>` for `bar-gone`, `dark-page`, `dark-cards`, `five-cards` and `name-cut`. Each exits 1 now and must exit 0 after. `none` and `bars-plain` exit 0 on both sides. The script works in a throwaway worktree and takes in uncommitted changes to tracked files. Up to four can run at once.

### 2. The Year report's print rules also apply to the consent screen opened from it — LOW

- **Location:** `apps/web/src/app.css:6111`, `:6115`, `:6120`, `:6125`, `:6130`, `:6136`
- **Attribution:** introduced. The rules are new in `eb64c97f`. At the base the same state prints at a 16px root.
- **Real-world trigger:** a creator with no revenue consent presses the revenue card's consent button, then prints that consent screen from the browser's menu. It stays readable, so LOW.

**Evidence**

```css
/* Every rule is scoped to the page, so no other
   print changes. */
:root:has(.year-report) { font-size: 14px; }
.app:has(.year-report) { --gutter: 0rem; padding-block: 0; }
```

**Failure mode** — `App.tsx:1721` hides the signed-in view behind a consent screen and does not unmount it, so `:has(.year-report)` still matches. With six or more metrics the consent screen prints at a 12px root with no padding, where the base gives 16px and the usual padding.

**Recommended fix**

```diff
-  :root:has(.year-report) {
+  :root:has(.signed-in-view:not([hidden]) .year-report) {
-  :root:has(.year-cards > :nth-child(6)) {
+  :root:has(.signed-in-view:not([hidden]) .year-cards > :nth-child(6)) {
-  :root:has(.year-cards > :nth-child(10)):has(.year-days) {
+  :root:has(.signed-in-view:not([hidden]) .year-cards > :nth-child(10)):has(.year-days) {
-  body:has(.year-report) {
+  body:has(.signed-in-view:not([hidden]) .year-report) {
-  .app:has(.year-report) {
+  .app:has(> .signed-in-view:not([hidden]) .year-report) {
-  body:has(.year-report) > [data-base-ui-portal],
+  body:has(.signed-in-view:not([hidden]) .year-report) > [data-base-ui-portal],
```

**Remediation brief**

- **Design intent:** a consent screen hides `.signed-in-view` with the `hidden` attribute, so Cancel keeps the page's state. A rule outside the page's own box has to test that the view is shown.
- **Full surface:** the six selectors above. The rules inside `.year-report` need no guard, since a hidden view prints nothing.
- **Must preserve:** the order of the three root sizes, each more specific than the last, and one sheet at every count.
- **Do not touch:** the older print block above it, which the sponsor report uses.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-680/repro/page-states.mjs consent` exits 1 now and 0 with the fix, which was run. Then run `sh docs/reviews/stillstats-680/repro/walk-catches.sh none`. For a lasting test, add the same state to the walk's print step with revenue consent off and `setFullYearReport(null)`.

### 3. On a phone 375px wide or narrower, a past year opened from its address moves up 41px as it lands — LOW

- **Location:** `apps/web/src/app.css:5181` (`.placeholder-year-heading`), `apps/web/src/YearReport.tsx:218`
- **Attribution:** introduced. At the base the heading's place is one row at each of these widths. The controls bar's own 48px move for a past year is older, and separate.
- **Real-world trigger:** reloading or opening `/app/year-report?year=2025` on a 375px or 360px phone. It is one move on a cold load, so LOW.

**Evidence** — the heading's place is as wide as a running year's heading, 5.6 times its size, whatever year is asked for. At 375px that and the button's place take two rows. "2025" and the button then land on one.

**Failure mode** — `repro/page-states.mjs shift` measures −41.0px at 320, 360 and 375px, and 0 at 390 and 412px. A running year does not move at any of the five.

**Recommended fix** — give the button its own row wherever a running year needs one:

```diff
+@container signed-in-screen (max-width: 21.1rem) {
+  .year-title {
+    flex-direction: column;
+    align-items: flex-start;
+  }
+}
```

**Remediation brief**

- **Design intent:** the page does not know whether the asked year is still running until the channel's days are read, so the layout must not depend on it.
- **Full surface:** `apps/web/src/app.css`, after `.year-actions` (`:4919`). Both `.year-title` uses in `YearReport.tsx`, the landed one and the placeholder's, take the rule.
- **Must preserve:** one row at 390px and wider, and the printed heading. The print block sets `container: none` on the screen, so this rule cannot reach paper.
- **Do not touch:** the controls bar's processed line, the cause of the older 48px move.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-680/repro/page-states.mjs shift` exits 1 now and 0 with the fix, which was run.

### 4. The printed-lines test asserts the source line's wording — LOW

- **Location:** `apps/web/src/year-report-page.test.ts:997`
- **Attribution:** introduced in `eb64c97f`.
- **Real-world trigger:** an edit to that sentence turns the test red with nothing broken. The global rule `tests-state-a-rule` has such an assertion deleted and the rest of the test kept.

**Evidence** — the expected list ends with `'Metrics from YouTube, through Stillstats.'`. The test's name covers only the channel and the last day.

**Recommended fix**

```diff
-    expect(printedLinesIn(container)).toEqual([
+    expect(printedLinesIn(container).slice(0, 2)).toEqual([
       'Sample channel (@sample)',
       `Data through ${through}`,
-      'Metrics from YouTube, through Stillstats.',
     ])
```

**Remediation brief**

- **Design intent:** the test holds which day a running and a past year name, and that the channel is named. The walk checks that the source line is on the sheet.
- **Full surface:** this one assertion.
- **Must preserve:** both year cases. Passing the last processed day in place of the year's last day turns the 2025 case red.
- **Do not touch:** `yearReportText.source`.
- **Proof:** change the wording of `yearReportText.source` in a scratch copy. The two cases go red now and stay green after. This edit was not run in the review.

### 5. Comment hygiene — LOW (aggregated)

- `apps/web/test/web.test.ts:6` — "The one exception is the print header test, which resolves the served sheet's cascade for one element in happy-dom, at a phone's width" → name the Year report's print test as the second exception, at 1280px
- `apps/web/src/processing.ts:101` — "The controls bar's line on how current a screen's numbers are" → add that the Year report's printed page uses it with the last day of the year shown, and rename the parameter `lastProcessedDay` to `day`
- `apps/web/src/year-report.ts:54` — "The sponsor report's own name for the button that opens the print dialog." → say why `savePdfText` in `sponsor-report.ts` is not imported, or import it

## Needs Further Investigation

### A. Safari

The print rules lean on `:has()`, `container: none` and `print-color-adjust`, and Safari was not run. To settle it, print the page from Safari at 1 and 11 metrics on Letter and count the sheets.

### B. The comment on `min-height: 0` could not be reproduced

`app.css:6124` says the body runs onto a blank second sheet in Firefox. With the rule overridden, headless Firefox 162 still printed one sheet, in a window 844px and 1400px tall. The rule is harmless, so keep it. A print from Firefox's own dialog without it would confirm or kill the comment.

## Reviewed and Dismissed

- The `web.test.ts` print test types its own HTML and reads `print-color-adjust`. It copies the shape of the print header test beside it, and CI does not run the browser walk, so it is the only CI check of these rules. Keep it.
- The sidebar cleanup after the print step could miss its button. 25 of 25 runs restored the sidebar.
- The page-count pattern and the stream comparison are sound: broken layouts counted 2 and 3 sheets, and the pattern does not match `/Pages`.
- `channelOnView || null` in place of `shownChannelId` gives the same channel, as the sponsor report's call does.
- An app-level error alert would print above the report, as it does on the sponsor report.
- A refused read of the stored choice leaves no button, by reading. No test names it, though `refusal` covers both refusals in one place.

## Minor / nits

- `stub-api.ts:537`: the full report answers revenue even with consent off. No step combines the two.
- `browser-walk.ts:8350`: a local `printed` hides the print helper of the same name.
- The walk prints only the running year, never a whole past one.
- `.year-actions` sets a wrap and a gap for a single button.

## Test quality

Tests added: 6 unit cases and 2 walk steps. Green against the merge-base: 0 of the 6 cases. The walk steps were not run there, since the button does not exist. Shapes found: one copy assertion (finding 4) and a walk step that cannot go red on rules it states (finding 1). No removal tests.

## Before opening the PR

- **CI readiness:** types, lint, private terms and every test that needs no database pass. The Postgres-backed suite is left to a full run.
- **Commit hygiene:** the tree was clean. Commit this folder with the fixes, and run `pnpm check:private` before the push.
- **Likely reviewer asks:** the sponsor report comparison above is the proof for "prints as before". Nothing in the suite holds it.

## Verdict

**Not ready until finding 1 is fixed.** The patch is written and tested. Findings 2 to 5 are LOW and can ship as follow-ups. Finding 2 breaks the stylesheet's own statement that no other print changes, so it is worth taking in the same pass.

## Remediation (2026-12-25)

| Finding          | Commit                                                                                                                                                                  | Proof                                                                                                                                                                                                                                                           | Comments added     | Verify verdict      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------- |
| 1 (MEDIUM)       | `98ca25f8` stillstats#680 pre-PR review 1 finding 1: The walk's print step passed with a dark sheet, no selected bar, a cut channel name, or five metrics on two sheets | red to green: `sh docs/reviews/stillstats-680/repro/walk-catches.sh <break>` for `bar-gone`, `dark-page`, `dark-cards`, `five-cards` and `name-cut` exits 1 before and 0 after, each on the check meant for it. `none` and `bars-plain` exit 0 before and after | 0 new, 4 corrected | proved by execution |
| 2, 3, 4, 5 (LOW) | not worked                                                                                                                                                              | outside this pass by its brief                                                                                                                                                                                                                                  | none               | deferred            |

The fix is `repro/walk-fix.patch` as written, with one line beyond it: the comment on `yearSheetChecked` lists what the function reports, so it now names the cut channel name too.

At `98ca25f8`: the full `pnpm test` passes (323 files, 8,294 tests, and 1 expected failure), and so do `pnpm test:tooling` (271 tests), `pnpm typecheck` and `pnpm lint` (95 warnings and 2 infos, the review's count of warnings). The whole `pnpm test:browser` was not run: only its two stillstats#680 steps were, which hold every line this fix changes. `pnpm test:evals` was not run. Local runs used Node 26.3.0, while the repository pins 24.

The one fix was not critical, high or in a shared core, and its proof was executed, so no verify agent ran. The Approach decisions above hold, and this pass adds none.
