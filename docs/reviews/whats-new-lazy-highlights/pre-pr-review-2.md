# Pre-PR review: whats-new-lazy-highlights Load highlights with What's new (adversarial)

**Branch:** `whats-new-lazy-highlights` vs `origin/main` (merge-base `938139bb`, "Merge pull request #562 from nick-vogel/stillstats-559-thumbnail-tile-sizes")
**Reviewed at:** HEAD `3e8437e7` (whats-new-lazy-highlights pre-PR review 1) + 0 files with uncommitted changes, 11 files total, +207 / −79
**Reviewed against:** `docs/reviews/whats-new-lazy-highlights/brief.md` for PR #613 (no issue), `AGENTS.md`, the repository and global review rules
**Date:** 2026-12-21
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                              | Method                                                                                                                                                                                                                                          | Result                                                                                                                                                                                     |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Checkout and scope                 | Verified the Stillstats remote, instructions, merge base, commit objects, diff and starting status.                                                                                                                                             | Clean. Eight web files, root Vitest configuration, brief and one review record.                                                                                                            |
| Callers and declarations           | Searched tracked sources for both virtual IDs, the plugin, both helpers and the initial script reader. Ran `pnpm --filter @creator-analytics/web typecheck` with Node 24.22.1.                                                                  | Passed. App imports the summary and lazy WhatsNew alone imports the list. Vite and Vitest use the same plugin. The declaration and comment edits introduce no runtime paths or UI strings. |
| Test setup                         | Ran `pnpm exec vitest run --no-cache apps/web/test/web.test.ts apps/web/test/initial-javascript.test.ts apps/web/src/whats-new.test.ts` and selected the #577 and #580 groups of `app.test.ts` with a temporary config omitting database setup. | 55 and 27 passed on Node 24.22.1. An earlier run without database setup for web.test.ts lacked worker URLs in three tests. All three passed with the repository setup.                     |
| 1. Initial dependency graph        | Built released content with production Vite, a dummy OpenPanel URL and no GlitchTip DSN. Followed static imports from scripts and module preloads, checked module IDs and located every description.                                            | Held. Six initial scripts totaled 739,035 bytes. All 16 descriptions appeared only in the dynamically imported WhatsNew chunk. The summary was in the entry.                               |
| 2. Release growth                  | Added a temporary 2026.12.21 note listing two samples with 300 and 180 characters of body text. Repeated the graph and size checks.                                                                                                             | Held. All 18 descriptions stayed lazy. The six initial scripts still totaled 739,035 bytes, 8,502 below the 747,537-byte budget.                                                           |
| 3. Regression sensitivity          | Ran the branch's initial JavaScript test in a temporary copy with the five web production files from the merge base, then on HEAD.                                                                                                              | Held. The assertion at line 85 identified all 16 descriptions on the base. All nine tests passed on HEAD.                                                                                  |
| 4. Same-day ordering and payload   | Compared the fixture's later unhighlighted note and temporary .2 and .10 releases with multiple names, Unicode, bold markup and an optional screen.                                                                                             | Held. The summary contained only release and day. The list kept name order within the newest release, HTML, release paths and optional screens.                                            |
| 5. Empty and unpublished data      | Loaded both modules with empty folders, then with unlisted highlights and a note listing none.                                                                                                                                                  | Held. Both cases exported null and an empty list.                                                                                                                                          |
| 6. Independent plugin instances    | Interleaved repeated loads from three content roots and tried unrelated, suffixed and already resolved identifiers.                                                                                                                             | Held. Each summary matched its own list. Unrelated IDs fell through.                                                                                                                       |
| 7. Invalid notes and retry         | Requested each module with a missing highlight and a duplicate listing, corrected the temporary note and repeated both loads.                                                                                                                   | Held. Both modules rejected both errors and recovered on the corrected input.                                                                                                              |
| 8. UTC and marker boundaries       | Ran the helper suite for absent, equal, older and newer markers, same-day releases and account creation across midnight.                                                                                                                        | Held. Only eligible accounts saw a banner and markers only advanced.                                                                                                                       |
| 9. Behavioral parity               | Compared actual base and HEAD helpers in temporary Vitest tests across nine summary states, nine marker states and five UTC dates.                                                                                                              | Held. All 81 marker and 405 banner comparisons matched.                                                                                                                                    |
| 10. Preference timing and failures | Ran app cases holding a preference read, failing saves after open and close, revisiting the list and opening directly.                                                                                                                          | Held. No premature banner or repeated save on failure. Failed dismissal restored the banner.                                                                                               |
| 11. Screen and navigation          | Ran app cases for the sidebar, compact menu, banner, links, content order, query preservation and event counts.                                                                                                                                 | Held. Both fixture highlights rendered with their expected links and HTML. Navigation and tracking passed.                                                                                 |
| 12. Empty screen integration       | Rendered a temporary copy of App with the real plugin reading only unlisted highlights. Opened What's new from the sidebar as an older account.                                                                                                 | Held. The screen showed its empty message with no items, no banner and no preference write.                                                                                                |

**Overall:** The released build and the sample build both fit the unchanged budget. The new test caught the original eager import. The UI checks exercised React in happy-dom and do not measure browser layout. The build checks used fixed content per build and the budget test's environment.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: The production chunk graph kept the full list out of the entry, shared chunk and other initial scripts.
- held: Two additional sample highlights did not increase initial JavaScript in the measured build.
- held: The new test failed on the original behavior and passed after the split.
- held: Same-day release ordering, skipped notes and full display fields survived the split.
- held: Empty and unpublished content produced the expected pair of exports.
- held: Interleaved plugin instances kept their own content and ignored unrelated IDs.
- held: Both loaders surfaced malformed release references and recovered after correction.
- held: UTC boundaries and marker ordering passed the helper suite.
- held: The base and HEAD returned identical results throughout the comparison matrix.
- held: Delayed preference reads and rejected writes preserved banner and save behavior.
- held: Navigation, highlight rendering and tracking passed the app cases.
- held: An older account could open the empty screen without a marker write.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings. No merge blocker or follow-up from this pass.
