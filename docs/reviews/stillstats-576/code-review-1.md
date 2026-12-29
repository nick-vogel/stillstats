# Code Review 1: stillstats#576

- **Branch:** `stillstats-576-phone-retention-picks-first`
- **PR:** https://github.com/nick-vogel/stillstats/pull/582
- **Head:** `677400e26c1c4b9ba127d101c202f0ec78f83104`
- **Fixed point:** `origin/main` (`d191c050`)
- **Commits:** `677400e2 stillstats#576 On a phone, Retention shows the curve and the picks before the candidates`
- **Review mode:** Both axes run inline by the independent review sub-agent (Gemini).

## Standards

Sources checked: `~/.claude/rules/tests-can-go-red.md`, `~/.claude/rules/measured-claims.md`, `~/.claude/docs/review/rules/` (`card-is-one-link.md`, `comments-must-be-load-bearing.md`, `leave-the-code-better.md`, `nearest-in-repo-precedent.md`, `test-every-fallback-path.md`, `tests-state-a-rule.md`, `whole-surface-of-a-change.md`), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), and the smell baseline. `pnpm check:private --range origin/main..HEAD` exited 0 with no findings.

### Hard violations

1. **`tests-can-go-red.md` (and `nearest-in-repo-precedent.md`): 6 of 19 new tests pass unchanged on `origin/main`.**
   Running `~/.claude/bin/red-check origin/main` exited 1 and reported six new tests green on `origin/main`:
   - `apps/web/src/phone-retention.test.ts` (lines 271-289):

     ```ts
     test.for([
       { width: 375, on: false },
       { width: 640, on: true },
       { width: 1024, on: true },
     ])(
       'at $width wide with the flag on: $on, the legend is as before, with no Remove and no count',
     ```
   - `apps/web/src/phone-retention.test.ts` (lines 479-489):

     ```ts
     test.for([
       { width: 375, on: false },
       { width: 640, on: true },
       { width: 1024, on: true },
     ])('at $width wide with the flag on: $on, no point row shows', async ({ width, on }) => {
     ```

   Citation: `tests-can-go-red.md` ("a new test that passes unchanged against the code from before the change, unless it is an earlier fix's proof") and `nearest-in-repo-precedent.md` ("solves a problem in a new shape where the repo already has one for the same shape"). The repo's precedent for flag-gating tests (`apps/web/src/date-range-picker.test.ts:71-92`, `apps/web/src/picker-year-of-months.test.ts:152`, `apps/web/src/change-switch-dates.test.ts:205`) asserts both the gated-on and gated-off states inside one test so the test goes red against `origin/main` while still failing if the gate is removed.

2. **`nearest-in-repo-precedent.md`: `RetentionPoint` invents an unkeyed, conditionally mounted live region instead of following `ChartSlider`'s announcement pattern.**
   `apps/web/src/AudienceRetention.tsx` (lines 279, 292, 311, 317-319):

   ```tsx
   const [spoken, setSpoken] = useState<{ at: number; text: string } | null>(null)
   ...
   {cards && (
     <>
       ...
       onClick={(event) =>
         setSpoken({ at: seconds, text: onMove(seconds, 'absolute', seekInputOf(event)) })
       }
       ...
       <p className="visually-hidden" aria-live="polite">
         {spoken?.at === seconds ? spoken.text : ''}
       </p>
     </>
   )}
   ```

   Citation: `nearest-in-repo-precedent.md` ("Before you choose how to solve a problem, find the nearest place this repo already solved the same shape of problem, and mirror it."). `apps/web/src/ChartSlider.tsx:18-47,158-162` and `apps/web/src/chart-slider.ts:91-118` solve this exact problem for retention plots: the `<p className="visually-hidden" aria-live="polite">` container stays mounted, wraps its text in `<span key={step}>` so repeating the same announcement writes a new DOM node, and clears via `quiet()` when the cursor moves or hides.

3. **`comments-must-be-load-bearing.md`: JSDoc on `removeButtons` describes `removeNames`.**
   `apps/web/src/phone-retention.test.ts` (lines 105-112):

   ```ts
   /** Each Remove button's text, its accessible name in the document's order. */
   function removeButtons(container: HTMLElement): HTMLButtonElement[] {
     return [...container.querySelectorAll<HTMLButtonElement>('.comparison-chart-section button')]
   }

   function removeNames(container: HTMLElement): string[] {
     return removeButtons(container).map((button) => button.textContent ?? '')
   }
   ```

   Citation: `comments-must-be-load-bearing.md` ("a comment that no longer matches the code beside it"). `removeButtons` returns `HTMLButtonElement[]`; the comment belongs on `removeNames`.

### Judgement calls (smell baseline)

