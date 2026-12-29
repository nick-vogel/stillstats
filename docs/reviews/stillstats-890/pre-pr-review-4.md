# Pre-PR review: stillstats#890 The Video length field puts the colons in itself

**Branch:** `stillstats-890-video-length-digits` vs `origin/main` (merge-base `afb1cc357588513daf8fa9f476debaf354737f6b`, "Merge pull request #911 from nick-vogel/stillstats-760-staging-flags")
**Reviewed at:** HEAD `a2a4df337a8f1a655dbe84894732d9a8d0473941` ("stillstats#890 The Video length field puts the colons in itself"), 0 uncommitted files, 0 untracked files at start, 7 files total, +204 / -155
**Reviewed against:** `nick-vogel/stillstats#890`, commit `a2a4df337a8f1a655dbe84894732d9a8d0473941`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, prior Approach decisions in `docs/reviews/stillstats-890/pre-pr-review-2.md`
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon, high) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                            | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Result                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Working surface and SHA verification                             | `git merge-base origin/main HEAD`, `git diff --stat`/`--name-status`, `git status --porcelain`, `git cat-file -t` on cited SHAs                                                                                                                                                                                                                                                                                                                                                           | Clean tree at start; 7 modified files (+204 / -155); both SHAs resolve to commits                                                                                                                                                                                                   |
| Typecheck                                                        | `pnpm --filter @creator-analytics/thumbnail-preview typecheck && pnpm --filter @creator-analytics/site typecheck`                                                                                                                                                                                                                                                                                                                                                                         | Passed (0 errors)                                                                                                                                                                                                                                                                   |
| Lint                                                             | `pnpm lint` and `pnpm exec biome check` on all 7 changed files                                                                                                                                                                                                                                                                                                                                                                                                                            | Exited 0; 0 diagnostics on the 6 package/test files and 0 on the changed lines of `apps/site/test/screenshot/browser-walk.ts`                                                                                                                                                       |
| Private terms                                                    | `pnpm check:private --range afb1cc357588513daf8fa9f476debaf354737f6b..HEAD`                                                                                                                                                                                                                                                                                                                                                                                                               | Passed (0 findings)                                                                                                                                                                                                                                                                 |
| Package and site unit suites                                     | `pnpm exec vitest run packages/thumbnail-preview/test/ apps/site/src/video-length-field.test.ts apps/site/test/site.test.ts`                                                                                                                                                                                                                                                                                                                                                              | Passed (15 files, 242 tests: 174 in `thumbnail-preview`, 5 in `video-length-field.test.ts`, 63 in `site.test.ts`)                                                                                                                                                                   |
| Site build and targeted browser walk                             | `pnpm --filter @creator-analytics/site build` and `pnpm test:browser --only "duration badge"`                                                                                                                                                                                                                                                                                                                                                                                             | Passed (1 step, 0 CSP violations)                                                                                                                                                                                                                                                   |
| Full browser walk (`pnpm test:browser`)                          | Started without `--only`; cancelled after 4m20s before completion                                                                                                                                                                                                                                                                                                                                                                                                                         | Not completed; targeted `"duration badge"` step and dedicated Chrome probe covered the branch surface, while the full walk remains required before merge                                                                                                                            |
| Full root `pnpm test` (Postgres/integration)                     | Not run (requires Postgres/app infrastructure outside this 7-file client-only surface)                                                                                                                                                                                                                                                                                                                                                                                                    | Not run                                                                                                                                                                                                                                                                             |
| Differential check (`$BASE` vs HEAD on `duration-badge-text.ts`) | Extracted `$BASE` `duration-badge-text.ts` and `thumbnail-sizes.ts` via `git show` into `mktemp -d`; compared `durationBadgeText` across `''`, `'0:08'`, `'0:45'`, `'4:05'`, `'8:30'`, `'59:59'`, `'1:02:25'`, `'11:54:07'`, `'75:30'`                                                                                                                                                                                                                                                    | Exact match on all 9 valid YouTube times; carry-over (`'0:60'`, `'0:90'`, `'59:75'`, `'1:75:00'`, `'99:99:99'`) confirmed as the new behaviour                                                                                                                                      |
| Test tautology audit (Phase 4.5)                                 | Ran `duration-badge-text.test.ts` assertions against `$BASE` in `mktemp -d` (with an identity stub for new `typedVideoLength`); read all new/modified tests for removal tests and tautology shapes. Base-checkout Vitest run for `video-length-field.test.ts` not run (`git worktree add` is disallowed in non-Claude runs); traced against `$BASE` `toolbar.tsx`                                                                                                                         | 0 removal tests, 0 tautology shapes. All new `typedVideoLength` and carry-over assertions are red against `$BASE`/stub; pre-existing tests (`''`, valid times, `'75:30'`) remain green at `$BASE` as expected. All 5 tests in `video-length-field.test.ts` fail at `$BASE` by trace |
| Headless Chrome interactive probe                                | Served built `apps/site/dist/tools/thumbnail-preview.html` in `mktemp -d` and exercised 18 real-Chrome input scenarios (repeated non-digits, repeated 7th digits, `Delete`, `Option+Delete`, `Ctrl+D`, `Option+Backspace`, `Ctrl+K`, `Cmd+Backspace`, leading-digit edits on `1:00` and `1:05:00`, blur carry-over then re-edit, `99:99:99` width overflow, paste/selection replace, IME composition, `0:45`/`0:05`/`8:30` key-by-key, padding-zero Backspace, `Cmd+Z`, Focus mode entry) | Confirmed Finding 1 (`Option+Delete` / `deleteWordForward` sticks permanently on `:`); all other scenarios held (including 0 horizontal overflow on `99:59:59`: `clientWidth: 86, scrollWidth: 86`)                                                                                 |

