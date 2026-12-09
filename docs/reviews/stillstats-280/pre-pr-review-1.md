# Pre-PR review: stillstats#280 upload markers under a grouping (adversarial)

**Branch:** `stillstats-280-markers-under-grouping` vs `origin/main` (merge-base `5deb1835`, "Merge pull request #311 from nick-vogel/stillstats-288-summary-days-subscribers-duration")
**Reviewed at:** HEAD `c8e33854` (stillstats#280 Review pass 3: wrap the grouping tests' limits note at the line width), no uncommitted changes, 8 files, +324 / -142: `CONTEXT.md`, `apps/site/test/screenshot/browser-walk.ts`, `apps/web/src/MetricCharts.tsx`, `apps/web/src/UploadMarkers.tsx`, `apps/web/src/chart-grouping.ts`, `apps/web/src/chart-grouping.test.ts`, `apps/web/src/upload-markers.ts`, `apps/web/src/upload-markers.test.ts`
**Reviewed against:** stillstats#280 (what to build and its acceptance criteria), the upload marker lines of its parent stillstats#245, `AGENTS.md`, `.claude/rules/public-repository.md`. No prior review docs read, by design.
**Date:** 2026-12-07
**Reviewer:** Claude Fable 5.2 (high), adversarial pass

## What was verified and how

| Check                                                             | Method                                                                                                                                                                                                                                                                                 | Result                                                                                                             |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Setup: the touched suites on the head                             | `pnpm exec vitest run apps/web/src/upload-markers.test.ts apps/web/src/chart-grouping.test.ts apps/web/src/numbers-table.test.ts apps/web/src/components.test.ts`                                                                                                                      | 4 files, 309 tests pass                                                                                            |
| Setup: typecheck                                                  | `pnpm --filter @creator-analytics/web typecheck`                                                                                                                                                                                                                                       | clean, so no caller reads the dropped `index` and `lastDay`, and every `Period` carries `days`                     |
| Setup: lint                                                       | `pnpm exec biome check .`                                                                                                                                                                                                                                                              | no errors, 42 warnings, none in this branch's repro                                                                |
| Setup: the private list                                           | `pnpm check:private --range origin/main..HEAD` and `pnpm check:private`                                                                                                                                                                                                                | both exit 0                                                                                                        |
| Setup: the worktree                                               | `git status --porcelain` and `git rev-parse HEAD` before and after                                                                                                                                                                                                                     | only `docs/reviews/stillstats-280/` is new, HEAD is `c8e33854`                                                     |
| Setup: the whole browser walk                                     | `pnpm test:browser`                                                                                                                                                                                                                                                                    | not run as a whole: attacks 8 to 11 ran their own headless Chrome scripts against the same stub and sample channel |
| 1. Placement against an independent calendar                      | throwaway `node` script through `periodsOf`, `uploadMarkersOf` and `uploadDayPlacesOf`: 4,000 seeded cases, ranges of 1 to 800 days from 2024 to 2028, up to 70 uploads, some outside the range, each grouping, the period of a day worked out from epoch days and not from the module | held                                                                                                               |
| 2. Joining under a grouping                                       | the same script with seven spans from 1 to 200: every upload in one marker once, no two neighbours closer than a marker width, a tile at the middle of the points it covers, its `day` the earliest publish day and unique, its rows newest first                                      | held                                                                                                               |
| 3. Day against the base                                           | the same script: the base's `uploadMarkersOf` and `uploadDayPlacesOf` (`git show 5deb1835:apps/web/src/upload-markers.ts`, in a temp folder) against the head's over `periodsOf(days, 'day')`, with and without a span                                                                 | held                                                                                                               |
| 4. Time zones                                                     | the same script under `TZ=UTC`, `Pacific/Kiritimati`, `America/Los_Angeles` and `Pacific/Pago_Pago`. A copy with the joined tile's place changed failed 8 checks, so the script can go red                                                                                             | held                                                                                                               |
| 5. The Tab stop across a change of grouping                       | throwaway happy-dom test through `App` and `fake-api.ts`: six markers under Day with the last focused, then Week, the arrows and Home, the pointer-only row, each plot's lines, then Day again                                                                                         | held                                                                                                               |
| 6. The flag off with Week in the address                          | the same test: `?window=last28&group=week` with `release_chart_grouping` off                                                                                                                                                                                                           | held                                                                                                               |
| 7. Week asked on a range too short for it                         | the same test: 7 days with `?group=week`                                                                                                                                                                                                                                               | held                                                                                                               |
| 8. A quarter's tile card on a screen shorter than the card        | throwaway Chrome script: Lifetime under Quarter, Month and Day at 1440x900 and 375x812, the largest tile hovered then pinned, the page scrolled end to end                                                                                                                             | held                                                                                                               |
| 9. Each marker against the chart's own hover card                 | throwaway Chrome script: seven window and grouping pairs at 1440, 768, 375 and 320px; the pointer at each upload line reads the hover card's title, each marker sits on its line, each row's counts add up to the window's uploads, no two boxes overlap                               | held                                                                                                               |
| 10. A live resize under Week on Lifetime                          | throwaway Chrome script: one page taken from 1440px down to 320px and back, both rows read at each width                                                                                                                                                                               | held                                                                                                               |
| 11. The last period's marker at the right edge of a narrow screen | `docs/reviews/stillstats-280/repro/sideways-scroll.ts`                                                                                                                                                                                                                                 | **broke**, finding 1                                                                                               |

**Overall:** I ran 11 attacks and one broke. The placement, the shared tiles, the joining, the lines, the Tab stop, the flag and Day as it was all held, in the pure functions, in happy-dom and in Chrome. The one break is a layout one on screens narrower than 332px: the last period's marker hangs past the screen's right edge and the page scrolls sideways. Day already does this when an upload falls on the range's last day, and a grouping makes it the usual case. It is a LOW follow-up, not a merge blocker.

## Confirmed Issues

### 1. On a screen narrower than 332px, the last period's marker hangs past the right edge and the page scrolls sideways (LOW)

- **Location:** `apps/web/src/MetricCharts.tsx:340` (the markers now show under every grouping), `apps/web/src/upload-markers.ts:88-90` (`placeOf` gives the last point 1), `apps/web/src/app.css:2419-2431` (`.upload-marker`: absolute, 1.5rem wide, `translateX(-50%)`), `apps/web/src/app.css:3278-3282` (`.signed-in-screen`: a grid with no column template), `apps/web/src/app.css:2248-2253` (`.metric-charts-toolbar`)
- **Attribution:** pre-existing, exposed (wider). The stylesheet is the base's: `git diff --quiet 5deb1835 -- apps/web/src/app.css` exits 0. On the base the markers showed under Day alone: `git show 5deb1835:apps/web/src/MetricCharts.tsx | grep -n "grouping === 'day' ? uploads"` prints line 340, and `git log --oneline --reverse -S"grouping === 'day' ? uploads" 5deb1835..HEAD` gives `905aa83d` (stillstats#280 Put the upload markers on their period's point under a grouping) alone, which removed that gate. The repro's Day run with the flag off shows the same sideways scroll when an upload falls on the range's last day, so the mechanism is the base's. This branch widens its reach from "an upload on the last day" to "an upload anywhere in the last week, month or quarter".
- **Real-world trigger:** with `release_chart_grouping` on, a creator opens the channel summary on a screen 320px wide, a small phone or a 1280px window zoomed to 400%, and chooses Month or Quarter. An active channel has an upload in the current month or quarter nearly always, so the last point nearly always carries a marker. Under Week it needs an upload in the last week, and under Day an upload on the last day.

