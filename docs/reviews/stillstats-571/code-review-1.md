# Code Review — `stillstats#571` (PR #585)

- **Branch:** `stillstats-571-phone-chart-first` (`a67aaf660302ea19c1e5243468f8aeb335215876`)
- **Fixed point:** `origin/main` (`a619056e644c6ce4dd1aae523a8d6da86824e755`)
- **Commit:** `a67aaf66 stillstats#571 On a phone, the channel screen puts the charted figure first, with Add a chart`
- **Spec:** `nick-vogel/stillstats#571` (parent `#568`, settled 2026-12-19 scope move of first-screen fit to `#572` and `#583`)
- **PR:** `nick-vogel/stillstats#585`

## Standards

### Red check

- `~/.claude/bin/red-check origin/main` exited `0`: `red-check: 17 new tests, all red on origin/main` (9 new tests in `apps/web/src/phone-chart-first.test.ts`, 8 new tests in `apps/web/src/summary-grid.test.ts`; the 7 `chartFirstOrderOf` tests fail on `origin/main` because the new export is `undefined`, while each exercises a distinct branch of the new pure helper, and the 10 `App`/`SummaryGrid` tests fail assertions directly on `origin/main`).
- `apps/site/test/screenshot/browser-walk.ts` is not covered by `red-check` and was checked by hand:
  - Step 1 (`browser-walk.ts:11969-12030`) and Step 2 (`browser-walk.ts:12032-12074`) fail on `origin/main`.
  - Step 3 (`browser-walk.ts:12076-12111`) and Step 4 (`browser-walk.ts:12113-12161`) pass unchanged on `origin/main` (Hard Violation 1 below).

### Hard violations (documented standards)

#### 1. Two new browser-walk steps pass unchanged on `origin/main` and omit the `#570` positive-gate precedent

- **Standards:**
  - `~/.claude/rules/tests-can-go-red.md`: _"A new test should fail against the code from before the change... A review fails a change that adds or keeps: a new test that passes unchanged against the code from before the change, unless it is an earlier fix's proof."_
  - `~/.claude/docs/review/rules/nearest-in-repo-precedent.md`: _"Before you choose how to solve a problem, find the nearest place this repo already solved the same shape of problem, and mirror it."_
- **Locations:**
  - `apps/site/test/screenshot/browser-walk.ts:12076-12111` (`state: on a phone a layout with no charts card, and one with every chart off, keep their saved order (stillstats#571)`)
  - `apps/site/test/screenshot/browser-walk.ts:12113-12161` (`state: from 40rem up and with release_phone_controls off, every layout keeps its saved order (stillstats#571)`)
- **Evidence:**

  ```ts
  const read = await readChartFirst()
  const expected = read ? savedOrderIn(cards, read.order) : []
  if (!read || read.order.join() !== expected.join()) { ... }
  ```

  Both steps assert only that the summary keeps its saved order (with `release_phone_controls`, which already existed on `origin/main`). On `origin/main`, every layout already rendered in its saved order at every width and flag state, so neither step can fail on the pre-change code. Compare the nearest in-repo precedent in the same file (`apps/site/test/screenshot/browser-walk.ts:9873-9938`, `stillstats#570`), which opens its gate-check step with `// Positive gate proof: below 40rem with flag on...`, and this PR's own `apps/web/src/phone-chart-first.test.ts:188-214` and `:233-237`, which include the positive phone chart-first assertion inside the same test.

#### 2. PR #585 body drops the ceiling qualifier (`"at most"`) in the prose takeaway for the `#572` estimate