1. **Possible Duplicated Code: `data-chart-hover` blur check copied from `ChartSlider.tsx`.**
   `apps/web/src/AudienceRetention.tsx` (lines 281-287):

   ```tsx
   function onBlur({ relatedTarget }: FocusEvent<HTMLDivElement>) {
     const next =
       relatedTarget instanceof Element
         ? relatedTarget.closest<HTMLElement>('[data-chart-hover]')
         : null
     if (blurHidesCard(group.group.id, next?.dataset.chartHover)) group.show(null)
   }
   ```

   This duplicates `apps/web/src/ChartSlider.tsx:137-143` verbatim. Extracting a shared helper (for example on `chart-slider.ts` or `group`) keeps the `data-chart-hover` lookup in one place.

## Spec

Sources checked: GitHub issues `#576` and parent epic `#568`, `docs/research/filters-and-controls.md` ("C. Chart first" and "What the three directions share"), `docs/adr/0020-youtube-player-loads-with-the-video-screen.md`, and `packages/api-types/src/flags.ts`.

### (a) Missing or partial requirements

None.

### (b) Scope creep

None.

### (c) Wrong implementations

1. **Tapping or clicking `"Go to"` on Safari blurs the focused retention plot with `relatedTarget === null` and unmounts `"Go to"` before `click` runs.**
   - Spec quote (`#576`): "On one video's retention chart, the point value stays with the seek action, under ADR 0020's player rules." and AC 3: "On one video, the point value and the seek action stay together, and the player loads only as ADR 0020 allows."
   - Spec quote (`docs/research/filters-and-controls.md`, "What the three directions share"): "The optional 'Go to 2:00' action in the study repeats the seek at the selected point only for a playable video."
   - Spec quote (`#568` Acceptance checks): "Nick checks VoiceOver on iOS on staging before each flip."
   - Defect (`apps/web/src/AudienceRetention.tsx:281-316`, `apps/web/src/CursorPlot.tsx:177-180,212-225`, `apps/web/src/ChartSlider.tsx:137-143`): tapping or clicking a plot runs `CursorPlot`'s `onMouseDown`, which calls `event.currentTarget.focus({ preventScroll: true })`. On WebKit (iOS Safari and macOS Safari), pressing a `<button>` does not focus the button, so `mousedown` on `<Button className="retention-point-go">` fires `blur` on the plot with `relatedTarget === null`. `ChartSlider`'s `onBlur` sees `relatedTarget === null`, computes `blurHidesCard(group.id, undefined) === true`, and calls `hide()` (`group.show(null)`), setting `cards` to `null` and unmounting `<Button>` before `click` ever fires. Preventing focus loss on `onMouseDown` (or focusing the button in `onMouseDown`, as `CursorPlot.tsx:177-180` does) avoids dropping the seek on Safari.

2. **`RetentionPoint`'s live region announces a stale `"Video player at <time>."` when stepping back to a previously sought point without seeking, and stays silent on a repeated `"Go to"` at the same point.**
   - Spec quote (`docs/research/filters-and-controls.md`, "What the three directions share"): "The optional 'Go to 2:00' action in the study repeats the seek at the selected point only for a playable video."
   - Defect (`apps/web/src/AudienceRetention.tsx:279,292,311,317-319`): `spoken` holds `{ at: seconds, text }` and is never cleared when the cursor moves or hides. If a user presses `"Go to 0:37"`, steps to another point (`spoken?.at === seconds` becomes `false`, clearing the live region), and then steps back to `0:37` with an arrow key without seeking, `spoken?.at === seconds` becomes `true` again and `<p aria-live="polite">` changes from `""` to `"Video player at 0:37."` even though the player did not move. Conversely, pressing `"Go to 0:37"` a second time at the same point renders the identical string with no keyed node, producing no DOM mutation for screen readers. Mounting `<p aria-live="polite">` conditionally inside `{cards && (...)}` also risks dropped announcements when the region first enters the DOM.

3. **`"Go to"` hardcodes `plot: 'absolute'` in `video_player_seeked` even when the point was picked on the relative retention plot.**
   - Spec quote (`#576` AC 4): "Picking and removing send what they send today, and nothing new."
   - Spec quote (`docs/research/filters-and-controls.md`, "What the three directions share"): "The optional 'Go to 2:00' action in the study repeats the seek at the selected point only for a playable video."
   - Defect (`apps/web/src/AudienceRetention.tsx:311`): `onClick` calls `onMove(seconds, 'absolute', seekInputOf(event))` unconditionally, whereas picking directly on the relative plot sends `plot: 'relative'` (`AudienceRetention.tsx:182-189,237`). Note that PR #582 explicitly asks Nick whether `"Go to"` should send `video_player_seeked` or send nothing; if tracking is kept, it should report the plot that placed the cursor (or follow Nick's call on the PR).

### (d) and (e) Flag checks

- **(d) Release Strategy gating:** Pass. Epic `#568` Decision 7 assigns Retention's phone changes to the second flag (`release_phone_retention`). `App.tsx:675` reads `release_phone_retention`, threads `phoneRetention` into `VideoDetail` (`VideoDetail.tsx:430,818`) and `RetentionComparison` (`App.tsx:1680`), and both screens gate all new markup and behavior on `phoneRetention && phone` (`AudienceRetention.tsx:106`, `RetentionComparison.tsx:243`). With `release_phone_retention` off, or from `40rem` up, no user-visible change runs.
- **(e) Flag registry:** Pass. The diff adds no new flag; `release_phone_retention` already lives in `packages/api-types/src/flags.ts:37` as `{ name: 'release_phone_retention', kind: 'release', default: false, epic: 'stillstats#568' }`.