**Overall:** The right-to-left digit-entry model, live colon formatting, blur-time carry-over, `99:59:59` clamp, synchronous React value/caret reconciliation, and removal of the refused state and hint all hold under unit tests and real Chrome interaction. Zero CRITICAL, HIGH, or MEDIUM defects were found. Two LOW items remain: `Option+Delete` / `Ctrl+Delete` (`deleteWordForward`) sticks permanently on a colon where `Delete` and `Option+Backspace` step across it, and one comment in `slot-state.ts` mentions only seconds passing 59 when minutes can too.

## Approach decisions

- State that must end with a control lives in a component that unmounts with it, since an unmount fires no `blur` (carried forward from `pre-pr-review-2.md`, honoured by `VideoLengthField` owning `typing`).
- Synchronous `field.value` + `field.setSelectionRange` reconciliation inside `onChange` (matching `apps/web/src/LayoutNameDialog.tsx:30-38`) is the mechanism for keeping the caret stable across edits that produce an unchanged formatted string (deleted colon, refused 7th digit, non-digit).

## Confirmed Issues

### 1. `Option+Delete` / `Ctrl+Delete` (`deleteWordForward`) sticks permanently on a colon — LOW

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:114`
- **Attribution:** Introduced in `a2a4df337a8f1a655dbe84894732d9a8d0473941` ("stillstats#890 The Video length field puts the colons in itself"). At `$BASE` (`afb1cc357588513daf8fa9f476debaf354737f6b`), `git show afb1cc35:packages/thumbnail-preview/src/toolbar.tsx` has no colon insertion, `inputType` check, or caret placement (`onChange` called only `setTyping(true); onChange(event.target.value)`).
- **Real-world trigger:** A creator places the caret immediately before a colon (for example `12|:34` or `1|:02:25`) and presses `Option+Delete` on macOS or `Ctrl+Delete` on Windows/Linux to delete forward by word. Plain `Delete` (`deleteContentForward`), `Ctrl+D`, and the symmetric `Option+Backspace` (`deleteWordBackward`) all step across the colon, so impact is LOW.

**Evidence** — `packages/thumbnail-preview/src/toolbar.tsx:108-119`:

```tsx
        onChange={(event) => {
          const field = event.target
          const digitsAfter = countDigits(field.value.slice(field.selectionEnd ?? undefined))
          const next = typedVideoLength(field.value) ?? shown
          // The digits fill from the right, so the ones after the caret hold their place. Written
          // here and not after a render: a deleted colon comes back as the same value, which
          // renders nothing. The Delete key goes past that colon, or it would stick on it.
          const forward = (event.nativeEvent as InputEvent).inputType === 'deleteContentForward'
          const caret = caretWithDigitsAfter(next, digitsAfter, forward)
          field.value = next
          field.setSelectionRange(caret, caret)
```

**Failure mode** — In Chrome (Blink), `:` is a word token, so pressing `Option+Delete` / `Ctrl+Delete` at `12|:34` (caret `2`) deletes only `:` (`field.value === '1234'`, `selectionEnd === 2`) and fires an `InputEvent` with `inputType: 'deleteWordForward'`. Because `toolbar.tsx:114` checks only `inputType === 'deleteContentForward'`, `forward` is `false`, and `caretWithDigitsAfter('12:34', 2, false)` places the caret back at `2` (`12|:34`). Repeated presses produce `{ value: '12:34', start: 2, end: 2 }` indefinitely, never reaching `34`. Confirmed in real headless Chrome (`deleteWordForward` #1 and #2 both stayed at `value: '12:34', start: 2, end: 2`) and reproduced in `docs/reviews/stillstats-890/repro/delete-word-forward-colon.test.tsx` (failed: `AssertionError: expected 2 to be 3`).

**Recommended fix**

```diff
-          const forward = (event.nativeEvent as InputEvent).inputType === 'deleteContentForward'
+          const { inputType } = event.nativeEvent as InputEvent
+          const forward =
+            inputType === 'deleteContentForward' || inputType === 'deleteWordForward'
```

**Remediation brief**

- **Design intent:** `VideoLengthField` formats digits right-to-left with automatic colons and restores the caret by counting digits to the right (`digitsAfter`). When a forward-deletion input removes a colon and the formatted value comes back unchanged, the caret must land after the colon (`pastColon = true`) so the next keystroke deletes the digit(s) ahead rather than re-deleting the same colon.
- **Full surface:**
  - `packages/thumbnail-preview/src/toolbar.tsx:114` — the sole `inputType` check in the repo (verified with `git grep -n inputType`).
  - `apps/site/src/video-length-field.test.ts:84-96` — add a `deleteWordForward` assertion alongside `deleteContentForward` in `'Backspace and Delete step over a colon rather than stick on it'`.
- **Must preserve:**
  - Plain `Delete` (`deleteContentForward`), `Backspace` (`deleteContentBackward`), `Option+Backspace` (`deleteWordBackward`), middle-of-time edits, 7th-digit refusal, and blur/unmount carry-over, pinned by `apps/site/src/video-length-field.test.ts` and `pnpm test:browser --only "duration badge"`.
  - Safe handling when `event.nativeEvent` has `inputType === undefined` (plain `Event` fallback remains `false`).
- **Do not touch:** `typedVideoLength` leading-zero stripping in `packages/thumbnail-preview/src/duration-badge-text.ts:15` (see Reviewed and Dismissed: deleting the leading digit of `1:00` or `1:05:00`), and `videoLengthText` precondition in `duration-badge-text.ts:25` (see Reviewed and Dismissed: internal-only non-time input).
- **Proof:**
  - Preserved repro (currently red, `expected 2 to be 3`; must pass green after the fix):

    ```sh
    pnpm exec vitest run --config docs/reviews/stillstats-890/repro/vitest.config.ts docs/reviews/stillstats-890/repro/delete-word-forward-colon.test.tsx
    ```

### 2. Comment hygiene — LOW (aggregated)

- `packages/thumbnail-preview/src/slot-state.ts:96` — `Its seconds can pass 59:` → `Its seconds and minutes can pass 59:` (minutes past 59 also remain uncarried in `state.videoLength` while typing, such as `75:30` and `1:75:00`).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `videoLengthText('soon')` returning `'NaN:NaN'` and `videoLengthText('-1:30')` returning `'-1:-30'` — dismissed: `duration-badge-text.ts` is internal to `@creator-analytics/thumbnail-preview` (not exported in `package.json` or `src/index.ts`), `state.videoLength` starts at `''` and is written only by `VideoLengthField`'s `onChange` through `typedVideoLength(field.value) ?? shown`, and `typedVideoLength` can only return `''` or positive-integer `d+:dd(:dd)?` strings. No writer or browser input can produce non-`typedVideoLength` input.
- Deleting the leading digit of `1:00`, `10:00`, or `1:05:00` wiping trailing zeros (`1:00` -> `''` -> `'0:02'`) or collapsing `05` (`1:05:00` -> `'5:00'` -> `'25:00'`) — dismissed: inherent consequence of the right-to-left phone-timer model where leading zeros are display padding rather than independent slots; retaining leading zeros in `typedVideoLength` would break emptying the field via Backspace (`0:01` -> `''`), typing `0:45` key by key, and ignoring leading `0`s.
- React 19 `_valueTracker` desync when `field.value = next` runs synchronously inside `onChange` on unchanged `shown` (repeated non-digits, repeated 7th digits, deleted colons) — cleared in real headless Chrome: consecutive non-digits (`'a'`, `'b'`, `'x'`, `'y'`) and consecutive 7th digits (`'5'`, `'6'`, `'7'`, `'8'` on `'10:02:25'`) were all rejected cleanly because React's tracked property setter updates the tracker when `field.value = next` executes.
- Stale `state.videoLength` holding uncarried `'0:90'` after blur while the input shows `'1:30'` — cleared: every consumer (`Rails` via `durationBadgeText(state.videoLength)` and `VideoLengthField` via `typing ? value : videoLengthText(value)`) renders `'1:30'`, and the first edit after re-focus (tested in Chrome for Backspace over colon, non-digit `'a'`, and 7th digit on `'99:99:99'`) reads from `field.value` / `shown` (`'1:30'` / `'99:59:59'`) and commits the normalized value back to `state.videoLength`.
- Width overflow on the longest carried time `'99:59:59'` — cleared in real headless Chrome: `.t-seg__input` measures `clientWidth: 86, scrollWidth: 86` with `width: 6.5rem`.
- IME composition (`あ`) and paste/selection replacement (`1:02:25` with `'02:'` replaced by `'15'` -> `'1:15:25'`) — cleared in real headless Chrome.
- `border: 1px solid transparent` remaining on `.t-seg__input` after removing `[aria-invalid="true"]` — cleared: `git log -p` confirms it existed from the original commit (`752efbb6`) to match `.t-seg` button box sizing.
- `apps/site/tools/thumbnail-preview.html` prose and `packages/thumbnail-preview/src/thumbnail-sizes.ts` comments — cleared: neither mentions colons or the removed refusal hint, and `thumbnail-sizes.ts:140-144` stays accurate.

## Minor / nits

- `packages/thumbnail-preview/src/toolbar.tsx:109`: `field.selectionEnd ?? undefined` passes `undefined` to `String.prototype.slice`, which slices from index `0` (counting all digits as after the caret) rather than `field.value.length` (as `apps/web/src/LayoutNameDialog.tsx:31` does). Unreachable on `<input type="text">` because browsers and `happy-dom` always return a numeric `selectionEnd`, so not a live defect.
- `packages/thumbnail-preview/test/slot-state.test.ts:928-935` (untouched file): the test name `'changes the length and nothing else, and keeps text that is not a time as typed'` and sample `'1:'` still describe the pre-branch contract; while `toolReducer` still stores any string verbatim, `VideoLengthField` now sends only `typedVideoLength` outputs (such as `'0:90'`).

## Test quality

- Tests added/rewritten: 10 test blocks across 2 files (`packages/thumbnail-preview/test/duration-badge-text.test.ts`: 5 new `typedVideoLength` blocks + rewritten carry-over and `99:99:99` cap tests; `apps/site/src/video-length-field.test.ts`: 5 `happy-dom` component tests).
- Green against `$BASE` (assert nothing new): 0 new tests. Three retained tests in `duration-badge-text.test.ts` (`durationBadgeText('')`, valid YouTube times, and the `'75:30'` row of carry-over) were already green at `$BASE` as pre-existing coverage; all newly introduced behaviours fail against `$BASE` / stub.
- Removal tests found: 0.
- Tautology shapes found: 0 (all tests exercise the real functions or mounted `ThumbnailTool` and assert literal expected strings/caret offsets).

## Before opening the PR

- **CI readiness:** Targeted typecheck, `pnpm lint`, `pnpm check:private --range afb1cc357588513daf8fa9f476debaf354737f6b..HEAD`, all 15 relevant Vitest files (242 tests), `@creator-analytics/site` build, and `pnpm test:browser --only "duration badge"` all passed. Run the full `pnpm test:browser` walk (with no `--only`) and full `pnpm test` before merging.
- **Commit hygiene:** Clean working tree at review start; `docs/reviews/stillstats-890/pre-pr-review-4.md` and `docs/reviews/stillstats-890/repro/delete-word-forward-colon.test.tsx` are the only new files.
- **Likely reviewer asks:** Whether to fold the two LOW items (Finding 1 `deleteWordForward` and Finding 2 `slot-state.ts:96` comment) into this PR before opening or ship as-is.

## Verdict

**Ready to open a PR as-is (with optional LOW follow-ups).** Zero CRITICAL, zero HIGH, zero MEDIUM findings; two LOW findings (Finding 1: `Option+Delete` / `Ctrl+Delete` sticking on a colon; Finding 2: one comment-hygiene wording tweak). No finding gates opening the PR; run the full `pnpm test:browser` walk and `pnpm test` before merge.
