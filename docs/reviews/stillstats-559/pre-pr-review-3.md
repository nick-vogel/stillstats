# Pre-PR review: stillstats#559 Thumbnail tile sizes (adversarial)

**Branch:** `stillstats-559-thumbnail-tile-sizes-lane` vs `origin/main` (merge-base `9df971d9`, “Merge pull request #610 from nick-vogel/stillstats-608-short-screen-sheet”)  
**Reviewed at:** HEAD `7425f9859e065a7dfed5acaa09ddda75bf316551` (stillstats#559 pre-PR review 2) + 0 files with uncommitted changes, 0 untracked files, 11 files total, +459 / −51  
**Reviewed against:** [stillstats#559](https://github.com/nick-vogel/stillstats/issues/559), including the December 17 decision to keep both tiles, the four YouTube research amendments, AGENTS.md, the repository rules and global review rules. The diff count includes two prior review records excluded from the attack.  
**Date:** 2026-12-21  
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                                        | Method                                                                                                                        | Result                                                                          |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Checkout and range                           | Verified origin, instructions, clean status, merge base and commit objects                                                    | Stillstats, no merged project branch, 9 implementation, test and research files |
| Package baseline                             | Node 24.22.1, Vitest with the 11 thumbnail package files and no database setup                                                | 185 passed                                                                      |
| Public repository                            | `pnpm check:private --range origin/main..HEAD` and inspection of the amendment data                                           | Passed                                                                          |
| Home feed title position                     | Rendered the real Rails component and package CSS in headless Chrome at 1280, measured caption against image                  | Broke, #1                                                                       |
| Repeated mode changes and title boundaries   | Rendered Landscape → Shorts → Landscape with long Latin, empty and Unicode titles together                                    | Held for the channel and Shorts geometry and return to Landscape, subject to #1 |
| Unchanged surfaces                           | Compared the seven unaffected records, both master records, badge constants and crop fractions against the merge base in Node | Held                                                                            |
| Badge states                                 | Called both placement functions with and without titles or visibility, checked rendered grid badges in Chrome                 | Held                                                                            |
| Copy and title field                         | Extracted the page’s numeric claims, checked the allowed set and counted placements in the exported records                   | Held                                                                            |
| Research drift                               | Changed only the signed-in 1280 Home feed gap in an isolated copy and reran the package suite                                 | Broke, #2                                                                       |
| Missing and stale records                    | Ran HEAD tests with the merge-base size table in a temporary folder                                                           | Held, 11 failures including a named assertion for the unlisted 214px tile       |
| Concurrent writes and interrupted operations | Traced the table through the renderer, checked the HTML, research and comment-only changes                                    | Cleared                                                                         |

**Overall:** The Home feed preview leaves the space for the avatar on the wrong side of the title. The package tests catch the old tile set but stay green when a measurement changes independently. Fix the title placement before merge.

## Confirmed Issues

### 1. The Home feed title starts 44px too far left — MEDIUM

- **Location:** `packages/thumbnail-preview/src/thumbnail-sizes.ts:382-391` and `packages/thumbnail-preview/src/rails.tsx:109-126`
- **Attribution:** Pre-existing, exposed. `git show 9df971d9:packages/thumbnail-preview/src/rails.tsx` lines 111–114 already applied a left offset only to overlays. The base size table at line 368 only had the 347px proxy. `git log --oneline --reverse -S'tile(376,' 9df971d9..HEAD -- packages` identifies `56de2abe` (“stillstats#559 Draw the home feed at 376 x 211 and the Shorts tab at 208 x 311”) as the first real Home feed card using that layout.
- **Real-world trigger:** Load any thumbnail in Landscape and enter a title. The Home feed preview misrepresents the title’s alignment with the art. The width and wrapping remain correct.

**Evidence** — `docs/research/youtube-title-typography.md:131-143` places the 332px column 44px inside the 376px image. The older limits at lines 239–240 discuss omitted chrome. Issue #559 explicitly specifies the title start, and reserving the space requires no avatar.

```tsx
const overlay =
  spec.placement === 'overlay'
    ? { bottom: `${spec.gapPx}px`, left: `${spec.insetLeftPx ?? 0}px` }
    : null
```

**Failure mode** — Chrome measured a 332px caption starting at 0 and ending at 332 relative to the image. It should span 44 through 376. All four titled Home feed observations across the two Landscape renders showed the same result. The 12px gap and 44px two-line height held.

**Recommended fix** — Extend the existing optional `insetLeftPx` to below-image titles and set it to 44 only on the Home feed record. Apply it as a left margin on the caption for below placement only. Keep the overlay positioning branch intact. Test the relative left edges with real browser rectangles.

**Remediation brief**

- **Design intent:** The title’s width determines the cut point. Its origin determines how the text lines up with the cover. The Home feed reserves space on the left, the Shorts menu on the right and the channel grid on neither side.
- **Full surface:** Update the field contract at `packages/thumbnail-preview/src/thumbnail-sizes.ts:114-115` and the record at lines 382–391. Apply the offset in `packages/thumbnail-preview/src/rails.tsx:109-126`, the only caption renderer, called at line 269. Extend the titled check at `apps/site/test/screenshot/browser-walk.ts:2187-2195` to compare Home feed and channel title positions. The data assertions at `packages/thumbnail-preview/test/thumbnail-sizes.test.ts:258-278` can check the source field alongside the other measurements.
- **Must preserve:** Keep the 332px width, 12px vertical gap, two-line clamp, unchanged image and duration badge. Keep the no-title branch, beside layout and both mobile overlay offsets. Omitted insets must leave the normal origin intact. The package size and badge suites cover the records and offsets. Chrome must catch a lost or overridden margin.
- **Do not touch:** The shared flex alignment at `packages/thumbnail-preview/src/styles.css:540-546`, avatar rendering, crop calculations and ratio-based heights. See the mode-change and unchanged-surface checks below.
- **Proof:** `node docs/reviews/stillstats-559/repro/geometry.mjs` from the repo root with installed workspace dependencies and Chrome (or set `CHROME_PATH`). It fails with `0 !== 44` and must pass after remediation.

### 2. The package tests miss a change to the measured Home feed row — LOW

- **Location:** `packages/thumbnail-preview/test/thumbnail-sizes.test.ts:258-278`
- **Attribution:** Pre-existing, exposed. `git show 9df971d9:packages/thumbnail-preview/test/thumbnail-sizes.test.ts` lines 176–184 already use a handwritten Shorts table. `git log --oneline --reverse -S'Home feed, signed in @1280' 9df971d9..HEAD -- docs/research` identifies `56de2abe` (subject above) as the addition of the row. The new grid tests repeat its values in a second table. The tracing suite mentioned in the port’s comments belongs to the source repository.
- **Real-world trigger:** A maintainer records a new measurement without updating the size record. The ticket requires the tracing tests to read the new rows. The mismatch here was injected only into a scratch copy, so this is a LOW test gap. No drift in the checked-in gap was observed.

**Evidence** — The expected values are independent literals.

```ts
const SPEC = {
  376: { height: 211, context: 'Home feed', gapPx: 12, columnPx: 332 },
  347: { height: 195, context: 'Channel videos', gapPx: 12, columnPx: 347 },
} as const
```

**Failure mode** — All 185 tests passed before and after changing the new Home feed row’s gap from 12px to 13px while leaving the module at 12px. The package suite never consulted that row.

**Recommended fix** — Have the package tests read the numeric table cells for the three updated surfaces once per file. Select the 1280 rows in the dated amendments, require one match per surface and compare their measurements to the exported tiles. Replace duplicate measurement literals where the row supplies the same expectation. Keep the separate assertions about which surfaces ship.

**Remediation brief**

- **Design intent:** Test structured measurements independently of the production records. Ignore narrative text and formatting. Apply the documented rounding to column widths and keep the 1440 variant distinct.
- **Full surface:** `packages/thumbnail-preview/test/thumbnail-sizes.test.ts:175-187,224-245,258-278`, reading `docs/research/youtube-title-typography.md:129-144` and `docs/research/youtube-measured-sizes.md:28-34`. The corresponding records are at `packages/thumbnail-preview/src/thumbnail-sizes.ts:382-410,506-516`.
- **Must preserve:** Keep the explicit failure for an unknown Shorts width, the extrapolated and phone cases, ratio tolerance, tile order and independent badge arithmetic in `packages/thumbnail-preview/test/badge-placement.test.ts:17-43`. Missing, duplicate or malformed measurement rows must fail with the surface named. Never substitute the actual tile value if parsing fails.
- **Do not touch:** Production data loading, copy, or the measured values. See the copy and stale-record checks below.
- **Proof:** `sh docs/reviews/stillstats-559/repro/trace.sh` from the repo root. It currently exits 1 after two green runs. After remediation verify that the first suite passes and the second fails specifically at the 12px versus 13px gap comparison.

## Reviewed and Dismissed

- held: The three-slot Chrome run gave Channel videos a 347px column at zero indent and a 12px gap. Shorts drew at 208 × 312 with an 8px gap and 172px column. The 311px label differs by the 1px allowed by `packages/thumbnail-preview/src/thumbnail-sizes.ts:127-132` and the browser walk at `apps/site/test/screenshot/browser-walk.ts:1703-1714`. The December amendment explicitly rounds 171.59 to 172. Switching back restored both landscape grids.
- held: Node deep equality against the base passed for the other seven tiles, both masters, crop fractions and both badge constants.
- held: Duration offsets stayed fixed with and without a title on both grids. Chrome measured 8px at right and bottom. Only the 220px tile returned a New badge when shown, and none did when hidden.
- held: All 16 numeric occurrences extracted from the page’s marked copy were allowed. The set dropped 214 and 321. Five of eight measured records use beside or overlay placement, matching the changed title-field comment.
- held: Substituting the base size table made the changed tests fail on both landscape records, the badge table and the unknown Shorts record without stopping collection.
- cleared: `packages/thumbnail-preview/src/rails.tsx:354-373` maps static records synchronously. The edited table, static copy, research rows, test fixtures and `packages/thumbnail-preview/src/title-fields.tsx:55-56` comment introduce no shared writer, request or retry path.

## Verdict

0 CRITICAL, 0 HIGH, 1 MEDIUM, 1 LOW. Finding 1 blocks merge. Finding 2 is a follow-up.

## Remediation — 2026-12-21

Scope: finding 1 only, per the fix brief. Finding 2 (LOW) is deferred.

| Finding    | Commit                                                                                               | Proof                                                                                                                                                                                                                                                                                                                         | Comments added                                                                                                                                 | Verify verdict                                                                                                                                                                                                                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM) | `35071dac` stillstats#559 pre-PR review 3 finding 1: Start the Home feed title 44px inside the image | red→green: `node docs/reviews/stillstats-559/repro/geometry.mjs` (red `0 !== 44`); `pnpm vitest run packages/thumbnail-preview/test/thumbnail-sizes.test.ts` (red `undefined !== 44`); `pnpm test:browser` with the renderer reverted (red "title starts 0px from its image's left edge, not 44px") and with the fix (passed) | 0 new; 5 gate lines, all edits that keep existing comments true (the `insetLeftPx` field contract, the walk header and the #797 state comment) | proved by execution: MEDIUM, red before and green after in the real runners, with `pnpm typecheck`, `pnpm lint`, `pnpm test` (7908 passed, 1 expected fail), `pnpm test:tooling` and `pnpm test:browser` passing. The repro also measured the unaffected Channel videos and Shorts grid titles at a 0px start |
| 2 (LOW)    | — deferred                                                                                           | —                                                                                                                                                                                                                                                                                                                             | —                                                                                                                                              | below MEDIUM, out of this pass                                                                                                                                                                                                                                                                                |

### Known regressions, deferred

None.

### Rework briefs

None. No rework pass was needed.

## Approach decisions

- Title origin on below-image surfaces: the existing optional `TitleSpec.insetLeftPx` covers overlay and below placements. The caption renderer applies it as `marginLeft` for `below` and as `left` for `overlay`, and `beside` ignores it. An absent value means a zero origin. Mirrors the overlay inset already in `packages/thumbnail-preview/src/rails.tsx` and the mobile overlay records. The browser walk reads the expected start from the size table, and the package test pins the measured value written out from the research amendment.
