# Code Review 2: stillstats#576

- **Branch:** `stillstats-576-phone-retention-picks-first`
- **PR:** https://github.com/nick-vogel/stillstats/pull/582
- **Head:** `dff78388198f6378173aa0b627f5bbc826330c3c`
- **Fixed point:** `origin/main` (`d191c050`)
- **Commits:**
  - `dff78388 stillstats#576 Fix code review 1: "Go to" survives a WebKit press, its region says each seek once, and the gate tests go red`
  - `67f20c6c stillstats#576 code review 1 (Gemini)`
  - `677400e2 stillstats#576 On a phone, Retention shows the curve and the picks before the candidates`
- **Review mode:** Pass 2, both axes run inline by the independent review sub-agent (Gemini).

## Pass 1 Fix Verification

- **STD-1 (6 "as before" tests green on `origin/main`):** Fixed. `apps/web/src/phone-retention.test.ts:271-298` and `488-508` now assert the phone-with-flag-on state before asserting the gated-off state. `~/.claude/bin/red-check origin/main` exited 0 (`red-check: 22 new tests, all red on origin/main`).
- **STD-2 (`RetentionPoint` unkeyed, conditionally mounted live region):** Mostly fixed; one LOW gap remains (`STD-5` below). The live region is now always mounted (`apps/web/src/AudienceRetention.tsx:339-341`), keyed by `step`, and empties on `group.index` changes, but still keeps local state instead of speaking through `group.group` (`useSliderGroup`).
- **SPEC-1 (`"Go to"` blurs the plot to `null` and unmounts on WebKit before `click`):** Fixed. `apps/web/src/AudienceRetention.tsx:294-297,328` attaches `onMouseDown={onPress}` calling `event.preventDefault()` and `event.currentTarget.focus({ preventScroll: true })`, mirroring `apps/web/src/CursorPlot.tsx:177-180`, with a regression test at `apps/web/src/phone-retention.test.ts:513-528`.
- **SPEC-2 (stale seek text on revisit and silent repeated `"Go to"`):** Fixed. `apps/web/src/AudienceRetention.tsx:282-287,329-341` clears `spoken.text` when `group.index` changes and increments `spoken.step` on each `"Go to"` click, with regression tests at `apps/web/src/phone-retention.test.ts:537-561`.
- **Deferred in pass 1 (`STD-3`, `STD-4`, `SPEC-3`):** Untouched by `dff78388` and not made worse; not re-reported.

## Standards

Sources checked: `~/.claude/rules/` (`tests-can-go-red.md`, `measured-claims.md`), `~/.claude/docs/review/rules/` (`card-is-one-link.md`, `comments-must-be-load-bearing.md`, `leave-the-code-better.md`, `nearest-in-repo-precedent.md`, `test-every-fallback-path.md`, `tests-state-a-rule.md`, `whole-surface-of-a-change.md`), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), and the smell baseline.

Checks run:

- `~/.claude/bin/red-check origin/main`: exited 0 (`red-check: 22 new tests, all red on origin/main`).
- `pnpm --filter @creator-analytics/web exec vitest run src/phone-retention.test.ts`: 22/22 passed.
- `pnpm check:private --range origin/main..HEAD`: exited 0 with no findings.
- `pnpm typecheck` and `pnpm lint`: exited 0; zero new diagnostics in modified files.

### Hard violations