- **Standard:** `~/.claude/rules/measured-claims.md`: _"A saving is a ceiling. A wait a fix would remove is at most the measured wait, less what the fix still pays (the render, the round trip). Name what stays, and write 'at most'."_ / _"A review fails a report that: ... states a total as a saving with no ceiling."_
- **Location:** PR #585 body, `## The first-screen check moves out of this ticket`, final paragraph.
- **Evidence:** Paragraph 3 properly names what `#572` still pays (_"leaves out the room #572's 'Chart options' button on the chart heading will take"_) and qualifies the table (_"Read those plot positions as the highest the plot can start with #572 alone"_), but the takeaway below the table drops `"at most"` and states the ceiling as plain fact:
  > `With the sheet, the plot fits the first screen at 375x812, starts 28px above the fold at 360x640 with Last 28 days (72px with 2025), and starts below the fold at 320x568, where the bar alone ends at 340 to 465px.`

  Because the unmeasured `"Chart options"` button is excluded and the estimated margins are tight (`28px` above the fold at `360x640` Last 28 days; `49px` spare at `375x812` Last 28 days), that sentence should carry `"at most"` and note the remaining `"Chart options"` button height.

### Judgement calls (standards & baseline smells)

#### 1. Partially self-fulfilling expected-order helper (`tests-can-go-red.md`)

- **Standard:** `~/.claude/rules/tests-can-go-red.md`: _"A test builds only its input, and observes only real output. A self-fulfilling test constructs the very value it then asserts on..."_
- **Location:** `apps/site/test/screenshot/browser-walk.ts:11946-11953` (used at `:11994`, `:12101`, `:12148`).
- **Evidence:**

  ```ts
  const keptIn = (types: readonly string[], order: readonly string[]) =>
    types.filter((type) => type === '+' || order.includes(type))
  const savedOrderIn = (cards: readonly LayoutCard[], order: readonly string[]) =>
    keptIn(
      cards.map(({ type }) => type),
      order,
    )
  ```

  Filtering the expected array through the observed `read.order` still catches misordering of rendered cards (and missing `'+'` in Step 1), but would silently pass if cards disappeared from the DOM — and in Step 3 (`landed(false)` waits only for `.summary-grid`), an empty `read.order` (`[]`) produces `expected = []` and passes (`"" === ""`).

#### 2. Possible Speculative Generality — `SummaryGrid` renders `...heading` in edit mode and requires `heading` when `held: true`

- **Smell:** Baseline smell — **Speculative Generality**.
- **Locations:**
  - `apps/web/src/SummaryGrid.tsx:116-120`
  - `apps/web/src/SummaryGrid.tsx:76` and `apps/web/src/ChannelSummaryFigures.tsx:399`
- **Evidence:**

  ```tsx
  if (edit) {
    const index = item.index
    return [
      ...heading,
      // biome-ignore lint/a11y/useSemanticElements: ...
      <div
  ```

  `SummaryFiguresView` never passes `addChart` in edit mode (`phone && !edit ? chartFirstOrderOf(placed, shown) : null`), and edit mode keeps the saved order without `"Add a chart"`. Similarly, `addChart?: { before: string; heading: string; held?: boolean }` requires `ChannelSummaryPlaceholder` to pass `heading: addChartHeading` alongside `held: true` even though `SummaryGrid.tsx:102-103` ignores `addChart.heading` when `held` is true.

### Checked and clean

- `.claude/rules/public-repository.md`: `pnpm check:private --range origin/main..HEAD` exited `0`; commit author is a GitHub noreply address; PR #585 title and body contain no private terms or real creator data.
- `comments-must-be-load-bearing.md`, `leave-the-code-better.md`, `tests-state-a-rule.md`, `whole-surface-of-a-change.md`, `.claude/rules/testing.md`: clean.
- `card-is-one-link.md`, `test-every-fallback-path.md`, `.claude/rules/row-level-security-tests.md`, `.claude/rules/youtube-test-limits.md`: not triggered by this diff.

## Spec

### (a) Missing or partial requirements

None. Every requirement of `#571` (under the settled 2026-12-19 scope where first-screen fit moved to `#572` and `#583`) and `#568` Decisions 1, 3, 5, 6, and 7 is implemented and covered by unit and browser-walk checks.

### (b) Scope creep

None.

### (c) Implementation issues and PR body accuracy

#### 1. Edit-mode loading placeholder uses chart-first order instead of saved order

- **PR #585 body:**
  > "While the summary is read, the placeholder holds the same order, with the heading's place, so the cards land where their places were."
  > "Edit mode keeps the saved order too."
