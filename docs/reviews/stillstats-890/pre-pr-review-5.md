# Pre-PR review: stillstats#890 Editing the video length (adversarial)

**Branch:** `stillstats-890-video-length-digits` vs `origin/main` (merge-base `afb1cc357588513daf8fa9f476debaf354737f6b`, Merge pull request #911 from nick-vogel/stillstats-760-staging-flags)
**Reviewed at:** HEAD `3a17dc4ec5b9565cab20614c002f7b942426675f` (stillstats#890 pre-PR review 4), clean worktree, 9 files total, +386 / −155
**Reviewed against:** `nick-vogel/stillstats#890`, `AGENTS.md`, `.claude/rules/`, ADR 0021, `whole-surface-of-a-change` and the field and badge tests on the base
**Date:** 2026-12-29
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

The delta under `packages/thumbnail-preview/` covers `src/duration-badge-text.ts` (+30 / −16), `src/slot-state.ts` (+2 / −2), `src/styles.css` (+0 / −12), `src/toolbar.tsx` (+43 / −37) and `test/duration-badge-text.test.ts` (+56 / −28). Under `apps/site/` it covers `src/video-length-field.test.ts` (+53 / −23) and `test/screenshot/browser-walk.ts` (+20 / −37). The totals include two review artifacts, `pre-pr-review-4.md` (+125) and `repro/delete-word-forward-colon.test.tsx` (+57), excluded from the product assessment.

| Check                            | Method                                                                                                                                                                                                             | Result                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Setup                            | Verified origin, instructions, merge base, issue, clean status and commit objects. Checked the range with `pnpm check:private --range origin/main..HEAD`.                                                          | Passed. No separate branch brief.                                                                           |
| Focused tests                    | `pnpm test packages/thumbnail-preview apps/site/src/video-length-field.test.ts --no-cache`                                                                                                                         | 179 passed across 14 files. Node v24.16.0 is below the requested v24.22.1 minimum. No full suite run.       |
| Browser setup                    | Built site and web into temporary directories with the walk's fixtures. Compared the site's thumbnail JS with the local bundle byte for byte. Rebuilt the site with the base thumbnail source for the control run. | Bundles matched for HEAD. The control reproduced the original editing behavior.                             |
| 1. Explicit minutes              | Inserted `120:00` in one edit and read the rendered badges. Also compared the base and HEAD formatters on five three-digit minute inputs.                                                                          | Broke. Finding 1.                                                                                           |
| 2. Replace hours                 | Backspace followed by a digit with zero-prefixed minutes to its right.                                                                                                                                             | Broke. Finding 2.                                                                                           |
| 3. Undo                          | Replaced a valid time with a padded time and invoked Chrome Undo.                                                                                                                                                  | Broke. Finding 3.                                                                                           |
| 4. Backspace over padding        | Two Backspaces before the final digit of `0:05`.                                                                                                                                                                   | Broke. Finding 4.                                                                                           |
| 5. Forward word deletion         | Twice issued Chrome's DeleteWordForward just before the separator.                                                                                                                                                 | Broke. Finding 5.                                                                                           |
| 6. Rejected input                | Inserted a seventh digit immediately after a colon.                                                                                                                                                                | Broke. Finding 6.                                                                                           |
| 7. Canonical times               | Fed each second from 1 through 43,200 both as one formatted string and key by key to the real helpers, compared with an independent elapsed-time formatter.                                                        | Held for all 43,200 inputs.                                                                                 |
| 8. Carry and saturation          | Checked 1 through 999,999 as digit strings against independent hours, minutes and seconds arithmetic, including the cap and another formatting pass.                                                               | Held for all 999,999 inputs.                                                                                |
| 9. Malformed and oversized edits | Replaced a selection with 10,000 nines, full-width digits and letters in Chrome.                                                                                                                                   | Held. Oversize kept the prior value. Non-ASCII digits and letters left the default, with no broken preview. |
| 10. Shared badges and layout     | Ran the duration badge step of the browser walk with builds redirected to scratch. Checked a two-digit hour separately in desktop Chrome.                                                                          | Held in light and dark at 375px and 1280px for the walk. No horizontal overflow for `11:59:59` on desktop.  |
| 11. Late image load              | Ran the site's portrait detection test with an edit pending, then returned from Shorts to Landscape.                                                                                                               | Held. The field returned as `1:30`.                                                                         |
| 12. Bypass the field             | Traced all length writers, readers and removed hint selectors with git grep. Checked the default and state comments.                                                                                               | Cleared. No alternate raw-text writer or live hint consumer.                                                |

Only the image load can interrupt the edit through an asynchronous state change. The formatters, styling and comment-only state delta have no independent network, storage or retry path.

**Overall:** All ordinary positive canonical times tested made it through. Two edits changed the meaning of the duration on every visible badge. Four other edits lost a keyboard operation or moved the caret. Fix the two incorrect durations before merge.

## How the findings were attributed and replayed

All six changes originate in `a2a4df33` (stillstats#890 The Video length field puts the colons in itself). The attribution below compares the base source from `git show` with the introducing commit found by `git log -S` on the product files.

**Replay setup for every proof.** From the repository root, build the current site with `pnpm --filter @creator-analytics/site build` before rerunning the commands below after a change. The repro uses that build, the repository's fixture, stub and headless Chrome helpers. It records the native input type, raw value and selection before React handles each event. Each command checks one result. Run `node docs/reviews/stillstats-890/repro/length-edits.mjs` for all six together. The full-string inserts use Chrome's Input.insertText, as the walk does. They exercise the edit delivered to the field without reading the system clipboard.

## Confirmed Issues

### 1. Three-digit minutes turn into hours and minutes — MEDIUM

- **Location:** `packages/thumbnail-preview/src/duration-badge-text.ts:14-18`, `packages/thumbnail-preview/src/toolbar.tsx:107-110`
- **Attribution:** Introduced. The base parsed the two colon-separated units as minutes and seconds and tested `120:00` at `packages/thumbnail-preview/test/duration-badge-text.test.ts:26`. The commit adding `typedVideoLength` removed that case.
- **Real-world trigger:** A creator copies a running time expressed as 120 minutes into the empty field.

**Evidence**

```ts
const digits = text.replace(/\D/g, '').replace(/^0+/, '')
```

**Failure mode.** Chrome delivered `120:00` and every badge read `1:20:00`. The base showed `2:00:00`. The same loss occurred for `100:00`, `125:30`, `600:00` and `720:00`. The whole-string edit discarded the unit boundary before carrying minutes.

**Recommended fix.** Recognize a complete, explicitly separated three-digit minute time on insertion into an empty field or replacement of the whole value. Convert it to the equivalent canonical time before the digit mask runs. Use the inserted text and the selection so a colon generated by the mask cannot be mistaken for one the creator supplied.

**Remediation brief**

- **Design intent:** The mask assigns units from the right for bare digits. An explicit minutes field already assigns a unit. Normalize that input once at the field boundary and keep the shared value in the existing editable format.
- **Full surface:** Handle the edit in `packages/thumbnail-preview/src/toolbar.tsx:94-119` and conversion in `packages/thumbnail-preview/src/duration-badge-text.ts:14-35`. Restore coverage in `packages/thumbnail-preview/test/duration-badge-text.test.ts:24-36` and exercise whole insertion versus incremental input in `apps/site/src/video-length-field.test.ts:44-61`. Check the result through `packages/thumbnail-preview/src/rails.tsx:289,394`.
- **Must preserve:** Bare `12000` means `1:20:00`. Keep `75:30`, ordinary colon-bearing times, carry on blur, the cap, and the existing refusal of oversized digit runs. If the inserted text is unavailable or incomplete, keep the normal digit path. Never parse the entire post-edit string as an explicit paste on every key.
- **Do not touch:** The shared reducer or badge geometry, covered by checks 10 and 12.
- **Proof:** `node docs/reviews/stillstats-890/repro/length-edits.mjs minutes`

### 2. Replacing the hour can drop an entire unit — MEDIUM

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:109-119`, `packages/thumbnail-preview/src/duration-badge-text.ts:15-18`
- **Attribution:** Introduced. The base forwarded `event.target.value` at `toolbar.tsx:107`, preserving the remaining separators. The commit introducing `caretWithDigitsAfter` rebuilds the text on every edit.
- **Real-world trigger:** A creator corrects the first digit of `1:02:25` by pressing Backspace after the hour and typing `2`.

**Evidence**

```ts
const next = typedVideoLength(field.value) ?? shown
```

**Failure mode.** Chrome produced `:02:25` on Backspace. The field reduced this to `2:25`, caret at zero. Typing `2` gave `22:25` on the badges. The same two actions on the base gave `2:02:25`. The leading zero belonged to the untouched minutes.

**Recommended fix.** Preserve the width of the suffix during a leading-unit edit. For example, when the hour is erased with four digits still on the right, keep `02:25` in the focused field with the insertion point before the zero. Normalize the badge immediately and the field on blur.

**Remediation brief**

- **Design intent:** Middle edits must keep the digits to the right in their original units. The focused representation can retain zeros that the badge omits. A trailing Backspace must still unwind the timer to empty.
- **Full surface:** Keep suffix information in `packages/thumbnail-preview/src/toolbar.tsx:70-78,94,107-119` through `packages/thumbnail-preview/src/duration-badge-text.ts:14-18`. Verify the formatted read at lines 25-40, the middle edit in `apps/site/src/video-length-field.test.ts:75-82` and the keyboard walk at `apps/site/test/screenshot/browser-walk.ts:1982-1991`.
- **Must preserve:** Two successive Backspaces in the middle, typing another digit at the end, select-all clearing, the six-digit limit, and normalization when the field unmounts. Keep the same right-hand width for all-zero minutes and seconds. If no digits remain on the right, use the normal trailing edit.
- **Do not touch:** Carry arithmetic and portrait detection, checks 8 and 11.
- **Proof:** `node docs/reviews/stillstats-890/repro/length-edits.mjs hours`

### 3. Undo leaves the replacement time in place — LOW

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:116-119`
- **Attribution:** Introduced. The base field reflected the raw edit at lines 105-111. The commit adding `field.value = next` introduced a second write during the input event.
- **Real-world trigger:** A creator replaces a duration with a zero-padded one and immediately chooses Undo.

**Evidence**

```ts
field.value = next
field.setSelectionRange(caret, caret)
```

**Failure mode.** Replacing `1:02:25` with `08:30` showed `8:30`. Chrome accepted Undo and delivered `historyUndo` with `8:30` still in the input. The base restored `1:02:25`. The creator can retype the value.

**Recommended fix.** Keep undoable edits local to the field when normalization rewrites the browser's edit. Capture the prior value and selection before the rewrite and handle undo and redo as a pair. Exercise actual browser history commands.

**Remediation brief**

- **Design intent:** One accepted replacement is one reversible edit. A rejected key or a caret-only movement must leave the last accepted replacement available to undo.
- **Full surface:** `packages/thumbnail-preview/src/toolbar.tsx:85-124,217` owns the edit lifecycle. Send restores through the same callback at `packages/thumbnail-preview/src/thumbnail-tool.tsx:308-310,548`. Add native history coverage alongside `apps/site/test/screenshot/browser-walk.ts:1982-1999`.
- **Must preserve:** The caret and blur checks in `apps/site/src/video-length-field.test.ts`, the live badge update and redo after an undo. Clear redo on a new edit. Leave other controls and native history alone when there is no local entry. Discard local edit history on unmount.
- **Do not touch:** Shared state and persistence, checks 11 and 12.
- **Proof:** `node docs/reviews/stillstats-890/repro/length-edits.mjs undo`

### 4. Backspace sticks on a padding zero — LOW

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:73-78,109-117`
- **Attribution:** Introduced. The base left the browser's selection intact. The commit adding `caretWithDigitsAfter` restores the previous position when padding is regenerated.
- **Real-world trigger:** A creator puts the caret before the five in `0:05` and presses Backspace to work leftward.

**Evidence**

```ts
while (caret > 0 && countDigits(text.slice(caret)) < digitsAfter) caret--
```

**Failure mode.** Both Backspaces produced `0:5` with the caret at 2. Both times the field restored `0:05` and put the caret back at 3. On the base the second Backspace reached the separator. Arrow keys still work.

**Recommended fix.** When backward deletion removes a padding digit that formatting immediately restores, move the caret to the left of that digit. Keep the normal suffix calculation for deletions that actually change the digits.

**Remediation brief**

- **Design intent:** Directional deletes should make progress through generated characters, including padding. A normal insertion must still leave its untouched suffix in place.
- **Full surface:** Compare the prior display and edit in `packages/thumbnail-preview/src/toolbar.tsx:94,107-119`, coordinate with the caret helper at lines 70-78 and padding at `packages/thumbnail-preview/src/duration-badge-text.ts:18`. Extend `apps/site/src/video-length-field.test.ts:84-96`.
- **Must preserve:** Trailing Backspace to empty, the separator step in both directions, selection deletion and typing a replacement minute. Do not move left on an ignored insertion or beyond position zero.
- **Do not touch:** The badge's leading-zero behavior, check 7.
- **Proof:** `node docs/reviews/stillstats-890/repro/length-edits.mjs padding`

### 5. Forward word deletion sticks before a colon — LOW

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:114-115`
- **Attribution:** Introduced. The base forwarded raw deletes. The commit adding `deleteContentForward` selected just one forward deletion type.
- **Real-world trigger:** A keyboard user deletes the next word from immediately before the colon in `12:34`.

**Evidence**

```ts
const forward = (event.nativeEvent as InputEvent).inputType === 'deleteContentForward'
```

**Failure mode.** Chrome emitted `deleteWordForward` twice. Both edits removed the same colon and both times the field restored `12:34` at position 2. On the base the second command removed the seconds. Ordinary Delete remains available.

**Recommended fix.** Treat forward word deletion as forward when restoring the caret around a regenerated colon. Keep backward word deletion on the backward path.

**Remediation brief**

- **Design intent:** Restoring punctuation must preserve the direction of travel. The next command should reach digits past the punctuation.
- **Full surface:** `packages/thumbnail-preview/src/toolbar.tsx:73-78,114-117`, `apps/site/src/video-length-field.test.ts:44-61,84-96` and the native edit sequence at `apps/site/test/screenshot/browser-walk.ts:1982-1991`.
- **Must preserve:** Both plain delete directions, insertion, cut and selected ranges. With no directional input type, retain the ordinary caret calculation. Verify both separators in an hour time.
- **Do not touch:** Time parsing or the length limit, checks 7 and 8.
- **Proof:** `node docs/reviews/stillstats-890/repro/length-edits.mjs forward`

### 6. A refused digit moves the caret across a colon — LOW

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:109-119`
- **Attribution:** Introduced. The base accepted the raw edit. The new `typedVideoLength` refusal path promises no change and the new site test checks the position on only one side of the colon.
- **Real-world trigger:** A creator inserts a digit just after the first colon of a full `10:02:25` field.

**Evidence**

```ts
const next = typedVideoLength(field.value) ?? shown
const caret = caretWithDigitsAfter(next, digitsAfter, forward)
```

**Failure mode.** The time stayed `10:02:25`, but the caret moved from 3 to 2. The next Backspace now removes an hour digit. The existing test begins at 2, where the same calculation happens to work.

**Recommended fix.** Distinguish refusal from a normal edit before mapping the caret. Restore the previous display and selection on refusal, including which side of the separator it was on.

**Remediation brief**

- **Design intent:** A refused insertion is a no-op. Both sides of a colon have the same number of digits after them, so that count alone cannot recover the original selection.
- **Full surface:** Keep the null signal at `packages/thumbnail-preview/src/duration-badge-text.ts:16`, handle it at `packages/thumbnail-preview/src/toolbar.tsx:107-119`, and cover both sides at `apps/site/src/video-length-field.test.ts:98-104`.
- **Must preserve:** Accept a replacement that still fits, keep oversized pastes out, retain the shown normalized value after blur, and leave history untouched on refusal. If no pre-edit range is available, bound the restored position to the old value and never truncate the rejected time into a different one.
- **Do not touch:** The numeric cap or badge layout, checks 8 and 10.
- **Proof:** `node docs/reviews/stillstats-890/repro/length-edits.mjs refusal`

## Reviewed and Dismissed

- held: 7. All 43,200 canonical times survived whole and incremental entry in the formatter sweep.
- held: 8. Every positive six-digit-or-shorter number produced the expected carried or capped time and round-tripped.
- held: 9. Oversized input, full-width digits and letters left the preview usable in Chrome.
- held: 10. The focused browser walk verified the default, both loaded slots, chip growth, excluded tiles, middle edit, blur and reset. The desktop field also fit two-digit hours.
- held: 11. A pending portrait load followed by a return to Landscape displayed the carried value.
- cleared: 12. `packages/thumbnail-preview/src/thumbnail-tool.tsx:308-310,547-548` receives only the field's output. `slot-state.ts:96-99,140,300-301` keeps it shared, `rails.tsx:394` formats it, and `thumbnail-sizes.ts:140-144` describes the default. No remaining hint consumer was found.

## Verdict

0 CRITICAL, 0 HIGH, 2 MEDIUM, 4 LOW. Findings 1 and 2 block merge. Findings 3 through 6 are follow-ups.

## Remediation — 2026-12-29

Before the fixes, the statements in this doc were not changed. Only its layout was: the severity suffix on each finding's heading and the place of the two paragraphs above "Confirmed Issues", so the gate's tool can read it.

| Finding          | Commit                                                       | Proof                                                                                                                                                                               | Comments added | Verify verdict                       |
| ---------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------ |
| 1 (MEDIUM)       | `08f9711d` A time pasted as 120:00 read 1:20:00              | red→green: `apps/site/src/video-length-field.test.ts`, "a pasted time in minutes alone is that many minutes", and `node docs/reviews/stillstats-890/repro/length-edits.mjs minutes` | 2              | fixed                                |
| 2 (MEDIUM)       | `27755dfc` Replacing the hour dropped a digit of the minutes | red→green: the same file, "the hour can be replaced without moving the minutes and seconds after it", and `node docs/reviews/stillstats-890/repro/length-edits.mjs hours`           | 1              | fixed                                |
| 3, 4, 5, 6 (LOW) | not fixed                                                    | none                                                                                                                                                                                | none           | deferred: a remediation takes no LOW |

The comments added state two constraints the code cannot show (one key can leave `125:34` around a generated colon, and a browser may give no `data` for a paste) and why the digits after the caret keep their zeros.

## Approach decisions

- The digits after the caret keep their zeros, and only the ones before it lose their leading ones. That is what tells the padding of a time being typed from a unit that holds its place.
- A field that holds only zeros is empty once left, and the badge reads its default.
- Minutes alone (`120:00`) are read only from a whole insertion. The same text typed key by key fills as digits do, to `1:20:00`, and the field shows that as it is typed.
- Finding 1's brief says to keep the digit path when the event has no inserted text. The fix reads the whole field instead in that case, so the paste works in a browser that leaves `data` empty.