**Evidence**

```css
.upload-marker {
  position: absolute;
  top: 0;
  display: grid;
  place-items: center;
  width: 1.5rem;
  ...
  transform: translateX(-50%);
```

```ts
export function placeOf(index: number, count: number): number {
  return count === 1 ? 0.5 : index / (count - 1)
}
```

**Failure mode**

A marker is centred on its point, so the marker of the last point hangs 0.75rem (12px) past the track's right end. From 336px up, the page's 20px right gutter holds that. Under 340px the summary has no right gutter left: `.signed-in-screen` is a grid with one implicit `auto` column, the controls bar's min-content width is 299.4px, so the column, the summary grid and every card are 299.4px wide from x 20 and end at 319.4px whatever the screen's width. The marker then ends at 331.4px.

The repro's output on the head, in headless Chrome against the sample channel:

| Screen                                                         | Last marker      | Marker's right | Page scroll width  |
| -------------------------------------------------------------- | ---------------- | -------------- | ------------------ |
| 320px, Day, flag off, Last 28 days (no upload on the last day) | `left: 92.5926%` | 312.7          | 320                |
| 320px, Day, flag off, 28 days ending on an upload day          | `left: 100%`     | 331.4          | 331                |
| 320px, Week, the same 28 days                                  | `left: 100%`     | 331.4          | 331                |
| 320px, Month on Last 90 days                                   | `left: 100%`     | 331.4          | 331                |
| 320px, Quarter on Last 365 days                                | `left: 100%`     | 331.4          | 331                |
| 320px, Quarter on Lifetime                                     | `left: 100%`     | 331.4          | 331                |
| 328px, Quarter on Last 365 days                                | `left: 100%`     | 331.4          | 331                |
| 336px and wider, Quarter on Last 365 days                      | `left: 100%`     | 331.4 at 336px | the screen's width |