1. **`nearest-in-repo-precedent.md`: `RetentionPoint` duplicates `useSliderGroup`'s live-region state locally instead of speaking through `group.group.say`.**
   `apps/web/src/AudienceRetention.tsx` (lines 282-287, 329-332, 339-341):

   ```tsx
   const [spoken, setSpoken] = useState({ step: 0, text: '' })
   const [spokenAt, setSpokenAt] = useState(group.index)
   if (spokenAt !== group.index) {
     setSpokenAt(group.index)
     setSpoken((last) => ({ step: last.step, text: '' }))
   }
   ...
   onClick={(event) => {
     const text = onMove(seconds, 'absolute', seekInputOf(event))
     setSpoken((last) => ({ step: last.step + 1, text }))
   }}
   ...
   <p className="visually-hidden" aria-live="polite">
     <span key={spoken.step}>{spoken.text}</span>
   </p>
   ```

   Citation: `nearest-in-repo-precedent.md` ("Before you choose how to solve a problem, find the nearest place this repo already solved the same shape of problem, and mirror it."). `RetentionPoint` already receives `group.group` (`useSliderGroup`, `apps/web/src/ChartSlider.tsx:18-47`) and joins its focus group via `data-chart-hover={group.group.id}`, yet maintains a separate local `{ step, text }` state plus render-time `setState` instead of calling `group.group.say(text, rowId)` and reading `group.group.announcer === rowId ? group.group.announcement.text : ''` as `ChartSlider.tsx:92-95,102-104,158-162` does. Because it bypasses `group.group`:
   - Clicking `"Go to"` leaves the plot's own live region populated in the DOM instead of clearing it by handing `announcer` to the row.
   - Returning to the plot at the same index to tap, hover (`group.group.quiet()`), click, or press Enter/Space (`group.group.say`) does not change `group.index`, leaving `RetentionPoint`'s live region populated alongside the plot's.
   - Pressing `Home` at the first point or `End` at the last point on the plot after `"Go to"` sees the plot's own `spoken !== ''` (`ChartSlider.tsx:130`) and stays silent instead of re-reading the point.

### Judgement calls (smell baseline)

None beyond pass 1's deferred `STD-4`.

## Spec

Sources checked: GitHub issues `#576` and parent epic `#568`, `docs/research/filters-and-controls.md` ("C. Chart first" and "What the three directions share"), `docs/adr/0020-youtube-player-loads-with-the-video-screen.md`, and `packages/api-types/src/flags.ts`.

### (a) Missing or partial requirements

None.

### (b) Scope creep

None.

### (c) Wrong implementations

None beyond pass 1's deferred `SPEC-3` (awaiting Nick's answer on PR #582).

### (d) and (e) Flag checks

- **(d) Release Strategy gating:** Pass. Epic `#568` Decision 7 assigns Retention's phone changes to `release_phone_retention`. `apps/web/src/App.tsx:675` reads `release_phone_retention`, passes `phoneRetention` to `VideoDetail` (`App.tsx:1671`, `VideoDetail.tsx:430,818`) and `RetentionComparison` (`App.tsx:1680`), and both screens gate all new markup and behavior on `phoneRetention && phone` (`AudienceRetention.tsx:106`, `RetentionComparison.tsx:243`), where `usePhoneWidth()` checks `!window.matchMedia('(min-width: 40rem)').matches` (`apps/web/src/phone-width.ts:8-24`). With `release_phone_retention` off, or from `40rem` up (including 720x450 at 200% zoom), no user-visible change runs.
- **(e) Flag registry:** Pass. The diff adds no new flag; `release_phone_retention` lives in `packages/api-types/src/flags.ts:37` as `{ name: 'release_phone_retention', kind: 'release', default: false, epic: 'stillstats#568' }`.

## Summary

Inline review (both axes): Standards 1 finding (worst: `STD-5`, LOW, `RetentionPoint` keeps local live-region state instead of speaking through `group.group.say`); Spec 0 findings.

BEGIN FINDINGS

### STD-5 RetentionPoint keeps local live-region state instead of using group.group.say

severity: LOW
verified: confirmed
where: apps/web/src/AudienceRetention.tsx:282
evidence: Read `apps/web/src/AudienceRetention.tsx:282-287,329-341`, `apps/web/src/ChartSlider.tsx:18-47,92-104,129-132,158-162`, and `apps/web/src/CursorPlot.tsx:62-68,98-101,238-241`: `RetentionPoint` already holds `group.group` (`useSliderGroup`) for focus, yet duplicates `{ step, text }` locally with a render-time `setState` instead of calling `group.group.say(text, rowId)`. As a result, `"Go to"` leaves the plot's live region populated, `group.group.quiet()` or same-index plot actions do not clear `RetentionPoint`'s live region, and pressing `Home`/`End` at an endpoint on the plot after `"Go to"` stays silent (`ChartSlider.tsx:130`).

END FINDINGS