## Summary

Inline review (both axes): Standards 4 findings (worst: `STD-1`, 6 of 19 new tests pass unchanged on `origin/main`, violating `tests-can-go-red.md`); Spec 3 findings (worst: `SPEC-1`, tapping or clicking `"Go to"` on Safari blurs the focused plot with `relatedTarget === null` and unmounts the button before `click` runs).

## Disposition (implementer, before remediation)

The reviewer's `verified: yes` is recorded below as the gate's dispositions. STD-1, STD-2, SPEC-1 and SPEC-2 are confirmed and fixed in the next commit, STD-2 and SPEC-2 together since both are the one live region. SPEC-1 is confirmed by reading the code against WebKit's documented behaviour, that a press on a button does not focus it; happy-dom cannot show it, so its test pins the mousedown rule that avoids it. STD-3, STD-4 and SPEC-3 are LOW and deferred to the end report; SPEC-3 waits on Nick's answer to the PR's tracking question.

BEGIN FINDINGS

### STD-1 Six new "as before" tests pass unchanged on origin/main

severity: HIGH
verified: confirmed
where: apps/web/src/phone-retention.test.ts:271
evidence: Ran `~/.claude/bin/red-check origin/main` (exit 1): 6 of 19 new tests in `apps/web/src/phone-retention.test.ts` (lines 271-289 and 479-489) are green on `origin/main`, violating `tests-can-go-red.md` and departing from the paired gating-test precedent in `apps/web/src/date-range-picker.test.ts:71-92`.

### STD-2 RetentionPoint invents an unkeyed, conditionally mounted live region instead of mirroring ChartSlider

severity: MEDIUM
verified: confirmed
where: apps/web/src/AudienceRetention.tsx:279
evidence: Read `apps/web/src/AudienceRetention.tsx:279-321` vs `apps/web/src/ChartSlider.tsx:18-47,158-162` and `apps/web/src/chart-slider.ts:91-118`: `RetentionPoint` uses local unkeyed `spoken` state inside `{cards && (...)}` without a `<span key={step}>` or clearing on cursor change, departing from `nearest-in-repo-precedent.md`.

### STD-3 JSDoc on removeButtons describes removeNames

severity: LOW
verified: deferred
where: apps/web/src/phone-retention.test.ts:105
evidence: Read `apps/web/src/phone-retention.test.ts:105-112`: the comment `Each Remove button's text, its accessible name in the document's order.` is attached to `removeButtons` (returns `HTMLButtonElement[]`) instead of `removeNames`, violating `comments-must-be-load-bearing.md`.

### STD-4 Duplicated data-chart-hover blur check in RetentionPoint

severity: LOW
verified: deferred
where: apps/web/src/AudienceRetention.tsx:281
evidence: Read `apps/web/src/AudienceRetention.tsx:281-287` alongside `apps/web/src/ChartSlider.tsx:137-143`: identical `relatedTarget.closest('[data-chart-hover]')` and `blurHidesCard` logic is duplicated across both files (judgement call, Duplicated Code smell).

### SPEC-1 Tapping or clicking "Go to" on Safari blurs the focused plot with relatedTarget null and unmounts the button before click

severity: HIGH
verified: confirmed
where: apps/web/src/AudienceRetention.tsx:306
evidence: Read `apps/web/src/CursorPlot.tsx:177-180,212-225`, `apps/web/src/ChartSlider.tsx:137-143`, and `apps/web/src/AudienceRetention.tsx:281-316`: tapping or clicking a plot focuses it in `onMouseDown`, and pressing `<Button className="retention-point-go">` on WebKit/Safari blurs the plot with `relatedTarget === null`, triggering `hide()` on `mousedown` and unmounting the button before `click` runs.

### SPEC-2 RetentionPoint live region announces stale seek text on cursor revisit and stays silent on repeated "Go to"

severity: MEDIUM
verified: confirmed
where: apps/web/src/AudienceRetention.tsx:317
evidence: Read `apps/web/src/AudienceRetention.tsx:279,292,311,317-319`: `spoken` is never cleared when the cursor moves or hides, so revisiting a previously sought `seconds` via arrow keys re-emits `"Video player at <time>."` without seeking, and clicking `"Go to"` again at the same `seconds` writes no new DOM node.

### SPEC-3 "Go to" hardcodes plot 'absolute' in video_player_seeked even when the cursor was placed on the relative plot

severity: LOW
verified: deferred
where: apps/web/src/AudienceRetention.tsx:311
evidence: Read `apps/web/src/AudienceRetention.tsx:182-189,237,311` and `apps/web/src/video-player.ts:48-49`: `RetentionPoint`'s `onClick` always passes `'absolute'` to `onMove`, whereas picking on the relative plot passes `'relative'`.
END FINDINGS
