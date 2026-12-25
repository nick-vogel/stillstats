# Pre-PR review: stillstats#680 Save the Year report as a PDF (adversarial)

**Branch:** `stillstats-680-year-report-pdf` vs `origin/main` (merge-base `e7aa953f95391e242ce5214ec41248e8ec52de2f`, "Merge pull request #686 from nick-vogel/stillstats-679-year-report-checklist")
**Reviewed at:** HEAD `a2f87d49f50358e622efcadfe04882970ee8db33` (stillstats#680 pre-PR review 1) + 0 files with uncommitted changes, 15 files total, +1091 / −35. Four of the 15 are review 1's doc and repro files. The code is all in `eb64c97f` (stillstats#680 Save the Year report as a PDF).
**Reviewed against:** stillstats#680 and its acceptance criteria, `AGENTS.md`, `.claude/rules/`. Review 1's doc was not read, by the rule of this pass. One of its repro scripts, `repro/page-states.mjs`, was read and run, so break 1 may be a finding that doc already holds.
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6 (low effort), adversarial pass

## What was verified and how

Prints are headless Chrome's `Page.printToPDF` and Firefox 162's WebDriver BiDi `browsingContext.print`, against the browser walk's stub API and a fresh build of HEAD, with backgrounds off. "Both papers" is A4 and Letter, portrait.

| Attack                                                   | Method                                                                                                                                                                                                                            | Result                                                                                                                                                                                                                                     |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. A second sheet in Chrome                              | Every count of metrics from 1 to 11, both papers, over 10 sets of data: started 2019, started 2022, very large figures, every earlier year refused, no revenue consent, not monetized, and four other locales (de, ar, ja, pt-BR) | Held: 220 of 220 prints take one sheet                                                                                                                                                                                                     |
| 2. A figure cut or lost at very large amounts            | Attack 1's large set, up to UZS 1,262,193,167,993.45 and 31 billion views, measured at 680 and 702 px and looked at                                                                                                               | Held: every figure is whole and legible (see Reviewed and Dismissed)                                                                                                                                                                       |
| 3. A second sheet in Firefox                             | 1, 3, 5, 9, 10 and 11 metrics, both papers, started 2019 and 2022                                                                                                                                                                 | Held: 24 of 24 prints take one sheet, and the bars print on the sheet looked at                                                                                                                                                            |
| 4. A popup on the sheet                                  | Printed with the phone's Metrics sheet and the Views note open, and after a press on the Year select                                                                                                                              | Held: one sheet, no control visible                                                                                                                                                                                                        |
| 5. The app's own Dark theme                              | `data-theme="dark"` under a light system                                                                                                                                                                                          | Held: dark ink on the light sheet                                                                                                                                                                                                          |
| 6. The consent screen opened from the page               | "Give revenue consent" pressed with 6 and 11 metrics, then print                                                                                                                                                                  | **Broke:** break 1                                                                                                                                                                                                                         |
| 7. The sponsor report, the video list and a video's page | Printed from a build of the merge-base and one of HEAD, both papers, every PDF stream compared. The sponsor report's answer was a sample injected in the page, as the stub has none                                               | Held: identical                                                                                                                                                                                                                            |
| 8. A channel created after the last processed day        | App in happy-dom against the fake API                                                                                                                                                                                             | **Broke:** break 2                                                                                                                                                                                                                         |
| 9. Two presses, with a save of the choice still out      | App in happy-dom, `PUT` held                                                                                                                                                                                                      | Held: two prints, two events, each with the 4 metrics on view                                                                                                                                                                              |
| 10. The button on screen                                 | 8 widths from 280 to 1280 px, two years, three locales                                                                                                                                                                            | Held: no clip, no overlap, no sideways scroll in 48 of 48                                                                                                                                                                                  |
| Setup: CI on PR #689                                     | `gh pr list`                                                                                                                                                                                                                      | 13 passed, 3 skipped, at `eb64c97f`. HEAD adds only review files                                                                                                                                                                           |
| Setup: both recommended fixes                            | Applied together to an exported copy of HEAD                                                                                                                                                                                      | Both repros pass, web typecheck passes, 12 of 12 prints at 5, 9 and 11 metrics take one sheet. Of 136 tests in the `year-report*` and `web.test.ts` suites, 133 pass and 3 could not run, as they need the test database that run left out |
| Not run                                                  | The full suite and the full browser walk                                                                                                                                                                                          | Left to CI and the remediation                                                                                                                                                                                                             |

**Overall:** The ticket's promises hold under every print tried: one sheet, light, no controls, the sponsor report unchanged. Two LOW breaks are proven, neither in the way of the merge.

## Confirmed Issues

### 1. The revenue consent screen prints in the Year report's smaller type — LOW

- **Location:** `apps/web/src/app.css:6111`, `:6115`, `:6120`, `:6125`, `:6130`, `:6136`
- **Attribution:** introduced. `git show e7aa953f:apps/web/src/app.css | grep -c 'root:has(.year'` prints 0, and `git log -S':root:has(.year-cards > :nth-child(6))' e7aa953f..HEAD -- apps/web/src/app.css` names `eb64c97f`.
- **Real-world trigger:** a creator without revenue consent ticks Estimated revenue, presses the card's consent button, and prints the consent screen that opens. Rare, and the text stays readable, so LOW.

**Evidence**

```css
  :root:has(.year-report) {
    font-size: 14px;
  }

  :root:has(.year-cards > :nth-child(6)) {
    font-size: 12px;
  }
```

**Failure mode** — `App.tsx:1721` hides the signed-in view behind a consent screen and does not unmount it (`<div className="signed-in-view" hidden={consentRequest !== null}>`). `:has()` matches hidden elements, so the page's root rules apply to a print that shows no Year report. The consent screen printed at a 12px root with 6 metrics and 11px with 11, against 16px on other screens. This also breaks the block's own comment: "Every rule is scoped to the page, so no other print changes."

**Recommended fix** — match the page only while the signed-in view shows, in all six selectors:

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
+  .app:has(.signed-in-view:not([hidden]) .year-report) {
-  body:has(.year-report) > [data-base-ui-portal],
+  body:has(.signed-in-view:not([hidden]) .year-report) > [data-base-ui-portal],
```

**Remediation brief**

- **Design intent:** the print block sizes the root, the body and `.app` for the Year report, so its cards fit one sheet. Those three elements are shared by every screen, so their rules may apply only while the Year report is the screen on view. A consent screen hides the signed-in view and keeps it mounted, so a Cancel returns to the same page.
- **Full surface:** the six selectors above. The block's other rules sit inside `.year-report` or `.signed-in-screen`, which are hidden with the view. The same guard is already in the print block above, at `app.css:6095` and `:6096`, and at `:4588`.
- **Must preserve:** the order of the three root sizes, 14px, then 12px from six cards, then 11px from ten with a line of days. Each selector gains the same weight, so their order still decides. The walk's step "state: the Year report prints on one sheet (stillstats#680)" and `apps/web/test/web.test.ts`, "the Year report's printed page drops its controls...", pin the rest.
- **Do not touch:** the `hidden` attribute on `.signed-in-view` in `App.tsx`, which keeps the page's state behind the consent screen.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-680/repro/page-states.mjs consent`. It exits 1 now, and exited 0 with this fix in a scratch copy.

### 2. A brand-new channel's sheet names a day YouTube has not processed as the last day of its data — LOW

- **Location:** `apps/web/src/YearReport.tsx:264`
- **Attribution:** introduced. `git log -S'dataThroughOf(report.selected.to)' e7aa953f..HEAD` names `eb64c97f`, which added the line.
- **Real-world trigger:** a creator connects a channel created in the two or three days YouTube has yet to process, opens the Year report and saves it. The date is false, but every figure on that sheet is zero and the case ends within days, so LOW.

**Evidence**

```tsx
          <p className="note">{dataThroughOf(report.selected.to)}</p>
```

**Failure mode** — for a channel created after the last processed day, `lastDayOf` in `packages/api-types/src/year-report.ts` ends the selected year on the creation day. With data processed to 22 December 2026 and a channel created on the 24th, the screen's controls bar says "Data through December 22, 2026" and the sheet says "Data through December 24, 2026". The ticket asks for "the day the data runs through".

**Recommended fix** — print the earlier of the selected year's last day and the last processed day:

```diff
-          <p className="note">{dataThroughOf(report.selected.to)}</p>
+          <p className="note">
+            {dataThroughOf(
+              report.selected.to < report.lastProcessedDay
+                ? report.selected.to
+                : report.lastProcessedDay,
+            )}
+          </p>
```

**Remediation brief**

- **Design intent:** the sheet drops the controls bar, so this line alone says how current its figures are. A past year is whole and ends on 31 December. A running year ends on the last processed day. A channel awaiting its first processed day has a selected year that ends on its creation day, so Google is asked for a valid range.
- **Full surface:** `apps/web/src/YearReport.tsx:264` alone. `sponsorWindowEndOf` in `packages/api-types/src/sponsor-report.ts:63` takes the earlier day in the same way.
- **Must preserve:** "Data through" 31 December for a past year and the last processed day for a running one, pinned by the two "the page printed names the channel and the last day of its data" tests in `apps/web/src/year-report-page.test.ts`.
- **Do not touch:** `lastDayOf` and `yearDaysOf`. The API reads Google over those days, and the heading's "2026 through Dec 24" comes from them and predates this branch.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-680/repro/vitest.config.ts --root .`. One of its two tests fails now, and both passed with this fix in a scratch copy.

## Reviewed and Dismissed

- held: a second sheet in Chrome, attack 1. 220 prints ran.
- held: a figure cut or lost at very large amounts, attack 2. With 6 or 9 metrics, a revenue of 24 characters such as "UZS 1,262,193,167,993.45" runs about 10 px past its card's border on A4, into the gap, and stays whole and legible. That is more than a trillion UZS in one year, a size chosen for the attack.
- held: a second sheet in Firefox, attack 3. 24 prints ran.
- held: an open popup on the sheet, attack 4. Three prints per state ran. The press on the Year select was not confirmed to have opened its list.
- held: the app's own Dark theme, attack 5. The page was printed with `data-theme="dark"`.
- held: a change to the sponsor report's print, or to the video list's or a video page's, attack 7. Base and head gave the same PDF streams.
- held: two presses, and a press while a save is out, attack 9. The page ran in happy-dom.
- held: the button clipped or over the heading on screen, attack 10. 48 page loads ran.
- cleared: the new `channel` prop landing at another time than `channelId` did: `apps/web/src/App.tsx:790`, `shownChannelId` is `channelOnView`'s own id, and `App.tsx` is the component's only caller.
- cleared: a failed event stopping the print: `apps/web/src/analytics.ts:31`, `track` waits on nothing, and does nothing with no client.
- cleared: a press with no report to print: `apps/web/src/YearReport.tsx`, the button renders only with `report && chosen`, the same condition as the cards.
- not run: Safari's print. It was not driven in this pass, so nothing here speaks for its page count or its margins.
- not run: landscape paper. The ticket names A4 and Letter with no orientation, and every print here was portrait.

## Verdict

Two breaks, both LOW, both follow-ups. No MEDIUM or higher break was proven, so this pass does not block the merge.
