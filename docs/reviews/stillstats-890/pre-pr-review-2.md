# Pre-PR review: stillstats#890 thumbnail video length (adversarial)

**Branch:** `stillstats-890-thumbnail-video-length` vs `origin/main` (merge-base `2a9a682d113d9ccafdad8dc16db261a0cce55f98`)
**Reviewed at:** HEAD `421c9270151c365020bb3e42bd09ddcd1a1d428e` (`stillstats#890 pre-PR review 1`), 0 uncommitted files at start, 14 files changed vs merge-base (+527 / -27; 11 code and test files outside `docs/reviews/`)
**Reviewed against:** `nick-vogel/stillstats#890` ("The thumbnail preview lets a creator set the video length on the badge"), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-29
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                              | Method                                                                                                            | Result                                             |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Baseline package unit suite                                                                                                        | `pnpm exec vitest run packages/thumbnail-preview/test/`                                                           | Passed (13 files, 176 tests)                       |
| Typecheck (package and site)                                                                                                       | `pnpm --filter @creator-analytics/thumbnail-preview typecheck && pnpm --filter @creator-analytics/site typecheck` | Passed                                             |
| Site build and copy checks                                                                                                         | `pnpm exec vitest run apps/site/test/site.test.ts`                                                                | Passed (63 tests)                                  |
| Public repository private-terms check                                                                                              | `pnpm check:private --range 2a9a682d113d9ccafdad8dc16db261a0cce55f98..HEAD`                                       | Passed                                             |
| Attack 1: unmount `Video length` while focused via portrait auto-detection                                                         | Vitest (`happy-dom`) on `ThumbnailTool` and real headless Chrome against `apps/site/dist`                         | **Broke** (Finding 2)                              |
| Attack 2: re-focus an already-refused `Video length` field                                                                         | Vitest (`happy-dom`) on `ThumbnailTool` and real headless Chrome against `apps/site/dist`                         | **Broke** (Finding 1)                              |
| Attack 3: `#thumbnail-tool:empty` first-paint height across 33 widths (320px to 1440px)                                            | Real headless Chrome against `apps/site/dist` with tool script held then loaded                                   | Held (0 widths with shift > 2px, `Switzer` loaded) |
| Attack 4: invalid `Video length` entered while scrolled down with sticky toolbar / focus bar pinned                                | Real headless Chrome against `apps/site/dist` at `scrollY = 700`                                                  | **Broke** (Finding 3)                              |
| Attack 5: `.t-seg__input` clipping (`0:05` through `999:59:59` and 400 chars), badge geometry, and 320px / 24px root-font overflow | Real headless Chrome against `apps/site/dist`                                                                     | Held                                               |
| Attack 6: `videoLengthText` and `durationBadgeText` edge inputs, unicode, normalization, and 1 MB latency                          | Vitest script (31 edge inputs + 1 MB inputs, 0.63ms)                                                              | Held                                               |
| Attack 7: `toolReducer` invariants, immutability, and `modeSource` non-latching                                                    | Vitest script across all 10 action types                                                                          | Held                                               |
| Attack 8: `Rails` multi-candidate (A, B, C) and multi-surface badge consistency                                                    | Vitest (`happy-dom`) rendering `Rails` across landscape, shorts, and invalid input                                | Held                                               |
| Attack 9: `ThumbnailTool` paste isolation, zero unexpected analytics events, and Escape from focus mode                            | Vitest (`happy-dom`) on `ThumbnailTool`                                                                           | Held                                               |
| Attack 10: titled beside-card badge placement (`999:59:59` with `"New"` badge)                                                     | Real headless Chrome against `apps/site/dist`                                                                     | Held                                               |

