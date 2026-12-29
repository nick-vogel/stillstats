# Pre-PR review: stillstats#634 Average viewed on the channel summary (adversarial)

**Branch:** `stillstats-634-average-viewed-card` vs `origin/main` (merge-base `b7ad6f66bdd9ce60660e854bda7995ddd1ff95e2`, “Merge pull request #639 from nick-vogel/stillstats-633-average-viewed-flag”)  
**Reviewed at:** HEAD `2f0afa11553a8d81a0a1e134a7b1765b8e8171c9` (stillstats#634 pre-PR review 2: write its empty findings as the gate reads them) + 0 tracked changes and 2 pre-existing untracked repro files. The branch diff covers 34 files, +1,511 / −108. The 32 source and test files account for +1,254 / −108. Two review records excluded from the attack.  
**Reviewed against:** stillstats#634, the card and common requirements of stillstats#632, the phone order in stillstats#571, AGENTS.md, repository and global review rules  
**Date:** 2026-12-21  
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                             | Method                                                                                                                                                                                             | Result                                                                                                                                                      |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout                          | Matched origin and AGENTS.md to Stillstats. Checked merge base, commit objects, log, diff, status and callers.                                                                                     | Only the existing repro/layout.config.mts and repro/reset.mjs were untracked at the start.                                                                  |
| Suite setup                       | Node 24.16.0, `pnpm exec vitest run --no-cache apps/api/src/{preferences,channel-summary}.test.ts apps/web/src/{app,card-change,channel-summary}.test.ts apps/web/test/initial-javascript.test.ts` | 1,370 passed across six files including the production build budget test. Happy DOM logged disabled iframe loads.                                           |
| A. Flag transition                | Opened Settings, changed the server flag in each direction, reset, removed Views and saved.                                                                                                        | Broke, finding 1.                                                                                                                                           |
| B. Point differences              | Passed equal decimal rises, a fall and a smaller change through the summary view with comparison on.                                                                                               | Broke, finding 2.                                                                                                                                           |
| C. Range figure                   | Passed percent values below and on rounding boundaries and above 100 through the summary view.                                                                                                     | Broke, finding 3.                                                                                                                                           |
| D. Write failure                  | Held and failed Done, then saved the named layout, with different hidden widths and positions in the current and named copies.                                                                     | Held. Failure notice, retry and both distinct copies checked in App.                                                                                        |
| E. Late read                      | Held the initial preferences response with Revenue only, reset with the flag on, then released that stale response.                                                                                | Held. App and fake server kept Everything including the card.                                                                                               |
| F. Cold and cached summaries      | Ran the API suite with Postgres, fake Google, old keys for all four reads, missing days, formats, query counts and earlier-range refusals.                                                         | Held. Current, earlier and daily values survived. No live Google request made.                                                                              |
| G. Gateway boundaries             | Called all four read definitions with reversed day order, reordered headers, decimal string and numeric values, empty tables and rejected calls across all four formats.                           | Held. Sixteen distinct keys, correct filters, ordered days, zero totals or empty series, and rejections propagated.                                         |
| H. Layout round trip              | Exercised 165 combinations of 0–32 cards and five hidden-card patterns including duplicates, then removed and reversed visible cards. Checked invalid widths and both valid limits.                | Held. All unchanged layouts round-tripped, edits preserved hidden cards and visible order, and validation accepted 3 and 12.                                |
| I. Old answer                     | Added Average viewed to Revenue only in an editor with an answer lacking the field and finished editing. Also ran the Everything compatibility case.                                               | Held for the specified display contract. Other cards rendered and no figure was fabricated.                                                                 |
| J. Stable flags and other screens | Exercised both flag states through API reset and PUT, App menus, built-in and saved layouts, keyboard edits, opposing duration and percentage memberships, and unavailable or zero comparisons.    | Held. The video list and detail still follow duration. Retention still displays its own figure independently.                                               |
| K. Phone controls                 | Rendered App at 375×812 with both the card and phone controls enabled and chartable days. Compared the actual controls on Views and Average viewed.                                                | Held. Only Views offered a button of the two.                                                                                                               |
| L. Landing                        | Ran the four new steps of the browser walk in isolation in a temporary copy, including its web and site builds, stub API and held summary request.                                                 | Held in Chrome at 1280 and 375, light and dark, both phone flags on. The walk compares card geometry and the charts' top, excluding numbers table geometry. |

**Overall:** A reset can disagree with the server across a flag change. The new card also loses one tenth at some decimal boundaries in both its comparison and its main figure. The failures below use sample inputs, with no estimate of their frequency on real channels.

## Confirmed Issues

### 1. An open tab overwrites the server's reset after a flag change — MEDIUM

- **Location:** `apps/web/src/App.tsx:406–408,1064–1079`
- **Attribution:** Introduced. At the merge base, `git show` puts the same unconditional Everything in the client at App.tsx:1054 and server at apps/api/src/preferences.ts:150. Both already ignored any variation in flags. The two searches with `git log -S` for `appliedCopyOf('everything', hiddenCards)` and `appliedCopyOf('everything', hidden)` first find `b28745da` (stillstats#634 Add the Average viewed card to the channel summary, behind release_average_viewed). The copies now depend on flags sampled at different times.
- **Real-world trigger:** A creator keeps Settings open across a rollout or rollback, resets preferences, then removes Views. The extra change affects the new default card and is reversible.

**Evidence**

```ts
assertAnswered(await fetch('/api/me/preferences', { method: 'DELETE' }))
await writePreferences(clearPreferences)
const afterReset = preferencesAnswerOf({ layout: appliedCopyOf('everything', hiddenCards) })
confirmed.current = afterReset
```

**Failure mode**: With the tab off and server on, DELETE saved the card. Removing Views wrote 11 cards instead of the expected 12, dropping Average viewed too. With the tab on and server off, the card appeared immediately after reset and the edit wrote it back, leaving 12 cards instead of 11.

**Recommended fix**: Return the validated DELETE response body as `PreferencesAnswer` from the web client's `clearPreferences`. Take `afterReset` from the existing queued call, remove the local reconstruction and its unused import, and keep the unfiltered answer in both confirmed and saved state. Apply the tab's visibility filter only when drawing and editing.

**Remediation brief**

- **Design intent:** Settings are read once per page at `apps/web/src/client-settings.ts:9–29`. The server chooses the layout at reset time. Its response is the baseline for later edits, including cards hidden on this page.
- **Full surface:** Change `apps/web/src/App.tsx:39,406–408,1064–1079` and add both transition cases beside `apps/web/src/app.test.ts:15039`. The only caller uses the generic queue at `apps/web/src/preferences.ts:469–476`. The real route at `apps/api/src/routes/preferences.ts:38,49–52`, transaction at `apps/api/src/preferences.ts:150–155`, fake at `apps/web/src/fake-api.ts:1030–1034` and walk stub at `apps/site/test/screenshot/stub-api.ts:1336–1344` already return the saved preferences.
- **Must preserve:** Confirmation, status checking, serialized writes, the pre-reset save count, reset marker, late-read suppression, subsequent queued changes and their rollback baseline, support refresh, URL cleanup, toast and event. See `app.test.ts:1918–2030,3058` and `apps/api/src/preferences.test.ts:164–212`. A rejected DELETE must still surface. If a successful response cannot be decoded, reconcile from GET before claiming a confirmed layout. If that read also fails, surface the uncertainty and keep the layout unknown until refreshed. Do not retry a destructive reset or claim it never committed.
- **Do not touch:** Built-in apply, hidden-card reinsertion and named-copy semantics, which held in D and H.
- **Proof:** `pnpm exec vitest run --no-cache --config docs/reviews/stillstats-634/repro/flag-reset.config.mts --root .` runs `repro/flag-reset.test.ts`. Both directions fail on HEAD and must pass.

### 2. Equal 0.05-point changes can announce opposite conclusions — MEDIUM

- **Location:** `apps/web/src/card-change.ts:423–436,462–466`
- **Attribution:** Introduced. The base's `card-change.ts:424–445` subtracts two shares for CTR only. Its `channel-summary.ts:307–310` goes straight from duration to history. `git log -S'function averageViewedChangeOf'` first finds `b28745da` (stillstats#634 Add the Average viewed card to the channel summary, behind release_average_viewed).
- **Real-world trigger:** A creator compares two ranges with hundredth-precision percentage values half a tenth apart. The effect is one display increment and a false spoken statement of no change. The gateway accepted decimal inputs in G. The live frequency of exact ties was not measured.

**Evidence**

```ts
lineOf: (current, before, previous, locale) => pointsLineOf(current - before, previous, locale),
const size = points.format(Math.abs(difference))
if (size === points.format(0)) {
  return { text: `${size} pt`, spoken: `No change from ${previous}` }
}
```

**Failure mode**: 41.30 to 41.35 displayed +0.1 pt. The same decimal step from 41.20 to 41.25 yielded 0.04999999999999716 before formatting and displayed 0.0 pt. Reversing the latter also announced no change. The existing one-decimal formatter rounds a magnitude of exactly 0.05 to 0.1.

**Recommended fix**: For Average viewed, subtract the two decimal values at a common scale before rounding the absolute difference to tenths, then restore direction. Use the values' decimal representations to preserve ties and smaller differences. Keep the existing localized points and speech formatter. Rounding the two endpoints separately would turn some sub-threshold changes into rises.

**Remediation brief**

- **Design intent:** Each range already gives a percent. Compare in points, using the full inputs and one final rounding. The rounded magnitude drives zero, direction, singular and plural speech.
- **Full surface:** Adjust the percentage comparison at `apps/web/src/card-change.ts:462–466`. The sole summary caller is `apps/web/src/channel-summary.ts:315–322`. `apps/web/src/Cards.tsx:90–94` renders both outputs. Add tie, reverse and below-tie cases at `apps/web/src/card-change.test.ts:709–770`.
- **Must preserve:** The current and earlier zero-view cases, missing totals, earlier refusal, ordinary rises and falls, and localized signs and speech in `card-change.test.ts` and `channel-summary.test.ts`. Keep the 0.0499 control at zero. Calendar naming comes from the existing formatter.
- **Do not touch:** CTR's share scaling at `card-change.ts:444–450`, the API values or daily series, covered by F, G and J.
- **Proof:** `node --test --test-name-pattern=change docs/reviews/stillstats-634/repro/rounding.mjs` fails on the visible and spoken outputs of the real summary view.

### 3. The main percentage can round one tenth too low — MEDIUM

- **Location:** `apps/web/src/cards.ts:178–179`, `apps/web/src/video-list.ts:480–483`
- **Attribution:** Pre-existing, exposed. `git show` at the base shows the same division at `video-list.ts:476–480`, confined to the video formatter. `git log -S'function averageViewedCardOf'` first finds `b28745da` (stillstats#634 Add the Average viewed card to the channel summary, behind release_average_viewed), extending it to the channel figure.
- **Real-world trigger:** A range or format returns a percentage ending at a decimal halfway point such as 40.05. The error affects the last displayed digit. The existing video test at `video-list.test.ts:291–303` expects 41.25 to round up to 41.3%. No live report was used.

**Evidence**

```ts
return { label: cardLabels.averageViewPercentage, text: percentOf(percent, locale) }
: (value / 100).toLocaleString(locale, { style: 'percent', maximumFractionDigits: 1 })
```

**Failure mode**: The numeric division by 100 moves some values just below the decimal midpoint before the formatter scales them back. The card showed 40% for 40.05 and 40.1% for 40.15. It correctly showed 41.3% for 41.25 and 134.2% for 134.2.

**Recommended fix**: Round the channel figure in its original percent units to at most one decimal before converting that rounded result for localized percent display. A decimal formatter with grouping off and Latin digits in a fixed locale can supply the rounded number. Keep the final reader-locale percent formatting. Scope this change to the card to honor #634's unchanged video surfaces.

**Remediation brief**

- **Design intent:** The channel figure is the provider's own percent. Only its final display is rounded. It can exceed 100 and should have no forced trailing zero.
- **Full surface:** Change `apps/web/src/cards.ts:178–179`, called at `apps/web/src/channel-summary.ts:318`. Add boundary cases to `apps/web/src/channel-summary.test.ts` beside the no-views test. The existing formatter at `apps/web/src/video-list.ts:480–483,505–509,668` also feeds `apps/web/src/video-detail.ts:128` and `apps/web/src/RetentionComparison.tsx:475`.
- **Must preserve:** Locale-specific digits, decimal and percent placement, values above 100, zero, absence of a toggle or grade, and unrounded inputs for comparison. Keep `app.test.ts:14891–14933,15067–15092` and `video-list.test.ts:291–306` green.
- **Do not touch:** Existing video column visibility, detail or Retention behavior from J. Do not pass the rounded display value to finding 2's calculation.
- **Proof:** `node --test --test-name-pattern=figure docs/reviews/stillstats-634/repro/rounding.mjs` fails on the two main values. The control below halfway must stay at 40%.

## Reviewed and Dismissed

- held: D. A rejected Done followed by Save layout preserved the distinct hidden cards in the current and named copies.
- held: E. A pre-reset preferences read landing late did not displace Everything when the flag stayed on.
- held: F. The API suite exercised old cache entries, cold query counts, missing days, formats and earlier failures through the database harness.
- held: G. All four read definitions kept separate keys and parsed reordered reports, missing rows and read failures correctly.
- held: H. Duplicate hidden cards survived all 165 layout round trips and visible edits. Invalid widths were refused.
- held: I. An answer missing the field left the other cards visible, including after an edit.
- held: J. Stable flag states passed reset, validation, menu, layout, comparison and independent video-surface cases.
- held: K. The phone card offered no toggle while the neighboring Views card did.
- held: L. All four targeted Chrome landing steps passed at the requested sizes and color schemes.

## Verdict

Three MEDIUM merge blockers, zero CRITICAL, zero HIGH and zero LOW. Resolve findings 1–3 and rerun the preserved proofs before merge.

## Remediation, 2026-12-22

| Finding     | Commit                                                                                | Proof                                                                                                                                                                                                                              | Comments added                                        | Verify verdict                                                               |
| ----------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1 (MEDIUM)  | `34b56377` a reset in a tab open across a flag change wrote the wrong Everything back | red to green: `pnpm exec vitest run apps/web/src/app.test.ts -t "then an edit saves the server"` (both directions), and `apps/web/src/preferences.test.ts -t "release flag hides"` for the reinsertion rule the first case exposed | 1 (the reset's note, rewritten), helper doc rewritten | fixed (reset); reinsertion: introduced LOW, reworked                         |
| 1 rework    | `ee37e222` a hidden card followed the first of two cards of a type                    | red to green: the duplicate round-trip unit case; 20,000 random unchanged edits round-trip                                                                                                                                         | doc rewritten                                         | half-fixed: a hidden type held twice followed the wrong copy after a reorder |
| 1 follow-up | `c8c9e1e2` a hidden type held twice followed the wrong copy after a reorder           | red to green: the reorder unit case                                                                                                                                                                                                | doc rewritten                                         | the re-verify's own one-expression fix, run by it on 20,000 random edits     |
| 2 (MEDIUM)  | `9deead34` a change of half a tenth of a point could read as no change                | red to green: `pnpm exec vitest run apps/web/src/card-change.test.ts -t "rounds the difference once"`                                                                                                                              | 2 lines of doc                                        | proved by execution                                                          |
| 3 (MEDIUM)  | `71cbbf46` the card showed 40.05% as 40%                                              | red to green: `pnpm exec vitest run apps/web/src/channel-summary.test.ts -t "shows as"`; every hundredth from 0 to 200 gives the half-up tenth                                                                                     | doc rewritten                                         | proved by execution                                                          |

### Known regressions, deferred

None.

### Rework briefs

- Finding 1 rework: an unchanged edit of a stored layout holding a shown type twice before a hidden card must save the stored cards exactly. Preserve the anchor rule of `34b56377` and the reset fix. Proof: the duplicate round-trip unit case in `apps/web/src/preferences.test.ts`.
