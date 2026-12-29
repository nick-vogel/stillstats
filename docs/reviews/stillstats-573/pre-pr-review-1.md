# Pre-PR review: stillstats#573 Phone video list rows (adversarial)

**Branch:** `stillstats-573-phone-video-list-rows` vs `origin/main` (merge-base `ac90f21941049f202b7959a6f0dc64212913aea0`, Merge pull request #581 from nick-vogel/stillstats-570-phone-controls-bar)  
**Reviewed at:** HEAD `0e4c71b3645c160e600a49dda8c463a26e4d03b3` (stillstats#573 Fix 40rem focusout timing, clear silent phone sort, and split tests), 0 uncommitted changes, 14 files total, +2161 / −128  
**Reviewed against:** [stillstats#573](https://github.com/nick-vogel/stillstats/issues/573), [parent #568](https://github.com/nick-vogel/stillstats/issues/568) (video list, breakpoint, tracking and flags), `docs/research/filters-and-controls.md` (C, Videos), ADR 0017, AGENTS.md, repository and global review rules  
**Date:** 2026-12-19  
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                                                 | Method                                                                                                                                                    | Result                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout                                              | Checked origin, root instructions, merged remote project branches, merge-base, history, clean status and commit objects                                   | Stillstats, no merged project branch, three commits                                                                                                                                                                                                                                                                                                         |
| Surface                                               | Read the base diff and searched for callers                                                                                                               | `apps/site/test/screenshot/browser-walk.ts` and, in `apps/web/src/`, `App.tsx`, `ControlsBar.tsx`, `PhoneVideoList.tsx`, `VideoList.tsx`, `app.css`, `components.test.ts`, `heading-hold.ts`, `phone-video-list-chunk-error.test.ts`, `phone-video-list-helpers.test.ts`, `phone-video-list.test.ts`, `phone-video-list.ts`, `video-list.ts`, `viewport.ts` |
| Focused suites                                        | Vitest with repository config, global setup and cache disabled. Three phone video suites plus phone controls bar, heading hold, components and video list | 534 passed in 7 files                                                                                                                                                                                                                                                                                                                                       |
| Browser setup                                         | Vite built HEAD into a temporary directory. Ran Chrome against that build and repeated the preserved probe against the existing build                     | Same five breaks on the walk's paid sample channel. No live channel, full browser walk or iOS VoiceOver run                                                                                                                                                                                                                                                 |
| 1. Default sort in a locale with long dates           | Chrome `date`, pt-BR at 320 and 375, measure painted text using a Range                                                                                   | Broke at both widths                                                                                                                                                                                                                                                                                                                                        |
| 2. Metric notes under three sorts                     | Chrome `notes`, open every disclosure and compare the same list at 720                                                                                    | Broke for stored history and revenue                                                                                                                                                                                                                                                                                                                        |
| 3. Longest default sort option                        | Chrome `direction`, measure loaded text and inspect closed select screenshot                                                                              | Broke at 320                                                                                                                                                                                                                                                                                                                                                |
| 4. User moves focus during first phone download       | Chrome `focus`, pause the module request across 40rem                                                                                                     | Broke                                                                                                                                                                                                                                                                                                                                                       |
| 5. Stretched link at the row edges                    | Chrome `link`, hit-test inside both borders and through the title                                                                                         | Broke at both edges                                                                                                                                                                                                                                                                                                                                         |
| 6. Hidden column and sort announcement after resizing | Phone list tests for Watch hours reset, silent selection and repeated desktop sorts                                                                       | Held                                                                                                                                                                                                                                                                                                                                                        |
| 7. Page, filters, breakpoint and flag                 | Phone list and controls bar tests for both resize directions, exactly 640, 720, 1440 and flag off                                                         | Held                                                                                                                                                                                                                                                                                                                                                        |
| 8. Sort and disclosure event counts                   | Ordinary sort, history sort, expand, collapse and Escape in phone list tests                                                                              | Held                                                                                                                                                                                                                                                                                                                                                        |
| 9. Missing data and restricted metrics                | Helper tests for awaiting processing, revenue only, loading history, Views off and post-publish windows                                                   | Held                                                                                                                                                                                                                                                                                                                                                        |
| 10. Failed phone module and failed sort read          | Chunk error suite plus blocking the videos request after a phone selection in Chrome                                                                      | Held                                                                                                                                                                                                                                                                                                                                                        |
| 11. Pager focus                                       | Phone list Next page and heading hold tests                                                                                                               | Held                                                                                                                                                                                                                                                                                                                                                        |
| 12. Changes to the desktop data path                  | Compare the extraction of the date, metric and visibility helpers and inspect shared callers                                                              | Cleared                                                                                                                                                                                                                                                                                                                                                     |
| Fix audit                                             | Temporary CSS rules in Chrome for 1, 3 and 5. Traced note and focus ownership for 2 and 4                                                                 | Dates fit, complete label visible, both edge hits reached the anchor. No production edits                                                                                                                                                                                                                                                                   |

**Overall:** The default phone list can overflow, and it drops explanations for the figures it shows. Fix those two regressions before merging. Three narrower interaction and legibility problems remain.

### Reproduction

From the repository root with the app fonts installed, build once and run the probe. It uses the browser walk's sample API and headless Chrome on macOS, or the executable at `CHROME_PATH`. Each probe prints its own result. Exit 1 means at least one broke.

```sh
VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build
node docs/reviews/stillstats-573/repro/phone-list.ts
```

Attribution below uses `git show` at the merge-base and `git log --reverse -S` from there to HEAD. The two introducing commits are `b066bb3c` (stillstats#573 On a phone, read the video list as rows with Sort by) and `f95b0e44` (stillstats#573 Address review pass 1 findings and stabilize lazy phone list tests).

## Confirmed Issues

### 1. The default publish date pushes the page past both phone widths — MEDIUM

- **Location:** `apps/web/src/app.css:2085–2098`, `apps/web/src/PhoneVideoList.tsx:82–89`
- **Attribution:** Introduced. The base renders dates inside the scrolling table at `VideoList.tsx:827`. The search for `.video-list-phone-sort-figure {` first finds the phone constraint in `b066bb3c`.
- **Real-world trigger:** Open Videos on a phone with Brazilian Portuguese date formatting. Published is the default sort.
- **Evidence:** The figure combines `flex: 0 0 auto`, `max-width: 45%` and `white-space: nowrap`. The walk checks the box edge at `apps/site/test/screenshot/browser-walk.ts:10124`. Text can paint beyond that box.
- **Failure mode:** On the sample's first row, “11 de out. de 2026” ended at 357.61 CSS px in a 320 px viewport and 387.86 in a 375 px viewport. Document widths grew to 358 and 388 respectively.
- **Recommended fix:** Allow normal wrapping and `overflow-wrap: anywhere` on the phone sort figure. With those rules the same text ended at the row edges, 300 and 355, with no page overflow.

**Remediation brief**

- **Design intent:** Keep a full localized figure beside the title. Long dates can wrap at spaces. An unbroken number also needs a way to fit.
- **Full surface:** Change the figure rule at `apps/web/src/app.css:2085`. Check the partial span at `apps/web/src/PhoneVideoList.tsx:85` and extend the walk at `apps/site/test/screenshot/browser-walk.ts:10051,10124` to measure actual text bounds in a long-date locale. Restore the locale after the check.
- **Must preserve:** Keep the title column, numeric alignment, partial counts and muted processing state. Keep the date formatter in `video-list.ts:482–487` shared with the table and retention. Retain `phone-video-list-helpers.test.ts` and the two phone widths in the walk.
- **Do not touch:** Desktop scrolling or shared formatters (dismissal 12). Clipping the overflow would still lose the date.
- **Proof:** `node docs/reviews/stillstats-573/repro/phone-list.ts`, both `date` lines after the build above.

### 2. Moving a figure out of the disclosure drops its explanatory note — MEDIUM

- **Location:** `apps/web/src/phone-video-list.ts:163–165,194–221`, `apps/web/src/PhoneVideoList.tsx:82–102,125–141`
- **Attribution:** Introduced. Base `VideoList.tsx:788–804` hands every displayed heading its note. The search for `const sortFigure = figureOf` leads to `b066bb3c`.
- **Real-world trigger:** A paid creator checks the history cutoff under Last 28 days, or sorts by Revenue with the source breakdown hidden.
- **Evidence:** `figureOf(sortColumn, false)` discards the note. The metadata object for impressions keeps only the label, text and partial count. Only `remaining` renders a toggletip.
- **Failure mode:** After expanding all sample rows, Published and Impressions sorts had no “About the stored history”. Revenue sort lost both that and “About this revenue”. At 720 the same data offered both controls for all three sorts. A partial count alone does not identify the first or newest stored day.
- **Recommended fix:** Derive the phone list's notes once from its visible columns and the real heading context using `listHeadingOf`. Render each applicable toggletip once next to the sort control, outside its label and the row links. Remove per-row copies when moving them there.

**Remediation brief**

- **Design intent:** History dates belong to the whole list, including partial coverage (ADR 0017). The revenue explanation follows Other when sources show and Revenue when hidden. Neither depends on which value is prominent in a row.
- **Full surface:** Keep the conditions from `apps/web/src/VideoList.tsx:907–916,959` and `apps/web/src/card-notes.ts:38–62`. Use `PhoneVideoList.tsx:207–223` for the one set of controls. Update the detail render at lines 125–141 and discard obsolete per-figure note plumbing in `phone-video-list.ts:99–104,139,155,163–186,194,221`. Cover the phone branch alongside `heading-notes.test.ts:312,425,442` or in `phone-video-list.test.ts:290`.
- **Must preserve:** The actual history cutoff and start text, CTR-only fallback, source visibility, no revenue note without reported revenue, and the existing names, Escape and focus behavior of `Toggletip.tsx`. Use the real conditions even when rows have missing values. Keep labels and numbers intact in `phone-video-list-helpers.test.ts`. Avoid presenting notes for unavailable data or duplicate controls for each row.
- **Do not touch:** The option builder forces the Other wording at `phone-video-list.ts:76` for sort labels alone. Keep that separate and preserve event counts (dismissal 8).
- **Proof:** `node docs/reviews/stillstats-573/repro/phone-list.ts`, all three `notes` lines after rebuilding.

### 3. The longest sort direction ends in an ellipsis at 320 px — LOW

- **Location:** `apps/web/src/PhoneVideoList.tsx:215–222`, `apps/web/src/app.css:2025`
- **Attribution:** Introduced. Base `VideoList.tsx:803–810` uses heading buttons. Searching for `className="video-list-sort"` first finds the native phone sort in `b066bb3c`.
- **Real-world trigger:** Choose Subscribers gained, highest first on a 320 px phone with the app fonts.
- **Evidence:** The shared native select reserves space for the chevron and uses `text-ellipsis`. The phone rule sets only `max-width: 100%`.
- **Failure mode:** Chrome displayed “Subscribers gained, highest fir...” in the closed control. The label needed 230.40 CSS px with 229.2 available. The order is still understandable, limiting the impact.
- **Recommended fix:** Scope `padding-inline-start: 0.5rem` to `.video-list-sort select`. Chrome then had 234 px and the entire option was visible.

**Remediation brief**

- **Design intent:** The closed picker shows the figure and direction without opening it. The native picker announces the choice.
- **Full surface:** Change `apps/web/src/app.css:2025` for the instance at `PhoneVideoList.tsx:216`. Extend `apps/site/test/screenshot/browser-walk.ts:10066,10124` to compare available text space with the longest rendered choice. Reading the option text alone misses clipping.
- **Must preserve:** Keep the right chevron clearance, full label, native control, focus ring and font size. If fallback fonts still clip, provide room for the wording without hiding it. Keep the sort and notice cases in `phone-video-list.test.ts:171–249`.
- **Do not touch:** Shared `ListSelect.tsx`, other native selects or event dispatch (dismissal 8).
- **Proof:** `node docs/reviews/stillstats-573/repro/phone-list.ts`, `direction` after rebuilding. The check combines text width and a change in the rendered control when ellipsis is disabled.

### 4. A delayed phone download takes focus back from the user's next control — LOW

- **Location:** `apps/web/src/VideoList.tsx:827–861`, `apps/web/src/PhoneVideoList.tsx:201–205`
- **Attribution:** Introduced. The base table at `VideoList.tsx:750–757` never schedules focus restoration. Searching for `restoreSortFocus.current` finds the deferred transfer in `f95b0e44`.
- **Real-world trigger:** With a sort heading focused, narrow the screen for the first time on a slow connection and move to Videos per page before the phone rows arrive.
- **Evidence:** Focus changes update `sortControlFocused.current`. The lazy child's layout effect reads the separate `restoreSortFocus.current` and calls `sortSelect.current?.focus()`.
- **Failure mode:** With the phone request paused, Chrome confirmed focus on page size. Releasing the request moved focus to Sort by without another user action.
- **Recommended fix:** Cancel any queued restore on a subsequent focus-in elsewhere and when returning to wide layout. Consume the pending request once on mount and guard against displacing a live focused control, as the refusal path already does.

**Remediation brief**

- **Design intent:** Transfer focus only while the disappearing sort control still owns it. A later explicit focus choice wins even if the new target then blurs.
- **Full surface:** Update the listener and layout change at `apps/web/src/VideoList.tsx:827–829,852–869` and the consumer at `PhoneVideoList.tsx:201–205`. Extend `phone-video-list.test.ts:414` or the walk at `apps/site/test/screenshot/browser-walk.ts:10264` with a delayed first import.
- **Must preserve:** Both immediate directions and the cold transfer when focus falls to the body, null-related-target handling and cleanup, and the error and refusal backstops in `phone-video-list-chunk-error.test.ts` and `VideoList.tsx:662–670`. A failed import or second resize must not leave a restore queued for a later visit.
- **Do not touch:** Pager landing (dismissal 11) or the shared viewport subscription (dismissal 7).
- **Proof:** `node docs/reviews/stillstats-573/repro/phone-list.ts`, `focus` after rebuilding.

### 5. Taps inside the top and bottom of a collapsed row miss its link — LOW

- **Location:** `apps/web/src/app.css:2041–2059,2079–2083`
- **Attribution:** Introduced. Base `VideoList.tsx:263–285` handles the whole table row. Searching for `.video-list-phone-summary` finds the phone overlay boundary in `f95b0e44`.
- **Real-world trigger:** Tap just inside either divider on a collapsed phone row.
- **Evidence:** The list item owns `padding-block: 0.75rem`, while the inset link covers only its positioned summary child.
- **Failure mode:** Chrome hit the list item four pixels inside each edge. At the same horizontal position 18 pixels down it hit the video link. The outer strips fail `card-is-one-link`.
- **Recommended fix:** Give the positioned summary the vertical padding on real collapsed rows. Keep the original spacing on placeholders and expanded rows. In Chrome, transferring the padding put both probes on the anchor.

**Remediation brief**

- **Design intent:** The collapsed row has one destination and an independent disclosure. Expanded details remain outside the navigation target.
- **Full surface:** Scope the padding transfer at `apps/web/src/app.css:2041,2055` to real collapsed summaries in `PhoneVideoList.tsx:67–73,107–125`. Extend the hit test at `apps/site/test/screenshot/browser-walk.ts:10141` with both edges.
- **Must preserve:** Keep the single title link, modified clicks, raised 44 px disclosure, expanded toggletips, marked background, and placeholder spacing in `PhoneVideoList.tsx:151` and `VideoList.tsx:336`. Keep disclosure behavior in `phone-video-list.test.ts:250–352`. Verify expanded details still take their own clicks.
- **Do not touch:** Desktop click handling or pager navigation (dismissals 12 and 11).
- **Proof:** `node docs/reviews/stillstats-573/repro/phone-list.ts`, `link` after rebuilding.

## Reviewed and Dismissed

- held: 6. Hiding Watch hours restored newest first and populated the polite notice. A later table sort announced the previously selected option.
- held: 7. Page two, traffic source, minimum, format and sort survived both transitions. Flag off and 40rem up kept the table in the focused suites.
- held: 8. The ordinary sort sent one event and Impressions sent the existing pair. Disclosure toggles sent none and Escape restored focus.
- held: 9. The helper suite covered restricted columns, awaiting processing, missing history during loading and the active Views exception.
- held: 10. The simulated module error retained the shell and reload alert. Blocking the phone sort request in Chrome put focus on the refusal alert.
- held: 11. Next page focused the named phone list on page two. The heading hold suite passed for the shared landing calculation.
- cleared: 12. `apps/web/src/video-list.ts:482–498,566,685` keeps the date in the same position with the same formatter and exports the existing metric and visibility functions. The three component-test callers use the renamed callback. These pure functions own no async work or separate failure path.

## Verdict

0 CRITICAL, 0 HIGH, 2 MEDIUM, 3 LOW. Findings 1 and 2 block merge. Findings 3 through 5 are follow-ups.

## Remediation (2026-12-19)

| Finding    | Commit                                                                                                   | Proof                                                                                                                                                                                                                                                       | Comments added | Verify verdict |
| ---------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | -------------- |
| 1 (MEDIUM) | `4f4f9f84` stillstats#573 pre-PR review 1 finding 1: allow localized phone sort figures to wrap          | red to green: `node docs/reviews/stillstats-573/repro/phone-list.ts` (`date` at 320 and 375), plus pt-BR range bounds in `pnpm test:browser`                                                                                                                | 0              | fixed          |
| 2 (MEDIUM) | `2d4c5b26` stillstats#573 pre-PR review 1 finding 2: render phone list heading notes once beside Sort by | red to green: `node docs/reviews/stillstats-573/repro/phone-list.ts` (`notes` across `-publishedAt`, `-impressions`, `-estimatedRevenue`) and 3 new tests in `phone-video-list.test.ts` plus `phone-video-list-helpers.test.ts` and `heading-notes.test.ts` | 0              | fixed          |
| 3 (LOW)    | deferred                                                                                                 | in end report                                                                                                                                                                                                                                               | 0              | deferred       |
| 4 (LOW)    | deferred                                                                                                 | in end report                                                                                                                                                                                                                                               | 0              | deferred       |
| 5 (LOW)    | deferred                                                                                                 | in end report                                                                                                                                                                                                                                               | 0              | deferred       |

## Approach decisions

- Localized sort figure overflow: removed `white-space: nowrap` and added `overflow-wrap: anywhere` on `.video-list-phone-sort-figure` so long localized dates wrap at spaces and unbroken values never push past `max-width: 45%`, without touching shared formatters.
- Phone list heading notes: derived once via `phoneListNotesOf(shownColumns, headingNotes)` over `listHeadingOf` (mirroring desktop `VideoList.tsx` `headingNotes` and `card-notes.ts`) and rendered once in `.video-list-phone-notes` (with `position: relative; z-index: 0` mirroring `.card:has(> dt > .card-info)`) beside `.video-list-sort` in `.video-list-phone-toolbar` (`flex-wrap: wrap` with `flex: 1 1 18rem` on `.video-list-sort` so the select keeps its full width at 320px and 375px), removing per-row note copies from `PhoneVideoRow`.
