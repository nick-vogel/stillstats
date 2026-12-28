# Pre-PR review: stillstats#801 Remove the unneeded lines in the web app code

**Branch:** `stillstats-801-web-code-lines` vs `origin/main` (merge-base `1c371b4d7c9822ae439978e5a99d8a2097fece85`, Merge pull request #832 from nick-vogel/stillstats-579-phone-retention-flag)
**Reviewed at:** HEAD `98f41446127c777d091bbaa621c490893114ad76` (stillstats#801 Let the dev server test's stand-in record the paths it is asked for), clean checkout, no uncommitted or untracked files, 111 files total, +1,086 / −2,338
**Reviewed against:** stillstats#801 (body and acceptance criteria), the December 2026 audit's web-code findings the issue names (held outside the repository), `.claude/rules/` (public-repository, testing), the global rules and reviewer rubric
**Date:** 2026-12-28
**Reviewer:** 3 code-review agents + verify pass (Claude, `--fresh`), with one agent for the base-checkout test oracle and one for the audit coverage check

Seven commits of the branch's own: 4a1e2720 (dev server proxies the two site pages), a26dc19c (unused exports, props, parameters and guards), 7f1f6fb8 (shared rules written once), d2ffaf47 (comments), 58d1424c (style rules joined), 0cdbd839 (an unused import and an orphaned comment), 98f41446 (the dev server test's stand-in records paths). The rest are merges of `main` and of `stillstats-579-phone-retention-flag`, which is on `main` now.

## What was verified and how

| Check                             | Method                                                                                                                                                                                    | Result                                                                                                                                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint                              | `pnpm lint`                                                                                                                                                                               | Exit 0, 134 warnings, 3 infos. `biome lint` on `apps/web/src/app.css` reports 71 `noDescendingSpecificity` warnings at HEAD. Not compared against the base: a scratch copy did not load the repo's Biome plugins |
| Type check                        | `pnpm typecheck`                                                                                                                                                                          | Passed, every package                                                                                                                                                                                            |
| Web build                         | `pnpm --filter @creator-analytics/web build`                                                                                                                                              | Passed                                                                                                                                                                                                           |
| Full suite                        | `pnpm test` (Postgres global setup, local server)                                                                                                                                         | 363 files passed, 8,496 tests passed, 2 expected failures                                                                                                                                                        |
| Private terms                     | `node scripts/check-private-terms.mjs` and `--range origin/main..HEAD`, with the private list                                                                                             | Both exit 0                                                                                                                                                                                                      |
| Browser walk                      | `pnpm test:browser`                                                                                                                                                                       | Not run in this review: it needs the licensed fonts and a running stack                                                                                                                                          |
| Dev server proxy test can go red  | New test from HEAD run in a scratch checkout at `1c371b4d`                                                                                                                                | Red at `apps/web/test/web.test.ts:681`: `/principles` and `/tools/thumbnail-preview` got Vite's base URL page, not the stand-in API                                                                              |
| New chart address test can go red | At base, mutated `routeWithChartChoice` and `routeWithChartMode` to drop `page`                                                                                                           | Both cases red                                                                                                                                                                                                   |
| New date range test can go red    | At base, mutations of `DateRangePicker.tsx`                                                                                                                                               | Red when re-entering Custom range keeps a stale draft and the leave step skips its reset. Removing only the reset on leaving stays green, as re-entry resets the draft anyway (Minor, below)                     |
| Removed tests                     | Each removed base test run against HEAD's `apps/web` and `packages/api-types` in the scratch checkout                                                                                     | Four fail at HEAD (phone note repeats, summary card guards, client settings without `flags`, Year report without revenue amounts). Each input is one no deployed release sends: see Reviewed and Dismissed       |
| Code splitting                    | rolldown v1.3.4's installed type definitions for `codeSplitting.minShareCount`                                                                                                            | Dropping the `shared` group's `minShareCount: 2` is a no-op: the top-level `minShareCount: 2` is its fallback                                                                                                    |
| Year report amounts made required | `git ls-tree` of release tags for `apps/api/src/year-report.ts`, `git tag --contains a9cce417`                                                                                            | The Year report API first ships in tag 2026.12.26, with the amounts. 2026.12.23.1 has no Year report route                                                                                                       |
| Shared helpers                    | Line-by-line comparison of each new helper with the copies it replaced (fetch helpers, `useMedia`, `isListOrVideo`, `focusOnPress`, `hoverOf`, `amountsOf`, `topBarsOf`, `moneyFormatOf`) | Identical behaviour                                                                                                                                                                                              |
| CSS joins and removals            | Each joined selector's source order, specificity and enclosing block; each removed declaration against the rule said to cover it                                                          | One gap: finding 2                                                                                                                                                                                               |
| Audit coverage                    | Every web-code audit finding checked against the diff at its audited lines                                                                                                                | 135 applied, 2 partly applied, 3 not applied, 4 already removed on `main`. Finding 1                                                                                                                             |
| Orphan importers                  | `grep` across `apps/`, `packages/`, `docs/`, `scripts/` for each removed export, data-slot and `phone-width`                                                                              | None in code. One in a historical repro under `docs/reviews/` (Minor)                                                                                                                                            |

**Overall:** The refactors hold: every shared helper matches the copies it replaced, the full suite, type check, lint and build pass, and the one behaviour fix (the dev server proxy) has a test that is red at the base. Three LOW findings remain, none of them a wrong figure. Before the PR opens, its body needs the two partly applied audit findings named, one entry renamed and the net line count re-measured at HEAD (finding 1).

## Approach decisions

- Guards and fallbacks for API answers older than every deployed release are removed, not kept: the previous release, 2026.12.26.1, sends `flags`, the summary's subscriber and duration fields, and the Year report's ad and Premium amounts. A guard comes back only for a shape a release still running sends.
- CSS that a broader rule covers goes only when the broader rule matches the element in every rendering mode the app's libraries use, including a library's fallback mount on `document.body` (finding 2).

## Confirmed Issues

### 1. The PR body leaves out two audit findings the branch applied only in part, misnames one, and gives a stale net count — LOW

- **Location:** the draft PR body (not in the repository), its "Left as it was" section and its net line count. Code sites: `apps/web/src/App.tsx:294` (`startCheckout`), `apps/web/src/App.tsx:378` (`savePreferences`), `apps/web/src/components/ui/tooltip.tsx:24,30,39`
- **Attribution:** introduced (the PR text of this branch)
- **Real-world trigger:** the issue's second acceptance criterion: "The PR gives the net lines removed, and names every audit finding in its area that it left in place, with the reason." No user path, so LOW, and it still gates the PR, since the criterion is the issue's.

**Evidence**

- The audit's finding on the repeated fetch, status check and cast in `App.tsx` is applied at 11 of its 14 sites. `startCheckout` (`fetch('/api/me/checkout', …)`, returns `false` on a 409) and `savePreferences` (`fetch('/api/me/preferences', …)`, reads no body) keep their own fetch.
- The audit's finding on placement props no caller passes in `tooltip.tsx` is applied for `alignOffset` only. `sideOffset = 4`, `sideOffset={sideOffset}` and the `Pick<…, 'align' | 'alignOffset' | 'side' | 'sideOffset'>` stay, and no `TooltipContent` caller passes `sideOffset` (`grep -rn "TooltipContent" apps/web/src --include=*.tsx | grep -v components/ui | grep -c sideOffset` prints 0).
- The draft names "one small pattern in the settings code that the feedback code follows too". The finding left in place is the admin feedback strings' repeated "pending approval" note, which `feedback.ts` follows.
- The draft gives +1,081 / −2,338, 1,257 fewer, measured at b0234aae. At HEAD, `git diff --shortstat 1c371b4d HEAD` gives +1,086 / −2,338, 1,252 fewer.

**Failure mode**: the PR as drafted does not meet the issue's acceptance criterion: a reader of the PR cannot tell that two findings were left part done, or why.

**Recommended fix**: in the PR body's "Left as it was": add one entry for the checkout and save-preferences fetches with the reason they do not fit the two helpers (checkout answers `false` on a 409 and save reads no body), and one for the tooltip's `sideOffset` with its reason, or apply that one by hard-coding `sideOffset={4}` as `popover.tsx` does; rename the settings entry to the admin feedback strings; re-measure the net count at the final HEAD.

**Remediation brief**

- **Design intent:** the issue asks the PR to account for every audit finding in the web code: applied, or named with a reason. The audit's findings are the private input; the PR names them in plain words, never with private material.
- **Full surface:** the PR body's net count and "Left as it was" list. If the tooltip finding is applied instead: `apps/web/src/components/ui/tooltip.tsx:24` (drop the `sideOffset = 4` parameter), `:30` (drop `'sideOffset'` from the `Pick`, and `'alignOffset'`, which the branch already stopped reading), `:39` (`sideOffset={4}`).
- **Must preserve:** the tooltip's offset of 4 from its trigger. `AccountMenu.tsx:137` passes `sideOffset` to `DropdownMenuContent`, not to the tooltip, and stays.
- **Do not touch:** `startCheckout` and `savePreferences` (their 409 and no-body handling differ from `answerOf` and `answerOrRefusalOf` on purpose).
- **Proof:** `git diff --shortstat "$(git merge-base origin/main HEAD)" HEAD` matches the body's figures; with the tooltip change, `pnpm --filter @creator-analytics/web typecheck` passes.

### 2. A chart's hover card gets default paragraph margins in a browser without the Popover API — LOW

- **Location:** `apps/web/src/app.css`, the rule removed just above `.chart-hover-title` (HEAD around line 2881)
- **Attribution:** introduced. `git show 1c371b4d:apps/web/src/app.css | grep -n -A2 'chart-hover-card p'` shows the rule at base. The branch removed it in 58d1424c as covered by `.app p { margin: 0 }`.
- **Real-world trigger:** a reader on a browser with no `showPopover` (Safari before 17, Firefox before 125), or one where `showPopover` throws, hovers a metric or launch chart. MEDIUM is not reached: the change is cosmetic, the browsers are old, and in that mode `.cursor-plot .ts-chart-tooltip` and `.launch-chart .ts-chart-tooltip` already stop matching.

**Evidence**

```css
-.chart-hover-card p {
-  margin: 0;
-}
```

`@tanstack/charts` `dist/tooltip-portal.js:112-118`: `moveToFallback()` appends the tooltip to `document.body ?? document.documentElement` when `showPopover` is missing or fails.

**Failure mode**: in the fallback the hover card sits outside `main.app`, so `.app p` no longer matches, and each `<p>` in the card (its title, `CursorPlot.tsx:271`) takes the browser's 1em top and bottom margin. With the Popover API the card stays inside `.app` and nothing changes.

**Recommended fix**

```diff
+.chart-hover-card p {
+  margin: 0;
+}
+
 .chart-hover-title {
```

**Remediation brief**

- **Design intent:** the chart tooltips are TanStack Charts popovers. They render inside the chart, so inside `.app`, when the browser has the Popover API, and on `document.body` when it does not. A rule for their content cannot rely on `.app` ancestry.
- **Full surface:** `apps/web/src/app.css`, the one rule above `.chart-hover-title`. The other removed `margin: 0` rules (What's new, feedback, retention point value, year head) sit on elements that are never portaled and stay removed.
- **Must preserve:** every other join and removal in 58d1424c.
- **Do not touch:** `.whats-new-item h2` and the other removed margins (Reviewed and Dismissed).
- **Proof:** `grep -n -A2 '^\.chart-hover-card p' apps/web/src/app.css` prints the rule. jsdom evaluates no stylesheet, and testing.md bars asserting CSS values, so the visual check is by hand: in Chrome, run `delete HTMLElement.prototype.showPopover` in the console before hovering a chart, and the card's title has no margin.

### 3. Comment hygiene — LOW (aggregated)

- `apps/web/src/Placeholder.tsx:167-170`: "Whether the charts group their days, as the channel summary's do (stillstats#357): off when absent, as on the video detail." → "Whether the charts group their days, as the channel summary's do (stillstats#357), and carry the upload marker rows under the first and last charts, which only the summary draws: off when absent, as on the video detail." (The branch folded the old `uploadMarkers` prop into `grouped`, `Placeholder.tsx:274`.)
- `apps/web/src/ChartSlider.tsx:18-21`: "A press focuses the slider, never the library's svg inside it: …" → "A press focuses the element pressed. On a slider, never the library's svg inside it: its tab index of -1 takes focus from a press, and Chrome drops the aria-hidden of a focused element's ancestors for good. On the retention point's Go to button, as WebKit focuses no button on a press (`AudienceRetention.tsx:418`)."
- `apps/web/src/app.css:122-123`: "A disabled quiet button, such as "Clear all picks" with no pick (creator-analytics issue 1049), takes the muted ink a disabled field does and no hover." → "A disabled quiet button, such as "Clear all picks" with no pick (creator-analytics issue 1049), takes the muted ink a disabled field does and no hover. The Year report's actions take the same ink while the report is read, through `aria-disabled` so they keep focus." (The joined `aria-disabled` selector still takes `.button:hover`, so "no hover" holds for the first selector only.)
- `apps/web/src/app.css:524-526`: "The Grants tab: the reading width, as the feedback tab keeps it; the form's fields in a row that wraps, … then one grant to a block, each field a label above its value, as a feedback message reads." → "The Grants tab's form: its fields in a row that wraps, each a label above its native field in the visual system's ink, line and field radius. Its reading width and one grant to a block share the feedback tab's rules above."
- `apps/web/src/app.css:5682-5683`: "The figure checklist over the report (creator-analytics issue 957): the group's name as a quiet label over the boxes, as the video list's column switches. It never prints." → "The figure checklist's boxes in a row that wraps (creator-analytics issue 957). Its fieldset and legend share the column switches' rules. It never prints."
- `apps/web/src/card-change.ts:231`: restore the rejected alternative before Nick's acceptance: "Each change is set against its own width, not the sample channel's widest change: that one, 19 characters, fits no card under 5 columns, so a rule fixed by it would drop the number from every card of a 4-column layout." (comments-must-be-load-bearing keeps a decision made and rejected.)
- `apps/web/test/web.test.ts:634`: test name "sends every site page the app links to on its own origin to the API, which serves the site's pages" → "sends every site page the signed-out header and footer link to, the sidebar's tool among them, to the API, which serves the site's pages". (The pages come from `siteShell`, not from the app's own links. Every app link today sits under a tested prefix.)

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Phone list note de-duplication and its stillstats#593 test removed (`phone-video-list.ts:103`): the removed test fails at HEAD on its constructed input (`sources: true` columns with `sourcesShown: false`), but production cannot build it. `sourcesShown` is `grouped` from the desktop's shown columns (`VideoList.tsx:908-916`), and the phone's columns are a subset of the same `shownOf` (`phone-video-list.ts:57-58`, only `narrowOnly` columns drop), so the other sources note is in one heading at a time (`card-notes.ts:38-44`).
- Summary card guards for `subscribersGained` and `averageViewDuration` removed (`channel-summary.ts:276,283`): both fields are required in `ChannelSummaryAnswer` and sent by every tag from 2026.12.4. A crash needs a rollback to 2026.11.30, past eleven releases.
- `flagOf` without `?.` on `flags` (`client-settings.ts:29`): the API sends `flags` since befdaec8 (2026-12-02), in every release tag from 2026.12.4.
- Year report ad and Premium amounts made required (`packages/api-types/src/year-report.ts`): the Year report route first ships in 2026.12.26 with the amounts. No released API answers it without them, and nothing stores the answer on the client.
- `minShareCount: 2` removed from the `shared` chunk group (`vite.config.ts`): the top-level `minShareCount: 2` is the group's fallback (rolldown v1.3.4 type definitions).
- `youtube-player.ts` no longer chains an earlier `onYouTubeIframeAPIReady`: nothing in `apps/` or `packages/` sets it.
- `budgetScreenOf` checks audience and retention before the other screens (`screen-timing.ts:32-35`): no route builder sets `audience` or `retention` together with another screen (`routeToList` strips both).
- `App.tsx` fetch helpers, `postBlockRemoval`, `readSavedLayouts` moved to the top of the signed-in effect: same requests, same 409 branch and error text; only the order in which reads are sent changes, and no test or code depends on it.
- `usePhoneWidth()` replaced by `!useWideViewport()`: same 40rem query, both server snapshots resolve to desktop.
- Header's `ChannelPicker` branch, `PhoneVideoList`'s Escape handler, `LayoutDialog`'s `find`, `VideoList`'s `onSort` fallback, `CustomRangeCalendar`'s optional `status`, `OptionsSheet`'s `doneText`: each unreachable or given one value by every caller.
- Placeholder's `uploadMarkers` folded into `grouped`: every caller paired them (summary both on, video detail both off). Only its comment needs the fix in finding 3.
- Popover, select, dropdown and tooltip props removed: hard-coded values equal the old defaults or the one caller's values. The removed `toast-portal` and `native-select-optgroup` data-slots are selected nowhere.
- Every other CSS join: no joined selector moved across an `@media`, `@container` or print block, none holds `:has()` or a vendor pseudo-element, and no rule of equal specificity between the old and new positions sets the same property.
- Every other removed `margin: 0`, `justify-self: start`, the `.toggled-hint .switch-hint` font size, the `views-chart-*` strokes and `--color-ring`: each is covered for every element it matched, or matched nothing.
- `dropdown-menu.tsx` "A cn() call, not a bare string, so the built CSS test reads its classes" removed: no test parses `cn(` calls, and Tailwind v4 scans every string.
- Removed route helper tests (`routeWithChartChoice`, `routeWithChartMode`): their rule is covered by `chart-toggles.test.ts:252`, which goes red when either drops `page`.
- Removed comments in `chart-choice.ts:47` and `YearReport.tsx:53`: the positional `true` is named by `chartsDrawnOf`'s parameter, and the analytics events sit in the code they name.

## Minor / nits

- `app.css:4437-4440`: `.since-publish tbody th, .traffic-reach tbody th { white-space: nowrap }` repeats `.numbers-table tbody th { white-space: nowrap }` (around line 3633), a join the cleanup walked past.
- `DateRangePicker.tsx:369,416`: the draft reset on leaving the picker is redundant, since `openPicker` and `openCustomView` reset the draft on entry. A walked-past removal, and the reason the new date range test cannot isolate it.
- `docs/reviews/stillstats-677/repro/channel-screen-calendars.test.ts:5,57` imports `earlierLineNameOf`, which this branch removed. No suite or type check reaches `docs/`, so it breaks only a rerun of that historical repro.
- `chart-toggles.test.ts:252` no longer carries a `channel` in its address, as the removed route tests did.
- `date-range-picker.test.ts:409`: `expect(errorText()).toBeTruthy()` checks that an error shows, not which.

## Test quality

Tests added: 3 (`web.test.ts` dev server proxy, `chart-toggles.test.ts:252` two cases, `date-range-picker.test.ts:390` two cases). Red at `$BASE`: the dev server test. Green at `$BASE`, as expected for a behaviour-preserving refactor: the chart address and date range tests, which replace removed tests and go red under mutation at base. Tautology shapes found: 0. No removal tests. `metric-charts.test.ts` now composes `chartsShownOf(choice, chartsExpectedOf(…))` as `Placeholder.tsx` does, with literal expectations, so it is not self-fulfilling. Removed tests: four state rules for answer shapes no deployed release sends (Reviewed and Dismissed); the rest tested removed exports or moved to the tests above.

## Before opening the PR

- **CI readiness:** lint, type check, build and the full suite pass at HEAD. `pnpm test:browser` was not rerun in this review.
- **Commit hygiene:** nothing to drop. Commit this doc with the subject `stillstats#801 pre-PR review 1`.
- **Likely reviewer asks:** the audit coverage (finding 1); that the dropped guards for old answers are a decision, which the PR's "Unused code" line states only as "checks for answers no API image we can run or roll back to sends".

## Verdict

**Ready with follow-ups.** No CRITICAL, HIGH or MEDIUM finding. Before the PR opens, fix the PR body (finding 1), since it is the issue's acceptance criterion. Findings 2 and 3 are LOW and can ride in the same PR or go to a follow-up.