- **Evidence:**
  - `apps/web/src/ChannelSummaryFigures.tsx:298` guards chart-first ordering with `!edit` in `SummaryFiguresView`:

    ```ts
    const chartFirst = phone && !edit ? chartFirstOrderOf(placed, shown) : null
    ```
  - `apps/web/src/ChannelSummaryFigures.tsx:734-741` renders `ChannelSummaryPlaceholder` without checking `edit`:

    ```tsx
    ) : !landed ? (
      <ChannelSummaryPlaceholder
        route={route}
        bounds={bounds}
        revenueConsented={revenueConsented}
        compare={compare}
        phoneControls={phoneControls}
      />
    ```
  - `apps/web/src/ChannelSummaryFigures.tsx:380-391` always applies `chartFirstOrderOf` when `phone` is true.
  - Edit mode can be active before the summary lands (`apps/web/src/App.tsx:1253-1267` navigates to the summary and calls `setEditDraft(draft)` immediately when opening Edit layout from Audience, Retention, a video, or an after-publish window; also noted at `apps/web/src/SummaryGrid.tsx:85`). On a phone with `release_phone_controls` on, the placeholder renders in chart-first order (with the empty `.summary-add-chart` box) and then jumps to saved order when `SummaryFiguresView` lands. Passing `phoneControls={phoneControls && !edit}` (or an explicit `edit` prop) keeps the placeholder in saved order during edit mode.

#### 2. PR #585 body and test comments are stale regarding the settled scope move to `#572` and `#583`

- **PR #585 body** (`## The first-screen check moves out of this ticket`):
  > "The ticket's first criterion (the charted figure's chart in view on the first screen at 375x812, 360x640 and 320x568) is not met by this PR, and the coordinating thread is moving it: the 375x812 check to #572, and 360x640 and 320x568 to a new ticket under #568."
- **Spec (`#571`, updated 2026-12-19):**
  > "The first-screen fit moved to #572 (375 by 812) and #583 (360 by 640 and 320 by 568) on 2026-12-19: the chart's own toolbar sits above the plot until #572 moves it into a sheet."
- **Evidence:**
  - The PR body still states that `#571`'s first criterion _"is not met by this PR, and the coordinating thread is moving it"_ to _"a new ticket under #568"_, rather than reflecting that the first-screen fit has moved to `#572` (375x812) and `#583` (360x640 and 320x568) and that `#571`'s updated first criterion (order alone) is met by this PR.
  - `apps/web/src/phone-chart-first.test.ts:7-8` has the same stale reference (`#572 and a follow-up under #568` instead of `#572 and #583`).
  - `apps/site/test/screenshot/browser-walk.ts:11873-11875` cites `#572` alone without `#583`.

### (d) Flag-off behaviour and flag name

None. The diff uses `release_phone_controls` (`apps/web/src/App.tsx:675`, passed at `apps/web/src/App.tsx:1760`), matching `#568` Decision 7. With `release_phone_controls` off, `usePhoneLayout(false)` (`apps/web/src/wide-viewport.ts:27-30`) always returns `false`, so `chartFirst` is `null` and `addChart` is `undefined` at every width.

### (e) Flag registry and contract

None. The diff introduces no new flag; `release_phone_controls` is registered in `packages/api-types/src/flags.ts:36` as `{ name: 'release_phone_controls', kind: 'release', default: false, epic: 'stillstats#568' }`.

## Summary

Standards: 4 findings (2 hard violations, 2 judgement calls); worst: two new browser-walk steps pass unchanged on `origin/main` (`tests-can-go-red.md` / `nearest-in-repo-precedent.md`). Spec: 2 findings; worst: edit-mode loading placeholder renders in chart-first order before jumping to saved order on land.

## Disposition (implementer, 2026-12-19)

The reviewer's evidence stays in each finding's report above. The `verified:` field below is the implementer's disposition, as `review-pass` reads it.

