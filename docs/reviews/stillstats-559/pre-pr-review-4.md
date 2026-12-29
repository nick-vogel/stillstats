# Pre-PR review: stillstats#559 Thumbnail title alignment re-check (adversarial)

**Branch:** `stillstats-559-thumbnail-tile-sizes-lane` vs `origin/main` (merge-base `9df971d9`, “Merge pull request #610 from nick-vogel/stillstats-608-short-screen-sheet”)  
**Reviewed at:** HEAD `9f10ca744aa9b7ce70082ab47c3ca97d2c6f7f66` (stillstats#559 pre-PR review 3 remediation closure), 0 uncommitted files, 0 untracked files at start  
**Delta under review:** `35071dac` (stillstats#559 pre-PR review 3 finding 1: Start the Home feed title 44px inside the image), 4 files, +40 / −8. Its parent is `781077cb` (stillstats#559 pre-PR review 3).  
**Reviewed against:** [Pre-PR review 3](pre-pr-review-3.md), finding 1 and its remediation brief. The fix commit list matches the closure table.  
**Date:** 2026-12-21  
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                   | Method                                                                                                                                    | Result                                                                                                                                                                       |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope      | Checked origin, AGENTS.md, status, commit objects and fix subjects since review 3                                                         | One fix. The subsequent commit only updates the closure record.                                                                                                              |
| Original failure        | Ran `node docs/reviews/stillstats-559/repro/geometry.mjs` on the parent in a temporary directory and on HEAD with Node 24.22.1 and Chrome | Parent failed at 0px. All four titled Home feed observations on HEAD started at 44px with a 332px column, 12px gap and 44px two-line height.                                 |
| Size record             | Ran the revised `thumbnail-sizes.test.ts` with the parent's package source, then as part of the HEAD package suite                        | Only the Home feed inset failed on the parent (`undefined !== 44`). All 29 size tests passed on HEAD.                                                                        |
| Renderer regression     | Compared all 57 card records from the same Chrome repro on each revision, including empty titles and both Landscape renders around Shorts | Deep equality after changing only the four expected Home feed insets from 0 to 44 in the parent output.                                                                      |
| Related tests           | Ran Vitest against the HEAD archive with database setup disabled for the package and the site's thumbnail figures check                   | All 185 package tests across 11 files and the selected site test passed.                                                                                                     |
| Browser regression test | Ran `pnpm test:browser` in a temporary archive of HEAD with the installed dependencies and fonts                                          | Passed, including below-image titles in desktop and phone widths in light and dark modes. The walk reported six non-failing HTTP 401s in signed-out and subscription checks. |
| Repository checks       | Ran `git diff --check` for the fix and `pnpm check:private --range origin/main..HEAD`                                                     | Passed.                                                                                                                                                                      |

**Overall:** The Home feed title now starts at 44px and ends at 376px relative to the image. The same input preserved the other measured title positions, image dimensions and badges.

## Prior-review closure

One fully fixed, zero partially fixed, one deferred. Finding 1 (MEDIUM) is closed. Finding 2 (LOW), the missing test for drift between the research row and the size record, was explicitly deferred and remains outside this re-check.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: The preserved repro and the revised size test both failed on the parent and passed on HEAD for the Home feed title start.
- held: The parent-to-HEAD comparison kept Channel videos and the Shorts grid at a zero inset, both mobile overlays at 8px, and all beside and untitled cards unchanged.

## Verdict

No proven break. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW in this re-check. No merge blocker remains from review 3.