**Overall:** The duration parser (`duration-badge-text.ts`), reducer wiring (`slot-state.ts`), multi-candidate badge rendering (`rails.tsx`), badge geometry, and `#thumbnail-tool:empty` layout-shift breakpoints all held under execution. Three defects broke under execution in the `Video length` refusal UI (`toolbar.tsx` and `styles.css`): re-focusing an already-refused input immediately strips `aria-invalid`, `aria-describedby`, and the hint node; unmounting the focused input during portrait auto-detection leaves `typingLength` stuck `true` when returning to Landscape; and refusing input while scrolled down to the rails renders the refusal hint off-screen above the sticky bar with no visual invalid cue on the field. All three are MEDIUM merge blockers.

## Confirmed Issues

### 1. Re-focusing an already-refused `Video length` field destroys `aria-invalid`, `aria-describedby`, and the hint before any edit — MEDIUM

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:125-130`, `packages/thumbnail-preview/src/toolbar.tsx:178-185`, `packages/thumbnail-preview/src/toolbar.tsx:223-227`
- **Attribution:** Introduced by `752efbb6` (`stillstats#890 Let a creator type the video length on the thumbnail preview's badge`). `git show 2a9a682d:packages/thumbnail-preview/src/toolbar.tsx` contains no `typingLength`, `lengthRefused`, or `VIDEO_LENGTH_HINT`, and `git log --oneline --reverse -S'typingLength' 2a9a682d..HEAD` names `752efbb6`.
- **Real-world trigger:** Any creator who types invalid text such as `soon` or `12:3` into `Video length`, tabs or clicks away (triggering refusal), and then tabs or clicks back into `Video length` to read or fix it. Because `<p id={lengthHintId}>` has no live region, nothing announces the error on blur; when a keyboard or screen-reader user tabs back to the input, `onFocus` immediately removes `aria-invalid`, removes `aria-describedby`, and unmounts `#lengthHintId` before they type a character. Sighted users clicking back into the field also lose the format example (`8:30 or 1:02:25`) the instant they focus the box.

**Evidence** — `packages/thumbnail-preview/src/toolbar.tsx:125-130` and `178-185`:

```tsx
const [typingLength, setTypingLength] = useState(false)
const lengthRefused =
  mode === 'landscape' &&
  !typingLength &&
  videoLength.trim() !== '' &&
  videoLengthText(videoLength) === null
```
```tsx
<input
  aria-describedby={lengthRefused ? lengthHintId : undefined}
  aria-invalid={lengthRefused || undefined}
  onBlur={() => setTypingLength(false)}
  onChange={(event) => onVideoLengthChange(event.target.value)}
  onFocus={() => setTypingLength(true)}
```

**Failure mode** — Type `'soon'` -> blur (`aria-invalid="true"`, `aria-describedby={lengthHintId}`, `#lengthHintId` mounted) -> focus the `<input>` again -> `onFocus` sets `typingLength` to `true`, so `aria-invalid` becomes `null`, `aria-describedby` becomes `null`, and `document.getElementById(lengthHintId)` becomes `null` while the input still holds `'soon'`. Proved in both `happy-dom` and real headless Chrome.

