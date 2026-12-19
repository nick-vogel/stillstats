# Pre-PR review: stillstats#576 Phone retention picks and point seeking (adversarial)

**Branch:** `stillstats-576-phone-retention-picks-first` vs `origin/main` (merge-base `d191c050`, Merge pull request #580 from nick-vogel/stillstats-569-release-phone-flags)  
**Reviewed at:** HEAD `0c613698f6745ebcffab666126fa0e11e018dcd8` (stillstats#576 Fix ticket attack 1: the point row holds its place, so a tap near the top of the relative plot lands), 0 modified and 0 untracked files at start, 16 files total, +2410 / −8  
**Reviewed against:** stillstats#576, parent stillstats#568, `docs/research/filters-and-controls.md` (C. Chart first and What the three directions share), ADR 0020 and repository rules. Previously deferred findings excluded.  
**Date:** 2026-12-19  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                             | Method                                                                                                                                                                    | Result                                                                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Checkout and scope                | Matched origin to nick-vogel/stillstats, loaded AGENTS.md to HEAD, inspected the merge-base diff and callers                                                              | Correct branch, clean start                                                                                                    |
| Tests at HEAD                     | Vitest with the root config narrowed to the web retention and video-player test files, no database setup                                                                  | 148 passed across 5 files. happy-dom logged disabled iframe loads for the fake player.                                         |
| Browser setup                     | Built the web app in a temporary directory using the sample player and fixture releases. Compared the output with the web build used by the saved probe using `diff -qr`. | Identical builds. The probe uses Chrome, sample videos and a fake player. It cannot verify real YouTube playback or VoiceOver. |
| 1. Relative plot, larger text     | Press 12px below its top in Chrome with default fonts of 16px and 20px                                                                                                    | Broke at 20px, finding 1                                                                                                       |
| 2. Slow removal                   | Hold the next curves request after removing the first of two picks. Inspect the chart at End before and after release in Chrome and happy-dom.                            | Broke, finding 2                                                                                                               |
| 3. Pointer travel                 | Click each plot, move the fake player elsewhere, then move the mouse to the button and click                                                                              | Broke on both plots, finding 3                                                                                                 |
| 4. Overlapping removals           | Hold the first response from five picks, remove another, select Shorts, then release the older answer                                                                     | Held                                                                                                                           |
| 5. Failure and recovery           | Fail a held curves request, then select the removed candidate again                                                                                                       | Held                                                                                                                           |
| 6. Player refusal after selection | Signal player error 101 with the last relative point already shown at 320px                                                                                               | Held                                                                                                                           |
| 7. Empty curve                    | Open the sample video's detail with no retention points at 320px                                                                                                          | Held                                                                                                                           |
| 8. Resize and event restrictions  | Select the last relative point on a kids video, resize 639 to 640 to 639, then activate Go to                                                                             | Held                                                                                                                           |
| 9. Invalid and undrawn picks      | Load a duplicate ID, an unknown ID and a stored video with no points, then remove the drawable one                                                                        | Held                                                                                                                           |
| 10. Long titles                   | Measure five rows in Chrome at 320 and 375px, including 100 consecutive wide Latin letters and 100 CJK characters                                                         | Held                                                                                                                           |
| 11. Gate and candidate controls   | Run the phone suite's flag-off, 640px, 1024px, sort, format, page, focus and event cases in the focused run above                                                         | Held                                                                                                                           |

**Overall:** The new height reservation fixes the sample tap at standard text size, but larger text still costs the user a seek. A slow response also leaves a removed curve in an interactive chart under a count of one. Fix both before merging. The mouse-only repeat action can follow separately.

The saved probe needs Chrome (set `CHROME_PATH` outside the default Mac installation) and the browser walk's web build. From the repository root, rebuild after any source change and run all three cases with the following commands. Each proof below also runs independently against that build.

```sh
env -u VITE_OPENPANEL_API_URL -u VITE_GLITCHTIP_DSN \
  RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" \
  VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js \
  pnpm --filter @creator-analytics/web build
node docs/reviews/stillstats-576/repro/repro-phone-retention-2.ts
```

## Confirmed Issues

### 1. Larger browser text still moves the relative plot out from under a tap — MEDIUM

- **Location:** `apps/web/src/app.css:2081-2103`, `apps/web/src/AudienceRetention.tsx:211-237,310-338`.
- **Attribution:** Introduced. `git show d191c050:apps/web/src/AudienceRetention.tsx` goes straight from the first axis to the caption. `git log -S'<RetentionPoint'` identifies `677400e2` (stillstats#576 On a phone, Retention shows the curve and the picks before the candidates). The two-line minimum first appears in the HEAD fix named above, per `git log -S'min-height: calc(2lh'`.
- **Real-world trigger:** A reader with a larger default font taps near the top of Relative retention before selecting any point. This loses the tap even at both required widths.

**Evidence**

```css
.retention-point {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  align-content: start;
  gap: 0.5rem 1rem;
  font-size: 0.9375rem;
  min-height: calc(2lh + 0.5rem + 2.75rem);
}
```

**Failure mode**

With Chrome's standard font set to 20px, the sample row grew from 125px to 155px on touch start at 320 and 375px. The relative plot moved down 30px while the finger was 12px inside it. After release the slider lacked focus and the fake player received no seek. With 16px text at 320, 375 and 639px, the shift was zero and the player sought to 252 seconds.

**Recommended fix**

Reserve enough space before the first press for the actual wrapped content. For example, size the row with an invisible, noninteractive grid layer that shares the visible typography and available width and reserves the tallest formatted point plus the action. Keep that size stable between selections. Let CSS recalculate on width and font changes. Avoid a fixed line limit or clipping.

**Remediation brief**

- **Design intent:** A press selects the cursor point. Only the subsequent click commits a seek so a pan can cancel safely. Content above either plot must stay stable between those events.
- **Full surface:** Build the sizing content in `apps/web/src/AudienceRetention.tsx:181-189,211-226,309-340` using the same values as the row. Share wrapping rules at `apps/web/src/app.css:2081-2103`. Extend the existing press check in `apps/site/test/screenshot/browser-walk.ts:9463-9519` with the larger font and restore the browser default afterwards.
- **Must preserve:** The visible value and action remain together between the plots, the action retains its tap target, and the empty row has no accessible content or focusable duplicate. Reserve room even if fonts load late. Keep full values visible at narrower widths. Preserve `phone-retention.test.ts` focus and announcement cases and `cursor-plot.test.ts` touch handling.
- **Do not touch:** The press, cancellation and click sequence in `apps/web/src/CursorPlot.tsx:185-251` or the player eligibility rules verified in attacks 6 to 8. Seeking on press would also seek on scroll.
- **Proof:** `node docs/reviews/stillstats-576/repro/repro-phone-retention-2.ts tap` must keep both font settings within half a pixel and deliver focus and a seek.

### 2. The chart still shows a removed video after the phone count and legend drop it — MEDIUM

- **Location:** `apps/web/src/RetentionComparison.tsx:326-327,379-391`.
- **Attribution:** Introduced. A pending read already kept the previous answer. At `d191c050`, `git show` of `apps/web/src/RetentionComparison.tsx:283-291` shows both chart and legend using that same answer. `git log -S'const pickEntries'` identifies `677400e2` (stillstats#576 On a phone, Retention shows the curve and the picks before the candidates) as the first split between the displayed picks and plotted data.
- **Real-world trigger:** On a slow connection, remove one of two picks and inspect the remaining curve before the replacement read finishes. This requires no re-pick or change in pick order.

**Evidence**

```tsx
const pickEntries =
  view?.kind === 'compared' ? view.legend.filter(({ videoId }) => picks.includes(videoId)) : []
```

```tsx
<ComparisonChart view={view} />
```

**Failure mode**

At 320px the count said “1 of 5 picked” and only one Remove button remained. Chrome still drew two paths. At the end of the chart the card still gave both the removed video's 30% and the remaining video's 74%. Releasing the read reduced the chart to one path and only 74%, with the same count. The figures are from the sample channel. The mismatch lasts for the pending request.

**Recommended fix**

For the gated phone presentation, derive a single display view from the last answer and current selected IDs. Filter both lines and legend by membership, keeping the same position on each matching pair. Use it for the empty state, chart, cursor and picks. Keep the actual read result for analytics and error handling.

**Remediation brief**

- **Design intent:** A removal takes effect in the address and picks immediately. The visible chart and its point values should reflect that same selection while the network catches up. Only a landed response establishes new data for a newly added pick.
- **Full surface:** In `apps/web/src/RetentionComparison.tsx:326-334,379-396` share the filtered values with the chart and Remove focus order. The chart at `:160-202` derives titles, stops, scale and lines from its input. Use the filtered legend to decide whether an empty chart needs the no-picks message. Extend the held-read test at `apps/web/src/phone-retention.test.ts:188-208` and the chart check at `apps/site/test/screenshot/browser-walk.ts:9355-9376`.
- **Must preserve:** Keep the single count update, focus transfer, original swatch positions while pending and undrawn picks with their explanations. Removing the final drawable line must leave no stale slider. A failed read still surfaces the refusal and a later answer still wins. Keep the original view above the breakpoint and with the flag off. Preserve `retention-comparison.test.ts`, `app.test.ts:10848-10973` and `phone-retention.test.ts` coverage.
- **Do not touch:** Leave `latestOnly`, event timing and the request parameters at `apps/web/src/RetentionComparison.tsx:271-290` alone. Attacks 4 and 5 verified late and failed responses. The deferred remove-and-repick ordering case is separate.
- **Proof:** `node docs/reviews/stillstats-576/repro/repro-phone-retention-2.ts pending` must show the surviving curve alone both before and after release.

### 3. Moving the mouse from either plot to Go to removes the button before the click — LOW

- **Location:** `apps/web/src/AudienceRetention.tsx:181-189,211-226,310-338`.
- **Attribution:** Introduced. `git show d191c050:apps/web/src/CursorPlot.tsx` shows the same pointer click handler. The base had no action outside the plot depending on that transient hover. `git log -S'group.index === null ? undefined : points[group.index]'` traces the dependency to `677400e2` (stillstats#576 On a phone, Retention shows the curve and the picks before the candidates).
- **Real-world trigger:** A narrow browser window or a phone with a mouse. The first plot click already seeks, so the loss is confined to the repeat action for this input path.

**Evidence**

```tsx
const point = group.index === null ? undefined : points[group.index]
```

```tsx
{cards && (
```

**Failure mode**

At 375px a mouse click in either plot moved the player to 252 seconds and produced Go to. After moving the fake player to second 1, moving the mouse to the button's measured centre removed it. Clicking that location left the player at second 1. The button is already gone before its mouse-down handler can take focus.

**Recommended fix**

Keep the last explicitly clicked point available to the phone row when the library clears its transient mouse hover. Retain the actual click index from the shared pick callback for both plots. A hover alone should remain temporary. Clear the retained point on explicit dismissal, leaving the group, a different selection or a change of video or data.

**Remediation brief**

- **Design intent:** The plots share inspection state. Go to repeats a deliberate selection at the start of its slice, even after playback moves on. Crossing the gap to that action must not erase the selection.
- **Full surface:** Handle both `moves` calls in `apps/web/src/AudienceRetention.tsx:182-189,207,237` and derive the row's cards and seconds from one index at `:211-226`. Coordinate focus exit at `:299-306` and explicit clearing through `apps/web/src/CursorPlot.tsx:86-108` and `apps/web/src/ChartSlider.tsx:97-100,137-143` if needed. Add actual mouse travel to `apps/site/test/screenshot/browser-walk.ts:9382-9456`.
- **Must preserve:** Both initial clicks still seek once. Hover alone never seeks. Keyboard, touch, Escape, WebKit focus handling, repeated announcements and the player restrictions in `phone-retention.test.ts` must hold. If the point disappears or playback fails, offer no stale action. Keep the desktop and flag-off plots unchanged.
- **Do not touch:** Leave the global hover policy at `apps/web/src/plot-definition.ts:38` and player event permissions at `apps/web/src/VideoPlayer.tsx:35-45` alone. Attack 8 verified the kids path.
- **Proof:** `node docs/reviews/stillstats-576/repro/repro-phone-retention-2.ts mouse` must leave the button reachable and return the player to the recorded second on both plots.

## Reviewed and Dismissed

- held: 4. With the earlier read released last, videos 1, 4 and 5 remained selected, Shorts survived and only one comparison event with count 3 went out.
- held: 5. A failed curves read displayed an alert and emitted no comparison event. Re-selecting the video restored all three rows and emitted one count of 3.
- held: 6. Player error 101 removed Go to, kept the point's 40% value and emitted no seek.
- held: 7. Without retention points the detail screen created no fake player, point row or action.
- held: 8. The action disappeared at 640px and returned at 639px. The same kids player sought to 82 seconds with no tracked event.
- held: 9. Duplicate and unknown IDs left two distinct known picks. Removing the drawable one left the undrawn entry and no slider.
- held: 10. Neither width scrolled horizontally. All five titles fit their wrapped boxes, dates cleared the buttons and each Remove was 44px tall.
- held: 11. The focused suite kept the previous layout at 640 and 1024px and with the flag off, kept picks through candidate controls and checked focus, count and event parity.

## Verdict

0 CRITICAL, 0 HIGH, 2 MEDIUM, 1 LOW. Findings 1 and 2 block merge. Finding 3 is a follow-up.