The page scrolls 11px sideways at 320px, and half of the last marker is off screen until it does. The figures and the marker's place against its point are right, and the marker still opens.

The repo already treats a page that scrolls sideways as a failure (`apps/site/test/screenshot/browser-walk.ts:1245`), and checks other parts of the summary at 320px (`browser-walk.ts:5104`).

**Recommended fix**

Do not fix this in stillstats#280. File a follow-up ticket, "the channel summary fits a 320px screen", and fix the cause there: the summary is wider than its slot under 340px, in two layers. The marker's overhang is by design and needs only the 20px gutter back.

1. The screen's column. Tried in Chrome through the element's own style at 320px: with the column held to its slot, the summary grid's right edge moves from 319.4 to 300, and under Day with the flag off nothing is past the slot and the page is 320px wide. It mirrors `.summary-grid` at `apps/web/src/app.css:1061`.

   ```diff
    .signed-in-screen {
      display: grid;
   +  grid-template-columns: minmax(0, 1fr);
      align-content: start;
      gap: 1.5rem;
    }
   ```

2. The charts' toolbar, with the flag on. With step 1 in place, under Quarter the plot still ran to 313.7px in the 300px slot and the page still scrolled to 326px, while under Day with the flag off it did not. The toolbar holding the chart mode and the "Group by" control (`.metric-charts-toolbar`, `app.css:2248`, added by `37e383de`, stillstats#249 Group the charts and the numbers table by day, week, month or quarter) keeps the charts card's content wider than the card. Let it shrink or wrap inside 280px. This step was not tried.

**Remediation brief**

- **Design intent:** a marker sits at its point's x on every plot, centred, so the first and the last marker each hang half a marker (0.75rem) past the track's ends: into the scale's 3rem on the left, into the page's right gutter on the right. The page's gutter is `main.app`'s 20px padding. Every part of a signed-in screen is meant to stay inside the screen's slot, so that gutter stays free. The summary is one column under 40rem (`app.css:1058-1063`, `app.css:1262`).
- **Full surface:** `apps/web/src/app.css:3278-3282` (`.signed-in-screen`, every signed-in screen's grid, not the summary's alone), `apps/web/src/app.css:1363-1368` and `1446-1452` (`.controls-bar`, whose min-content of 299.4px sets the column today), `apps/web/src/app.css:2248-2253` (`.metric-charts-toolbar`) with the chart mode and "Group by" controls inside it, `apps/web/src/app.css:2404-2431` (`.upload-markers`, `.upload-markers-track`, `.upload-marker`, which stay as they are). The pointer-only row under the first plot shares the classes, and shows only with the charts stacked, on wider screens.
- **Must preserve:** each marker's x is its point's x on every plot, within 1px, at 1440px: the walk's step "state: under Week on Last 28 days, each upload marker sits on its week" (`browser-walk.ts:8131`). So no clamping of a marker into the track and no clipping of the row. The places 0, 0.5 and 1 in `apps/web/src/upload-markers.test.ts`. The walk's steps that measure the summary and the other signed-in screens at 320px (`browser-walk.ts:5104`, `5140`, `5250`, `5291`): step 1 narrows every card from 299.4px to 280px at 320px, so run `pnpm test:browser` after it. From 340px up step 1 changes nothing: the column already equals its slot there.
- **The fix's own failure:** with step 1 alone the controls bar's content pokes 1.4px past the bar at 320px (its widest child ends at 301.4), and with the flag on the page still scrolls to 326px. Both must be gone, not moved: the repro's every line at 320px reads `pageScrollWidth: 320`.
- **Do not touch:** the chart's hover card, which does not show within about 8px of the plot's right edge at 320px. It is the same under Day, and is the dismissal line of attack 9 below.
- **Proof:** `node docs/reviews/stillstats-280/repro/sideways-scroll.ts` from the repo root. It builds the web app, needs Google Chrome, and exits 1 now, with `"pageScrollWidth":331` on the four grouped screens at 320px. After the fix it exits 0, and its second line, "Day, flag off, an upload on the last day", reads `"pageScrollWidth":320` too.
- **Escalation:** a split ticket, not an in-place fix. The cause is the layout of every signed-in screen at 320px and a toolbar from stillstats#249, both outside this ticket's path.

