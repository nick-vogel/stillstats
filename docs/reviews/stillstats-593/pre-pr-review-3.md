# Pre-PR review: stillstats#593 Phone video list column notes (adversarial)

**Branch:** `stillstats-593-phone-column-notes` vs `origin/main` (merge-base `3df938982e08d8b2ffc769374021f8923aaf9648`, Merge pull request #592 from nick-vogel/stillstats-501-remove-picker-flag)  
**Reviewed at:** HEAD `007ddb9bfd5fedfcd7ad659bd96e6382ffbfee2a` (stillstats#593 pre-PR review 2 closure table) + 0 files with uncommitted changes, 0 untracked files outside this folder  
**Delta under review:** re-check of `docs/reviews/stillstats-593/pre-pr-review-2.md`, added in `15b53f9c` (stillstats#593 pre-PR review 2). Scope is the one fix commit after it whose subject names a review 2 finding: `3b1bd279` (stillstats#593 pre-PR review 2 finding 1: bound phone note popup to available height and scroll), 5 files, +81 / −2. The closure table in `007ddb9b` names the same commit. Finding 2 (LOW) is deferred there and is not re-checked.  
**Reviewed against:** `pre-pr-review-2.md` finding 1 and its remediation brief, stillstats#593, AGENTS.md, `.claude/rules/`, global rule `tests-can-go-red`.  
**Date:** 2026-12-21  
**Reviewer:** Claude Opus 5.5 (medium effort), adversarial pass, re-check

## What was verified and how

| Check                                                     | Method                                                                                                                                                                                                                                                                                                                                               | Result                                                                                                                                                                                                                          |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Surface                                                   | `git log --grep "pre-PR review 2 finding" 15b53f9c..HEAD`                                                                                                                                                                                                                                                                                            | One commit, `3b1bd279`, matching the closure table                                                                                                                                                                              |
| Preserved repro present                                   | Review 2 cites `docs/reviews/stillstats-593/repro/phone-popup.mjs`, but no commit on the branch carries it. Restored it and `base.config.ts` byte for byte from T3 checkpoint commit `0dd5b20f`                                                                                                                                                      | Restored into `repro/`                                                                                                                                                                                                          |
| Finding 1: review 2's repro on HEAD                       | `node docs/reviews/stillstats-593/repro/phone-popup.mjs`                                                                                                                                                                                                                                                                                             | Passed all three bounds checks. 320×568 at 22px: box 304.5 to 563.2 in 568. 320×320 at 16px: box 176 to 315.2 in 320                                                                                                            |
| Finding 1: the stated failure, scrolled to the final line | `node docs/reviews/stillstats-593/repro/phone-popup-scroll.mjs`: opens the merged note, scrolls the popup to its end, checks the final line sits inside the box and the viewport, the page did not scroll, and Escape closes it with focus back on the button. Five sizes: 320×568 at 16 and 22px, 320×320 at 16px, 568×320 at 16px, 375×667 at 22px | Held on HEAD at all five. The three overflowing cases scroll inside the popup and show the final line (for example 320×568 at 22px, line 511.5 to 536.5 inside a box ending at 563.2), with no page movement and focus restored |
| Finding 1: red on the fix's parent                        | Same probe from a `git archive 3b1bd279^` tree in a `mktemp -d` folder with this checkout's `node_modules` linked                                                                                                                                                                                                                                    | Red at 320×568 at 22px (box ends at 658.5, final line 606.5 to 631.5), 320×320 at 16px and 375×667 at 22px, the failure review 2 stated                                                                                         |
| Regression: content that fits                             | Same probe, both sides, at 320×568 at 16px and 568×320 at 16px                                                                                                                                                                                                                                                                                       | Identical geometry on parent and HEAD (box 300 to 486, and 148 to 310), no scroll range, so natural height is kept when content fits                                                                                            |
| Regression: other Toggletip callers                       | Read `apps/web/src/Toggletip.tsx` diff. Without `popupClassName` the class string is exactly `card-info-popup`, as before. The new CSS rule matches only `.video-list-phone-note-popup`                                                                                                                                                              | Cleared                                                                                                                                                                                                                         |
| Existing suites touching the changed files                | `pnpm exec vitest run --config docs/reviews/stillstats-593/repro/touching.config.ts --root . --no-cache` (app, chart-toggles, heading-notes, numbers-table, phone-video-list-chunk-error, phone-video-list, phone-video-list-helpers, placeholder, processed-note, summary-notes; no database setup)                                                 | 10 files, 1096 tests passed                                                                                                                                                                                                     |
| The fix's own Chrome regression case                      | `pnpm test:browser`, the full walk on HEAD, including the extended stillstats#593 step at 320×568 with 22px font                                                                                                                                                                                                                                     | Passed, 297 steps, no CSP violation. The probe above mirrors that step's assertions and goes red on the parent, so the walk case can go red                                                                                     |

**Overall:** Finding 1 is closed. The phone list's merged note now caps its height to the space Base UI reports and scrolls inside itself, so the final line is reachable without moving the page in every overflowing case tried, and Escape still returns focus. Content that fits keeps its natural size, and the other Toggletip callers are unchanged. No regression found. One LOW outside the re-check: the fix's unit assertion checks a class name rather than an effect, which the Chrome walk already covers.

## Confirmed Issues

### 1. The fix's unit assertion checks markup, not the bound — LOW [outside re-check]

- **Location:** `apps/web/src/phone-video-list.test.ts:590–594`
- **Attribution:** Introduced by `3b1bd279` (stillstats#593 pre-PR review 2 finding 1: bound phone note popup to available height and scroll). It is the fix's own new code, so this is not a regression.
- **Real-world trigger:** None for users. A developer who renames or removes the `max-height` rule in `apps/web/src/app.css:1052–1055` while leaving the class in place still sees this case pass. The Chrome walk case at `apps/site/test/screenshot/browser-walk.ts:14168–14234` measures the real geometry and would catch it, so the gap is only a redundant assertion.

**Evidence**

```ts
expect(
  document
    .querySelector('[role="dialog"]')
    ?.classList.contains('video-list-phone-note-popup'),
).toBe(true)
```

**Failure mode** — The assertion reads the class attribute. It goes red on the parent (the class is absent there), but it stays green if the style behind the class never takes effect, the "markup instead of effect" shape in `tests-can-go-red`. happy-dom does not lay out, so this file cannot measure the bound.

**Recommended fix** — Delete the five-line class assertion and rely on the Chrome walk case for the bound, which already asserts the box, the scroll range and the final line.

**Remediation brief**

- **Design intent:** Layout belongs to `pnpm test:browser` (`.claude/rules/testing.md`, rule 2). The happy-dom suite owns order, names, focus and dismissal of the merged note.
- **Full surface:** `apps/web/src/phone-video-list.test.ts:590–594` only.
- **Must preserve:** The `openToggletips()` expectation just above it (`phone-video-list.test.ts:587–589`) and the walk case in `browser-walk.ts:14168–14234`.
- **Do not touch:** `Toggletip.tsx`, `PhoneVideoList.tsx`, `app.css`.
- **Proof:** `pnpm exec vitest run apps/web/src/phone-video-list.test.ts` passes after the deletion, and `node docs/reviews/stillstats-593/repro/phone-popup-scroll.mjs` still passes, so the bound stays covered by execution.

## Reviewed and Dismissed

- held: Finding 1 closure. `phone-popup.mjs` and `phone-popup-scroll.mjs` pass on HEAD at every size and the scroll probe fails on `3b1bd279^` at the three overflowing sizes.
- held: Fitting content keeps natural size. Parent and HEAD geometry identical at 320×568 and 568×320 at 16px.
- held: Escape and focus after scrolling inside the popup, at all five sizes.
- held: Existing suites on the changed files, 1096 tests passed.
- held: Full browser walk on HEAD, 297 steps passed.
- cleared: Other Toggletip callers (`apps/web/src/Toggletip.tsx:37`). The class string is unchanged when `popupClassName` is absent, and the new rule in `apps/web/src/app.css:1052` matches only the opt-in class.
- not run: Finding 2 (LOW). Deferred in the closure table, so it has no fix to re-check.

## Verdict

Finding 1 closed, no regression. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW [outside re-check] as a follow-up. No merge blocker from this re-check.
