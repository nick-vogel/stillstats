# Pre-PR review: stillstats#257 Summary cards as tall as their type's lines (adversarial)

**Branch:** `stillstats-257-cards-type-height` vs `origin/main` (merge-base `323f8769` Merge pull request #275 from nick-vogel/stillstats-256-summary-section-gaps)
**Reviewed at:** HEAD `28bc9563` (stillstats#257 Compare every card and the charts' top as the summary lands, not the numbers table's top), 6 files total, +526 / −64. Files: `CONTEXT.md`, `apps/site/test/screenshot/browser-walk.ts`, `apps/web/src/ChannelSummaryFigures.tsx`, `apps/web/src/app.css`, `apps/web/src/summary-grid.test.ts`, `apps/web/src/summary-grid.ts`. Commits: `f51d2096` (stillstats#257 Summary cards as tall as their type's lines, and a placeholder that matches them), `28bc9563`.
**Reviewed against:** `nick-vogel/stillstats#257` acceptance criteria, `AGENTS.md`, `.claude/rules/public-repository.md`
**Date:** 2026-12-07
**Reviewer:** Claude Sonnet 5.5 (medium), adversarial pass

## What was verified and how

| Check                                                                                                                                          | Method                                                                                                        | Result                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: suite on the branch head                                                                                                                | `pnpm exec vitest run apps/web/src/summary-grid.test.ts`                                                      | 17 passed                                                                                                                                                                              |
| Attack 1: the claimed widest figure, "$1,479.81", on a 3-column revenue card at a 40rem container, with the flag on                            | headless Chrome, the built `app.css`, `sh docs/reviews/stillstats-257/repro/long-amount-shift.sh`, case `USD` | held: landed card 119px, placeholder 119px                                                                                                                                             |
| Attack 2: a long currency amount, "UZS 62,193,167.99" (the amount `app.css` itself cites), same setup                                          | same script, case `UZS`                                                                                       | broke: landed 128.6px, placeholder 119px (finding 1)                                                                                                                                   |
| Attack 3: an 11-character figure, "123,456,789", same setup                                                                                    | same script, case `ViewsLong`                                                                                 | held: heights equal at 119px (the text is 119px wide in a 106px box, and stays inside the card's 20px padding, so it grows nothing)                                                    |
| Attack 4: a message in place of a number, "No stored history in this range" (the free channel's impressions and CTR cards), on a 3-column card | same script, case `FreeImpressions3`                                                                          | broke: landed 132.4px, placeholder 119px (finding 2)                                                                                                                                   |
| Attack 5: the same message on a 4-column card, the built-in layouts' width                                                                     | same script, case `FreeImpressions4`                                                                          | held: heights equal at 119px                                                                                                                                                           |
| Attack 6: the flag off, every layout of up to 4 cards over every card type and 5 widths, base `placementsOf` against the branch's              | `node docs/reviews/stillstats-257/repro/flag-off-placement.ts`                                                | held: same placement for all 13,179,660 layouts                                                                                                                                        |
| Attack 7: `placementsOf` is public to other callers                                                                                            | `git grep placementsOf`                                                                                       | cleared: `apps/web/src/summary-grid.ts:149` and `:161` are the only callers outside tests, both through `itemOf`                                                                       |
| Attack 8: edit mode with the flag on, where a card's `--card-rows` is 1 for a metric card                                                      | `apps/web/src/SummaryGrid.tsx:93`, `app.css`                                                                  | cleared: `SummaryGrid.tsx:93` reads only `rowRows`, and the grid's `grid-auto-rows: minmax(var(--grid-row), auto)` grows a row to its content, so a 1-row card needs no catalog height |
| Attack 9: the notes row with the flag on                                                                                                       | `apps/web/src/summary-grid.ts:123-125`                                                                        | cleared: `rhythm` passes `notesRow: !summaryRhythm`, so the grid holds no notes item and the placement rule's `notes` case is unreachable with the flag on                             |
| Attack 10: a card shared by two placements' `rows` (catalog height read by another surface)                                                    | `git grep "cardTypes\[.*\]\.rows\|\.rows"` in `apps/web/src`                                                  | cleared: `summary-grid.ts:50` is the only reader of the catalog's `rows`                                                                                                               |

**Overall:** The branch holds its promise on the sample channel and with the flag off: the placement is unchanged for every layout, and the one-line number place fits "$1,479.81" at the narrowest card. It breaks for a revenue amount that is longer than the sample's, and for a free channel's no-history message on a card resized to 3 columns, where the landed card is taller than its placeholder and the page moves when the numbers land. Both are LOW follow-ups.

## Confirmed Issues

### 1. A revenue amount longer than the sample channel's wraps, so the landed revenue card is 9.6px taller than its placeholder — LOW

- **Location:** `apps/web/src/app.css:1095-1099` (`--card-number-place: calc(1.75rem * 1.2)`), applying to `[data-card-type="revenue"]` through `:1106-1109`
- **Attribution:** introduced. At the base the number place is two lines for every card (`git show 323f8769:apps/web/src/app.css`, `--card-number-place: calc(2 * 1.125rem * 1.2)` at the `.cards, .summary-grid` rule), so the wrapped amount fit the place. `git log --oneline --reverse -S'--card-number-place: calc(1.75rem * 1.2)' 323f8769..HEAD` names `f51d2096`.
- **Real-world trigger:** a channel earning in a currency whose amounts run long, such as the "UZS 62,193,167.99" that `app.css:852` cites, with the flag on, on a revenue card 3 columns wide (its narrowest width). Capped at LOW: nothing is lost or hidden, the shift is under 10px, and it needs a currency with amounts of 12 characters or more, which the sample channel (USD) does not show. Upgrade if: a supported currency's typical monthly amount, at the card's 3-column minimum, wraps. Check: `sh docs/reviews/stillstats-257/repro/long-amount-shift.sh`, which prints the heights.
  **Evidence** — `app.css:1095-1099`:
```css
.summary-grid[data-rhythm] > * {
  --card-number-place: calc(1.75rem * 1.2);
  --card-line-place: calc(0.25rem + 0.9375rem * 1.4);
  --card-lines-place: 0px;
```
and `app.css:858-861`, where `wrappableMoneyTextOf` text may break after the currency code at the 1.125rem least size.
**Failure mode** — Revenue "UZS 62,193,167.99" on a 3-column card at a 640px container: the number box is 43.2px tall (two lines) against the one-line place of 33.6px, so the landed card is 128.6px and its placeholder 119px. Everything under the grid, the charts and the numbers table, moves 9.6px when the numbers land. The ticket says "where it cannot [keep the widest figure on one line], the two-line place stays at that width" and "a card type's height comes from its type, never its data". The branch proved the one-line place against the sample channel's widest figure only.
**Recommended fix** — the revenue card keeps the two-line number place, as the type whose amount can wrap:

```css
.summary-grid[data-rhythm] > [data-card-type="revenue"] {
  --card-number-place: calc(2 * 1.125rem * 1.2);
}
```
placed after the `:where([data-card-type="revenue"], ...)` rule at `app.css:1106-1109`.
**Remediation brief**

- **Design intent:** with the flag on, a card's height is its type's lines, fixed before the numbers land, so the placeholder holds still. A number's place is one line only where the number's size keeps its widest figure on one line at the card's narrowest width. A revenue amount is the one figure with a currency code and a break point, so its type keeps the two-line place.
- **Full surface:** `apps/web/src/app.css:1095-1099` and `:1106-1109` (the revenue rule), the comment above `:1080-1094` which claims "no figure but an amount with a currency code wraps" and sizes the place by the sample's "$1,479.81" (rewrite it to say revenue keeps the two-line place), `CONTEXT.md` **Card** entry's sentence that revenue shows "its RPM line" with views, subscribers gained, average view duration and watch hours as the short cards (revenue is not one of them already, so no change expected), `apps/web/src/summary-grid.test.ts` if it pins a revenue height (it does not: the browser walk `apps/site/test/screenshot/browser-walk.ts` measures it).
- **Must preserve:** the short cards (views, subscribers gained, average view duration, watch hours) at one line, as the ticket's "a label-and-number card is shorter than the engaged views card" walk checks; the placeholder matching the landed card on the paid sample channel (the placeholder reads the same `--card-type-place` through `.summary-grid[data-rhythm] .placeholder-card`, so it follows the revenue rule without a second edit); the flag-off place, untouched by a rule scoped to `.summary-grid[data-rhythm]`. Suite: `pnpm exec vitest run apps/web/src/summary-grid.test.ts`.
- **Do not touch:** the 11-character figure line (Reviewed and Dismissed, attack 3) and the placement rule (attack 6).
- **Proof:** `sh docs/reviews/stillstats-257/repro/long-amount-shift.sh` prints `OUT landed=128.578125 placeholder=119` for the `UZS` case now, and must print equal heights after the fix. The `USD` case must stay equal as well.

### 2. A free channel's "No stored history in this range" message on a 3-column card makes the landed card 13.4px taller than its placeholder — LOW

- **Location:** `apps/web/src/app.css:1095-1099` and `:1106-1109` (the impressions and CTR places), `apps/web/src/cards.ts:296-302` (`unheldHistoryCardsOf`)
- **Attribution:** introduced. At the base a card's place held two number lines and the details lines (185px), so the three-line message fit it; the branch removes the details lines' room for a message that replaces them.
- **Real-world trigger:** a free channel (no stored history), with the flag on, whose impressions or CTR card a creator resized to 3 columns, the card minimum. The built-in layouts use 4 columns, where the message fits in two lines (attack 5 held), so this needs a resized card. Capped at LOW for that reason. Upgrade if: a built-in layout or the default width gives the impressions or CTR card 3 columns. Check: `grep -n "impressions\|ctr" packages/api-types/src/layouts.ts`.
  **Evidence** — `cards.ts:296-302`:
```ts
export function unheldHistoryCardsOf(): Card[] {
  return [historyText.impressions, historyText.ctr].map((label) => ({
    label,
    text: historyText.noStoredHistory,
    message: true,
  }))
}
```
**Failure mode** — "No stored history in this range" at 1rem/1.5 in a 106px box wraps to three lines (72px), against a type place of 33.6px number plus the 25px "N of M days" line. Landed 132.4px, placeholder 119px. The ticket asks that "the free sample channel's impressions and CTR cards, which say no history is stored, follow the same height rule".
**Recommended fix** — impressions and CTR share the revenue rule's two-line number place:

```css
.summary-grid[data-rhythm]
  > :where([data-card-type="revenue"], [data-card-type="impressions"], [data-card-type="ctr"]) {
  --card-number-place: calc(2 * 1.125rem * 1.2);
}
```
This lowers the gap from 13.4px to 3.8px at 3 columns (128.6px place against 132.4px landed), and closes it at 4 columns and wider. It does not close a three-line message at the 3-column minimum: closing that takes a place of 72px for the message, which is a design choice for the maintainer (shorten the message, or accept the 3.8px at the minimum width).
**Remediation brief**

- **Design intent:** same as finding 1: a card type's place is fixed by its type and holds the placeholder still. The history cards are the only cards whose "number" can be a three-line sentence on a free channel.
- **Full surface:** `apps/web/src/app.css:1106-1109` (one rule serves revenue, impressions and CTR, so fix 1 and fix 2 are one edit), the comment above `:1080-1094`, `apps/web/src/history.ts:11` (the message, if the maintainer chooses to shorten it, which also touches every test that asserts its text: `git grep -n "No stored history in this range"`).
- **Must preserve:** the same as finding 1, plus the free sample channel's impressions and CTR cards drawing the message at the built-in 4-column width in one place with their placeholder (attack 5).
- **Do not touch:** the subscribers "No data" sentence (`cards.ts:208`), which is short and was not attacked past reading.
- **Proof:** `sh docs/reviews/stillstats-257/repro/long-amount-shift.sh` prints `OUT landed=132.390625 placeholder=119` for `FreeImpressions3` now. After the fix the gap must be at most 3.8px, and `FreeImpressions4` stays equal.

## Reviewed and Dismissed

- held: the claimed widest figure "$1,479.81" on a 3-column revenue card, `sh docs/reviews/stillstats-257/repro/long-amount-shift.sh`, case `USD`, 119px against 119px.
- held: an 11-character figure "123,456,789" on a 3-column card, same script, case `ViewsLong`, heights equal. The 119px text overflows the 106px content box by 13px, which stays inside the card's 20px right padding, so no height or edge changes.
- held: the free message on a 4-column card, same script, case `FreeImpressions4`, heights equal.
- held: flag-off placement, `node docs/reviews/stillstats-257/repro/flag-off-placement.ts`, same for 13,179,660 layouts.
- cleared: `placementsOf` callers, `apps/web/src/summary-grid.ts:149` and `:161`, the only two callers, both through `itemOf`, so no other surface reads the changed rule.
- cleared: edit mode with the flag on, `apps/web/src/SummaryGrid.tsx:93`, reads `rowRows` only, and `app.css` `grid-auto-rows: minmax(var(--grid-row), auto)` grows the row to its content.
- cleared: the notes row with the flag on, `apps/web/src/summary-grid.ts:123-125`, `notesRow: !summaryRhythm` removes the notes item the new `joins` branch would treat as a non-sharer.
- cleared: another reader of the catalog's `rows`, `apps/web/src/summary-grid.ts:50`, the only one in `apps/web/src`.

## Verdict

No MEDIUM or higher break. Two LOW follow-ups, both introduced by this branch and both fixed in one CSS rule: findings 1 and 2. Neither blocks the merge. The branch's flag-off layout is unchanged, and its sample-channel walk holds.
