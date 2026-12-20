# Pre-PR review: stillstats#583 chart on the first screen on short phones (adversarial)

**Branch:** `stillstats-583-short-phone-chart` vs `origin/main` (merge-base `60c40b67`, "Merge pull request #586 from nick-vogel/stillstats-572-chart-options-sheet")
**Reviewed at:** HEAD `a9e22b4b` (stillstats#583 Bring the chart onto the first screen on short phones), clean tree, 16 files total, +182 / -41 (4 source files: `apps/site/test/screenshot/browser-walk.ts`, `apps/web/src/ChannelSummaryFigures.tsx`, `apps/web/src/SummaryGrid.tsx`, `apps/web/src/app.css`; 12 renders under `docs/reviews/stillstats-583/renders/`)
**Reviewed against:** nick-vogel/stillstats#583 (parent #568) and its acceptance criteria; `AGENTS.md`; `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-19
**Reviewer:** Claude Opus 5.5 (high), adversarial pass

Every figure below is a measurement on the browser walk's sample channel (the stub's `startStubApi(0, { history: true })`), in headless Chrome 159 with the web app built from HEAD. None is a measurement of a real channel.

## What was verified and how

| Check                                                                                                                                                                            | Method                                                                                                 | Result                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: browser walk on HEAD                                                                                                                                                      | `pnpm test:browser`                                                                                    | Passed, 299 steps, no CSP violation. Its #583 step logs plot top 546 (Last 28 days) and 498 (2025) at all three sizes in light and dark mode, Change on |
| Setup: web unit tests on HEAD                                                                                                                                                    | `pnpm exec vitest run apps/web/src`                                                                    | 111 files, 3931 tests passed                                                                                                                            |
| 1. AC1 and AC2 at 375x812, 360x640, 320x568, light and dark, Last 28 days and 2025                                                                                               | The walk's #583 step                                                                                   | Held                                                                                                                                                    |
| 2. AC1 with every chartable lead card (engaged views, revenue, RPM, the Revenue only layout, Subscribers, impressions, watch time), Change on and off, both windows, three sizes | Throwaway CDP probe on the stub, preferences set through `PUT /api/me/preferences`, banner closed      | Held: 48 loads, every plot top inside the window, the lowest 546.4 of 568                                                                               |
| 3. AC1 and AC3 with the "What's new" banner showing                                                                                                                              | `repro/whats-new-banner-first-screen.ts`                                                               | **Broke**: findings 1 and 2                                                                                                                             |
| 4. AC3 for every lead card type, including the revenue card's 44px info button and the RPM line                                                                                  | The probe in row 2, every visible `a`, `button`, `select`, `input` and header child above the plot top | Held: none below 44px with the banner closed                                                                                                            |
| 5. Placeholder to landed summary in the chart-first order, 9 preference sets, three sizes, two windows                                                                           | Throwaway CDP probe holding `*/api/channels/*/summary*` with the Fetch domain                          | Held in 50 of 54 loads. **Broke** with the impressions or CTR chart chosen on 2025: finding 3                                                           |
| 6. Other windows at 320x568 and 360x640                                                                                                                                          | Probe: Last 7 days, Last 365 days, Lifetime, two custom ranges                                         | Held against the criteria's letter (see Reviewed and Dismissed)                                                                                         |
| 7. Narrower widths 280px and 300px                                                                                                                                               | Probe: sideways scroll and header boxes on the channel, video and Audience screens                     | Held                                                                                                                                                    |
| 8. Resize across 40rem                                                                                                                                                           | Probe: 320 to 700 to 320                                                                               | Held                                                                                                                                                    |
| 9. AC4, from 40rem up and flag off                                                                                                                                               | The walk's #570 and #571 steps for 40rem up and flag off, plus reading the selectors                   | Held                                                                                                                                                    |
| 10. Data through readable                                                                                                                                                        | Probe in row 2                                                                                         | Held                                                                                                                                                    |
| 11. The engaged views card's one-line ratio place at 320px                                                                                                                       | Probe: the ratio line's box                                                                            | Held for the sample line                                                                                                                                |
| 12. The header on the channel screen against a video screen                                                                                                                      | Probe: header boxes at 320px                                                                           | Held                                                                                                                                                    |
| 13. A video detail screen at 320x568 with phone controls                                                                                                                         | Probe: sideways scroll and targets                                                                     | Held for this change                                                                                                                                    |
| 14. Callers of `SummaryGrid`                                                                                                                                                     | `git grep`                                                                                             | Cleared                                                                                                                                                 |
| 15. Two charted cards at once                                                                                                                                                    | Probe row 5 (engaged views and revenue) and the walk's "Add a chart" presses                           | Held                                                                                                                                                    |
| 16. A failed summary read in the chart-first order                                                                                                                               | None                                                                                                   | Not run                                                                                                                                                 |

