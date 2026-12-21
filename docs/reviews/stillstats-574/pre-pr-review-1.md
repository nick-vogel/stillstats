# Pre-PR review: stillstats#574 phone Filters and Columns sheets (adversarial)

**Branch:** `stillstats-574-phone-video-sheets` vs `origin/main` (merge-base `60c40b6785984a2e63ff4414ec079cd5214d3806`, Merge pull request #586 from nick-vogel/stillstats-572-chart-options-sheet)
**Reviewed at:** HEAD `371cc050754d82ed0841652d3fcc1013c3b8d3e1` (stillstats#574 Keep focus and pointer targets stable in Filters), 0 files with uncommitted changes, 14 files total, +880 / -153
**Reviewed against:** [stillstats#574](https://github.com/nick-vogel/stillstats/issues/574) and its acceptance criteria, PR #588, AGENTS.md and `.claude/rules/`
**Date:** 2026-12-19
**Reviewer:** Claude Opus 5.5, adversarial pass

## What was verified and how

| Check                                                                                 | Method                                                                                                                                                                                        | Result                                                                                                                                        |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                                                                    | Read AGENTS.md and `.claude/rules/`, confirmed branch, HEAD `371cc050`, merge base `60c40b67`, clean status, and read all 14 changed files.                                                   | Clean at the requested commit.                                                                                                                |
| Public history                                                                        | `pnpm check:private --range origin/main..HEAD`, `pnpm check:private`, `git diff --check origin/main...HEAD`.                                                                                  | All passed.                                                                                                                                   |
| Branch suites at HEAD                                                                 | Narrowed vitest config over `apps/web/src/phone-*.test.ts`, `phone-chart-options.test.ts`, `chart-options.test.ts` and `apps/web/test/initial-javascript.test.ts`, no Postgres `globalSetup`. | 10 files, 104 tests passed, including the initial JavaScript budget build and the VideoSheets chunk failure case.                             |
| B1: a tap on Columns while the first Filters press is still loading the sheets' chunk | `repro/double-open.test.ts`, with VideoSheets held until both taps land and a tap skipped whenever a modal sheet is open, as Base UI's backdrop would take it.                                | **Broke.** Both Filters and Columns open as modal sheets; Done on the top one leaves Filters open with focus on the Columns button behind it. |
| B2: a tap on Chart options while the first Filters press is still loading             | `repro/double-open-chart.test.ts`, same hold.                                                                                                                                                 | **Broke.** Chart options and Filters are both open.                                                                                           |
| A1: a valid uncommitted minimum, then a visibility change, then Done                  | App render at 375 with `minImpressions=500`, typed 750 without Enter, toggled visibility, closed, reopened.                                                                                   | Held: the visibility read carried 500, and the reopened field read 500.                                                                       |
| A2: Escape from an invalid draft                                                      | Typed `abc` with Enter, pressed Escape in the field.                                                                                                                                          | Held: sheet closed, focus on Filters, no read, no event, reopened field read 500 with no error.                                               |
| A3: Clear from an invalid draft                                                       | `trafficSource` and `minImpressions` set, typed `abc`, pressed Clear source and minimum.                                                                                                      | Held: one read without both, field empty, no error left.                                                                                      |
| A4: Back while the sheet is open over an invalid draft                                | Committed 750, typed `abc`, `history.back()`.                                                                                                                                                 | Held: address and field read 500, no error.                                                                                                   |
| A5: a column switch in the Columns sheet                                              | Toggled the first switch at 320.                                                                                                                                                              | Held: sheet stayed open, focus inside, one `list_column_toggled`.                                                                             |
| A6: resizing to 40rem with Filters open                                               | Opened Filters, focused the field, resized to 640; then the same for Chart options.                                                                                                           | Held: no inert or scroll lock residue; focus lands on the body in both, so Filters matches the Chart options precedent.                       |
| Recommended fix                                                                       | Applied the diff below to a clone of the tree in a temporary folder and ran B1, B2, the 10 branch suite files, Biome and `tsc` there.                                                         | B1 and B2 pass, the 104 tests pass, `tsc` passes, Biome needs only the blank line the diff below already drops.                               |

**Overall:** The sheets keep the promises the ticket's tests name: drafts, the error, Clear, Escape, Back, telemetry and the desktop layout all held under attack. One break: the sheets' code loads only on the first press, and during that load the page under it stays live, so a second tap on Columns or on Chart options stacks two modal sheets and can leave focus outside the one still open. It is LOW, a follow-up rather than a merge blocker.

## Confirmed Issues

### 1. A second tap while the first sheet press is loading stacks two modal sheets - LOW

- **Location:** `apps/web/src/PhoneVideoControls.tsx:9`, `apps/web/src/PhoneVideoControls.tsx:57-66`
- **Attribution:** Introduced. `git show 60c40b67:apps/web/src/PhoneVideoControls.tsx` fails (the file is new), and `git log --oneline -S"import('./VideoSheets.tsx')" 60c40b67..HEAD` names `739df40c` (stillstats#574 Open Filters and Columns beside Videos on phones).
- **Real-world trigger:** A creator on a phone over a slow connection taps Filters for the first time in the session. Nothing appears while the VideoSheets chunk downloads, so they tap Columns, or scroll up and tap Chart options. Both sheets then open, one over the other. LOW, capped: the consequence is a confusing stack and a misplaced focus that Done or Close recovers, with no wrong figures or lost work. Upgrade to MEDIUM if a throttled phone profile (Chrome's Slow 4G preset, in the browser walk or by hand) shows the VideoSheets chunk taking long enough after a first tap for a second one to land.

**Evidence**

```tsx
const VideoSheets = lazy(() => import('./VideoSheets.tsx'))
...
  const [loaded, setLoaded] = useState(false)
  if (!loaded && (filters.open || columnSheet.open)) setLoaded(true)
...
      {loaded && (
        <Suspense fallback={null}>
          <VideoSheets
```

`OptionsSheetButton` (`apps/web/src/OptionsSheetButton.tsx:49`) sets its own sheet open on every press, with no knowledge of any other sheet. Until the chunk lands nothing modal is on the page, so every other opener stays reachable.

**Failure mode** - First Filters press, chunk still loading: `filters.open` is true, no dialog exists. A tap on Columns sets `columnSheet.open` too. When the chunk lands, VideoSheets mounts both `OptionsSheet`s open: `openDialogNames()` reads `['Filters', 'Columns']`. Done on Columns (on top) closes it and Base UI returns focus to the Columns button, which sits behind the Filters sheet still open: the repro reads `focusOutsideOpenSheet: true`. The same happens with Chart options, whose sheet ships with the already loaded charts chunk: `['Chart options', 'Filters']`. This breaks the acceptance criterion "Focus, Tab, Done, Close and Escape behave as Chart options does", since Chart options' sheet arrives with its button and can never stack.

**Recommended fix** - load the sheets with the phone heading, as Chart options' sheet loads with the charts, so a first press opens its modal sheet in the same commit and the backdrop takes any later tap:

```diff
--- a/apps/web/src/PhoneVideoControls.tsx
+++ b/apps/web/src/PhoneVideoControls.tsx
@@
 import type { Visibility } from '@creator-analytics/api-types'
-import { lazy, type ReactNode, Suspense, useState } from 'react'
+import { type ReactNode, useState } from 'react'
 import { OptionsSheetButton, useOptionsSheet } from './OptionsSheetButton.tsx'
 import type { ListControl, Route } from './route.ts'
 import { trafficSourceNameOf } from './traffic-sources.ts'
+import VideoSheets from './VideoSheets.tsx'
 import { columnsGroupLabel, listLabel, minImpressionsLabel } from './video-list.ts'

-// The phone heading loads with the list. Only a press needs the dialog and its fields.
-const VideoSheets = lazy(() => import('./VideoSheets.tsx'))
-
 // Drafts for Nick's word-for-word approval on stillstats#574.
@@
       {loaded && (
-        <Suspense fallback={null}>
-          <VideoSheets
-            choices={choices}
-            filters={filters}
-            columns={columnSheet}
-            filtersLabel={filtersLabel}
-          />
-        </Suspense>
+        <VideoSheets
+          choices={choices}
+          filters={filters}
+          columns={columnSheet}
+          filtersLabel={filtersLabel}
+        />
       )}
```

**Remediation brief**

- **Design intent:** A phone options sheet is modal, so while one is open no other control on the page takes a tap, and focus returns to its opener on closing (`OptionsSheet.tsx` header). That holds only when the sheet's code is on the page by the time its button is: Chart options keeps its sheet in the same lazy chunk as its button (stillstats#572, PR #586). PhoneVideoControls is already a lazy chunk of its own (`VideoList.tsx:116`), so folding VideoSheets into it keeps the Filters fields out of the initial JavaScript while closing the window.
- **Full surface:** `apps/web/src/PhoneVideoControls.tsx:2` (imports), `:8-9` (the lazy and its comment, removed), `:57-66` (the Suspense, removed). `apps/web/src/phone-video-list-chunk-error.test.ts:32-37` (the `vi.mock('./VideoSheets.tsx')` that throws a chunk error), `:70` (the `['PhoneVideoList', 'VideoSheets']` cases) and `:119-131` and `:143-144` (the VideoSheets branches): VideoSheets is no longer a chunk, so retarget that case to a failed PhoneVideoControls chunk (mock it to throw the same `Failed to fetch dynamically imported module` TypeError, and assert the phone rows stay and the reload alert shows in the list). No change to `OptionsSheet.tsx`, `OptionsSheetButton.tsx`, `MetricCharts.tsx` or `vite.config.ts`.
- **Must preserve:** The `loaded` gate (`PhoneVideoControls.tsx:30-31`): the dialogs mount on the first open and stay mounted through closing so Base UI can return focus. The initial JavaScript budget (`apps/web/test/initial-javascript.test.ts`), which passed with the fix applied. Focus, Done and quiet browsing at 375 and 320 (`phone-video-list.test.ts:659`), Clear (`:689`), focus after the history controls leave (`:715`), the invalid draft (`:747`), resize (`:798`), the first source event (`phone-source-event.test.ts`), and the Chart options suite (`phone-chart-options.test.ts`). All passed with the fix applied. Dropping the separate VideoSheets chunk is intended: its bytes now load with the phone heading chunk, never with the initial page. If the PhoneVideoControls chunk itself fails, the heading and both sheets fall back together to the list's reload alert, as the heading alone does today.
- **Do not touch:** Focus landing on the body after a resize with a sheet open (Reviewed and Dismissed, A6): Chart options does the same.
- **Proof:** with Node 24 on PATH, from the repo root, `pnpm exec vitest run --config docs/reviews/stillstats-574/repro/vitest.config.ts --root .` fails both tests at HEAD (B1 reads `opened: ['Filters', 'Columns']` and `focusOutsideOpenSheet: true`, B2 reads two open dialogs) and passes both with the fix. The repro holds VideoSheets only when it first loads after the heading shows, so it does not hold a sheet module that loads with the heading.

## Reviewed and Dismissed

- held: A1, a valid typed minimum left uncommitted through a visibility change; the read kept 500 and the reopened field read 500 (narrowed vitest run, scratch test deleted).
- held: A2, Escape from an invalid draft closed the sheet with no read and no event, focus on Filters, and restored 500 without an error.
- held: A3, Clear source and minimum from an invalid draft sent one read without either filter and cleared the field and its error.
- held: A4, Back over an invalid draft with the sheet open showed the earlier minimum, 500, with no error.
- held: A5, a column switch in the Columns sheet kept the sheet open and focus inside, and sent one `list_column_toggled`.
- held: A6, a resize to 40rem with Filters open left no inert or scroll lock residue; focus lands on the body, as it does for Chart options under the same resize.
- held: Clear clears source and minimum once at page 1 with nothing sent, `phone-video-list.test.ts:689`, green in the HEAD suite run.
- held: from 40rem up and with the flag off, the controls row is unchanged, `phone-video-list.test.ts:457`, green in the HEAD suite run; `VideoList.tsx:706` renders PhoneVideoControls only under `usePhoneLayout`.
- held: initial JavaScript stays within budget with the new chunks, `apps/web/test/initial-javascript.test.ts`, green in the HEAD suite run.
- held: a failed VideoSheets chunk keeps the shell and shows the reload alert, `phone-video-list-chunk-error.test.ts`, green in the HEAD suite run.
- cleared: the Columns sheet collapsing when its only content is the revenue sources button: `video-list.ts:1097`, `sourcesButtonShownOf` depends on the Revenue switch and the answer only, and `RevenueSourcesButton.tsx:24-28` changes its own text without leaving.
- cleared: a double Enter or Enter then Apply committing twice: `VideoSheets.tsx:61`, `commit` compares with the applied minimum, and React flushes a discrete event's render before the next one, so the second sees the new minimum.
- cleared: a huge or non-ASCII minimum: `VideoSheets.tsx:9-14` rejects unsafe integers and uses the same `minImpressionsChangeOf` as the desktop field (`video-list.ts:802`), and the address parser (`route.ts:236`) and the API (`apps/api/src/routes/videos.ts:95-97`) are unchanged.
- not run: the visual viewport fit as a phone keyboard opens (`VideoSheets.tsx:39-57`): happy-dom has no visual viewport and no soft keyboard; the test file's Limits header leaves real keyboards and safe areas to Nick's check on a phone.

## Verdict

One proven break, LOW: a second tap during the first sheet load stacks two modal sheets. It is a follow-up, not a merge blocker, unless the throttled phone check above lifts it to MEDIUM.

## Throttled verification by the implementer

Chrome at 375 by 812 with 400 ms latency, 1.6 Mbps down and 750 Kbps up reproduced this on the sample page after integrating #583. The second tap reached Columns 253 ms after Filters, with no modal on screen. The VideoSheets download took 425.5 ms. Both dialogs opened. This meets the condition above for MEDIUM. The fix must keep the first-open dynamic import.

## Remediation 2026-12-19

| Finding                     | Commit                                                                               | Proof                                                                                                                                                                                                                                                           | Comments added          | Verify verdict |
| --------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | -------------- |
| 1 (MEDIUM after throttling) | stillstats#574 pre-PR review 1 finding 1 Block second taps during the first download | Both held-download repros and `phone-video-sheet-loading.test.ts` failed before the fix and passed after it. At 375 by 812, Chrome showed one modal at 259 ms. The second tap dismissed it, and the download finished in 427 ms without reopening either sheet. | 2 required test headers | fixed          |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

The phone heading uses the same Base UI modal and bottom sheet primitives as Chart options while the first press imports VideoSheets. Done and Escape work during the wait. When the download completes, the shared options sheet takes focus on its first choice. Keeping the dynamic import also keeps the existing recovery path for a failed download.
