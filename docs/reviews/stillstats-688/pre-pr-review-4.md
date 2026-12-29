# Pre-PR review: stillstats#688 re-check of review 2's fixes (adversarial)

**Branch:** `stillstats-688-year-report-image` vs `origin/main` (merge-base `e7aa953f`)
**Reviewed at:** HEAD `adc65775` (stillstats#688 pre-PR review 3), no uncommitted changes, 32 files total, +5475 / −26. PR #690 is open at this HEAD.
**Re-checked doc:** `docs/reviews/stillstats-688/pre-pr-review-2.md`
**Scope:** the two commits whose subject has "pre-PR review 2 finding", the same two its closure table names:

- `76474930` finding 1: A Chat picture of three metrics cut a metric's name
- `2a7d7e02` finding 2: An earlier year lost its part-year days, its "Unavailable" or its zero

`apps/web/src/year-image-block.ts` at HEAD is the file of `2a7d7e02`, byte for byte.
**Reviewed against:** review 2 and its closure table, and the repository's rules. Review 3 was read too, as it holds one of the same defects.
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6 (effort not shown to the session), adversarial re-check, one reader, no subagents

"The comparison" is 80,000 invented pictures (40,000 random reports, each as a Chat and a Story), laid out in headless Chrome with the app's real fonts, by the layout of each fix commit, of its parent and of HEAD. The reports are awkward on purpose: 8 currencies, 10 locales, and refused years, part years and net subscribers near zero over-represented. Its counts say a case is reachable, never how often a real channel meets it.

## What was verified and how

| Check                                | Method                                                                                                           | Result                                                                                                                                                              |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repros of findings 1 and 2           | `repro/adversarial-fit.test.ts` at HEAD and on each fix's parent                                                 | 4 of 4 pass at HEAD. Finding 1's test fails on `bc7ace9d` and passes from `76474930`. Finding 2's three fail on `a24a10fe` and pass from `2a7d7e02`                 |
| Repros of findings 3, 4 and 5        | `repro/adversarial-panel.test.ts` at HEAD                                                                        | 3 of 3 fail, as the table says: all three are deferred                                                                                                              |
| The fixes' own tests can fail        | `year-image-layout.test.ts` on each fix's parent                                                                 | "keeps its whole name" fails 3 of 3 on `bc7ace9d`. The two new reports and the two new tests of `2a7d7e02` fail on `a24a10fe`                                       |
| Each rule of the fixes, broken alone | 5 scratch copies: no label width, no "Unavailable" width, no days before zero, those in every pass, no size of 8 | Each turns at least one of the fixes' own tests or review 2's repros red                                                                                            |
| Year report suites                   | `pnpm exec vitest run apps/web/src/year-`                                                                        | 197 of 197 pass                                                                                                                                                     |
| Finding 1, counted                   | The comparison                                                                                                   | Pictures with a cut name: 289 on `bc7ace9d`, 0 on `76474930` and 0 at HEAD                                                                                          |
| Finding 2, counted                   | The comparison                                                                                                   | Pictures that lost a year's days, zero or "Unavailable": 2,456 on `a24a10fe`, 21 at HEAD (issue 1)                                                                  |
| Regressions of `76474930`            | The comparison, against `bc7ace9d`                                                                               | No new lost word, overlap, text past a margin or lost earlier total. 36 pictures break a change before its percent, the fallback the ticket accepts                 |
| Regressions of `2a7d7e02`            | The comparison, against `a24a10fe`                                                                               | No new cut name, lost word, overlap, text past a margin, broken change, smaller selected total or lost earlier total                                                |
| Both together                        | The comparison, `bc7ace9d` against HEAD                                                                          | The same: none                                                                                                                                                      |
| Web type check                       | `pnpm --filter @creator-analytics/web typecheck`                                                                 | Passes                                                                                                                                                              |
| CI on PR #690 at this HEAD           | `gh pr checks 690`                                                                                               | The four checks that ran pass (CodeQL and its two analyses, "Nothing private lands"), and CodeRabbit was skipped. No test job is listed at this HEAD, a docs commit |
| Not run                              | The full `pnpm test`, lint and the browser walk                                                                  | The re-check covers the two fixes. Reviews 2 and 3 record those runs                                                                                                |

Local runs used Node 26.3.0, while the repository pins 24.

**Overall:** Both fixes hold and neither broke anything that worked. One leftover of finding 2 stays, which review 2 accepted in its brief and review 3 also found: with a refused year and net subscribers on both sides of zero, a picture of three metrics can still lose the words of every earlier year. It is LOW and does not hold the merge.

## Closure of review 2

| Finding                                                                   | Verdict                                                         |
| ------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1 (MEDIUM), a cut label                                                   | Closed                                                          |
| 2 (MEDIUM), an earlier year loses its days, its "Unavailable" or its zero | Closed, but for the narrow case its brief leaves open (issue 1) |
| 3 (LOW), "Share image" stays broken after a failed drawing                | Deferred, still fails                                           |
| 4 (LOW), a phone held sideways has no "Share"                             | Deferred, still fails                                           |
| 5 (LOW), a second tap hides the message of a failed share                 | Deferred, still fails                                           |

**The remediation left review 2's diff in one place, and rightly.** The diff tried the left of zero in the first pass. The commit does so only in a second pass, for a picture with no room any other way. With the first pass changed as the diff had it, "a year's days stand before zero only where they have no room past it" goes red.

## Confirmed Issues

### 1. A refused year can still leave every earlier year of a three-metric picture without its words — LOW

This is issue 2 of `pre-pr-review-3.md`. One fix closes both.

- **Location:** `apps/web/src/year-image-block.ts:415` (`rowTextsOf`), reached from `:448` and `:457`
- **Attribution:** introduced in `bc886929` (stillstats#688 Add the Year report's Share image button, its panel and the picture it makes), narrowed by `2a7d7e02`. Not a regression: no picture of the comparison lost a word that `a24a10fe` drew.
- **Real-world trigger:** a picture of three metrics, one of them net subscribers with years on both sides of zero, and an earlier year YouTube refused to read. In the comparison it took 21 of 80,000 pictures, 17 Chats and 4 Stories. Every one had a refused year and net subscribers.
- **Why LOW:** review 2's brief names this case, leaves it open and calls it Nick's choice, so the fix did what the finding asked. Read without that sentence, the re-check rule would keep finding 2's MEDIUM, since its trigger still reaches its failure. Upgrade to MEDIUM if refused earlier years turn out to be common on staging.

**Evidence**

```ts
        if (texts) return texts
      }
    }
  }
  return []
```

**Failure mode:** with zero near the middle of a narrow column, "Unavailable" fits on neither side of it, even at size 8. `rowTextsAt` then answers null at every size, and the empty list drops every word of every earlier year. That is wider than review 2's brief says, which counted "Unavailable" alone as lost: in 10 of the 21 pictures a part year's days went too, and in 4 a zero did. The other two columns lose their "Unavailable" though they have room for it.

**Recommended fix:** a last pass that leaves out only the words with no room. It needs no place over the line at zero, so it needs no design choice.

```diff
-  return []
+  return rowTextsAt(ruler, columns, content, false, monoStyle(wordsLeast), true, true) ?? []
```

```diff
   tight: boolean,
+  loose = false,
 ): RowText[] | null {
```

```diff
       const place = totalPlaceOf(column, bar, wide, spec.inset)
+      if (!place && loose) continue
       if (!place) return null
```

```diff
     const place = daysPlaceOf(ruler, rooms, days, spec, tight)
+    if (!place && loose) continue
     if (!place) return null
```

**Remediation brief**

- **Design intent:** every earlier year shows its total or none does, and a year with no bar says why. The last pass writes no totals (`written` is false), so the first rule holds. The columns with room say "Unavailable", and only the one without room stays bare.
- **Full surface:** `apps/web/src/year-image-block.ts`: `rowTextsOf` (`:404-416`) with its JSDoc above it, and `rowTextsAt` (`:419`), its signature and its two `if (!place) return null` lines (`:448`, `:457`).
- **Must preserve:** a picture that finds room in the two present passes stays as it is. With the diff, no such picture of the comparison lost anything, and `apps/web/src/year-image-layout.test.ts` passes whole.
- **Do not touch:** `totalPlaceOf` and `daysPlaceOf`.
- **When the fix itself falls short:** a word with no room at size 8 is still left out. With the diff, 18 of the 80,000 pictures miss at least one word, none misses a zero, and 6 miss a part year's days, against 10 without it. Closing those needs a place over the line at zero, which stays Nick's choice.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . recheck-net-subscribers -t "a refused year"` fails now and passes with the diff, applied in a scratch copy.

## Reviewed and Dismissed

- held: a cut metric name. None at HEAD in the comparison, and finding 1's trigger draws the whole name.
- held: a column that keeps its label's width breaks something else. `76474930` broke a change before its percent in 36 pictures, and each of those that `bc7ace9d` drew had a cut name or a lost word. The brief gives the label the width.
- held: a smaller selected total after `76474930`. 83 pictures, by over 0.5 units. Of the 10 read one by one, 8 had a cut name before. In the other 2 nothing was cut, and the total went from 25.0 to 23.8 units and from 21.7 to 20.6. The figure still reads, and no total at HEAD is under 9 units.
- held: smaller words after `76474930`. A part year's days or an "Unavailable" lost over 0.3 units in 20 pictures that had every word before. None fell out at HEAD.
- held: the width kept for "Unavailable" takes a change's width. `2a7d7e02` broke no change that `a24a10fe` drew whole.
- held: days to the left of zero run over a total, a bar's own text or the next column. No overlap and nothing past a margin at HEAD.
- held: words of a year with no bar at size 8. More pictures hold a word under 9 units, 490 against 291 on `a24a10fe`. The brief sets that size, and in only 1 picture that had every word before did a word get smaller by over 0.3 units.
- not run: a real phone, Safari and Discord. None is available here, and neither fix touches the panel.

## Verdict

**No regression, and one LOW leftover.** Both merge blockers of review 2, findings 1 and 2, are closed as briefed. Issue 1 is a follow-up, the same one as review 3's issue 2. Findings 3, 4 and 5 stay deferred.
