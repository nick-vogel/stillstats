# Pre-PR review: stillstats#573 Phone video list fixes (adversarial)

**Branch:** `stillstats-573-phone-video-list-rows` vs `origin/main` (merge-base `ac90f21941049f202b7959a6f0dc64212913aea0`, Merge pull request #581 from nick-vogel/stillstats-570-phone-controls-bar)  
**Reviewed at:** HEAD `43735df6c0971a43f0e5fd90d4384c707c94363b` (stillstats#573 Fix exactOptionalPropertyTypes in phone video list notes test), clean starting state, 16 files total, +2746 / −128  
**Reviewed against:** [Pre-PR review 1](pre-pr-review-1.md), added in `eafac1ac` (stillstats#573 pre-PR review 1), and its remediation table  
**Date:** 2026-12-19  
**Reviewer:** GPT-6.3-astra (high), adversarial pass

**Delta under review:** The two matching fix subjects after review 1 agree with the closure table. They cover 6 files, +225 / −29.

- `4f4f9f84` stillstats#573 pre-PR review 1 finding 1: allow localized phone sort figures to wrap
- `2d4c5b26` stillstats#573 pre-PR review 1 finding 2: render phone list heading notes once beside Sort by

## What was verified and how

| Check                            | Method                                                                                                                                                                                                                                         | Result                                                                                                                                                                                                         |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope               | Verified origin, tracked instructions, merge-base, commit objects and both fix diffs. Built temporary copies of HEAD and used each fix parent's production files for comparison.                                                               | Stillstats checkout, clean at start.                                                                                                                                                                           |
| Preserved reproduction           | Ran `node docs/reviews/stillstats-573/repro/phone-list.ts` against the sample builds with the app fonts. Compared individual results on both parents and HEAD.                                                                                 | HEAD returned 1 solely for deferred findings 3–5. The same three probes failed on both parents.                                                                                                                |
| 1. Localized dates               | Ran the phone video step from `pnpm test:browser` with each parent's code and at HEAD. Checked text bounds and page width with the preserved probe in Brazilian Portuguese.                                                                    | Before fix 1 the page measured 358 and 388 px at 320 and 375 px. After fix 1 and at HEAD the page matched each viewport and the text ended at the row edges, 300 and 355 px.                                   |
| 2. Notes across sorts            | Compared phone and desktop controls after expanding rows under Published, Impressions and Revenue. Ran the three new component tests against the parent of fix 2 and HEAD.                                                                     | All three tests failed on missing notes before fix 2 and passed at HEAD. Both notes appeared once on all three sorts. The tests also covered history dates, CTR alone, visible sources and unreported revenue. |
| 2. Note selection                | Ran the helper test with an empty result stub in a temporary copy of the parent, which lacks the helper, then with the real helper at HEAD.                                                                                                    | The assertion failed on the stub and passed with the expected notes in column order.                                                                                                                           |
| Regression checks for both fixes | At 320 px compared every sample row's title, sort figure, metadata, expanded labels and values on both parents and HEAD for the same three sorts. Opened the revenue note and pressed Escape where the control existed before and after fix 2. | Row text matched byte for byte. The revenue explanation was unchanged and Escape restored button focus. This also worked on Revenue at HEAD.                                                                   |
| Focused suites                   | Ran Vitest with the repository configuration, database setup and cache disabled, on the three phone video suites plus phone controls, heading notes, heading hold, components, video list, app, chart toggles, numbers table and placeholder.  | 1,556 tests passed in 12 files on Node 24.24.0.                                                                                                                                                                |
| Browser coverage                 | Ran the full `pnpm test:browser` on Node 26.3.0 and repeated the phone step and preserved probe on the supported Node 24.24.0.                                                                                                                 | All 281 steps passed. Six non-failing HTTP 401 messages came from unrelated signed-out and subscription checks. The phone step passed on Node 24 and the probe output matched.                                 |

**Overall:** Both merge blockers from review 1 are closed. The re-check found no regression from either fix.

## Prior-review closure

Two fully fixed (1 and 2), zero partially fixed and three deferred unchanged (3–5). The deferred LOW findings concern the clipped sort direction, focus moving after a delayed download and taps missing the row link near its edges.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: 1. The localized date fits at both phone widths. The browser step also passed its title, link, disclosure, sorting and resize checks.
- held: 2. The notes follow the visible columns across all three sorts. Moving the controls preserved the displayed figures and revenue note interaction.

## Verdict

No proven break in the two fixes. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW in this re-check. Review 1 findings 3–5 remain follow-ups.
