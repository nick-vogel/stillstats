# Pre-PR review: stillstats#277 the change line holds its place and never wraps (adversarial)

**Branch:** `stillstats-277-change-line-place` vs `origin/main` (merge-base `9ee5e242`, "Merge pull request #302 from nick-vogel/stillstats-249-chart-grouping")
**Reviewed at:** HEAD `b5640d4a` (stillstats#277 code review 3: the card place comment names the ratio rule as it now reads), no uncommitted changes, 11 files, +508 / −68
**Reviewed against:** stillstats#277 (title, "What to build" and acceptance criteria), `AGENTS.md`, `.claude/rules/public-repository.md`. No prior review docs read, by design.
**Date:** 2026-12-07
**Reviewer:** Claude Fable 5.2 (high), adversarial pass

## What was verified and how

Every Chrome run used `docs/reviews/stillstats-277/repro/harness.ts`: headless Chrome on the walk's stub API with `release_summary_rhythm` and `release_card_comparison` on, the built web app of HEAD, and the summary's answer changed on its way to the page where a row says so.

| Check                                                                                                         | Method                                                                                                                                                            | Result                |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Setup: the branch's change suite                                                                              | `pnpm exec vitest run apps/web/src/card-change.test.ts`                                                                                                           | 20 of 20 pass         |
| Setup: the build the Chrome runs read                                                                         | `RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures" pnpm --filter @creator-analytics/web build` at HEAD                                                           | builds                |
| 1. A sentence in the change's place, in Everything                                                            | Chrome, 1440px, 1280px, 696px, 375px; the stub's own `too_new` answer on a custom range at the channel's start, and Last 28 days with the earlier totals removed  | **Broke** (finding 1) |
| 2. A percent too long for a 3-column card                                                                     | Chrome, 3 columns at 696px, 704px, 1440px; 1 view earlier, 125 now                                                                                                | **Broke** (finding 2) |
| 3. A change exactly as long as the card's room, and one character past it                                     | Chrome, 3, 4, 5 and 6 columns on a 640px grid, 6 and 12 columns at 320px                                                                                          | Held                  |
| 4. The placeholder against the landed cards with a too-new, an empty, an all-zero and a missing earlier range | Chrome, summary read held, 1440px, 1000px, 696px, 375px on Last 28 days                                                                                           | Held                  |
| 5. The free tier's placeholder against its landed cards                                                       | Chrome, summary read held, 1440px and 375px, Last 28 days and Lifetime                                                                                            | Held                  |
| 6. Locales that write other digits or separators                                                              | Chrome with the locale set to ar-EG, fa-IR, bn-BD, mr-IN, de-DE, fr-FR, hi-IN; 4 columns on a 640px grid, Last 28 and Last 365 days, and a held landing at 1440px | Held                  |
| 7. A fullwidth yen sign in the change                                                                         | Chrome, ja-JP with revenue in JPY, changes of 11, 17 and 21 characters at 3, 4 and 5 columns on a 640px grid                                                      | Held                  |
| 8. A view count of 125,000,000 against 1                                                                      | Chrome, held landing at 696px, with the comparison preference on and off                                                                                          | Held                  |
| 9. Column counts no layout holds                                                                              | Plain script on `changeTextAt` with 0, 1, 2, 13, 99, NaN and −1 columns                                                                                           | Held                  |
| 10. The windows and preference values that hold the place                                                     | Plain script on `changeShownOf` with Last 28 days, Lifetime, a custom range with the preference off, and a window after publish                                   | Held                  |
| 11 to 22. Attacks the code rules out                                                                          | Reading, one line each under Reviewed and Dismissed                                                                                                               | Cleared               |

**Overall:** I ran 10 attacks and 2 broke. The place itself holds: with every earlier range I could give it, the placeholder and the landed cards agree, and a number with its percent is never cut at the widths the fit rule names. What does not hold is the text in that place. A sentence in the change's place is cut short on every card of the default layout, at every width, and a percent of 10,000% or more is cut on the narrowest 3-column card. Both need a text decision from Nick, since `apps/web/src/card-change.ts:15` reserves every text there for his approval.

## Confirmed Issues

### 1. A sentence in the change's place is cut short with an ellipsis on every default card, at every width — MEDIUM

- **Location:** `apps/web/src/app.css:881` (the cut), `apps/web/src/card-change.ts:100` (`changeTextAt` gives a sentence no shorter form), `apps/web/src/card-change.ts:140` and `:145` (the two sentences)
- **Attribution:** introduced. The base has no rule for `.card-change` (`git show "9ee5e242:apps/web/src/app.css" | grep -n card-change` finds nothing), so the sentence wrapped and showed whole. `git log --oneline --reverse -S'.card .card-change {' 9ee5e242..HEAD` names `61ae3b78` (stillstats#277 The change line holds its place, and never wraps).
- **Real-world trigger:** a creator whose channel is younger than twice the window opens the summary with the comparison on: under 56 days old on Last 28 days, under 2 years old on Last 365 days. All five comparing cards show the too-new sentence, cut. The "unavailable" sentence shows when the earlier read is refused, or on the revenue card alone when the earlier revenue is refused. The flag is off in `apps/api/flags/production.json` and `staging.json`, so no creator sees it today.

**Evidence** — `apps/web/src/app.css:876` to `:885`:

```css
/* The change line (stillstats issue 248) never wraps (stillstats issue 277): at a card's width
   where its number and percent do not both fit, it shows the percent alone (changeTextAt), and a
   sentence in its place longer than the card is cut short on its one line, the whole of it read to
   a screen reader. ... */
.card .card-change {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
```

**Failure mode** — "Channel is newer than the previous 28 days" is 42 characters, 378px at the line's 9px a character. In Everything every comparing card is 4 columns wide, and its inside is 326px at 1440px, 273px at 1280px, 161px at 696px and 293px at 375px. The run shows the sentence 52px, 105px, 217px and 85px too wide at those widths, so a sighted creator reads "Channel is newer than the previous 2…" at best and "Channel is newer…" at worst, with no way to read the rest. "Previous 28 days unavailable", 28 characters, is whole at 1440px, 1280px and 375px, and 91px too wide at 696px, where it reads "Previous 28 days…" and loses the one word that carries its meaning. The ticket says a too-new or refused earlier figure "fills the same place with its text". The walk's own check counts a change line "wider than its card" as a failure (`apps/site/test/screenshot/browser-walk.ts:8494`), but it loads only Last 365 days, where the sample channel is never too new, so it never meets a sentence. The stylesheet comment above declares the cut as meant. If Nick accepts the cut as the look of a sentence, this closes as accepted, with no code change.

**Recommended fix** — a sentence gets a shorter form, as a number has its percent, and `changeTextAt` picks the widest form that fits. In `apps/web/src/card-change.ts`:

```diff
 export interface ChangeLine extends RatioLine {
-  percent?: string
+  narrower?: string[]
 }
```

```diff
-export function changeTextAt({ text, percent }: ChangeLine, columns?: number): string {
-  if (columns === undefined || percent === undefined) return text
-  return text.length <= changeCharactersAt(columns) ? text : percent
+export function changeTextAt({ text, narrower = [] }: ChangeLine, columns?: number): string {
+  if (columns === undefined) return text
+  const room = changeCharactersAt(columns)
+  const forms = [text, ...narrower]
+  return forms.find((form) => form.length <= room) ?? (forms.at(-1) as string)
 }
```

```diff
   if (earlier.refusal === 'too_new') {
     const text = `Channel is newer than ${previous}`
-    return { text, spoken: text }
+    return { text, narrower: ['Too new'], spoken: text }
   }
   const before = earlier.totals && earlierOf(earlier.totals)
   if (before === undefined) {
     const text = `${previousTitleOf(days, locale)} unavailable`
-    return { text, spoken: text }
+    return { text, narrower: ['Unavailable'], spoken: text }
   }
```

```diff
-    return { text: `${size} ${percent}`, percent, spoken: `No change from ${previous}` }
+    return { text: `${size} ${percent}`, narrower: [percent], spoken: `No change from ${previous}` }
```

```diff
       text: `${sign}${size} (${enDash})`,
-      percent: `(${enDash})`,
+      narrower: [`(${enDash})`],
```

```diff
     text: `${sign}${size} (${sign}${percent})`,
-    percent: `(${sign}${percent})`,
+    narrower: [`(${sign}${percent})`],
```

"Too new" and "Unavailable" are candidates, not approved text. Nick approves the two short forms, or replaces them, before the fix is committed.

**Remediation brief**

- **Design intent:** a change line is one line, always, and its place comes from the window and the preference, never from the answer. What a card too narrow for the whole line shows is a shorter form of the same fact, chosen by the card's width in columns at that width's narrowest (`changeCharactersAt`: 11 characters at 3 columns, 17 at 4, 23 at 5, 28 from 6 on). The screen reader text (`spoken`) is always the whole sentence. The stylesheet's ellipsis stays as the last resort for a form that still does not fit; no approved text should ever reach it.
- **Full surface:** `apps/web/src/card-change.ts:51` to `:53` (the field), `:100` to `:103` (`changeTextAt`), `:139` to `:147` (the two sentences), `:152` to `:153`, `:159` and `:166` (the three percent forms), and the doc comments at `:46` to `:50` and `:91` to `:99`, which describe the percent and say a sentence "keeps its text, which the stylesheet cuts short"; `apps/web/src/cards.ts:26` to `:30` (the `change` comment names "its bracketed percent"); `apps/web/src/app.css:876` to `:880` (the comment says a sentence is cut short); `apps/web/src/Cards.tsx:82` reads the line through `changeTextAt` and needs no change. Tests: `apps/web/src/card-change.test.ts:329`, a test that a too-new answer on a card 4 columns wide shows the short form and that the screen reader text is the whole sentence, and the same for an answer with no earlier totals; `apps/site/test/screenshot/browser-walk.ts:8528` to `:8548`, the one-line step, gains a too-new state, which the stub already answers on a custom range at the channel's start (`apps/site/test/screenshot/stub-api.ts:290`), such as `/app/?window=custom&from=2024-08-20&to=2024-09-16`, with the walk's header comment at `:178` to `:184` and the step comment above `:8399` brought in step.
- **Must preserve:** outside the summary's grid (`columns` undefined) the whole text shows. A number with its percent shows whole where it fits and the percent alone where it does not, exactly as now: `card-change.test.ts:342` and `:354` pin that, and all 20 tests of the file pass today. A line with no shorter form keeps its text. `spoken` does not change for any line. The stylesheet rule at `app.css:881` stays.
- **The fix's own failure:** a short form longer than 11 characters is cut on a 3-column card as the sentence is today, so each approved short form is 11 characters or fewer, and the walk's too-new state runs at 3 columns too. "Too new" is 7 and "Unavailable" is 11.
- **Do not touch:** the numbers table's top differs between the placeholder and the landed grid in every state; the walk never compares it (`browser-walk.ts:8184`, "the numbers table's never"), and this branch does not change it.
- **Proof:** `RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures" pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-277/repro/cut-change-line.ts sentences` prints 25 lines that open `CUT`, ends "25 change lines are cut." and exits 1 today. After the fix it ends "No change line is cut." and exits 0.
- **Escalation:** the short forms are new text, and `apps/web/src/card-change.ts:15` says every text there changes only with Nick. With no approval recorded on stillstats#277, stop and ask rather than commit the candidates.

### 2. A rise of 10,000% or more is cut short on a 3-column card at the grid's narrowest — LOW

- **Location:** `apps/web/src/card-change.ts:100` (`changeTextAt` falls back to the percent whether or not it fits), `:163` to `:166` (the percent has one decimal place at any size)
- **Attribution:** introduced. `git log --oneline --reverse -S'changeCharactersAt' 9ee5e242..HEAD` names `61ae3b78` (stillstats#277 The change line holds its place, and never wraps); on the base the line wrapped and showed whole.
- **Real-world trigger:** a creator has resized a comparing card to 3 columns, its minimum, the window is between 696px and about 703px wide, and the card's figure rose a hundredfold or more, such as 1 view in the earlier range and 101 in this one. LOW for the narrow band of widths. It needs no cap: the path is real, only rare.

**Evidence** — `apps/web/src/card-change.ts:100` to `:103`:

```ts
export function changeTextAt({ text, percent }: ChangeLine, columns?: number): string {
  if (columns === undefined || percent === undefined) return text
  return text.length <= changeCharactersAt(columns) ? text : percent
}
```

**Failure mode** — 1 view earlier and 125 now gives "+124 (+12,400.0%)", and at 3 columns the percent alone, "(+12,400.0%)", 12 characters against the 11 the rule itself counts for that width. On a 640px grid the card is 106px inside and the line is 2px too wide, so it shows with an ellipsis. At 704px the card is 108px inside and the line is whole.

**Recommended fix** — a percent with no decimal place as a further shorter form, after finding 1's `narrower` is in place. In `apps/web/src/card-change.ts`:

```diff
-  const percent = percentOf(Math.abs(difference) / Math.abs(before), locale)
+  const share = Math.abs(difference) / Math.abs(before)
+  const percent = percentOf(share, locale)
   return {
     text: `${sign}${size} (${sign}${percent})`,
-    narrower: [`(${sign}${percent})`],
+    narrower: [`(${sign}${percent})`, `(${sign}${percentOf(share, locale, 0)})`],
```

```diff
-function percentOf(share: number, locale?: string): string {
+function percentOf(share: number, locale?: string, decimals = 1): string {
   return new Intl.NumberFormat(locale, {
     style: 'percent',
-    minimumFractionDigits: 1,
-    maximumFractionDigits: 1,
+    minimumFractionDigits: decimals,
+    maximumFractionDigits: decimals,
   }).format(share)
 }
```

**Remediation brief**

- **Design intent:** as finding 1: the card shows the widest form of the change that fits its width in columns, and the ellipsis is the last resort. "(+12,400%)" is 10 characters, so a 3-column card holds a rise up to 999,999%.
- **Full surface:** `apps/web/src/card-change.ts:163` to `:168` and `:172` to `:178`, and the `changeLineOf` doc comment at `:121` to `:131`, which says the percent has one decimal place; a test in `apps/web/src/card-change.test.ts:329` that 1 view earlier and 125 now on a card 3 columns wide shows "(+12,400%)" with the whole change read to a screen reader.
- **Must preserve:** every percent that fits keeps its one decimal place, at every width; the two other callers of `percentOf` (`card-change.ts:152`, and the first form at `:163`) pass no `decimals` and are unchanged; `spoken` keeps the one-decimal percent.
- **The fix's own failure:** a rise of 1,000,000% or more, 1 view against 10,001, is still 13 characters and is cut by the stylesheet rule at `app.css:881`, which stays for that case.
- **Do not touch:** the zero-change and zero-base lines (`card-change.ts:151` to `:162`), whose percents are 6 and 3 characters.
- **Proof:** `RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures" pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-277/repro/cut-change-line.ts percent` prints one line that opens `CUT`, ends "1 change lines are cut." and exits 1 today. After the fix the 696px line shows "(+12,400%)", whole, and the run exits 0.
- **Escalation:** a percent with no decimal place is a new text form, so it needs Nick's approval under `apps/web/src/card-change.ts:15`. This finding builds on finding 1's `narrower`; with finding 1 closed as accepted, it needs its own field instead.

## Reviewed and Dismissed

- held: a change exactly as long as the room at 3, 4, 5 and 6 columns on a 640px grid (11, 17, 23 and 28 characters) and 28 characters at 320px shows whole with 0px over, and one character more shows the percent alone.
- held: with a too-new, an empty, an all-zero and a missing earlier range, every card's left edge, top and height are the placeholder's at 1440px, 1000px, 696px and 375px on Last 28 days.
- held: the free tier's cards land in the placeholder's places at 1440px and 375px on Last 28 days and Lifetime, the impressions and CTR cards 25px taller with the comparison than without.
- held: in ar-EG, fa-IR, bn-BD, mr-IN, de-DE, fr-FR and hi-IN every change line at 4 columns on a 640px grid is one line and whole, up to 17 characters, and the landing at 1440px holds.
- held: a fullwidth yen sign in ja-JP, with changes of 11, 17 and 21 characters at 3, 4 and 5 columns on a 640px grid, stays inside the card.
- held: 125,000,000 views against 1 grows the first row 21px at 696px as it lands, with the comparison preference off as well as on: the ratio line wraps onto three lines at a ratio of 3,650 no channel has, which the change line plays no part in. In the same run, with the preference off, the third row's cards were 140px held and 141.4px landed at 696px, seen once and not preserved; with the preference off this branch's rules do nothing, so that is stillstats#257's to check.
- held: `changeTextAt` with 0, 1, 2, NaN and −1 columns shows the percent alone, and with 13 and 99 columns the whole text, and never throws.
- held: `changeShownOf` holds the place on Last 28 days, and not on Lifetime, on a custom range with the preference off, or in a window after publish.
- cleared: `apps/web/src/App.tsx:673`, no channel is on view until the preferences are read, so the placeholder never draws on a preference it has to take back.
- cleared: `apps/web/src/ChannelSummaryFigures.tsx:440`, the summary is not read again when `compareToEarlierRange` changes, which would leave the place empty until the next read, but nothing in `apps/web/src` writes that preference yet, so the ticket that adds the switch has to read again.
- cleared: `apps/web/src/App.tsx:790`, a failed preferences read falls back to the default, on, and would hold an empty place only for a creator whose stored preference is off, which nothing can store yet.
- cleared: `apps/web/src/preferences.ts:372`, an answer that lands after a later window's read is dropped (`latestOnly`), and `ChannelSummaryFigures.tsx:432` takes the place from the route at render for the placeholder and the landed cards alike.
- cleared: `apps/web/src/app.css:881` and `:1125`, every new rule needs `.card-change` or `data-compare`, and `apps/web/src/channel-summary.ts:213` builds no change without `compare`, so with the flag off the selector at `app.css:872` matches what the base's matched.
- cleared: `apps/web/src/app.css:1295`, the 12 columns start at 40rem of the container itself, so a scrollbar cannot leave a 12-column grid under 640px; the run read 640.3px at a 696px window.
- cleared: `apps/web/src/app.css:1173`, edit mode adds no padding or border to a card, so its inside is as wide as outside edit mode.
- cleared: `packages/api-types/src/layouts.ts:59` and `:207`, no metric card is stored under 3 columns.
- cleared: `apps/web/src/Cards.tsx:132`, the one other caller of `MetricCard` passes no `columns`, and its cards carry no change.
- cleared: `apps/web/src/card-change.ts:68` and `apps/api/src/channel-summary.ts:220` both read the preference as on unless it is `false`, and `apps/api/src/channel-summary.ts:111` reads no earlier range on Lifetime, as `apps/web/src/route.ts:163` holds no place there.
- cleared: `apps/web/src/card-change.ts:80`, every length in the fit is in rem but the card's 2px border, so at a root size of 12px a 3-column card still holds 11.7 characters.
- cleared: `apps/web/src/card-change.ts:77`, 320px is named the narrowest window, so a narrower one is outside the rule.

## Verdict

Two proven breaks: one MEDIUM, one LOW.

- **Merge blocker:** finding 1 (MEDIUM), unless Nick accepts the cut as the look of a sentence in the change's place.
- **Follow-up:** finding 2 (LOW).

Both fixes add text, so both wait on Nick's approval of that text before a remediator commits.

## Remediation, 2026-12-09

Scope: both findings, after Nick's decision on 2026-12-09 in stillstats#277. On the card, the too-new sentence shows "Too new" and the unavailable sentence shows "Unavailable", and a screen reader still reads the whole sentence. From 100% up the percent has no decimal place, and below 100% it keeps one. Nick also accepted that each change is checked against its own card's width, and that the phone's 4-column card shows the percent alone.

| Finding    | Commit                                                                                                                                                   | Proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Comments added                                                                                                | Verify verdict      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `357671f` stillstats#277 pre-PR review 1 finding 1: A sentence in the change's place is cut short with an ellipsis on every default card, at every width | red then green: the refusal and one-day tests in `pnpm exec vitest run apps/web/src/card-change.test.ts` expect the short form shown and the whole sentence spoken, red before the fix and green after (22 passed); `RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures" pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-277/repro/cut-change-line.ts sentences` ends "No change line is cut." and exits 0; the browser walk's one-line step now also loads the channel's first 28 days | 0, the existing `changeLineOf` and `changeTextAt` docs and the `app.css` change-line comment updated to match | proved by execution |
| 2 (LOW)    | `085a6d0` stillstats#277 pre-PR review 1 finding 2: A rise of 10,000% or more is cut short on a 3-column card at the grid's narrowest                    | red then green: "from 100% up the percent has no decimal place, in the line and to a screen reader, and below 100% it keeps one" and "a rise of more than 10,000% shows whole as the percent alone on a card 3 columns wide" in `apps/web/src/card-change.test.ts`, red with "+600 (+100.0%)" and "(+149,900.0%)" before the fix; `node docs/reviews/stillstats-277/repro/cut-change-line.ts percent` shows "(+12,400%)" whole at 696px and exits 0                                                               | 1, in `percentOf`: a share that rounds to 100.0% is written whole                                             | proved by execution |

### Known regressions, deferred

None.

### Rework briefs

None.

### Approach decisions, this round

- The change line's text (finding 1): a sentence in the change's place gets a short form on the card and keeps the whole sentence in `spoken`, as the percent-alone form already did through `changeTextAt`. The stylesheet's ellipsis stays only for a percent too long even alone, from 1,000,000% up on a 3-column card.
- The percent (finding 2): one rule for every width and for `spoken` alike, decided in `percentOf` from the share as one decimal place rounds it, rather than a field per width.
