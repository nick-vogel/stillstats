# Pre-PR review: stillstats#679 Choose the Year report's metrics, with eight more to pick from

**Branch:** `stillstats-679-year-report-checklist` vs `origin/main` (merge-base `6085947137a7fdb993f7d92fd005c93ef4e2283b`, "Merge pull request #685 from nick-vogel/stillstats-677-year-report-page")
**Reviewed at:** HEAD `8bac38e8905b1241aaab26ca7c58972e59fae058` (stillstats#679 Say in the privacy policy that the Year report's metric choice is stored) + 0 files with uncommitted changes, 17 files total, +1905 / −149
**Reviewed against:** stillstats#679 and its draft strings, the parent epic stillstats#675, #677, #680, #681, #682, PR #686's body, the approved mockup the epic names (its checklist and its Views note), `AGENTS.md`, `.claude/rules/`, the global rules, and the Approach decisions of the #677 and #678 reviews. No prior review doc for this issue.
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6, 2 code-review agents + 1 test-audit agent + verify pass (`--fresh`)

PR #686 was already open when this review ran. Local runs used Node 26.3.0, while the repository pins 24. CI is green on this HEAD.

## What was verified and how

| Check                                                            | Method                                                                                                              | Result                                                                          |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Types, lint                                                      | `pnpm typecheck`, `pnpm lint`                                                                                       | Pass (94 warnings, 2 infos, not compared with the base)                         |
| Full suite                                                       | The whole suite in two parallel shards, in a scratch checkout at HEAD                                               | 323 files, 8,279 passed, 1 expected fail                                        |
| Full browser walk                                                | `pnpm test:browser` in the same scratch checkout                                                                    | Pass                                                                            |
| Private terms                                                    | `node scripts/check-private-terms.mjs --range origin/main..HEAD`                                                    | Exit 0                                                                          |
| CI on PR #686 at this HEAD                                       | `gh pr checks 686`                                                                                                  | Every check that ran passed                                                     |
| Rows of cards at 1, 2, 3, 4, 5, 7 and 11 metrics                 | The Year report walk steps with 4 and 7 added, in Chrome, at 1280, 728 and 390px, light and dark                    | Every row full, no sideways scroll, one card alone takes half the row at 1280px |
| Focus when the screen crosses 40rem                              | Scratch step in Chrome, 1440x900 to 720x450 and back, checklist closed and open                                     | **Fails** both ways, finding 1                                                  |
| Averages of a year with no views                                 | `repro/averages-with-no-views.test.ts`                                                                              | **Fails**, finding 2                                                            |
| New tests against the base                                       | Test audit: 58 new cases, none green at the base                                                                    | Pass                                                                            |
| New tests against broken code                                    | Test audit: 70 mutations at HEAD                                                                                    | 61 red, 9 survived, finding 3                                                   |
| Saves: order, rollback, channel switch, reopened page            | The hook driven in happy-dom, plus the mutations above                                                              | Correct in every order tried                                                    |
| A tick adds no query                                             | The page test compares every request after a tick with the one `PUT`                                                | Holds                                                                           |
| Defaults, and none stored on open                                | Page tests and mutations for revenue, no consent, outside the Partner Program                                       | Hold                                                                            |
| Views note dates                                                 | Table tests on each side of both dates, and mutations of each bound                                                 | Hold                                                                            |
| `DateRangePicker` after the `PickerField` extraction             | Class strings compared, its tests and its walk steps                                                                | Unchanged                                                                       |
| First-load JavaScript, with the fixes for findings 1, 2, 4 and 5 | `apps/web/test/initial-javascript.test.ts`                                                                          | Pass                                                                            |
| Recommended fixes                                                | Applied in a scratch copy: types, lint, all 6 repro tests, 9 web test files (622 tests), the Year report walk steps | Pass                                                                            |
| Not run                                                          | `test:tooling` and `test:evals` locally                                                                             | Green in CI                                                                     |
| Not run                                                          | VoiceOver, a real phone, YouTube's own totals on staging                                                            | Nick's steps on #681                                                            |

**Overall:** The checklist, the saves, the eight metrics, the Views note and the card layout do what the ticket asks. Two defects need a fix before the merge: keyboard focus is lost when the window crosses the size that swaps the panel for the sheet, and both average cards show a false fall for a year with no views. The repository has already solved each one elsewhere. Several stated rules also have no test that can fail. All three fixes are small.

## Approach decisions

- **Focus across the 40rem swap.** A control that remounts when a media query flips notes during render whether it held focus, and a layout effect refocuses its new trigger. Precedent: `apps/web/src/DateRangePicker.tsx:298-312` (`67fb2628`) and `FormatControl` in `apps/web/src/ControlsBar.tsx`.
- **An average with no views keeps its change line empty** (`change: null`), and the card's own "0:00" or "0%" stays. Precedent: `apps/web/src/channel-summary.ts`, the two average cards (`b6c079ba`, stillstats#278).
- **Saves** go through one module-level queue for each channel, and a failed newest save shows the last choice the server took. Findings 3 and 4 keep this.
- **Full dates keep the reader's own calendar** (`longDateOf`), carried from stillstats#677. The Views note follows it.

## Confirmed Issues

### 1. The Metrics field drops keyboard focus when the window crosses the size that swaps the panel for the sheet — MEDIUM

- **Location:** `apps/web/src/YearMetrics.tsx:63-80`
- **Attribution:** introduced. The file is new in `86e56175` (stillstats#679 Add the Year report's metrics checklist and the eight other metrics).
- **Real-world trigger:** a keyboard user on a laptop zooms to 200% to read the page (1440x900 becomes 720x450), or a tablet is turned. The same defect on the date range field was rated MEDIUM and fixed in stillstats#608.

**Evidence**

```tsx
{wide ? (
  <Popover open={panel.open} onOpenChange={panel.setOpen}>
    <PopoverTrigger {...trigger} />
    ...
) : (
  <button {...trigger} type="button" ref={sheet.button} ... />
)}
```

**Failure mode** — the two branches are different components, so the crossing unmounts the button. Measured in Chrome, as the focused element before, at 720x450, and back at 1440x900:

```
checklist closed | BUTTON Metrics, 3 of 11 | BODY | BODY
checklist open   | INPUT                   | BODY | BODY
```

With the checklist open, the crossing also closes it, and the ticket asks that closing it returns focus to the button.

**Recommended fix**

```diff
-import { useId } from 'react'
+import { useId, useLayoutEffect, useRef } from 'react'
@@
   const count = metricCountOf(chosen)
 
+  const field = useRef<HTMLDivElement>(null)
+  const wasWide = useRef(wide)
+  const refocusTrigger = useRef(false)
+  if (wasWide.current !== wide && (open || field.current?.contains(document.activeElement))) {
+    refocusTrigger.current = true
+  }
+  useLayoutEffect(() => {
+    wasWide.current = wide
+    if (!refocusTrigger.current) return
+    refocusTrigger.current = false
+    field.current?.querySelector<HTMLButtonElement>('[data-slot="year-metrics-trigger"]')?.focus()
+  }, [wide])
+
@@
-      <PickerField label={yearReportText.metrics} triggerId={triggerId} className="year-field">
+      <PickerField
+        ref={field}
+        label={yearReportText.metrics}
+        triggerId={triggerId}
+        className="year-field"
+      >
```

With it, Chrome keeps focus on the Metrics button in all four crossings.

**Remediation brief**

- **Design intent:** `usePickerPanel` picks a popover from 40rem by 40rem up and a modal sheet below. Each has its own open state, and `useOptionsSheet` closes the one whose screen is gone, so a crossing always closes the checklist. The button stays on the page in both, so focus belongs on it whenever the crossing took focus from the field or its checklist.
- **Full surface:** `apps/web/src/YearMetrics.tsx` alone. `PickerField` already takes a `ref`. Add both tests of `repro/metrics-field-focus.test.ts` to `apps/web/src/year-report-page.test.ts`. happy-dom reports a media query change only from the second size on, so keep the extra 1441px step.
- **Must preserve:** a crossing closes an open checklist. Focus on another control stays where it is, as the closed branch checks that the field holds focus. Escape, Close and Done give focus back (`year-report-page.test.ts`, "the Metrics checklist by keyboard"). Nothing reads `document` on the first render. When the button is gone, `querySelector` finds nothing and the effect does nothing.
- **Do not touch:** `useOptionsSheet`, which other screens share, and `DateRangePicker`, which keeps its picker open across the crossing on purpose.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-679/repro/vitest.config.ts --root . metrics-field-focus` fails 2 of 2 now and passes with the fix.

### 2. Both average cards show a false fall for a year with no views — MEDIUM

- **Location:** `apps/web/src/year-report.ts:429`, for the figures at `:292` and `:297`
- **Attribution:** introduced. `git log --oneline -S'averageViewedChangeOf' 60859471..HEAD -- apps/web/src/year-report.ts` names `86e56175`.
- **Real-world trigger:** a small channel picks the new year in its first days, before its first view, with views on the same days of the year before. A dormant channel meets it for a whole year. stillstats#278 rated the same defect LOW on the channel summary. It is MEDIUM here because the card states a change that did not happen, and the repository now has a rule against it that this page does not follow.

**Evidence**

```ts
change: changeLineOf(yearBeforeTotalsOf(answer), change, locale),
```

The change helpers check only the earlier year's views: `earlierOf: ({ views, averageViewDuration }) => (views === 0 ? null : averageViewDuration)`.

**Failure mode** — with 0 views in 2026 and 900 in 2025:

```
Average view duration    "−3:00"     "180 seconds shorter than 2025 through Dec 28"
Average view percentage  "−42.5 pt"  "Down 42.5 points on 2025 through Dec 28"
```

A year with no views has no average, so there is nothing to subtract.

**Recommended fix**

```diff
   changeOf(current: number, before: YearTotals | undefined): ChangeFigure
+  perView?: true
 }
@@
     changeOf: averageViewDurationChangeOf,
+    perView: true,
@@
     changeOf: averageViewedChangeOf,
+    perView: true,
@@
-  { figureOf, textOf, changeOf }: YearFigure,
+  { figureOf, textOf, changeOf, perView }: YearFigure,
@@
-      change: changeLineOf(yearBeforeTotalsOf(answer), change, locale),
+      change:
+        perView && answer.selected.totals.views === 0
+          ? null
+          : changeLineOf(yearBeforeTotalsOf(answer), change, locale),
```

**Remediation brief**

- **Design intent:** a change is the difference of two figures that both exist (ADR 0013, stillstats#278). With no earlier figure the line is an en dash. With no figure of its own, the line is empty and `MetricCard` keeps its place.
- **Full surface:** `figureCardOf`, the `YearFigure` interface and the two average entries of `figures`, all in `apps/web/src/year-report.ts`. Add the two cases of `repro/averages-with-no-views.test.ts` to `apps/web/src/year-report.test.ts`.
- **Must preserve:** the en dash when only the year before has no views, "Too new" and "Unavailable" for a year with views, and every other metric's change with zero views, such as "−900 (−100%)" for views. The card's own "0:00" and "0%" and the rows stay. Dropping "Too new" and "Unavailable" on these two cards for a year with no views is intended, as the channel summary does.
- **Do not touch:** `averageViewDurationChangeOf` and `averageViewedChangeOf`, which the channel summary shares.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-679/repro/vitest.config.ts --root . averages-with-no-views` fails 2 of 2 now and passes with the fix.

### 3. Several stated rules of the checklist and its saves have no test that can fail — MEDIUM

- **Location:** `apps/web/src/year-report-page.test.ts:605`, `:676` and `:772`, `apps/web/src/year-report.test.ts:428`, `apps/site/test/screenshot/browser-walk.ts:8203`
- **Attribution:** introduced, in `86e56175`.
- **Real-world trigger:** none today, since the code is right. A later change can break these rules with a green suite.

**Evidence and failure mode** — each change below was made in a scratch checkout, and every test of the two files stayed green:

| Rule                                                               | Change that no test caught                           |
| ------------------------------------------------------------------ | ---------------------------------------------------- |
| Two fast ticks that both fail go back to the stored choice         | Go back to the choice on screen before the last tick |
| Two fast ticks, the first saved and the second not, keep the first | Drop `stored` when a newer choice is out             |
| The failure shows in the checklist or in the bar, never both       | Drop `!open` in `YearMetrics.tsx:93`                 |
| The failure text goes at the next change                           | Keep it until that change's save lands               |
| A wide screen opens the panel                                      | Always open the sheet                                |
| A wide, short window opens the sheet                               | `useWideViewport` in place of `usePickerPanel`       |
| Net subscribers falling to exactly zero keep a percent             | `current > 0` in place of `current >= 0`             |

The walk has an eighth gap: it stores 1, 2, 5 and 11 metrics, and none of these uses the rule that sets the first four cards two to a row. With that rule reduced to one card, the walk with 4 and 7 added fails on both counts, and no other count notices.

**Recommended fix** — `git apply docs/reviews/stillstats-679/repro/test-gaps.patch`

**Remediation brief**

- **Design intent:** the page keeps `stored`, the last choice the server took, and `picked`, the newest one while its save is out. Rollback always returns to `stored`, so only two overlapping saves can tell a right rollback from a wrong one.
- **Full surface:** the three test files the patch changes. It adds cases, and extends "a failed save puts the choice back" and "the $place opens on its first box", whose title now names the size.
- **Must preserve:** every existing assertion. The patch removes none.
- **Do not touch:** product code.
- **Proof:** the patched files pass at HEAD (99 tests), and each of the seven changes in the table turns one case red. Run `pnpm exec vitest run apps/web/src/year-report-page.test.ts apps/web/src/year-report.test.ts`, and `pnpm test:browser` for the walk.

### 4. A save that fails after the creator leaves the page is never reported — LOW

- **Location:** `apps/web/src/year-report-choice.ts:115`
- **Attribution:** introduced, in `86e56175`.
- **Real-world trigger:** tick a box, open another screen before the save answers, and the save fails. It needs a failed request within one round trip, hence LOW.

**Evidence** — the queue outlives the page, but the failure goes only to the state of the page that sent it:

```ts
void savesOf(channelId)(() => saveChoice(channelId, metrics)).then((failure) =>
  change(channelId, (current) => {
```

**Failure mode** — the page opened again shows the old choice and says nothing. The epic asks that a failed save "puts the old choice back and says so".

**Recommended fix** — `git apply docs/reviews/stillstats-679/repro/finding-4.patch`. It keeps the newest failure of a page that is gone, and the next read of that channel's choice shows it once.

**Remediation brief**

- **Design intent:** saves are the module's, so a page opened again waits for them. A failure nobody saw belongs beside them. A failure the page showed must not show again on the next visit, so only a page no longer on screen records one.
- **Full surface:** `apps/web/src/year-report-choice.ts` alone. Add the first test of `repro/choice-failures.test.ts` to `apps/web/src/year-report-page.test.ts`.
- **Must preserve:** the order of saves, the rollback to `stored`, and a later save that lands clearing an earlier failure. A reload loses the record, which is accepted.
- **Do not touch:** the sponsor report's checklist, which has the same gap and is outside this ticket.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-679/repro/vitest.config.ts --root . choice-failures -t 'after the page is left'` fails now and passes with the fix.

### 5. An old refusal shows again while the choice is being read again — LOW

- **Location:** `apps/web/src/year-report-choice.ts:87-103` and `:128`
- **Attribution:** introduced, in `86e56175`.
- **Real-world trigger:** the read of one channel's choice is refused, the creator switches to another channel and then back. It lasts one round trip, hence LOW.

**Evidence** — nothing clears `refused` when a new read starts:

```ts
refusal: !known && refused?.read === read ? refused.message : null,
```

**Failure mode** — the page says "Reading the year report failed: internal" while the new read is out, then shows the cards.

**Recommended fix**

```diff
-    return latestOnly(
+    const forget = latestOnly(
@@
       (message) => setRefused({ read, message }),
     )
+    return () => {
+      forget()
+      setRefused(null)
+    }
   }, [channelId, read, known])
```

**Remediation brief**

- **Design intent:** a refusal belongs to the read that gave it. Leaving that read ends it, and the page shows its loading places until the next one answers.
- **Full surface:** `apps/web/src/year-report-choice.ts` alone. Add the second test of `repro/choice-failures.test.ts` to `apps/web/src/year-report-page.test.ts`.
- **Must preserve:** an answer that lands after its read was left changes nothing (`latestOnly`), and a refusal stays while its channel and year stay.
- **Do not touch:** the report's own refusal in `YearReport.tsx`, which a new view replaces.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-679/repro/vitest.config.ts --root . choice-failures -t 'after a refusal'` fails now and passes with the fix.

### 6. Comment hygiene — LOW (aggregated)

- `apps/web/src/wide-viewport.ts:37` — "The date range picker opens its desktop panel on a screen" → "The date range picker and the Year report's Metrics field open their desktop panel on a screen". On `:38`, "and its phone sheet on any other" → "and their phone sheet on any other". On `:39`, "The panel stands 509px tall" → "The date range picker's panel, the taller, stands 509px tall".
- `apps/web/src/wide-viewport.ts:47` — "Whether the date range picker opens its desktop panel" → "Whether the date range picker and the Metrics field open their desktop panel"
- `apps/web/src/OptionsSheet.tsx:13` — "and the video list's Filters and Columns (stillstats#574) reuse it, each with its own `useOptionsSheet` and `OptionsSheetButton`." → "and the video list's Filters and Columns (stillstats#574) and the Year report's Metrics (stillstats#679) reuse it, each with its own `useOptionsSheet`."
- `apps/web/src/preferences.ts:430` — "A queue that starts each write to the saved preferences once the one before it has settled" → "A queue that starts each write once the one before it has settled"
- `apps/web/src/YearReport.tsx:42` — "the defaults'" → "the defaults' of a channel with revenue"
- `CONTEXT.md:223` — "every total YouTube's own and never a sum of days (ADR 0013)" → "every total YouTube's own, or for net subscribers one of them less another, and never a sum of days (ADR 0013)"

## Needs Further Investigation

### A. A failed save may be read out again each time the checklist opens or closes

The bar and the checklist each mount their own `role="alert"` (`YearMetrics.tsx:93` and `:128`), and the failure lasts until the next change, so every open and close adds a new alert to the page. Listen with VoiceOver: fail a save, then close and open the checklist twice. If it repeats, keep `role="alert"` only where the message first lands.

### B. A failed save can disable the box that holds focus

With only Views stored, tick Likes, move back to Views while the save is out, and let it fail. Views is the last ticked box again and becomes disabled with focus on it. In happy-dom it keeps focus while disabled. Chrome moves focus off a disabled checkbox, but whether the dialog takes it back was not checked. To settle it, run those steps in Chrome and read `document.activeElement`. The steps must fit in one round trip, so this would be LOW.

## Reviewed and Dismissed

- The Views note writes its dates in the reader's own calendar, so a Thai browser reads 2568 beside bars named 2025. This is the approach recorded on stillstats#677 for full dates.
- The privacy policy's "Last updated" date did not move. PR #686 says Nick has yet to decide it.
- A save that races a disconnect answers 500. Known from stillstats#678 review 2 finding 1, and the PR says so. The page says the change did not save.
- An error code the save does not know reads as "Reading the year report failed: ...". The route sends none, and the sponsor report does the same.
- A choice made in a second tab is overwritten by the next tick in the first. Each save carries the whole list, as the sponsor report's does.
- A page opened again waits without limit for a save that never answers. The preferences' queue does the same, and the browser ends the request.
- The defaults come from the channel's last report while another year is read. Both refusals that change them belong to the channel, not to a year.
- The net subscribers change from a year above zero to exactly zero keeps "(−100%)". The ticket drops the percent only below zero, or from a year before of zero.
- The product event is sent before the save settles. The README says so.
- The full Views note written out in `year-report.test.ts` is not a copy test: each case shows which dates the note names.

## Minor / nits

- The Views note counts a year with days but no views, which has no bar. It matters only when every year before the date had none.
- A year with no views reads "0:00" in its row while the change line above says "No figure for 2025". New wording there is Nick's to choose.
- While loading, the page holds three card places for a channel that then shows two. On a phone it holds the "Data through" line for a past year, which has none, and with `release_phone_controls` off it does not hold that line at all.
- The Metrics control disappears, with focus, when Back lands on a refused year while its sheet is open.
- On a short phone screen, the failure text at the foot of the sheet could cover the box that has focus. Inferred from the stylesheet, not rendered.
- The walk leaves the pointer over the info button. `pointerAway()` in the step's `finally` ends it.
- `fake-api.ts` and `stub-api.ts` open on the newest year, where the API uses `openingYearOf`. Noted on stillstats#677 already.

## Test quality

Tests added: 58 · green against the merge-base: 0 · tautology shapes: 0 · removal tests: 0.

- 70 mutations ran, 61 turned a test red and 9 survived. The patch of finding 3 closes six of the nine and adds the short window case.
- Two survivors stay open and minor: the Metrics field kept on a refused page, and three card places held whatever the choice.
- The ninth is "never on a hover" (`year-report-page.test.ts:812`). The test does not wait out a hover delay, so only an instant popover turns it red. The walk moves a real pointer and waits, and it covers the rule.
- "another member of the channel opens on the choice stored for it" (`:550`) has no second member. "the page opens on the channel's stored choice" says what it proves. The API's tests hold the rule for members.
- Five "no note" cases pass against a stub of the base. Each turns red under a mutation at HEAD, so they stay.

## Before opening the PR

PR #686 is open already.

- **CI readiness:** types, lint, the full suite and the browser walk pass locally, and CI is green on this HEAD.
- **Commit hygiene:** nothing was uncommitted. Commit this doc and its `repro/` folder. Run `pnpm check:private` before the push.
- **Likely reviewer asks:** the two spoken drafts on #679 still wait for Nick, and #681 holds that approval.

## Verdict

**Not ready to merge until findings 1, 2 and 3 are fixed.** Finding 3 changes tests only.

- Before the merge: findings 1, 2 and 3.
- Here or as follow-ups: findings 4, 5 and 6.
- Before the production flip: investigation A, during Nick's VoiceOver check on #681.

## Remediation (2026-12-24)

| Finding       | Commit                                                                                                                                                 | Proof                                                                                                                                                                                                                                                                                                                                                                                                      | Comments added                                   | Verify verdict      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------- |
| 1 (MEDIUM)    | `f503aacd` stillstats#679 pre-PR review 1 finding 1: The Metrics field lost keyboard focus when the window crossed the size that swaps panel and sheet | red to green: `pnpm exec vitest run --config docs/reviews/stillstats-679/repro/vitest.config.ts --root . metrics-field-focus`, and its two cases in `year-report-page.test.ts`. In Chrome against the stub API, focus stays on the Metrics button in all four crossings, checklist closed and open, and stays on the Year select when that holds it. `year-report-page` and `date-range-picker` tests pass | 1, the repro's own, on happy-dom's media queries | proved by execution |
| 2 (MEDIUM)    | `b3518808` stillstats#679 pre-PR review 1 finding 2: Both average cards showed a false fall for a year with no views                                   | red to green: the same command with `averages-with-no-views`, and its two cases in `year-report.test.ts`. The `year-report`, `year-report-page`, `channel-summary` and `card` tests pass                                                                                                                                                                                                                   | 0                                                | proved by execution |
| 3 (MEDIUM)    | `069d080b` stillstats#679 pre-PR review 1 finding 3: Stated rules of the metrics checklist and its saves had no test that could fail                   | each of the seven changes in the table, made on its own in a scratch copy, turns a test of the two files red, and all 104 pass as the code stands. With the card-row rule cut to one card, the walk's metrics step fails at 4 and 7 metrics at 1280px and at no other count                                                                                                                                | 0 new, 2 corrected in the walk                   | proved by execution |
| 4, 5, 6 (LOW) | not worked                                                                                                                                             | outside this pass by its brief. The repro tests of 4 and 5 still fail                                                                                                                                                                                                                                                                                                                                      | none                                             | deferred            |

At `069d080b`: types, lint (94 warnings and 2 infos, the counts of the review) and `pnpm check:private` with its range pass. The full suite passes in three shards (323 files, 8,288 tests, and 1 expected failure), and so does `pnpm test:tooling` (271 tests). The whole `pnpm test:browser` passes, 319 steps, on a copy whose `apps` folder matches the commit. `pnpm test:evals` was not run. Local runs used Node 26.3.0, while the repository pins 24.

Finding 1 has one test beyond its brief: focus on the Year select stays there over the crossing. With a refocus on every crossing, it alone fails.

No fix was critical, high, in a shared core or without an executed proof, so no verify agent ran. The Approach decisions above hold, and this pass adds none.
