# Pre-PR review: stillstats#576 Phone retention picks and point seeking (adversarial)

**Branch:** `stillstats-576-phone-retention-picks-first` vs `origin/main` (merge-base `d191c050`, Merge pull request #580 from nick-vogel/stillstats-569-release-phone-flags)  
**Reviewed at:** HEAD `b7c3802df6976c269377efbc136a072ec9185d4e` (stillstats#576 Fix ticket attack 2: the point row holds its height at any text size, and a pending Remove leaves the chart), 0 modified and 0 untracked files at start, 18 files total, +3003 / -15  
**Reviewed against:** stillstats#576, parent stillstats#568, `docs/research/filters-and-controls.md` ("What the three directions share"), ADR 0020, and repository rules. Previously deferred LOWs (STD-3, STD-4, STD-5, SPEC-3, breaks 2 to 5 from attack 1, and break 3 from attack 2) are excluded.  
**Date:** 2026-12-19  
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                          | Method                                                                                                                                                                                                                                                              | Result                                                                                                                                          |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                                                             | Verified `origin` points to `nick-vogel/stillstats`, loaded repo `AGENTS.md`, inspected `git diff d191c050` and callers via `git grep`.                                                                                                                             | Correct branch, clean start                                                                                                                     |
| Unit tests at HEAD                                                             | Vitest with root config narrowed to `phone-retention.test.ts`, `retention-comparison.test.ts`, `retention.test.ts`, `video-player.test.ts`, and `cursor-plot.test.ts` (`globalSetup: []`).                                                                          | 143 passed across 5 files (happy-dom logs disabled iframe loads for the fake player).                                                           |
| Pass 2 repros at HEAD                                                          | Built web app into a temp directory with `VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js` and `RELEASE_CONTENT_ROOT=apps/web/test/fixtures/`. Ran `repro-phone-retention-2.ts pending` and equivalent Chrome tap checks.                                 | `pending` passed; tap at 320/375/639px (16px and 20px) passed with Switzer loaded.                                                              |
| 1. Sizer digit width under `system-ui` fallback                                | Swept sample, 11:11, 58:55, and 1:11:11 curves across phone widths (16px and 20px font) in headless Chrome with Switzer loaded and with Switzer unavailable (`system-ui` fallback), then dispatched a touch tap 12px inside the top of the Relative retention plot. | Held with Switzer loaded (tabular figures, 0px shift); broke without Switzer at 320x568 @ 16px (+24px shift, dropped seek and focus), finding 1 |
| 2. Sizer box parity, accessibility tree, and null duration                     | Compared computed font, border, line-height, and rect of `.retention-point-shown button` vs `.retention-point-size span`, inspected Chrome `Accessibility.getFullAXTree` and `innerText`, and swept `durationSeconds: null` at 16px and 20px.                       | Held                                                                                                                                            |
| 3. Touch tap on Relative plot then touch tap on "Go to"                        | Dispatched real touch tap on Relative plot, moved fake player to 1s, then dispatched touch tap on "Go to" at 320px and 375px (16px and 20px font) in Chrome; checked `elementFromPoint`.                                                                            | Held                                                                                                                                            |
| 4. Pending pick and pick-then-remove empty-chart prompt                        | Held `/retention-curves` on phone (`375px` happy-dom and `320px` Chrome) after picking a second video and removing the first, and after picking a first video from zero picks.                                                                                      | Broke, finding 2                                                                                                                                |
| 5. Late candidate list arrival while inspecting chart                          | Held `/videos` while `/retention-curves` landed on phone (`375px`), focused chart and pressed `End` to open hover card, then released `/videos` (forcing `RetentionComparison` re-render and fresh `shown` / `definition`). Tested in happy-dom and Chrome.         | Held                                                                                                                                            |
| 6. Back-to-back pending removals with rewatched scale and out-of-order release | Loaded 3 curves where curve 1 had `audienceWatchRatio: 1.6` (`fullLineY: 37.5%`), held all 3 reads, removed all 3 back-to-back, and released responses out of order (3, 1, 2).                                                                                      | Held                                                                                                                                            |
| 7. Pending removal when remaining pick is deleted on server                    | Loaded 2 picks, removed curve 1 after deleting curve 2 from server (`video_not_found` -> `held` recovery).                                                                                                                                                          | Held                                                                                                                                            |
| 8. Channel switch from Retention on a phone                                    | Traced `HeaderMenu` and `routeToChannel` in `apps/web/src/channel-picker.ts:22-25`.                                                                                                                                                                                 | Cleared                                                                                                                                         |
| 9. Special CSS characters in `videoId` on Remove                               | Removed picks with IDs `-abc_123456`, `0def_789012`, `_ghi-345678` in happy-dom and verified `CSS.escape` focus transfer.                                                                                                                                           | Held                                                                                                                                            |
| 10. `embeddable: false` sizer, video stepping, and resize across 40rem         | Verified no "Go to" in sizer for `embeddable: false`, stepping Video A -> Video B resets selection/spoken and updates `widest`, and resizing `375 -> 640 -> 375` preserves active point.                                                                            | Held                                                                                                                                            |
| 11. `40rem` breakpoint boundaries in Chrome                                    | Checked `VideoDetail` point row presence at `720x450`, `640x812`, `639x812` (16px) and `800x812`, `799x812` (20px).                                                                                                                                                 | Held                                                                                                                                            |
| 12. Phone picks layout at 320px and 375px with 20px font                       | Loaded 5 picks in Chrome at 320px and 375px (16px and 20px font), measuring button heights, title/detail/button overlap, clipping, and horizontal overflow.                                                                                                         | Held                                                                                                                                            |

**Overall:** Both Pass 2 fixes hold on the production Switzer build across every tested width, font size (16px and 20px), touch interaction, and pending-removal sequence. Two edge-case LOW breaks remain: without Switzer loaded (`system-ui` fallback), proportional digits can make `.retention-point-shown` wider than `.retention-point-size` and shift the Relative retention plot on tap; and on a phone while a newly picked video's curves read is pending with no already-loaded picks left, `EmptyChart` shows `"Pick a video below to see its retention curve here."` immediately above `"1 of 5 picked"`. Neither blocks merge; both are small follow-ups.

## Confirmed Issues

### 1. Under the `system-ui` fallback font, proportional timestamp digits can outgrow `.retention-point-size` and drop a Relative plot tap — LOW

- **Location:** `apps/web/src/AudienceRetention.tsx:239,265-278`, `apps/web/src/app.css:2106-2114`.
- **Attribution:** Introduced. `git show d191c050:apps/web/src/AudienceRetention.tsx` has neither `widestCardsOf` nor `.retention-point-time`. `git log -S'widestCardsOf' d191c050..HEAD` traces the character-count sizer to `b7c3802d` (stillstats#576 Fix ticket attack 2: the point row holds its height at any text size, and a pending Remove leaves the chart), and `git log -S'.retention-point-time' d191c050..HEAD` traces `.retention-point-time` to `677400e2` (stillstats#576 On a phone, Retention shows the curve and the picks before the candidates).
- **Real-world trigger:** Requires `var(--font-body)` to render with its `system-ui, sans-serif` fallback (either a build without the private Fontshare fonts, per `packages/visual-system/src/styles.css:20-21`, or tapping before `Switzer-Variable.woff2` finishes swapping on a slow mobile connection), a video whose first max-length timestamp uses narrower digits such as `10:01` while later points use wider digits such as `57:44`, a viewport width near the line-wrap boundary (including 320px at 16px text for a 58:55 video), and a tap in the top 24px of the Relative retention plot before any point is selected. With Switzer loaded, digits are tabular (8.64px each) and the shift is 0px. Rated LOW for narrow attainability on production; upgrade to MEDIUM if Stillstats ships without Switzer or switches `--font-body` to a proportional-figure font.

**Evidence**

```tsx
function widestCardsOf(cards: [HoverCard, HoverCard][]): [HoverCard, HoverCard] | null {
  const longest = (texts: string[]) =>
    texts.reduce((most, each) => (each.length > most.length ? each : most), '')
  const [first] = cards
  if (!first) return null
  const widest = (at: 0 | 1): HoverCard => ({
    title: longest(cards.map((each) => each[at].title)),
```

```css
.retention-point-time {
  font-weight: 600;
}

.retention-point .retention-point-go {
  min-height: 2.75rem;
  padding: 0.5rem 1rem;
  font-size: 0.9375rem;
}
```

**Failure mode**

In Chrome at 320x568 with 16px default font and Switzer absent (`system-ui`, where `1` measures 7.2px and `8` measures 9.9px), a 58:55 (`3535s`) video populates `.retention-point-size` with `10:01` (first 5-character timestamp, 38.52px wide) and `Go to 58:55`. Tapping 12px inside the top edge of the Relative retention plot selects `57:44` (also 5 characters, 43.27px wide), wrapping the point row to an extra line (+24px, from 102px to 126px) on `touchStart`. The Relative retention plot shifts 24px down out from under the finger before `touchEnd`, so the tap drops both focus (`focused: false`) and the seek (`time: null`). The same proportional mismatch also affects `widestGoTo` when `durationSeconds` contains `1`s (for example `Go to 1:11:11` is 10.5px narrower than `Go to 1:08:48` under `system-ui`).

**Recommended fix**

Add `font-variant-numeric: tabular-nums` to `.retention-point-time` and `.retention-point .retention-point-go` in `apps/web/src/app.css`, and replace ASCII digits with `'8'` inside the invisible sizer values (`widestCardsOf` and `widestGoTo`) in `apps/web/src/AudienceRetention.tsx` so `.retention-point-size` stays at least as wide as any point even on system fonts without OpenType `tnum` tables.

```diff
--- a/apps/web/src/AudienceRetention.tsx
+++ b/apps/web/src/AudienceRetention.tsx
@@ -236,7 +236,7 @@
           }
           onMove={onMove}
           widest={widest}
-          widestGoTo={onMove && durationSeconds ? goToTextOf(durationSeconds) : null}
+          widestGoTo={onMove && durationSeconds ? widestDigitsOf(goToTextOf(durationSeconds)) : null}
         />
       )}
       <p className="retention-caption">{text.explanation}</p>
@@ -262,16 +262,20 @@
  * The row's parts at their longest over every point: each card's title and each value, by
  * characters, so a row that holds them is at least as tall as any one point's.
  */
+function widestDigitsOf(text: string): string {
+  return text.replace(/\d/g, '8')
+}
+
 function widestCardsOf(cards: [HoverCard, HoverCard][]): [HoverCard, HoverCard] | null {
   const longest = (texts: string[]) =>
     texts.reduce((most, each) => (each.length > most.length ? each : most), '')
   const [first] = cards
   if (!first) return null
   const widest = (at: 0 | 1): HoverCard => ({
-    title: longest(cards.map((each) => each[at].title)),
+    title: widestDigitsOf(longest(cards.map((each) => each[at].title))),
     values: first[at].values.map(({ label }, index) => ({
       label,
-      value: longest(cards.map((each) => each[at].values[index]?.value ?? '')),
+      value: widestDigitsOf(longest(cards.map((each) => each[at].values[index]?.value ?? ''))),
     })),
   })
   return [widest(0), widest(1)]
```

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -2105,12 +2105,14 @@
 
 .retention-point-time {
   font-weight: 600;
+  font-variant-numeric: tabular-nums;
 }
 
 .retention-point .retention-point-go {
   min-height: 2.75rem;
   padding: 0.5rem 1rem;
   font-size: 0.9375rem;
+  font-variant-numeric: tabular-nums;
 }
```

**Remediation brief**

- **Design intent:** `.retention-point-size` shares the `1 / 1` grid cell with `.retention-point-shown` so the point row's height never grows between `touchStart` and `touchEnd` on the Relative retention plot below it, at any width, text size, or font fallback. Because `widest` and `widestGoTo` are only ever rendered inside the `visibility: hidden`, `aria-hidden="true"`, `inert` sizer, normalizing digits to `'8'` there guarantees worst-case width even on proportional fallback fonts that lack `tnum`, while `tabular-nums` handles localized non-ASCII numerals and stabilizes visible digit width.
- **Full surface:** `apps/web/src/AudienceRetention.tsx:239,265-278` and `apps/web/src/app.css:2106-2114`. No other component uses `.retention-point-size`, `.retention-point-time`, or `.retention-point-go`.
- **Must preserve:** Keep the visible point values and "Go to" button text unchanged (never normalize digits in `.retention-point-shown`). Keep `.retention-point-size` `aria-hidden="true"`, `inert`, and `visibility: hidden` so it stays out of the accessibility tree, `innerText`, focus order, and pointer hit-testing. Preserve `apps/web/src/phone-retention.test.ts`, `apps/web/src/cursor-plot.test.ts`, and `docs/reviews/stillstats-576/repro/repro-phone-retention-2.ts tap`.
- **Do not touch:** Leave `.chart-hover-value` (`var(--font-mono)`), `CursorPlot.tsx` touch handling, and `RetentionPoint`'s grid layering unchanged.
- **Proof:** Build the web app with the sample player (`env -u VITE_OPENPANEL_API_URL -u VITE_GLITCHTIP_DSN RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build`), then run `node docs/reviews/stillstats-576/repro/repro-phone-retention-3-font-shift.ts` (or point `WEB_DIST` at a temp build). It fails at HEAD with `shift: 24, time: null, focused: false` and must print `PASS` with `Math.abs(shift) <= 0.5`, `focused: true`, and `Number(time) > 0`.

### 2. While a newly picked video's curves read is pending with no already-loaded picks left, the phone chart shows the empty-pick prompt above `"1 of 5 picked"` — LOW

- **Location:** `apps/web/src/RetentionComparison.tsx:329-337,389-403`.
- **Attribution:** Introduced. At `d191c050`, `git show d191c050:apps/web/src/RetentionComparison.tsx` shows no phone picked count (`pickedCountOf` added in `677400e2`) and no filtering of `view.legend` (`const shown:` added in `b7c3802d`). Both paths contradict the new `"N of 5 picked"` status directly beneath `EmptyChart`, and `b7c3802d`'s `shown` filter adds the pick-then-remove path where a previously drawn chart flips to `comparisonText.empty` while `picks.length === 1`.
- **Real-world trigger:** On a phone (`< 40rem`, `release_phone_retention` on) over a slow connection, either (a) start with 1 pick loaded, check a replacement video in the candidate list, and tap Remove on the first pick before the curves read lands, or (b) start from 0 picks and check a video in the candidate list before its curves read lands.

**Evidence**

```tsx
  const shown: ComparisonView | null =
    picksShown && view?.kind === 'compared'
      ? {
          ...view,
          lines: view.lines.filter(({ videoId }) => picks.includes(videoId)),
          legend: view.legend.filter(({ videoId }) => picks.includes(videoId)),
        }
      : view
```

```tsx
            {shown.lines.length === 0 ? (
              <EmptyChart text={shown.legend.length === 0 ? comparisonText.empty : null} />
            ) : (
              <ComparisonChart view={shown} />
            )}
            <p className="retention-caption">{comparisonText.explanation}</p>
            {picksShown ? (
              <div className="comparison-legend-place comparison-picks-place">
                <Picks
                  entries={pickEntries}
                  count={picks.length}
                  list={picksList}
                  onRemove={removePick}
                />
              </div>
```

**Failure mode**

When `picks` contains 1 newly picked video whose read has not landed yet (`video-2` after picking `video-2` and removing `video-1`, or `video-1` picked from 0 picks), `shown.lines` and `shown.legend` are both empty while `picks.length` is `1`. Line 390 evaluates `shown.legend.length === 0` as true, so the screen renders `"Pick a video below to see its retention curve here."` inside `.comparison-chart-empty` directly above `"1 of 5 picked"` in `.comparison-picked` until the read finishes. Verified in both happy-dom (`repro-phone-retention-3-pending-empty.test.ts`) and Chrome at 320px.

**Recommended fix**

When `picksShown` is true, decide whether to show `comparisonText.empty` from `picks.length === 0` instead of `shown.legend.length === 0`, keeping `EmptyChart` blank (`text={null}`) while a newly picked video's read is in flight.

```diff
--- a/apps/web/src/RetentionComparison.tsx
+++ b/apps/web/src/RetentionComparison.tsx
@@ -387,7 +387,11 @@
         ) : (
           <>
             {shown.lines.length === 0 ? (
-              <EmptyChart text={shown.legend.length === 0 ? comparisonText.empty : null} />
+              <EmptyChart
+                text={
+                  (picksShown ? picks.length : shown.legend.length) === 0 ? comparisonText.empty : null
+                }
+              />
             ) : (
               <ComparisonChart view={shown} />
             )}
```

**Remediation brief**

- **Design intent:** On a phone, the count (`picks.length`) and chart reflect the current address selection immediately while reads are in flight. `comparisonText.empty` ("Pick a video below to see its retention curve here.") should appear only when zero videos are picked (`picks.length === 0`); when one or more videos are picked but none are drawable yet (either undrawn or still loading), `EmptyChart` holds the chart's height with `text={null}`. If the pending read fails, `shown.kind === 'refused'` surfaces the alert at line 385; if the server drops an unknown pick via `held`, `navigate` clears `picks` to `[]` and restores `comparisonText.empty`.
- **Full surface:** `apps/web/src/RetentionComparison.tsx:389-393`. No other call site renders `EmptyChart` with `comparisonText.empty`.
- **Must preserve:** Removing the last pick while its read is held must still show `comparisonText.empty` (`picks.length === 0`, pinned by `apps/web/src/phone-retention.test.ts:236-248`). Removing a drawable pick when an undrawn pick remains must still pass `null` (`picks.length > 0`). Desktop (`>= 40rem`) and flag-off behaviour must stay identical (`picksShown` is `false`, so `shown.legend.length === 0` runs unchanged). Preserve `apps/web/src/phone-retention.test.ts` and `apps/web/src/retention-comparison.test.ts`.
- **Do not touch:** Leave `shown` filtering (`RetentionComparison.tsx:329-337`), `latestOnly`, `removePick`, and `focusAfterRemove` unchanged (verified in attacks 5, 6, 7, and 9).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-576/repro/vitest.config.ts --root . docs/reviews/stillstats-576/repro/repro-phone-retention-3-pending-empty.test.ts` fails both cases at HEAD and must pass after the fix.

## Reviewed and Dismissed

- held: 2. In Chrome at 375px, `.retention-point-shown button` and `.retention-point-size span` had identical computed font (`600 15px / 15px Switzer`), border (`1px`), `box-sizing: border-box`, and height (`44px`); `.retention-point-size` carried `inert` and `aria-hidden="true"`, contributed zero nodes to `Accessibility.getFullAXTree` and no duplicate text to `innerText`; `durationSeconds: null` held with 0px shift across 320px to 799px at 16px and 20px font.
- held: 3. Touch-tapping the Relative plot and then touch-tapping "Go to" at 320px and 375px (16px and 20px font) in Chrome hit the `<button>` (never intercepted by `.retention-point-size`), focused it, and moved the fake player back to 252s.
- held: 5. Releasing a held `/videos` list read while the comparison chart slider had `End` selected at 375px kept the hover card, `aria-valuetext` (`100%`), live region (`Video 1 40%, Video 2 40%`), and slider focus intact in both happy-dom and Chrome despite `shown` rebuilding `definition`.
- held: 6. Removing three picks back-to-back with all `/retention-curves` reads held immediately rescaled `fullLineY` from `37.5%` (rewatched peak `1.6`) to `0%`, moved focus sequentially (`Remove Video 2` -> `Remove Video 3` -> `Videos to compare`), removed the slider on the last pick, and stayed at `0 of 5 picked` after out-of-order release (3, 1, 2).
- held: 7. Removing pick 1 when pick 2 had been deleted on the server (`video_not_found`) triggered `held` recovery cleanly to `0 of 5 picked`, `comparisonText.empty`, and zero analytics events.
- cleared: 8. `apps/web/src/channel-picker.ts:22-25`, `routeToChannel` routes away from Retention to the new channel's list (`routeToList`), unmounting `RetentionComparison` so no prior channel picks or curves can leak.
- held: 9. Removing picks whose `videoId` begins with `-`, a digit, or `_` (`-abc_123456`, `0def_789012`, `_ghi-345678`) escaped cleanly via `CSS.escape` and focused the next Remove button.
- held: 10. `embeddable: false` omitted "Go to" from both `.retention-point-shown` and `.retention-point-size`; stepping from Video A to Video B cleared the shown point and spoken region and updated `.retention-point-size` to Video B's `Go to 1:01:05`; resizing `375 -> 640 -> 375` hid the row at 640px and restored it with the selected point at 375px.
- held: 11. In Chrome, `VideoDetail` hid `.retention-point` at `720x450`, `640x812` (16px), and `800x812` (20px), and showed it at `639x812` (16px) and `799x812` (20px).
- held: 12. At 320px and 375px (16px and 20px font) with 5 picks in Chrome, every Remove button stayed at least 44px tall (55px at 20px font), within the viewport (`maxBtnRight <= 295px` at 320px), with no title/detail overlap or clipping; the 36px page overflow at 320px @ 20px came solely from the pre-existing `Format` segmented control in `.comparison-controls`.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW. No merge blockers; both LOW findings are follow-ups.