- STD-1 confirmed, taken as MEDIUM: walk steps 3 and 4 hold only the saved order. Each gets a positive gate proof first (Everything on a phone with the flag on leads with the charted card).
- STD-2 confirmed: the PR body's takeaway gets "at most" and names the button room it leaves out.
- STD-3 confirmed, LOW: deferred to the end report.
- STD-4 deferred, LOW: a judgement call on a two-line spread; the end report carries it.
- SPEC-1 dismissed: App ends edit mode as soon as the window is below 48rem (`apps/web/src/App.tsx:1383`, `editEnds`, ended in the effect after it), so below 40rem the summary holds edit mode for at most the one frame before that effect, and once edit mode ends the chart-first order is the right one. Nothing jumps to the saved order on landing.
- SPEC-2 confirmed, LOW: the PR body names #583 with the STD-2 edit, as it is not code; the two code comments are deferred to the end report.

BEGIN FINDINGS

### STD-1 Two new browser-walk steps pass unchanged on origin/main and omit the #570 positive-gate precedent

severity: HIGH
verified: confirmed
where: apps/site/test/screenshot/browser-walk.ts:12076-12161
evidence: Steps 3 (:12076-12111) and 4 (:12113-12161) check only `read.order.join() !== savedOrderIn(cards, read.order).join()`, which already holds on origin/main; unlike #570 (:9926-9938), neither opens with a positive gate proof that chart-first activates below 40rem with release_phone_controls on.

### STD-2 PR #585 body drops the "at most" ceiling qualifier in the prose takeaway for the #572 estimate

severity: MEDIUM
verified: confirmed
where: PR #585 body
evidence: The final paragraph of "The first-screen check moves out of this ticket" states "With the sheet, the plot fits the first screen at 375x812, starts 28px above the fold at 360x640 with Last 28 days (72px with 2025)" as plain fact without "at most" or noting the unmeasured "Chart options" button height despite tight margins (49px spare at 375x812, 28px at 360x640).

### STD-3 Partially self-fulfilling expected-order helper in browser-walk.ts

severity: LOW
verified: confirmed
where: apps/site/test/screenshot/browser-walk.ts:11946-11953
evidence: `keptIn` filters expected card types through `order.includes(type)`, so missing cards vanish from `expected` too, and in Step 3 (`landed(false)` waits only for `.summary-grid`) an empty `read.order` (`[]`) matches `expected = []`.

### STD-4 Possible Speculative Generality in SummaryGrid addChart handling

severity: LOW
verified: deferred
where: apps/web/src/SummaryGrid.tsx:76,116-120
evidence: `SummaryGrid` spreads `...heading` inside `if (edit)` (:119) even though edit mode never passes `addChart` (ChannelSummaryFigures.tsx:298), and `addChart` requires `heading: string` even when `held: true` ignores it (SummaryGrid.tsx:102-103, ChannelSummaryFigures.tsx:399).

### SPEC-1 Edit-mode loading placeholder uses chart-first order instead of saved order

severity: MEDIUM
verified: dismissed
where: apps/web/src/ChannelSummaryFigures.tsx:735-741
evidence: `SummaryFiguresView` guards chart-first order with `phone && !edit` (:298), but `ChannelSummaryFigures` passes `phoneControls={phoneControls}` unguarded to `ChannelSummaryPlaceholder` (:735-741); `startEditing` (App.tsx:1253-1267) can start edit mode before the summary lands, causing the placeholder to render in chart-first order and jump to saved order on land.

### SPEC-2 PR #585 body and test comments are stale regarding the settled scope move to #572 and #583

severity: LOW
verified: confirmed
where: PR #585 body; apps/web/src/phone-chart-first.test.ts:7-8; apps/site/test/screenshot/browser-walk.ts:11873-11875
evidence: PR #585 still says #571's first criterion "is not met by this PR, and the coordinating thread is moving it... to a new ticket under #568", while #571 was updated on 2026-12-19 to hold order alone and move first-screen fit to #572 and #583; `phone-chart-first.test.ts:7-8` still says "a follow-up under #568" and `browser-walk.ts:11873-11875` omits #583.
END FINDINGS
