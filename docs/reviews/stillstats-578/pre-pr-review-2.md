# Pre-PR review: stillstats#578 Remove the phone controls flag (adversarial)

**Branch:** `stillstats-578-phone-controls-flag` vs `origin/main` (merge-base `b35c322f01886b8e086f7b05adb57b6c1ebb29af`, Merge pull request #820 from nick-vogel/stillstats-799-site-walk-lines)
**Reviewed at:** HEAD `d53205ecfe626d13effc2ea94b5dbdcec5ff0776` (stillstats#578 pre-PR review 1) + 0 uncommitted files, 29 files total, +657 / −719
**Reviewed against:** stillstats#578, the width and layout decisions in stillstats#568, the desktop walk requirement in stillstats#570, AGENTS.md, testing and tests-can-go-red
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                | Method                                                                                                                 | Result                                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Checkout                             | Checked origin, AGENTS.md, merge base, starting status and `git diff --check`                                          | Stillstats, clean at start, no whitespace errors                                                                   |
| Project suite                        | `pnpm test` at HEAD on Node 24.22.1                                                                                    | Passed across 361 files, 8,421 tests passed and 2 expected failures                                                |
| Browser walk                         | `pnpm test:browser` in a temporary export of HEAD with local fonts and installed dependencies                          | Passed all 325 steps, no content security policy violations                                                        |
| Focused tests                        | Production values, 17 project files and four failed-settings cases in a temporary test file                            | 329 passed across 18 files                                                                                         |
| API and extension                    | Parsed both environment files, reinserted the old key as true, false and null, ran registry and extension tests        | Held. Both files load, extra keys fail, the extension handles an unknown key                                       |
| Missing settings                     | Failed the client settings request at 375, 639, 640 and 720px                                                          | Held. The bar, list and Filters followed width                                                                     |
| Old settings and repeated resizes    | In Chrome passed the retired key as false, true or absent, then resized through 639, 640, 641, 639, 640 and 375px      | Held. Format kept focus and Shorts, the sort stayed in the URL and the table appeared at 640px                     |
| Summary                              | Delayed answers, custom layouts, missing charts card, empty chart selection and unavailable revenue                    | Held. Saved order and placeholder cases passed                                                                     |
| Chart options                        | Changed mode and grouping across a resize, removed the last chart, closed the sheet three ways, checked a single video | Held. Choices, focus and video-specific controls passed                                                            |
| Video list                           | Changed sort, page, source and visibility across widths, expanded rows and hid the sorted column                       | Held. State, accessible names and sort fallback passed                                                             |
| Late and failed downloads            | Held the rows and sheet imports, moved focus, dismissed and reopened, failed each chunk                                | Held. No stolen focus or duplicate sheet, reload alert confined to the list                                        |
| Desktop scroll                       | Replaced sticky positioning with relative positioning in Chrome after each page loaded                                 | Broke. All six negative top coordinates passed the revised check                                                   |
| Phone scroll, date picker and charts | Exercised the phone walk with the two date ranges, short screens, double presses and theme changes                     | Held. Scroll-away, picker and chart placement steps passed                                                         |
| Other callers                        | Checked Audience, the Year report, a single video, launch chart marking and the revenue card in the walk               | Held. All related steps passed                                                                                     |
| Removal boundary                     | Searched HEAD for the exact key, the old prop and the old hook, then counted review records separately                 | Held outside the review archive. The literal repository-wide search still finds the key in 40 review files at HEAD |

**Overall:** The desktop bar stayed at the top in all six unmodified samples. The walk also passed when the bar moved completely offscreen. Strengthen the desktop check and leave the application layout alone.

## Confirmed Issues

### 1. The desktop walk accepts a controls bar that scrolls offscreen — LOW

- **Location:** `apps/site/test/screenshot/browser-walk.ts:11228`
- **Attribution:** Pre-existing, exposed. `git show b35c322f:apps/site/test/screenshot/browser-walk.ts` shows the same one-sided comparison at line 11271. `git log -S'bar.stuckTop > 0.5' b35c322f..HEAD -- apps/site/test/screenshot/browser-walk.ts` points to `61a56ed3` (stillstats#578 Remove the release_phone_controls flag). The rewrite drops the on/off size comparison and leaves this as the only geometry check in the step that now explicitly promises a sticky bar.
- **Real-world trigger:** A future desktop layout change lets the bar scroll with the page, for example at 200% zoom. The check stays green. LOW because the failure required a test mutation and the shipping bar stayed put. Reassess if the normal walk measures a negative top outside tolerance without the mutation.

**Evidence**

```ts
if (bar.hasSelect || bar.hasRadios !== expectRadios || bar.stuckTop > 0.5) {
  problems.push(`${screenName} at ${label}, bar changed: ${JSON.stringify(bar)}`)
}
```

**Failure mode** After scrolling 400 CSS pixels, the unmodified bar measured 0 on Channel, Audience and one video at both sizes. With relative positioning, the same step accepted −212.21875 CSS pixels at 720×450 and −270.8125 at 1440×900 on each screen. The saved repro isolates the 720×450 regression and keeps 1440×900 as a control.

**Recommended fix** Use the two-sided tolerance already used at `apps/site/test/screenshot/browser-walk.ts:1938`.

```diff
-              if (bar.hasSelect || bar.hasRadios !== expectRadios || bar.stuckTop > 0.5) {
+              if (bar.hasSelect || bar.hasRadios !== expectRadios || Math.abs(bar.stuckTop) > 0.5) {
```

**Remediation brief**

- **Design intent:** From 40rem up, the bar stays at the viewport top after scrolling. The half-pixel tolerance accommodates fractional layout in either direction. Below that width the bar should leave the viewport.
- **Full surface:** The screen loop at `apps/site/test/screenshot/browser-walk.ts:11199` and the two sizes at line 11207 share the measurement at lines 11217 to 11227 and the single condition at line 11228. Only that condition needs changing. The phone counterpart at line 10901 measures the bottom edge for the opposite behavior.
- **Must preserve:** Keep both sizes, all three routes, the Format radio and select checks, scrolling back to zero, per-screen failures and the cleanup in `withFlags`. The normal walk must pass and the repro must see all three failures at 720×450 only. A setup or navigation failure must still fail the run.
- **Do not touch:** Leave `apps/web/src/app.css:1959` and `:2053`, the phone scroll check and the viewport hooks alone. See the resize and phone checks below.
- **Proof:** From the repository root run `pnpm test:browser` to provide the builds, then `node docs/reviews/stillstats-578/repro/desktop-bar.mjs`. The second command exits 1 at HEAD with “The walk accepted a bar that scrolled away at 720x450”. It must exit 0 when the normal step passes and the mutated step reports each affected screen.

## Reviewed and Dismissed

- held: The API accepted staging and production, rejected the extra key in all three variants and kept the separate Retention and extension settings.
- held: A failed settings request still produced the appropriate list and bar at all four test widths.
- held: Repeated crossings with stale or missing settings preserved the focused Format choice, sort and page width in Chrome.
- held: The chart-first and placeholder suites kept the saved order when the charts card or all selected charts were absent.
- held: Chart options retained mode and grouping, returned focus on dismissal and omitted grouping on one video.
- held: The list and sheet suites preserved sort, filters and page through resizes and covered hiding the active sort column.
- held: Late imports respected a newer focus target. Both failed downloads left the shell mounted with a reload path.
- held: The phone bar scrolled clear and the double-press, chart placement and sheet steps passed in headless Chrome.
- held: The walk passed the Year report, Audience, video detail, marked video row and revenue card cases.
- held: The old key, prop and hook have zero matches outside `docs/reviews`. The archive held 39 matching files at the base and 40 at the reviewed HEAD. I excluded those preserved audit records from the removal check.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW. The desktop walk check is a follow-up. No merge blocker from this pass.