**Overall:** The branch keeps its promise in the state the walk checks: with the banner closed, the plot lands on the first screen at all three sizes for every chartable lead card, every control above it is at least 44px, and the placeholder holds the chart-first cards in place. All three breaks are pre-existing and LOW: the "What's new" banner, which this change does not touch, pushes the plot under the fold on short phones and carries targets under 44px, and #571's placeholder order guesses the wrong lead card when a chosen impressions or CTR chart cannot draw over the range. None blocks the merge.

## Confirmed Issues

### 1. With the "What's new" banner showing, the plot starts below the first screen on short phones (LOW)

- **Location:** `apps/web/src/WhatsNewBanner.tsx:24`, `apps/web/src/app.css:195` (the banner, 80px tall at 320px with its 1.5rem margin, above the controls bar)
- **Attribution:** pre-existing, untouched. `git diff 60c40b67 -- apps/web/src/WhatsNewBanner.tsx` is empty and the branch's `app.css` diff holds no `whats-new` rule. The branch moves the plot up, so the base was further below. The criterion is new with this ticket and the walk checks it only with no banner (the walk opens "What's new" early, which saves the marker).
- **Real-world trigger:** a creator's first visit after any release with highlights. The banner shows on each screen until "What's new" opens or it is closed.

**Evidence** (repro output on HEAD, default preferences, Change on):

```
Last 28 days at 360x640, banner showing: plot top 663 of 640
Last 28 days at 320x568, banner showing: plot top 663 of 568
2025 at 320x568, banner showing: plot top 615 of 568
Last 28 days at 320x568, banner closed: plot top 546 of 568
```
**Failure mode:** banner showing, Last 28 days, 360x640: the plot starts 23px below the first screen. At 320x568 it starts 95px below with Last 28 days and 47px below with 2025. 2025 at 360x640 holds (615 of 640). One press on the banner's close button brings the plot back to the first screen.
**Recommended fix:** On a phone with phone controls, place the banner where it does not sit above the charted figure, such as after the charts card in the chart-first order, or make it short enough to fit the 22px the bar leaves at 320x568 (it cannot as it stands: it takes 80px plus its margin). Show Nick the proposed layout on the PR. Then extend the walk's #583 step to load the channel screen once with the banner showing.
**Remediation brief**

