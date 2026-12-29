# Pre-PR review: stillstats#593 Phone video list column notes (adversarial)

**Branch:** `stillstats-593-phone-column-notes` vs `origin/main` (merge-base `3df938982e08d8b2ffc769374021f8923aaf9648`, Merge pull request #592 from nick-vogel/stillstats-501-remove-picker-flag)  
**Reviewed at:** HEAD `fd08b7201ed293b31b0305a2cc50b7d6b7954929` (stillstats#593 pre-PR review 1) + 0 files with uncommitted changes, 0 untracked files, 6 files total, +667 / −81  
**Files:** `apps/site/test/screenshot/browser-walk.ts` +147/−2, `apps/web/src/PhoneVideoList.tsx` +4/−6, `apps/web/src/phone-video-list.ts` +14/−6, `apps/web/src/phone-video-list-helpers.test.ts` +105/−13, `apps/web/src/phone-video-list.test.ts` +212/−54, `docs/reviews/stillstats-593/pre-pr-review-1.md` +185/−0 (audit trail excluded from the attack).  
**Reviewed against:** stillstats#593, the breakpoint, video list and copy decisions in stillstats#568, AGENTS.md, repository and global review rules.  
**Date:** 2026-12-21  
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                                                    | Method                                                                                                       | Result                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| Checkout                                                 | Verified remote, instructions, merge base, clean status and commit objects                                   | Stillstats, correct branch                             |
| Focused suites                                           | Vitest with the repo plugins, aliases and no database setup, three phone list files and initial JavaScript   | 55 passed in 4 files                                   |
| Chrome setup                                             | Built a temporary HEAD snapshot and ran the two affected steps from the browser walk against its paid sample | Both passed. The rest of the walk was outside this run |
| A. Large text and short windows                          | Compared rendered popup and final text line against both base buttons with the trigger centred               | Broke, issue 1                                         |
| B. Boundary test sensitivity                             | Loaded the two base production modules under the new heading test                                            | Broke, issue 2                                         |
| C. 639/640 while open                                    | Changed width four times in Chrome with both notes available                                                 | Held                                                   |
| D. Sort, partial history and note count                  | Ran the five changed phone behaviour cases on HEAD and on the base components                                | Held                                                   |
| E. Repeated and reordered columns                        | Ran helper cases on HEAD and with the old helper exported under the new name                                 | Held                                                   |
| F. Real activation and localized dates                   | Chrome at 375×812 and 320×568, with additional pt-BR and ar-SA runs at 320                                   | Held at default font size                              |
| G. Outside the rollout                                   | Chrome table step at 1440, 720, 375 and 320, plus happy-dom at 640                                           | Held                                                   |
| H. Mid-step failure                                      | Threw immediately after disabling revenue in a scratch copy of the new Chrome step                           | Held                                                   |
| I. Failed lazy chunks                                    | Ran the existing stale chunk suite in the focused selection                                                  | Held                                                   |
| J. Entry cost                                            | Ran the unchanged initial JavaScript build and budget check                                                  | Held                                                   |
| K. Concurrent mutation or failed write inside the helper | Traced the only app caller and both input producers                                                          | Cleared                                                |

**Overall:** The merged button preserves note order, count and dismissal in the standard phone cases. The popup can extend past the screen when the combined paragraphs need more height than either one did. Keep the popup reachable in those conditions before merging.

## Confirmed Issues

### 1. The last line of the revenue note opens below the screen — MEDIUM

- **Location:** `apps/web/src/PhoneVideoList.tsx:217–220`, `apps/web/src/Toggletip.tsx:33–44`, `apps/web/src/app.css:1041–1050`
- **Attribution:** Pre-existing, exposed. `git show 3df93898:apps/web/src/app.css` shows the same width-only popup sizing. The base at `PhoneVideoList.tsx:217–223` gave each note its own popup. `git log --oneline --reverse -S'<Toggletip note={listNote}' 3df93898..HEAD -- apps/web/src/PhoneVideoList.tsx` identifies `7e210704` (stillstats#593 Merge phone video list column notes into About these numbers). The branch makes both paragraphs share that height constraint.
- **Real-world trigger:** A reader using a larger browser font opens the note halfway down a 320×568 viewport, with partial history and revenue available. A short 320×320 viewport reproduces it even at the default font. The reader can scroll the underlying page to recover the missing line. This is a legibility problem.

**Evidence**

```tsx
{listNote && (
  <div className="video-list-phone-notes">
    <Toggletip note={listNote} />
  </div>
)}
```

**Failure mode** — With Chrome's standard font set to 22px, the two base popups ended at y=548.5 and y=449.5 in the 568px viewport. On HEAD the popup ended at 658.5 and the last line occupied 606.5–631.5. The popup itself had no scroll range. Scrolling the page 65px brought the line into view. At 320×320 with a 16px standard font the base boxes ended at 306 and 258, while the merged box ended at 362 and the last line occupied 323–342. At 320×568 with the default font the merged box fit.

**Recommended fix** — Give the phone list's popup a height limit based on the positioner's `--available-height` and let its contents scroll vertically, following `apps/web/src/components/ui/select.tsx:59`. Apply it to the portaled popup itself via an optional popup class on Toggletip. Leave the two paragraphs intact.

**Remediation brief**

- **Design intent:** The list has no column headings below 40rem with the flag enabled. A single focusable dialog describes the visible columns in order. Base UI chooses its side and publishes the available space. The list wrapper cannot constrain a portal mounted at the body.
- **Full surface:** Pass the opt-in at `apps/web/src/PhoneVideoList.tsx:219`, forward it beside the existing class at `apps/web/src/Toggletip.tsx:17–35` and scope the sizing beside `apps/web/src/app.css:1041`. The existing portal and positioner are at `apps/web/src/components/ui/popover.tsx:40–57`. Extend the Chrome case at `apps/site/test/screenshot/browser-walk.ts:14048–14174` with a constrained height or enlarged default font, resetting any emulation changes in cleanup.
- **Must preserve:** Keep the accessible description IDs and focusable popup, Escape, Enter, outside and second press, both source states, order, no notes and one note. Keep the width and natural height when the content fits. Verify in the phone list suites and the Chrome walk. If content exceeds the limit, check that scrolling inside the popup reveals the final line without moving the page, and that Escape still returns focus. Clipping overflow alone would hide the line. If available height is absent, retain natural sizing.
- **Do not touch:** Keep the table path (G), the merge helper (E), and the other Toggletip callers in Cards, ControlsBar, SectionHeading and SortableHeading unchanged.
- **Proof:** `node docs/reviews/stillstats-593/repro/phone-popup.mjs` from the repo root. Uses the walk's Chrome binary or CHROME_PATH and builds in a temporary folder. Two of three bounds checks fail on HEAD. All three must pass after the change.

### 2. The new heading test passes with the entire phone change reverted — LOW

- **Location:** `apps/web/src/phone-video-list.test.ts:764–790`
- **Attribution:** Introduced. `git show 3df93898:apps/web/src/phone-video-list.test.ts` has an earlier layout check at line 457 but no new heading case. `git log --oneline --reverse -S'from 40rem up and with release_phone_controls off, video list column heading notes' 3df93898..HEAD -- apps/web/src/phone-video-list.test.ts` identifies `7e210704` (stillstats#593 Merge phone video list column notes into About these numbers). It was added with the change.
- **Real-world trigger:** A developer runs the new boundary case after reverting the phone code. It still passes. This is a `tests-can-go-red` follow-up capped at LOW because the other phone cases catch the revert and this gap alone has no user-facing failure.

**Evidence**

```ts
[true, { width: 640, height: 900 }, false],
[true, { width: 1440, height: 900 }, true],
[false, { width: 375, height: 812 }, false],
[false, { width: 320, height: 568 }, true],
```

**Failure mode** — Every case correctly exercises the unchanged table. Substituting both base modules gave one pass and 29 skipped. The test never crosses the breakpoint with the feature enabled.

**Recommended fix** — In the enabled 640px case, resize the same rendered list to 639px, wait for the lazy rows and assert one merged toolbar button. Resize back to 640px and verify both heading buttons again.

**Remediation brief**

- **Design intent:** Keep the independent table expectations. Demonstrate that the very same data changes placement at the breakpoint and returns intact.
- **Full surface:** Extend the test at `apps/web/src/phone-video-list.test.ts:764–790` using `setViewport` at line 21, `waitForPhoneList` at line 119 and the existing resize pattern at lines 379–419. The production branch selection is in `apps/web/src/VideoList.tsx:837–839`.
- **Must preserve:** Retain the four initial cases, both revenue labels, the history label, absence of a merged table button and per-case cleanup. A failed lazy load must fail the wait. Keep the five phone cases (D) and Chrome table checks (G).
- **Do not touch:** No change to the production breakpoint or the sort focus logic (C).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-593/repro/base.config.ts --root . --no-cache -t 'from 40rem up and with release_phone_controls off, video list column heading notes'` currently passes. After strengthening, the base run must fail on the two original button names and `pnpm exec vitest run apps/web/src/phone-video-list.test.ts` must pass on HEAD.

## Reviewed and Dismissed

- held: C. Opening at 639px and alternating 640/639 twice removed the open portal and alternated two column buttons with one merged button, without duplicates.
- held: D. Both sizes, all three tested sorts, CTR fallback, revenue source visibility, zero and single notes, Escape, outside and second press passed. All five changed phone cases failed against the base implementation.
- held: E. Reversed column order, duplicate revenue text, missing history and neither note were handled. All three helper tests reached failing assertions against the base helper with a name adapter.
- held: F. Chrome opened the ordered paragraphs by pointer and Enter and restored focus on Escape at both standard sizes. The localized date runs also kept both paragraphs in view at default size.
- held: G. Chrome retained the table with matching names across flags at 1440 and 720, and separate heading notes with the flag off at 375 and 320. The 640px DOM case retained its two names.
- held: H. The injected failure surfaced. Saved preferences matched the initial read and the 1280×800 page returned to table mode.
- held: I. Both stale chunk cases surfaced the reload alert while keeping the app shell.
- held: J. The production build stayed within the unchanged entry budget.
- cleared: K. `apps/web/src/phone-video-list.ts:100–112` allocates local text storage and returns synchronously. `PhoneVideoList.tsx:199–200` supplies the current columns and notes in the same render. There is no asynchronous write or shared accumulator.

## Verdict

0 CRITICAL, 0 HIGH, 1 MEDIUM, 1 LOW. Issue 1 blocks merge. Issue 2 is a follow-up.

## Remediation (2026-12-21)

| Finding    | Commit                                                                                                     | Proof                                                                                                                                                                                                                                                                                                                                                                                                                                      | Comments added | Verify verdict |
| ---------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | -------------- |
| 1 (MEDIUM) | `3b1bd279` stillstats#593 pre-PR review 2 finding 1: bound phone note popup to available height and scroll | red to green: `node docs/reviews/stillstats-593/repro/phone-popup.mjs` (all 3 bounds checks pass), updated `stillstats#593` walk in `apps/site/test/screenshot/browser-walk.ts` (320x568 with 22px standard font scrolls to final line without moving page), plus `phone-video-list.test.ts`, `phone-video-list-helpers.test.ts`, `heading-notes.test.ts`, `built-css.test.ts`, and `initial-javascript.test.ts` (745,822 / 747,537 bytes) | 0              | fixed          |
| 2 (LOW)    | deferred                                                                                                   | in end report                                                                                                                                                                                                                                                                                                                                                                                                                              | 0              | deferred       |

## Approach decisions

- Phone note popup height bound: pass optional `popupClassName="video-list-phone-note-popup"` from `PhoneVideoList.tsx` through `Toggletip.tsx` onto `PopoverContent` and scope `max-height: var(--available-height); overflow-y: auto;` in `app.css` beside `.card-info-popup`, matching `apps/web/src/components/ui/select.tsx` while keeping natural sizing when `--available-height` is absent or content fits and leaving all other `Toggletip` callers untouched.
