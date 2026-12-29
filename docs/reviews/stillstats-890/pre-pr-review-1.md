# Pre-PR review: stillstats#890 Let a creator type the video length on the thumbnail preview's badge

**Branch:** `stillstats-890-thumbnail-video-length` vs `origin/main` (merge-base `2a9a682d113d9ccafdad8dc16db261a0cce55f98`, Merge pull request #884 from nick-vogel/stillstats-881-cache-windows)
**Reviewed at:** HEAD `752efbb6e17817e0ba72a67c6965c9cb91aa8e30` (stillstats#890 Let a creator type the video length on the thumbnail preview's badge), clean tree at start, 11 files total, +325 / -27
**Reviewed against:** [stillstats#890](https://github.com/nick-vogel/stillstats/issues/890), `AGENTS.md`, `.claude/rules/`, global review rules, `CONTEXT.md`, `docs/research/youtube-duration-badge.md`
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, High) + verify pass

## What was verified and how

| Check                                                          | Method                                                                                                                                                                                                                       | Result                                                                                                                                                                              |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint and test-limits                                           | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and `pnpm exec biome check` on all 11 touched files                                                                                                               | Passed (0 errors; 0 warnings on touched lines; 4 pre-existing optional-chain warnings and 1 template-literal info on untouched lines of `browser-walk.ts`)                          |
| Typecheck                                                      | `pnpm typecheck` (`pnpm -r typecheck`) across all workspace packages                                                                                                                                                         | Passed                                                                                                                                                                              |
| Public repository hygiene                                      | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                      | Passed                                                                                                                                                                              |
| Thumbnail preview and site suites                              | `pnpm exec vitest run packages/thumbnail-preview/test/ apps/site/test/`                                                                                                                                                      | 20 files, 270/270 passed (including 26 new tests in `duration-badge-text.test.ts` and 3 new tests in `slot-state.test.ts`)                                                          |
| Headless Chrome browser walk                                   | `pnpm test:browser` (`node apps/site/test/screenshot/browser-walk.ts`)                                                                                                                                                       | Passed (325 steps, 0 CSP violations, including the new `stillstats#890` video length badge, width, invalid-text fallback, and blur-hint steps in light/dark and 1280px/375px modes) |
| `#thumbnail-tool:empty` breakpoint and focus-mode Chrome probe | Temp Node CDP probe against built `apps/site/dist` checking all 28 breakpoint edge widths (`320px`–`1300px`) with Switzer loaded, plus `999:59:59` inside focus mode at 375px dark                                           | Passed: 0 height mismatches (>2px) across all 28 widths; `999:59:59` renders at `62.08px × 20px` inside every tile image (`500px` down to `160px`) with 0px horizontal overflow     |
| Edge-case and `$BASE` differential probe                       | Temp Node script testing 40 edge-case inputs to `videoLengthText`/`durationBadgeText` and comparing `toolReducer` against `git show 2a9a682d:packages/thumbnail-preview/src/slot-state.ts` across all 8 pre-existing actions | Passed: all 40 edge cases handled cleanly; 0 divergences from `$BASE` on all pre-existing reducer actions                                                                           |
| `Toolbar` unmount-while-focused repro                          | `pnpm exec vitest run --config docs/reviews/stillstats-890/repro/vitest.config.ts` (`happy-dom`, React 19)                                                                                                                   | Failed red as expected, proving Finding 1 (`aria-invalid` is `null` instead of `'true'` after mode unmount/remount)                                                                 |
| Phase 4.5 tautology audit                                      | Inspected all 29 new/modified test assertions against `$BASE` (`git show 2a9a682d:...`) for removal-test and tautology shapes                                                                                                | 0 removal tests, 0 tautologies; all new tests fail against `$BASE`. Full Vitest run on a `$BASE` checkout was not run (`git worktree add` stays out of non-Claude runs)             |
| Full `pnpm test` across all packages                           | Not run                                                                                                                                                                                                                      | Changes are confined to `packages/thumbnail-preview` and `apps/site`; all 20 affected Vitest files (270 tests) and the full 325-step headless Chrome walk ran and passed            |

**Overall:** Every acceptance criterion of `stillstats#890` holds and was verified by unit tests, differential probes, and headless Chrome across desktop and mobile in light and dark modes: the default badge reads `12:34`, typed `mm:ss` and `h:mm:ss` values normalize to YouTube's format on every candidate and surface (growing leftward to `48.44px` for `1:02:25`), invalid input falls back to `12:34` with an accessible post-blur hint, `#thumbnail-tool:empty` matches mounted height within 2px at all 28 breakpoint edges, and the old comments in `thumbnail-sizes.ts` and `slot-state.ts` are updated. There are zero CRITICAL, zero HIGH, and zero MEDIUM findings, and two LOW findings (a rare focus-unmount state leak in `Toolbar` and one redundant JSDoc line). Note that `stillstats#890`'s open question on OpenPanel tracking remains unanswered; the branch leaves the new field untracked, matching the existing Conversion and New badge controls.

## Confirmed Issues

### 1. Unmounting a focused `Video length` input on mode switch leaves `typingLength` stuck `true` — LOW

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:125-130` (and `172-191`)
- **Attribution:** Introduced in `752efbb6` (`stillstats#890 Let a creator type the video length on the thumbnail preview's badge`). `git show 2a9a682d:packages/thumbnail-preview/src/toolbar.tsx` has no `typingLength` state or `Video length` input.
- **Real-world trigger:** Before format detection is latched, a creator starts loading a vertical Shorts image and moves focus into `Video length` with invalid text before `Image.onload` completes; auto-detection switches `mode` to `'shorts'`, unmounting the focused input without firing `onBlur`. When the creator switches back to Landscape, the unfocused field holds invalid text with no refusal hint and no `aria-invalid`. Rated LOW because the decode race window for a local file is brief, the duration badge itself still safely renders `12:34` (`durationBadgeText` does not read `typingLength`), and focusing/blurring the field once restores the hint.

**Evidence** — `packages/thumbnail-preview/src/toolbar.tsx:125-130`:

```tsx
  const [typingLength, setTypingLength] = useState(false)
  const lengthRefused =
    mode === 'landscape' &&
    !typingLength &&
    videoLength.trim() !== '' &&
    videoLengthText(videoLength) === null
```
And `packages/thumbnail-preview/src/toolbar.tsx:172-191` conditionally renders `<input onBlur={() => setTypingLength(false)} onFocus={() => setTypingLength(true)} ... />` only when `mode === 'landscape'`.

**Failure mode** — Focusing `<input className="t-seg__input" value="soon" />` sets `typingLength = true`. When `mode` transitions to `'shorts'` while the input is still focused, React unmounts the input without invoking `onBlur`, so `typingLength` remains `true`. Switching `mode` back to `'landscape'` remounts the input unfocused (`document.activeElement !== input`) with `value="soon"`, yet `lengthRefused` evaluates to `false`, leaving `aria-invalid`, `aria-describedby`, and `VIDEO_LENGTH_HINT` absent. Proved by execution with `pnpm exec vitest run --config docs/reviews/stillstats-890/repro/vitest.config.ts` (`AssertionError: expected null to be 'true'` at line 56).

**Recommended fix** — Reset `typingLength` whenever `mode` leaves `'landscape'`:

```diff
--- a/packages/thumbnail-preview/src/toolbar.tsx
+++ b/packages/thumbnail-preview/src/toolbar.tsx
@@ -1,6 +1,6 @@
 // Ported from nick-vogel/nlvogel-site's `src/components/tools/Toolbar.tsx` at `6d5d921`.
 import { Maximize2, Minimize2 } from 'lucide-react'
-import { useId, useState } from 'react'
+import { useEffect, useId, useState } from 'react'
 import { videoLengthText } from './duration-badge-text.ts'
 import { SegmentedControl } from './segmented-control.tsx'
 import type { Conversion, Mode, NewBadgeVisibility, Preview, Surface } from './slot-state.ts'
@@ -123,6 +123,9 @@ export function Toolbar({
   const lengthId = useId()
   const lengthHintId = useId()
   const [typingLength, setTypingLength] = useState(false)
+  useEffect(() => {
+    if (mode !== 'landscape') setTypingLength(false)
+  }, [mode])
   const lengthRefused =
     mode === 'landscape' &&
     !typingLength &&
```

**Remediation brief**

- **Design intent:** `Toolbar` keeps `typingLength` purely to defer `VIDEO_LENGTH_HINT` and `aria-invalid` until the creator leaves the `Video length` input, because every valid timestamp passes through invalid intermediate text while being typed. Whenever the input is not mounted (`mode !== 'landscape'`), the creator cannot be typing in it, so `typingLength` must be `false`.
- **Full surface:** `packages/thumbnail-preview/src/toolbar.tsx:3`, `packages/thumbnail-preview/src/toolbar.tsx:125-130`, `packages/thumbnail-preview/src/toolbar.tsx:172-191`.
- **Must preserve:** Typing invalid text while the `Video length` input holds focus in Landscape must keep `aria-invalid`, `aria-describedby`, and `VIDEO_LENGTH_HINT` absent until blur; blurring with invalid text must show all three; `videoLength` in `ToolState` must still persist across Landscape → Shorts → Landscape switches. Pinned by `packages/thumbnail-preview/test/slot-state.test.ts` and the `stillstats#890` step in `apps/site/test/screenshot/browser-walk.ts:1942-1984`.
- **Do not touch:** `packages/thumbnail-preview/src/toolbar.tsx:223-227` (showing `VIDEO_LENGTH_HINT` in focus mode as well as on the composed page; see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-890/repro/vitest.config.ts` (fails red on HEAD `752efbb6`, passes green after the fix).

### 2. Comment hygiene — LOW (aggregated)

- `packages/thumbnail-preview/src/duration-badge-text.ts:24` — `/** What the badge reads: the typed time, or the default while the field holds no time. */` → delete (restates the two-line `durationBadgeText` expression immediately below; violates `comments-must-be-load-bearing`, introduced in `752efbb6`)

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `packages/thumbnail-preview/src/thumbnail-tool.tsx:308-310` (`onVideoLengthChange` emits no OpenPanel event) — cleared: matches `onConversionChange` and `onNewBadgeChange` ("a new event name is a decision, not a side effect of a control"); `stillstats#890` leaves OpenPanel tracking under `## Open`, so leaving it untracked until Nick decides is right.
- `packages/thumbnail-preview/src/duration-badge-text.ts:3` (`TIME` regex accepts `"0:00"`, `"999:59:59"`, and `mm:ss` overflow such as `"75:30"` → `"1:15:30"`, while rejecting `"1:2:03"` and `"1234:00"`) — cleared: verified across 40 edge cases and in real Chrome; `"999:59:59"` renders at `62.08px × 20px` inside even the `160px` tile with no wrap or overflow, and the 3-digit caps prevent pasted digit runs from covering the thumbnail.
- `packages/thumbnail-preview/src/rails.tsx:167-169` (`DurationBadge` keeps `aria-hidden="true"` even after a creator types a length) — cleared: the `Video length` field already exposes the value to assistive technology, and exposing each tile's badge would repeat the same string up to 15 times across 5 tiles × 3 candidates.
- `packages/thumbnail-preview/src/toolbar.tsx:177-189` (`Video length` `<input>` uses `type="text"` without `inputMode="numeric"` or `maxLength`) — cleared: iOS's `inputMode="numeric"` keyboard omits `:`, which would block typing `8:30`, and omitting `maxLength` lets creators paste and edit freely while `videoLengthText` rejects long strings safely.
- `packages/thumbnail-preview/src/toolbar.tsx:223-227` (`VIDEO_LENGTH_HINT` renders in focus mode, unlike `CONVERSION_HINT`) — cleared: `Video length` remains interactive inside `.t-focusbar`, so the `aria-describedby` target and refusal hint must still render in focus mode.
- `packages/thumbnail-preview/src/thumbnail-tool.tsx:222-233` (global `paste` listener) and `60` (`CLEARED_FOCUSABLES`) — cleared: `onPaste` exits early when `target.tagName === 'INPUT'`, so pasting a length never triggers image paste, and `CLEARED_FOCUSABLES` excludes `.t-toolbar *` and `.t-focusbar *` in step with `styles.css:374-377`.
- `apps/site/src/styles.css:330-397` (`#thumbnail-tool:empty` breakpoint heights) — cleared: verified in headless Chrome with Switzer loaded across all 28 breakpoint edges (`320px`–`1300px`); every width matched mounted tool height within 2px.
- `packages/thumbnail-preview/src/styles.css:433-451` (`.t-seg__input` styling in light/dark themes and focus mode) — cleared: uses only visual-system tokens (`--bg-end`, `--ink`, `--ink-soft`, `--accent`, `--font-body`), verified by `packages/thumbnail-preview/test/styles.test.ts` and the headless Chrome walk.

## Minor / nits

- `packages/thumbnail-preview/src/rails.tsx:394`: `durationBadgeText(state.videoLength)` is computed inside `tilesFor(state.mode).map(...)` (once per rail) instead of once above the `return`.
- `apps/site/test/screenshot/browser-walk.ts:1944`: `await tileOnceDecoded(...)` for slot B ignores the returned `{ decoded }` boolean, unlike slot A at lines 1925–1929.
- `apps/site/test/screenshot/browser-walk.ts:1978`: removes slot B via `.t-chip[data-slot="B"] .t-chip__remove` instead of the accessibility tree, slightly departing from the file header's role/name convention.
- `README.md:56`: the `pnpm test:browser` summary paragraph does not yet mention the `stillstats#890` video length badge checks added to `browser-walk.ts`.

## Test quality

Tests added/modified: 29 across 2 files (`packages/thumbnail-preview/test/duration-badge-text.test.ts`: 26 cases; `packages/thumbnail-preview/test/slot-state.test.ts:921-948`: 3 tests), plus browser-walk coverage in `apps/site/test/screenshot/browser-walk.ts:1942-1984` · green against `$BASE`: 0 (verified against `git show 2a9a682d:...` that `duration-badge-text.ts` did not exist, `DURATION_BADGE_TEXT` was `'1:02:25'` which fails `/^[1-5]\d:[0-5]\d$/`, and `ToolState` had no `videoLength` field; full Vitest run on a `$BASE` worktree not run because `git worktree add` stays out of non-Claude runs) · removal tests found: 0 · tautology shapes found: 0. Every test asserts concrete positive behavior from the real modules.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, all 20 affected Vitest files (270 tests), and the full 325-step headless Chrome walk (`pnpm test:browser`) passed. Run full `pnpm test` on Node 24 before merging per repo release rules (this session ran on Node v26.3.0).
- **Commit hygiene:** Clean single commit (`752efbb6`) before this review doc and its repro under `docs/reviews/stillstats-890/`. Commit the review doc with subject `stillstats#890 pre-PR review 1` if keeping the review trail on the branch.
- **Likely reviewer asks:** Answer `stillstats#890`'s open question — whether typing/committing a video length should send an OpenPanel event (e.g. on blur with a valid time, mirroring `thumbnail_title_entered`) or stay untracked like Conversion and `"New"` badge.

## Verdict

**Ready to open a PR** (0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW). No blockers; both LOW findings are optional and do not gate the PR.
