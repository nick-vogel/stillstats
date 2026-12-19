# Code Review — `stillstats#572` (PR #586)

- **Branch** `stillstats-572-chart-options-sheet` at `37c433abb9db2de99fd9bf0edd29fb1afa9f45a6` (stillstats#572 On a phone, the chart's controls open in a Chart options sheet)
- **Fixed point and merge base** `origin/main` at `5a310810ef06d9cdc012679094c7974cb646a501` (Merge pull request #585 from nick-vogel/stillstats-571-phone-chart-first)
- **Scope** `git diff origin/main...HEAD` and `git log origin/main..HEAD --oneline` cover one commit, 14 files, +1306 / −18. The checkout was clean at the start.
- **Reviewed against** [#572](https://github.com/nick-vogel/stillstats/issues/572), [#568](https://github.com/nick-vogel/stillstats/issues/568), [Chart first](../../research/filters-and-controls.md#c-chart-first) and the live [PR #586](https://github.com/nick-vogel/stillstats/pull/586) title and body on 2026-12-19.
- **Reviewer** Codex, both axes run inline in sequence. The origin, branch, head and worktree instructions matched.

## Standards

Read the worktree's `AGENTS.md`, all four repository rules starting with `public-repository.md`, both global rules, all seven reviewer rules and the code-review smell baseline. Findings 1 and 2 below cover comment accuracy and possible Duplicated Code respectively.

### Red check and verification

- `~/.claude/bin/red-check origin/main` exited 0. Eight App tests and two placeholder tests failed on the base. The three tests in `apps/web/src/chart-options.test.ts:5-79` could not load there because the module is new. I ran their bodies in memory with an empty `{ text: '', name: '' }` stub and Node strict equality assertions. All three failed assertions. No new unit test remained unproved.
- `pnpm exec vitest run --no-cache apps/web/src/{chart-options,phone-chart-options,placeholder,phone-chart-first}.test.ts` passed all 87 tests across four files at HEAD. `git diff --check origin/main...HEAD` and the private-term checks on the commit range and PR text passed.
- I checked all three new steps in `apps/site/test/screenshot/browser-walk.ts` by reading. The first-screen step requires the button at line 12671, the interaction step at 12746–12747 and the parity step at 12851–12854 before checking the unchanged layouts. Each reaches the throw at 12589 on the base, where `git grep -n 'Chart options, ' origin/main -- apps/web/src` finds no opener. I did not rerun Chrome or the iOS staging check.

### PR title, body and copy

The table scopes the plot tops of 628 and 593 CSS pixels to the walk's sample channel, Everything, engaged views, Change on, 375 by 812, the two named ranges and both themes. The walk logs rounded positions and checks the plot top against the viewport at scroll zero (`browser-walk.ts:12661-12685`). The PR claims no saving or full-plot fit. I checked the scope and measurement code under `measured-claims.md`. I did not independently measure those positions.

The draft section covers the title, Show charts, Done, Close chart options, Weekly, Monthly, Quarterly, the spaced middle dot, the spoken-name pattern and the Day/no-grouping rule (`apps/web/src/chart-options.ts:7-20,43-51`). The reused labels come from `chart-grouping.ts:24-27` and `metric-charts.ts:82-83`. No em dash occurs in the PR title, body or added product strings. Draft approval remains Nick's decision.

## Spec

Finding 3 concerns the 320-wide heading with a combined grouping and mode. The 360 by 640 and 320 by 568 first-screen checks belong to #583. Filters and Columns belong to #574.

- **Gating.** #568 decision 1 and #572 keep 720 by 450 unchanged, overriding the study's centred dialog. `packages/api-types/src/flags.ts:36` already registers `release_phone_controls` off by default for `stillstats#568`. No flag was added. `apps/web/src/wide-viewport.ts:12-30`, `ChannelSummaryFigures.tsx:220,263,277,380,422` and `VideoDetail.tsx:356,410,420,843` gate both surfaces and their loading states.
- **Choices and focus.** `MetricCharts.tsx:545-562,688-735` uses the existing grouping and mode and limits one video to Day. The modal lives outside the moving opener. `OptionsSheet.tsx:23-27,94-116` uses the current button ref on close. The App tests cover moving and removing the first chart, dismissal and resize. The walk checks focus inside, Tab containment and all three returns. A real device's safe area and VoiceOver remain staging checks.
- **Tracking.** #572 says “A committed choice sends `control_changed` as today.” #568 decision 6 also says “No new OpenPanel events.” The base has no literal `control_changed` event. `apps/web/src/landing.ts:61-65` declares the three chart events and `analytics.ts:25-28` forwards their names. The sheet reuses those handlers, and `phone-chart-options.test.ts:198-214,216-237` checks the events and silent dismissal. I read the wording as preserving existing events, consistent with the PR. Adding a fourth event would contradict decision 6.

## Confirmed Issues

### 1. Comments misstate the control order and what the tests verify — LOW

**Standards, documented rule.** `comments-must-be-load-bearing.md` requires comments to stay accurate. These statements were introduced in this change.

- `apps/web/src/MetricCharts.tsx:683-685` says “in the same order as on the charts card”. The sheet puts Group by before Show numbers as (704–713). The card puts modes first (727–729). Remove the equivalence and preserve both orders.
- `apps/web/src/placeholder.test.ts:1165-1167` says “holding the text the button lands with”. `Placeholder.tsx:87,273,309-312` renders an empty shape. Describe the place the test actually observes.
- `apps/web/src/phone-chart-options.test.ts:2-9` claims the tests read “the address” and Chrome checks “that it clears the bottom inset”. The resize assertions at 259–281 read the controls, and `apps/site/test/screenshot/browser-walk.ts:12611-12635,12748-12765` checks boxes against the window without a nonzero safe-area measurement. Keep the real inset check with the iOS staging step.

### 2. Two new browser probes repeat the same rectangle reader — LOW

**Standards, judgement call.** Possible Duplicated Code under the smell baseline and `leave-the-code-better.md`. The new `readOptionsButton` and `readSheet` evaluations in `apps/site/test/screenshot/browser-walk.ts:12564-12568,12615-12619` repeat the helper at 12272–12276 in the same block.

```js
const boxOf = (el) => {
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
}
```

A change to which edges the probes collect now has three sites. Define the snippet once in this block and interpolate it into the three browser evaluations, keeping the null case and the same four edges. The three evaluations run in separate scopes.

### 3. The combined mode label crowds long chart headings into the button at 320px — MEDIUM

**Spec.** #572 requires “On the channel screen and one video at 375 and 320 wide, the button names the grouping and mode”. The study at `docs/research/filters-and-controls.md:199` says “Say ‘Quarterly · Running total’ on the button when both apply.”

- **Location** `apps/web/src/app.css:3722-3740`, `apps/web/src/MetricCharts.tsx:357-363,759` and `apps/web/src/OptionsSheet.tsx:45-55`.
- **Attribution** Introduced. The first heading now shares a single flex row with a nonshrinking button. The heading can shrink below its longest word.
- **Trigger** On a 320px-wide channel screen with the flag on, use Everything on a channel with subscriber data. Open `/app/?window=last365&card=subscribersGained&group=quarter&chart=aggregate`. The first heading is “Subscribers gained” (`apps/web/src/cards.ts:69`, `MetricCharts.tsx:221-225`).

**Evidence**

```css
.metric-chart-heading > :first-child {
  min-width: 0;
}
.app .options-sheet-button {
  flex: none;
  min-height: 2.75rem;
  padding: 0.5rem 0.875rem;
  font-size: 0.9375rem;
  white-space: nowrap;
}
```

**Failure mode.** At a 16px root, the two 20px gutters leave 280px (`packages/visual-system/src/styles.css:82`, `apps/web/src/app.css:51-61`). Using the bundled fonts, HarfBuzz reports 171.81px for the label. The 16px icon, 8px internal gap, 28px padding and 2px border bring the button to about 226px (`styles.css:265-275`, `app.css:107-111,3734-3740`). That leaves about 42px after the 12px row gap. “Subscribers” takes about 93px including the negative letter spacing (`styles.css:203-211`, `app.css:2342-2345`). It extends about 39px into the button even after consuming the gap. Normal word wrapping can break before “gained” only. These are font advances and a CSS calculation, not a browser screenshot. The walk checks vertical alignment at 375px (12686–12695) and only the changed name at 320px (12799–12809), so it misses the collision.

**Recommended fix.** Let the combined label wrap within the button at narrow widths and reserve enough width for the heading and its optional info control. Mirror the resulting row height while loading. Keep the full visible and spoken names.

**Remediation brief**

- **Design intent.** The first plot owns one readable heading and opener. The dialog stays mounted when the opener moves. Its choices and events remain shared with the desktop controls.
- **Full surface.** Adjust the shared row and button in `apps/web/src/app.css:3722-3751`, including the heading with info (`SectionHeading.tsx:18-24`). Match the first-row place in `Placeholder.tsx:271-273,308-314`. Exercise the landed row in `apps/site/test/screenshot/browser-walk.ts:12559-12578,12792-12816` and use the held-read pattern at 11248–11282 for height parity.
- **Must preserve.** Keep the ungrouped video and empty-state opener, focus return, both themes at 375 by 812, flag-off and wide layouts, and the four passing suites above. Leave the desktop toolbar order and the #583 first-screen work alone.
- **Proof.** Reproduce the font inputs on macOS with the commands below. Add the route above to the flag-on 320px walk. Compare the actual text rectangles from a DOM Range with the button rectangle after fonts load. A flex item's own box can fit while its text spills out. Run `pnpm test:browser` before and after the fix and require no intersection, no horizontal overflow and matching held and landed row heights.

```sh
hb-shape --face-loader=coretext --font-size=15000 --variations=wght=600 --output-format=json packages/visual-system/fonts/Switzer-Variable.woff2 'Quarterly · Running total' | jq 'map(.ax) | add / 1000'
hb-shape --face-loader=coretext --font-size=18000 --variations=wght=800 --output-format=json packages/visual-system/fonts/CabinetGrotesk-Variable.woff2 'Subscribers' | jq 'map(.ax) | add / 1000 - 11 * 0.54'
```

## Summary

Inline review found two LOW Standards issues, led by inaccurate comments, and one MEDIUM Spec issue, the 320px heading collision.