**Recommended fix** — Move `setTypingLength(true)` from `onFocus` into `onChange` so typing suppresses the hint while editing, without wiping an already-triggered refusal the instant focus enters the field (compose with Finding 2's mode-change reset):

```diff
--- a/packages/thumbnail-preview/src/toolbar.tsx
+++ b/packages/thumbnail-preview/src/toolbar.tsx
@@ -180,9 +180,11 @@ export function Toolbar({
               autoComplete="off"
               className="t-seg__input"
               id={lengthId}
               onBlur={() => setTypingLength(false)}
-              onChange={(event) => onVideoLengthChange(event.target.value)}
-              onFocus={() => setTypingLength(true)}
+              onChange={(event) => {
+                setTypingLength(true)
+                onVideoLengthChange(event.target.value)
+              }}
               placeholder={DURATION_BADGE_TEXT}
               type="text"
               value={videoLength}
```

**Remediation brief**

- **Design intent:** `Toolbar` suppresses `VIDEO_LENGTH_HINT` while the creator is actively editing the `Video length` value because every valid time passes through intermediate non-time strings, and shows the refusal once they leave the field with non-empty, non-time text. Once refused, the refusal (`aria-invalid="true"`, `aria-describedby`, and `#lengthHintId`) must remain attached when focus re-enters the field so assistive technology announces the error on focus and sighted creators keep the format example until they actually edit (`onChange`). Dropping the previous behaviour of hiding an existing refusal on `onFocus` before any edit is intended.
- **Full surface:** `packages/thumbnail-preview/src/toolbar.tsx:125-130`, `packages/thumbnail-preview/src/toolbar.tsx:178-189`, `packages/thumbnail-preview/src/toolbar.tsx:223-227`. Caller: `packages/thumbnail-preview/src/thumbnail-tool.tsx:536-554` (no prop changes required).
- **Must preserve:** Typing from empty (`'' -> '1' -> '1:' -> '1:02'`) or replacing a valid time (`'1:02:25' -> 'soon'`) still sets `typingLength = true` on `onChange`, so `typing.invalid` and `typing.hint` remain absent while typing and appear on `blur` (`apps/site/test/screenshot/browser-walk.ts:1947-1977`). Editing a refused value still hides the hint during typing (`onChange`) and re-checks on `blur`. Clearing to `''` or whitespace still clears refusal immediately. All 176 tests in `packages/thumbnail-preview/test/` must stay green.
- **Do not touch:** `packages/thumbnail-preview/src/duration-badge-text.ts` (held in Attack 6), `packages/thumbnail-preview/src/slot-state.ts` (held in Attack 7).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-890/repro/vitest.adversarial.config.ts --root .` (test 1 in `docs/reviews/stillstats-890/repro/adversarial-toolbar-refusal.test.tsx`). Currently fails with `AssertionError: expected null to be 'true'`; must pass after remediation.

### 2. Unmounting a focused `Video length` input on portrait auto-detection leaves `typingLength` stuck `true` — MEDIUM

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:125-130`, `packages/thumbnail-preview/src/toolbar.tsx:172-191`
- **Attribution:** Introduced by `752efbb6` (`stillstats#890 Let a creator type the video length on the thumbnail preview's badge`). `git show 2a9a682d:packages/thumbnail-preview/src/toolbar.tsx` has no `typingLength` state; `git log --oneline --reverse -S'typingLength' 2a9a682d..HEAD` names `752efbb6`.
- **Real-world trigger:** Creator opens the empty tool, starts loading or drops a portrait image (whose decode resolves asynchronously) while typing an invalid string such as `soon` or `1:` into `Video length`. Auto-detection switches `state.mode` from `'landscape'` to `'shorts'`, unmounting the focused `<input>` without firing `onBlur`, so `typingLength` stays `true`. When the creator clicks `Landscape` in `Format` (as `DETECTED_SHORTS_HINT` invites), the `<input>` remounts unfocused with `'soon'`, every badge silently falls back to `12:34`, and `aria-invalid`, `aria-describedby`, and `VIDEO_LENGTH_HINT` stay suppressed indefinitely until the creator focuses and blurs the input again.

**Evidence** — `packages/thumbnail-preview/src/toolbar.tsx:125-130` and `172-186`:

```tsx
const [typingLength, setTypingLength] = useState(false)
const lengthRefused =
  mode === 'landscape' &&
  !typingLength &&
  videoLength.trim() !== '' &&
  videoLengthText(videoLength) === null
```
```tsx
{mode === 'landscape' ? (
  <div className="t-seg">
    ...
    <input
      onBlur={() => setTypingLength(false)}
```

**Failure mode** — Focus `Video length` -> type `'soon'` -> portrait `decode-succeeded` sets `mode: 'shorts'` (unmounting `<input>` with no `blur` event) -> click `Landscape` -> remounted `<input>` has `value === 'soon'` and `document.activeElement !== remounted`, yet `aria-invalid` is `null`, `aria-describedby` is `null`, and `VIDEO_LENGTH_HINT` is not rendered. Proved in both `happy-dom` and real headless Chrome (`ATTACK1_REAL_CHROME`).

**Recommended fix** — Reset `typingLength` to `false` whenever `mode` changes so leaving landscape mode can never strand `typingLength` at `true`:

```diff
--- a/packages/thumbnail-preview/src/toolbar.tsx
+++ b/packages/thumbnail-preview/src/toolbar.tsx
@@ -122,6 +122,11 @@ export function Toolbar({
   const lengthId = useId()
   const lengthHintId = useId()
   const [typingLength, setTypingLength] = useState(false)
+  const [prevMode, setPrevMode] = useState(mode)
+  if (prevMode !== mode) {
+    setPrevMode(mode)
+    if (typingLength) setTypingLength(false)
+  }
   const lengthRefused =
     mode === 'landscape' &&
     !typingLength &&
```

**Remediation brief**

- **Design intent:** `typingLength` tracks only whether the creator is currently editing the mounted `Video length` `<input>`. Whenever the `<input>` unmounts (currently when `mode !== 'landscape'`), `typingLength` must be `false` so remounting in `landscape` evaluates `lengthRefused` cleanly against the persisted `state.videoLength` without waiting for a manual focus-and-blur cycle. If a future change conditionally unmounts the `<input>` on another prop besides `mode`, that guard must also reset `typingLength` (or own `typingLength` inside a component that unmounts with the `<input>`).
- **Full surface:** `packages/thumbnail-preview/src/toolbar.tsx:125-130`, `packages/thumbnail-preview/src/toolbar.tsx:172-191`. Upstream mode switchers: `packages/thumbnail-preview/src/slot-state.ts:249-269` (`decode-succeeded` auto-detection) and `packages/thumbnail-preview/src/thumbnail-tool.tsx:287-291` (`onModeChange`).
- **Must preserve:** `state.videoLength` still persists across `landscape -> shorts -> landscape` (`packages/thumbnail-preview/test/slot-state.test.ts:939-947`). In `shorts` mode, `Video length` and `VIDEO_LENGTH_HINT` stay hidden. No extra flash frame on return to `landscape`.
- **Do not touch:** `packages/thumbnail-preview/src/slot-state.ts` (keeping `videoLength` across Format switches is tested and intentional; held in Attack 7).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-890/repro/vitest.adversarial.config.ts --root .` (test 2 in `docs/reviews/stillstats-890/repro/adversarial-toolbar-refusal.test.tsx`). Currently fails with `AssertionError: expected null to be 'true'`; must pass after remediation.

### 3. Refusal hint renders off-screen above the sticky toolbar and focus bar when scrolled down to the rails — MEDIUM

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:223-227`, `packages/thumbnail-preview/src/styles.css:433-451`
- **Attribution:** Introduced by `752efbb6` (`stillstats#890 Let a creator type the video length on the thumbnail preview's badge`). `git show 2a9a682d:packages/thumbnail-preview/src/toolbar.tsx` has no `VIDEO_LENGTH_HINT` and `git show 2a9a682d:packages/thumbnail-preview/src/styles.css` has no `.t-seg__input`; `git log --oneline --reverse -S'VIDEO_LENGTH_HINT' 2a9a682d..HEAD` names `752efbb6`.
- **Real-world trigger:** Creator loads a thumbnail, scrolls down to inspect the smaller rails (Channel videos 347px, Suggested 220px, Home feed on a phone 160px) while the sticky `.t-toolbar` or `.t-focusbar` travels at `top: 0` (the documented purpose of sticky pinning in `packages/thumbnail-preview/src/styles.css:320-325`), edits `Video length` to an invalid string such as `12:3` or `soon`, and clicks or tabs away. Because `<p className="t-hint" id={lengthHintId}>` renders outside the sticky bar and `.t-seg__input` has `border: 1px solid transparent` with no `[aria-invalid="true"]` style, the refusal hint mounts completely above the viewport (`top: -90px, bottom: -69px` in normal mode; `top: -333px, bottom: -312px` in focus mode at `scrollY = 700`) and the input gives zero visible error cue, making the `Video length` field appear silently ignored.

**Evidence** — `packages/thumbnail-preview/src/toolbar.tsx:218-227` and `packages/thumbnail-preview/src/styles.css:433-442`:

```tsx
      </div>
      {preview === 'grayscale' && !inFocusMode ? <p className="t-hint">{CONVERSION_HINT}</p> : null}
      {lengthRefused ? (
        <p className="t-hint" id={lengthHintId}>
          {VIDEO_LENGTH_HINT}
        </p>
      ) : null}
```
```css
.t-seg__input {
  width: 6.5rem;
  min-width: 0;
  padding: 2px 8px;
  border: 1px solid transparent;
  border-radius: 0.375rem;
  background: var(--bg-end);
  color: var(--ink);
  font: 400 1rem / 1.4 var(--font-body);
}
```

**Failure mode** — Load a landscape thumbnail, scroll to `scrollY = 700` (`.t-toolbar` pinned at `0..54px` or `.t-focusbar` pinned at `0..104px`), enter `'soon'` into `Video length`, and blur. `VIDEO_LENGTH_HINT` renders at `top: -90px, bottom: -69px` (normal mode) and `top: -333px, bottom: -312px` (focus mode), both completely outside the viewport (`hintVisible: false`), while `getComputedStyle(input).borderColor` remains `rgba(0, 0, 0, 0)`. Proved in real headless Chrome.

**Recommended fix** — Render `VIDEO_LENGTH_HINT` as a full-width trailing row inside the sticky `.t-toolbar` / `.t-focusbar` container so it stays pinned beneath the controls when scrolled, and mark `.t-seg__input[aria-invalid="true"]` with `var(--accent)` (matching `.t-notice--warn` and `.t-warnmark svg`, with no literal colour outside `youtube.css`):

```diff
--- a/packages/thumbnail-preview/src/toolbar.tsx
+++ b/packages/thumbnail-preview/src/toolbar.tsx
@@ -215,15 +215,15 @@ export function Toolbar({
             Focus mode
           </button>
         )}
+        {lengthRefused ? (
+          <p className="t-hint t-toolbar__hint" id={lengthHintId}>
+            {VIDEO_LENGTH_HINT}
+          </p>
+        ) : null}
       </div>
       {/* Above the Shorts hint: this one explains the control directly above it. Both can show at
           once, since their conditions are independent. Not in focus mode: it is guidance for the
           composed page, not the stripped-back stage. */}
       {preview === 'grayscale' && !inFocusMode ? <p className="t-hint">{CONVERSION_HINT}</p> : null}
-      {lengthRefused ? (
-        <p className="t-hint" id={lengthHintId}>
-          {VIDEO_LENGTH_HINT}
-        </p>
-      ) : null}
       {mode === 'shorts' && modeWasDetected ? (
         <p className="t-hint">{DETECTED_SHORTS_HINT}</p>
       ) : null}
```
```diff
--- a/packages/thumbnail-preview/src/styles.css
+++ b/packages/thumbnail-preview/src/styles.css
@@ -445,6 +445,15 @@
   color: var(--ink-soft);
 }
 
+.t-seg__input[aria-invalid="true"] {
+  border-color: var(--accent);
+}
+
+.t-toolbar__hint {
+  flex-basis: 100%;
+  margin: 0;
+}
+
 .t-seg__input:focus-visible {
   outline: 2px solid var(--accent);
   outline-offset: 0;
```

**Remediation brief**

- **Design intent:** `.t-toolbar` and `.t-focusbar` are sticky precisely so creators can adjust controls while scrolled down inspecting the smaller rails. Validation feedback for `Video length` (`VIDEO_LENGTH_HINT` and the invalid state on `.t-seg__input`) must remain visible inside the viewport whenever the sticky bar is pinned. `ThumbnailTool`'s `ResizeObserver` on `.t-toolbar` / `.t-focusbar` (`packages/thumbnail-preview/src/thumbnail-tool.tsx:421-444`) automatically updates `--t-bar-clearance` and `data-bar-pinned` when the bar grows to show the hint; on short viewports where the taller bar cannot fit above the tallest focusable control, the observer unpins the bar cleanly (`data-bar-pinned="false"`) while `.t-seg__input[aria-invalid="true"]` still indicates the invalid field inline.
- **Full surface:** `packages/thumbnail-preview/src/toolbar.tsx:215-227`, `packages/thumbnail-preview/src/styles.css:433-458`. Dependent layout mechanisms: `packages/thumbnail-preview/src/thumbnail-tool.tsx:421-444` (sticky clearance observer, no code change required) and `apps/site/src/styles.css:330-397` (`#thumbnail-tool:empty` heights, unchanged because `lengthRefused` is `false` on initial empty mount).
- **Must preserve:** `#thumbnail-tool:empty` first-paint heights across all widths (`apps/site/test/screenshot/browser-walk.ts:2125-2250`); `browser-walk.ts:1958-1976` (`aria-describedby` lookup by ID); `packages/thumbnail-preview/test/styles.test.ts` (zero colour literals or `--yt-*` declarations in `styles.css`); `CONVERSION_HINT` and `DETECTED_SHORTS_HINT` staying outside the bar.
- **Do not touch:** `apps/site/src/styles.css` (held in Attack 3 across all 33 widths), `packages/thumbnail-preview/src/youtube.css`.
- **Proof:** `pnpm --filter @creator-analytics/site build && node docs/reviews/stillstats-890/repro/adversarial-sticky-hint-offscreen.ts` (`docs/reviews/stillstats-890/repro/adversarial-sticky-hint-offscreen.ts`). Currently exits 1 with `toolbar.hintVisible: false` (`hintTop: -90, hintBottom: -69`) and `focusbar.hintVisible: false` (`hintTop: -333, hintBottom: -312`); must exit 0 with both `hintVisible: true` after remediation.

## Reviewed and Dismissed

- held: Attack 3 (`apps/site/src/styles.css` `#thumbnail-tool:empty` breakpoints) — headless Chrome measured `#thumbnail-tool` before script load vs after mount across 33 widths (320px to 1440px, including every breakpoint boundary +/- 1px) with `Switzer` loaded; 0 widths shifted by more than 2px and 0 widths overflowed horizontally.
- held: Attack 5 (`packages/thumbnail-preview/src/styles.css` `.t-seg__input` width and overflow, `.t-badge` rendering) — headless Chrome verified `'0:05'`, `'12:34'`, `'1:02:25'`, `'10:02:25'`, and `'999:59:59'` all fit inside `.t-seg__input` (`scrollWidth === clientWidth === 86px`) and all 5 landscape badges stay single-line inside their images; a 400-digit string caused zero horizontal page overflow and fell back to `12:34` (`38.45x20px`); 320px viewport at 24px root font had zero horizontal page overflow (`scrollWidth === clientWidth === 320`).
- held: Attack 6 (`packages/thumbnail-preview/src/duration-badge-text.ts`) — Vitest executed 31 edge inputs (empty, spaces, NBSP, ZWSP, `0:00`, `000:05:12`, `60:00`, `999:59`, `999:59:59`, `1000:00`, `1:5:03`, `1:005:03`, `1:60:00`, `12:60`, negative/plus/decimal, Arabic-Indic and full-width digits) and 1 MB strings (0.63ms); all normalized or returned `null` / `DURATION_BADGE_TEXT` as specified.
- held: Attack 7 (`packages/thumbnail-preview/src/slot-state.ts`) — Vitest exercised all 10 `toolReducer` action types in interleaved order; `videoLength` survived every transition, never mutated prior state, and never latched `modeSource`.
- held: Attack 8 (`packages/thumbnail-preview/src/rails.tsx`) — Vitest (`happy-dom`) rendered `Rails` with 3 filled candidates (A, B, C) in landscape and shorts; all 15 landscape badges carried the same formatted text (or `12:34` on invalid input), and 72px stress tiles, `ScaledReference`, and all Shorts tiles rendered 0 duration badges.
- held: Attack 9 (`packages/thumbnail-preview/src/thumbnail-tool.tsx`) — Vitest (`happy-dom`) verified typing and blurring `Video length` emitted 0 analytics events, pasting a file while focused in `Video length` was ignored by the window paste handler (`defaultPrevented === false`), and pressing Escape in focus mode blurred `Video length` and surfaced the refusal state.
- held: Attack 10 (`packages/thumbnail-preview/src/rails.tsx` titled beside cards) — headless Chrome rendered titled Slot A with `999:59:59` and the `"New"` badge; all 5 landscape badges stayed inside their thumbnail boxes with zero overlap against `figcaption` or `.t-newbadge`.
- cleared: `packages/thumbnail-preview/src/duration-badge-text.ts:10` (non-string runtime input) — TypeScript types `typed: string` and all callers (`rails.tsx:394`, `toolbar.tsx:130`) pass `state.videoLength`, initialized to `''` and updated solely from `HTMLInputElement.value`.
- cleared: `packages/thumbnail-preview/src/thumbnail-sizes.ts:139-144` and `packages/thumbnail-preview/src/slot-state.ts:50-54` (AC 5 comment updates) — both files updated to describe the `mm:ss` default (`'12:34'`) and the `videoLength` control; no stale `"has no control"` or fixed `'1:02:25'` default claims remain.

## Verdict

**Not ready to merge.** Three **MEDIUM** merge blockers proved by execution (0 CRITICAL, 0 HIGH, 3 MEDIUM, 0 LOW):

1. Finding 1 (MEDIUM) — re-focusing an already-refused `Video length` field destroys `aria-invalid`, `aria-describedby`, and `#lengthHintId` before any edit.
2. Finding 2 (MEDIUM) — unmounting a focused `Video length` field via portrait auto-detection leaves `typingLength` stuck `true` when returning to Landscape.
3. Finding 3 (MEDIUM) — entering an invalid `Video length` while scrolled down to the rails renders `VIDEO_LENGTH_HINT` off-screen above the pinned sticky bar with no visual invalid cue on the input.

## Remediation — 2026-12-29

| Finding    | Commit                                                                                         | Proof                                                                                                                                                              | Comments added                                                        | Verify verdict      |
| ---------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `ab45aebc` finding 1: coming back to a refused video length hid its error before any edit      | red→green: `pnpm exec vitest run apps/site/src/video-length-field.test.ts` (first test), and `repro/adversarial-toolbar-refusal.test.tsx`                          | 0                                                                     | proved by execution |
| 2 (MEDIUM) | `0773cc78` finding 2: a video length left half typed in the switch to Shorts was never refused | red→green: the same file's second test, and the same repro                                                                                                         | 1 (why the typing state lives in the field's own component)           | proved by execution |
| 3 (MEDIUM) | `255aec6a` finding 3: the hint for a refused video length sat out of view down the rails       | red→green: `pnpm test:browser`, the focus mode step (`top: -590` before, in the window after, in all four modes), and `repro/adversarial-sticky-hint-offscreen.ts` | 2 (why the hint is a row in the strip, and where the walk scrolls to) | proved by execution |

Finding 2 takes the brief's second option: a `VideoLengthField` component owns the typing state, so it goes with the field, in place of a mode comparison during render.

`repro/toolbar-typing-length-unmount.test.tsx`, from review 1, now fails at its middle assertion. It asserts that focus alone clears `aria-invalid`, which finding 1 reverses on purpose. `apps/site/src/video-length-field.test.ts` covers its defect.

## Approach decisions

- State that must end with a control lives in a component that unmounts with it, since an unmount fires no `blur`.
- A hint about a toolbar control sits inside the sticky strip, as its last row, when the creator can cause it while scrolled down the rails.