## Reviewed and Dismissed

- held: attack 1, a throwaway `node` script, 4,000 seeded cases under four time zones: every marker and every upload line sits at the point of the period that holds its publish day, by a calendar worked out apart from the module; a period's uploads share one tile with their count; an upload on a day the range does not hold has no marker.
- held: attack 2, the same script with a span: every upload sits in one marker once, neighbours are a marker width apart or more, a joined tile sits at the middle of the points it covers, and its rows run newest first.
- held: attack 3, the same script: under Day the head's markers and lines equal the base's, field for field, apart from the dropped `index` and `lastDay`.
- held: attack 4, the same script under `TZ=UTC`, `Pacific/Kiritimati`, `America/Los_Angeles` and `Pacific/Pago_Pago`: no result moves with the machine's time zone.
- held: attack 5, a throwaway happy-dom test: after Day to Week with the last of six markers focused, the row has one Tab stop, the arrows and Home move along it, the pointer-only row holds the same markers out of the Tab order, and each plot draws one line for each week with an upload.
- held: attack 6, the same test: with the flag off, `?group=week` keeps one marker on each publish day, at its day's place.
- held: attack 7, the same test: Week asked on a 7-day range keeps one marker on each publish day.
- held: attack 8, a throwaway Chrome script: a quarter's tile of 26 uploads opens a card 1,253px tall on a 900px screen, and every row comes on screen as the page scrolls, with the card pinned open. Day already opens a card 970px tall on an 812px phone, for a joined tile of 20.
- held: attack 9, a throwaway Chrome script over seven window and grouping pairs at four widths: the pointer at each upload line shows the hover card of the period that holds the uploads, each marker sits on its line, the counts add up to the window's uploads, and no two marker boxes overlap. At 320px the hover card does not show within about 8px of the plot's right edge; it is the same under Day (the last days show none either), so it is the chart's hover card and not the markers'.
- held: attack 10, a throwaway Chrome script: under Week on Lifetime, 1440px to 320px and back, the markers join from 28 to 8 and split to 28 again, with 144 uploads counted at every width, no overlap, and one Tab stop in the row under the axis.
- cleared: an upload in a period the chart shows, on a day the range does not hold. `apps/api/src/channel-summary.ts:169`, the API answers only uploads published on a day of the daily series.
- cleared: a tile's rows out of newest-first order. `apps/api/src/channel-summary.ts:183` sorts the answer newest first, and `apps/web/src/upload-markers.ts:206` keeps that order.
- cleared: the visibility and the format filter under a grouping. `apps/api/src/channel-summary.ts:170-171`, the API applies both before it answers, and the grouping never reaches that read.
- cleared: a grouping in force with one period, where a marker would sit at the middle. `apps/web/src/chart-grouping.ts:41`, a grouping is offered only from two of its periods.
- cleared: days out of order or twice in the series, which would split a period in two. `apps/api/src/daily-series.ts:20`, the API builds the series one day after the other.
- cleared: the walk's new step failing on a later date. `apps/site/test/screenshot/sample-channel.ts:19`, the sample channel's last day is a fixed date, so its uploads never move against the window.
- cleared: a failure midway. `apps/web/src/MetricCharts.tsx:340-341`, the markers and the lines are worked out from the one summary answer already in hand, by pure functions, with no read, write or retry of their own.
- not run: a change of grouping while a tile's card is pinned open. It needs a real pointer press outside the card, which happy-dom's click does not send, and a Chrome script of its own; I stopped at 11 attacks.
- not run: two writers and a double submit. The change adds no write.

## Verdict

One proven break, LOW: finding 1, a follow-up and not a merge blocker. No MEDIUM or higher break. The branch is ready to merge as far as this pass goes, with a follow-up ticket for the summary on a 320px screen.