- **Design intent:** #583 promises the top of the charted figure's plot on the first screen at 360x640 and 320x568 for Last 28 days and 2025, light and dark. Everything above the plot on a phone, in order: header, banner (when shown), controls bar, the charted cards. The banner is dismissed by one press and holds no count or alarm (ADR 0011, ADR 0018).
- **Full surface:** `apps/web/src/WhatsNewBanner.tsx:24` and where the signed-in screen renders it; `apps/web/src/app.css:195` to `:230`; the walk's #583 step, `apps/site/test/screenshot/browser-walk.ts` the `walk(` call at line 13094 (its name at 13095).
- **Must preserve:** the banner's region name, link text and close label that the walk's "What's new" banner step checks (`browser-walk.ts:1011`); its one-press dismissal; every screen from 40rem up and with the flag off (AC4, the walk's #570 and #571 steps).
- **Do not touch:** the bar and card tightening this branch made; they hold with the banner closed (rows 2 and 4).
- **Proof:** `node docs/reviews/stillstats-583/repro/whats-new-banner-first-screen.ts` from the repository root after `pnpm --filter @creator-analytics/web build`. It exits 1 now and must print no `the plot starts` line after the fix.

### 2. The banner's link and close button above the chart are below 44px on a phone (LOW)

- **Location:** `apps/web/src/app.css:210` (`.whats-new-banner button`, 1.5rem square), the link in `apps/web/src/WhatsNewBanner.tsx:27`
- **Attribution:** pre-existing, untouched (same evidence as finding 1). The walk's new `smallTargets` check reads `.app-header > :is(a, button), .controls-bar :is(button, select, input), .metric-chart-heading button`, so it never sees the banner.
- **Real-world trigger:** the same as finding 1.

**Evidence** (repro output, every size and window with the banner showing):

```
banner targets below 44px [["See what's new",120,21],["Close this notice",24,24]]
```
**Failure mode:** AC3 reads "Every control above the chart keeps a touch target of at least 44px". With the banner showing, the "See what's new" link is 120x21px and the close button 24x24px, both above the plot.
**Recommended fix:** On a phone with phone controls, give the close button a 2.75rem square hit area with a negative margin so the banner keeps its visual size, give the link a 44px tall hit area through block padding with a matching negative margin, and add `.whats-new-banner :is(a, button)` to the walk's `smallTargets` selector. If finding 1's fix moves the banner below the chart, this criterion no longer covers it, and the targets become a general follow-up.
**Remediation brief**

- **Design intent:** the phone bar and header already reach 44px without growing the page by setting `min-height` or a size on the target alone (`app.css` lines 1143 to 1162 and 1866 to 1887 on HEAD). The banner's X icon stays 1rem.
- **Full surface:** `apps/web/src/app.css:210` to `:221`; `apps/site/test/screenshot/browser-walk.ts`, the `smallTargets` check at line 13075.
- **Must preserve:** the banner's look and size from 40rem up and with the flag off (AC4); the walk's banner step; the close button's accessible name.
- **Do not touch:** the header rules scoped to the channel screen (row 12).
- **Proof:** the same repro as finding 1. It must print no `targets above the chart below 44px` line after the fix.

### 3. With the impressions or CTR chart chosen and 2025 selected, the phone summary swaps its first card as it lands (LOW)

- **Location:** `apps/web/src/ChannelSummaryFigures.tsx:387` to `:398` (the placeholder's `chartFirstOrderOf` over `chartsHeldOf(...)`) against `:302` (the landed order over `shown`)
- **Attribution:** pre-existing, untouched. Introduced by `a67aaf66` (stillstats#571 On a phone, the channel screen puts the charted figure first, with Add a chart): `git log -S'chartFirstOrderOf(' -- apps/web/src/ChannelSummaryFigures.tsx` names only that commit, and `git diff 60c40b67 -- apps/web/src/summary-grid.ts apps/web/src/metric-charts.ts` is empty. This branch changes only how tall the lead cards are, not which card leads.
- **Real-world trigger:** a creator who chose the impressions or CTR chart picks a range the stored history does not cover. The landed summary falls back to the engaged views chart, but the placeholder, which knows nothing of the history, leads with the chosen card.

**Evidence** (repro output on HEAD, 320x568):

```
impressions chosen, 2025: placeholder [["impressions",358],["charts",524],["engagedViews",859]], landed [["engagedViews",358],["charts",523],["watchTime",894]]
BROKE impressions chosen, 2025 at 320x568: 11 cards move as the summary lands, first ["impressions",358]
```
**Failure mode:** the placeholder leads with impressions (or CTR), then the landed summary leads with engaged views, so 11 cards move as the read lands, impressions by about 1,100px. Last 28 days holds for both charts. The same happens at 375x812 and 360x640 (probe row 5).
**Recommended fix:** Let the placeholder's chart-first order know which charts can draw over the selected range before the answer lands, so a chosen chart that will fall back does not lead. First establish whether the stored history's first day is known to the client before the summary read. If it is not, this is a follow-up ticket, not an in-place fix.
**Remediation brief**

- **Design intent:** the placeholder holds every card where it lands (creator-analytics issue 119, stillstats issues 257 and 317). `chartsHeldOf` is "one rule for the placeholder and the landed charts" (`metric-charts.ts:780`), but the landed rule also knows what draws from the answer, which the placeholder cannot.
- **Full surface:** `apps/web/src/ChannelSummaryFigures.tsx:387` to `:398`; `apps/web/src/metric-charts.ts:769` (`chartsExpectedOf`) and `:786` (`chartsHeldOf`); `apps/web/src/summary-grid.ts:163` (`chartFirstOrderOf`); the walk's summary landing step (`browser-walk.ts:10854`), which runs only with the flag off.
- **Must preserve:** `summary-grid.test.ts` "chartFirstOrderOf (stillstats#571)"; the walk's #571 order checks; the held landing in the other 50 loads of probe row 5.
- **Do not touch:** the CSS places this branch added for the lead cards; they hold when the order is right.
- **Proof:** `node docs/reviews/stillstats-583/repro/impressions-placeholder-order.ts` from the repository root after `pnpm --filter @creator-analytics/web build`. It prints two `BROKE` lines now and must print none after the fix.

BEGIN FINDINGS

### F1 With the What's new banner showing, the plot starts below the first screen on short phones

severity: LOW
verified: confirmed
where: apps/web/src/WhatsNewBanner.tsx:24 and apps/web/src/app.css:195, above the phone controls bar on the channel screen
evidence: node docs/reviews/stillstats-583/repro/whats-new-banner-first-screen.ts prints plot top 663 of 640 at 360x640 and 663 of 568 at 320x568 (Last 28 days) with the banner showing, 546 with it closed; pre-existing, untouched

### F2 The banner's link and close button above the chart are below 44px on a phone

severity: LOW
verified: confirmed
where: apps/web/src/app.css:210 and apps/web/src/WhatsNewBanner.tsx:27
evidence: the same repro prints See what's new 120x21px and Close this notice 24x24px above the plot at 360x640 and 320x568; pre-existing, untouched

### F3 With the impressions or CTR chart chosen and 2025 selected, the phone summary swaps its first card as it lands

severity: LOW
verified: confirmed
where: apps/web/src/ChannelSummaryFigures.tsx:387 against :302
evidence: node docs/reviews/stillstats-583/repro/impressions-placeholder-order.ts shows the placeholder leading with impressions and the landed summary with engaged views, 11 cards moving; pre-existing from a67aaf66 (stillstats#571)
END FINDINGS

## Reviewed and Dismissed

- held: AC1 and AC2 by the walk's #583 step, plot top 546 (Last 28 days) and 498 (2025) of 812, 640 and 568, light and dark.
- held: AC1 for engaged views, revenue, RPM, the Revenue only layout, Subscribers, impressions and watch time as the lead card, Change on and off, both windows, three sizes, banner closed (48 loads, all on the first screen).
- held: AC3 for every lead card type with the banner closed, including the revenue card's info button and RPM line, which the walk's own check does not read (it loads only engaged views charted). No control above the plot below 44px.
- held: the chart-first placeholder holds each card's top and height as the summary lands in 50 of 54 loads (default, Change off, revenue, RPM, Revenue only, Subscribers, engaged views with revenue, and impressions and CTR on Last 28 days), at three sizes.
- held: other windows against the criteria's letter, which names Last 28 days and 2025 only. At 320x568 Last 7 days (546.4), Last 365 days (562.7) and Lifetime (458.6) hold, but the custom ranges December 15, 2024 to January 13, 2025 and September 1 to November 30, 2025 start 17.1px and 0.8px below the fold, since their longer earlier-range line grows the bar to 229.3px and 213px. Both hold at 360x640. Noted for Nick as the edge of the promise, not a break of it.
- held: at 280px and 300px no sideways scroll; the header wraps its avatar onto a second row at 300px on the channel screen, and the video and Audience screens, which this branch's header rule does not reach, wrap at 300px too, so the wrap is not introduced.
- held: resizing 320 to 700 to 320 drops and restores `data-chart-first`, the phone bar class, the header's 16px column gap and the screen's 12px row gap (24px and 24px at 700).
- held: AC4. The walk's "release_phone_controls changes the bar only below 40rem and leaves 40rem up and flag-off unchanged (stillstats#570)" and #571's 1440x900, 720x450 and flag-off order steps pass, and every new rule sits behind `.controls-bar-phone` or `.summary-grid[data-chart-first]`, both set only when `usePhoneLayout` (`apps/web/src/wide-viewport.ts:27`) is true.
- held: Data through on its own line, not visually hidden, at 320x568 and 360x640 on Last 28 days (2025 shows no processed line).
- held: the engaged views card's one-line ratio place at 320px. The sample line "Views are 1.2× engaged views" measured 235.2px in a 254px column. At JetBrains Mono's 0.6em advance (8.4px at 0.875rem, computed, not measured) the column holds 30 characters, a multiple up to 123.4. A longer line wraps and moves the page, as the rule's own comment says.
- held: the header on the channel screen against a video screen at 320px. Header height (44px) and the content's top (87px) match; the Menu button moves 4px and the avatar grows from 40px to 44px, by design scoped to the channel screen.
- held: a video detail screen at 320x568 with phone controls has no sideways scroll. Its header wordmark (75x22px) and avatar (40x40px) stay below 44px, as on the base, outside #583's channel screen.
- cleared: `SummaryGrid`'s new optional `chartFirst` prop has two callers, `apps/web/src/ChannelSummaryFigures.tsx:305` and `:403`, both passing it; with it absent the grid carries no attribute and no new rule applies.
- held: two charted cards (engaged views and revenue) land where their placeholders held them, and the walk's "Add a chart" presses pass.
- not run: a failed summary read in the chart-first order, cut at the 12 executed attacks.

## Verdict

No proven break introduced by this branch. Three LOW breaks, all pre-existing and untouched, each a follow-up and none a merge blocker: 1 and 2, the "What's new" banner pushes the plot below the first screen on short phones and carries targets under 44px; 3, #571's placeholder leads with a chosen impressions or CTR chart that will fall back on 2025.
