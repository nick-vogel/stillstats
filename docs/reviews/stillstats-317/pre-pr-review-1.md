# Pre-PR review: stillstats#317 A card's place at its width, so a wrapped line lands where its placeholder held it (adversarial)

**Branch:** `stillstats-317-wrapped-lines-keep-place` vs `origin/main` (merge-base `68e03286` Merge pull request #320 from nick-vogel/stillstats-315-edit-info-remove-overlap)
**Reviewed at:** HEAD `4f884a3c2f57f25b06d79dc4bc4ae2838d8e5546` (stillstats#317 A card whose text wraps past the lines its type keeps lands taller than its placeholder, so the summary moves as it lands), clean worktree, 4 files total, +187 / −16. Source: `apps/web/src/app.css` (+113 / −14). Tests: `apps/site/test/screenshot/browser-walk.ts` (+70 / −1), `apps/web/test/web.test.ts` (+3). Docs: `CONTEXT.md` (+1 / −1).
**Reviewed against:** stillstats#317 and its remediation brief (Design intent, Full surface, Must preserve, Intended, The fix's own failure, Do not touch, Proof), `AGENTS.md`, `.claude/rules/` (`public-repository`, `row-level-security-tests`, `youtube-test-limits`), and the **Card** entry of `CONTEXT.md` as the branch rewrote it
**Date:** 2026-12-09
**Reviewer:** Claude Fable 5.2 (high), adversarial pass

## What was verified and how

Every attack ran against the branch head on the real web app: built as the browser walk builds it, served by the walk's stub API (`apps/site/test/screenshot/stub-api.ts`) with `release_summary_rhythm` on, behind a proxy that holds and can change the channel summary's answer. Google Chrome 158 headless drove it over the DevTools protocol, with the Switzer and JetBrains Mono files loaded. The harness is `docs/reviews/stillstats-317/repro/app.ts`, and the scan is `docs/reviews/stillstats-317/repro/scan.ts`.

One scan is one held read: the summary loads with its read held, the placeholder's cards are read at every window width of the scan, the read is let go, and the landed cards are read at the same widths. A width fails by the walk's own rule: a card's left edge, top or height, or the charts' top, more than 0.5px from where the placeholder held it. "3-wide" is a creator's own layout of Everything's metric cards and the Subscribers card, each 3 columns wide, with "Get more views" left out, as the walk's own step has it. In that layout a 1px step of the window is a 0.25px step of the card, from 148px to 337px wide.

The changed units and their angles: the stylesheet's place rule and its six container thresholds (edge inputs: attacks 1 to 6 and 10; the contract with what reads the card: 7, 11, 12 and the cleared lines; the promise: 1, 2, 12), the walk's new step (failure paths and the vacuous pass, cleared by reading), the container test's new entry (the setup row), and the glossary's new sentence (the promise, which attacks 4 and 5 break). Concurrency has no target: the change is declarative CSS and one read-only walk step, with no writer and no state.

| Check                                                                | Method                                                                                                                                                                                                                                                               | Result                                                   |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 1. The sample channel, 3-wide, at every window width                 | `scan.ts --cards 3 --from 600 --to 1700 --step 1`: 1,101 widths, every card width from 148px to 337px in 0.25px steps, and the one-column grid below 40rem                                                                                                           | Held                                                     |
| 2. The built-in Everything layout, phones included                   | `scan.ts --cards 0 --from 240 --to 1700 --step 1`: 1,461 widths, "Get more views" in the grid                                                                                                                                                                        | Held                                                     |
| 3. A views line of 15 characters                                     | The summary's answer changed to 1,234,567 views, 3-wide, 1,101 widths                                                                                                                                                                                                | Held                                                     |
| 4. A views line of 17 and of 19 characters                           | The answer changed to 123,456,789 views, then to 1,234,567,890 views, 3-wide and in Everything                                                                                                                                                                       | **Broke** (finding 1)                                    |
| 5. A Subscribers threshold line that starts longer than the sample's | The answer changed to 51.7M subscribers ("~48.3M to a Red Diamond plaque"), and the sample's own answer in a browser set to Russian ("~51,7 тыс. to a Silver plaque"), 3-wide, 401 widths each                                                                       | **Broke** (finding 2)                                    |
| 6. The threshold line under 1,000 subscribers                        | The answer changed to 588 and to 992 subscribers ("412 to 1,000 subscribers", "8 to 1,000 subscribers"), 3-wide, 401 widths each                                                                                                                                     | Held                                                     |
| 7. The label as a button                                             | `release_chart_toggles` on beside the rhythm, so every card whose chart draws carries its label in a button, 3-wide, 1,101 widths                                                                                                                                    | Held                                                     |
| 8. Other pixel densities                                             | The 3-wide scan at a device scale factor of 2, as a Retina screen, and of 1.25, as a zoomed page, 1,101 widths each                                                                                                                                                  | Held                                                     |
| 9. WebKit                                                            | The 3-wide scan, 1,101 widths, in Playwright's WebKit build 2336 (WebKit 26.0) through playwright-core 1.58.2, the read held by a route, fonts loaded                                                                                                                | Held                                                     |
| 10. Figures written by other locales                                 | The 3-wide scan, 401 widths each, with the browser set to de-DE, fi-FI, hi-IN and es-ES                                                                                                                                                                              | Held                                                     |
| 11. The number's size still reads its own card                       | Revenue changed to "$1,234,567.89" on a 3-wide card 232px wide: the number's computed size is 24.359px, which is the card's own 190px content box over 13 characters at 0.6em, not the new container's 232px (29.7px, capped at 28px)                                | Held                                                     |
| 12. The heights the ticket says to preserve                          | Everything, held and landed, at 1440px: views 94px, engaged views 165px, CTR 140px, the charts' top 768.55px. At 375px: views 94px, engaged views 165px, CTR 119px, the charts' top 1673.69px. Each the same held as landed, and the 1440px figures the ticket's own | Held                                                     |
| Finding 1 and 2, attribution                                         | The scans of attacks 4 and 5 with the branch's wrap place zeroed by an appended sheet (`--card-wrap-place: 0px !important`), which is the base's rule                                                                                                                | The same widths move, among every width the branch fixed |
| Finding 1 and 2, the recommended fix                                 | Both diffs below as an appended sheet (`APPEND_CSS`), then eight scans: 123,456,789 and 1,234,567,890 views, the Red Diamond line, the Russian browser, the sample 3-wide, and Everything from 240px to 1700px                                                       | Every scan held                                          |
| Setup: the container test on the branch head                         | `pnpm exec vitest run apps/web/test/web.test.ts -t "each box a placeholder"` from the repo root                                                                                                                                                                      | 1 of 1 passed                                            |
| Setup: the browser walk on the branch head                           | Not run here: the walk and these scans write the same `apps/web/dist`. Attacks 1 and 2 cover each layout and width of its new step                                                                                                                                   | Not run                                                  |

**Overall:** The branch holds on the sample channel at every card width, in Chrome and in WebKit, at three pixel densities, with the chart toggles on, and in four other locales. Two of its thresholds were measured from the sample channel's own figures where the stylesheet's rule is the type's longest line, so a channel with a longer views line, or a longer start to the Subscribers threshold line, still lands a card 21px taller than its placeholder in a band of card widths. Both are LOW, both predate the branch, and both are a two-line change to the thresholds.

## Confirmed Issues

### 1. A channel with 100 million views or more in the range lands its engaged views card a line taller than its placeholder on a card 188px to 213px wide — LOW

- **Location:** `apps/web/src/app.css:1193-1201` (the 13.5rem block, which holds no engaged views rule), `apps/web/src/app.css:1218-1220` (the engaged views card's first threshold, at 11.75rem), `apps/web/src/app.css:1155` (the comment that measures the views line from "46,479 views"), `apps/web/src/cards.ts:72-74` (`viewsLineOf`)
- **Attribution:** pre-existing, untouched. `git show 68e03286:apps/web/src/app.css | grep -c 'card-wrap-place'` prints 0, and the base's rule is `.summary-grid[data-rhythm] .card { min-height: var(--card-type-place); }` (base `app.css:1132-1134`), the same 165px the head gives an engaged views card wider than 188px. `git log --oneline --reverse -S'--card-type-place' -- apps/web/src/app.css` gives `f51d2096` (stillstats#257 Summary cards as tall as their type's lines, and a placeholder that matches them) first. The run with the wrap place zeroed moves at the same widths. What the branch adds is the claim: its new sentence in `CONTEXT.md:62` says a card's height depends "never on its data", and its threshold for this line is measured from the sample's 12 characters.
- **Real-world trigger:** a large channel on a long range, such as lifetime, with a card in the band. At 100 million views or more ("123,456,789 views", 17 characters) the band is a card 188.25px to 194.75px wide, which only a 3-column card reaches: 27px of window width, 1105px to 1131px in the harness. At a billion views or more (19 characters) the band is 188.25px to 212.75px, which the built-in Everything layout's 4-column cards reach too: windows 696px to 729px and 940px to 972px, and 1105px to 1203px for 3-column cards. LOW: a display move of one line, on a narrow path. `release_summary_rhythm` is off in both environments, so no creator meets it today.

**Evidence** — the engaged views card gets no wrap place on a card wider than 11.75rem, and the views line is a mono line of any length:

```css
/* apps/web/src/app.css:1193-1197 */
@container summary-card (max-width: 13.5rem) {
  :is([data-card-type="revenue"], [data-card-type="impressions"]) :is(.card, .placeholder-card) {
    --card-wrap-place: var(--card-detail-line);
  }
/* apps/web/src/app.css:1218-1220, inside @container summary-card (max-width: 11.75rem) */
  [data-card-type="engagedViews"] :is(.card, .placeholder-card) {
    --card-wrap-place: calc(2 * var(--card-detail-line));
  }
```

**Failure mode** — a smaller line of n characters is 9n px wide in JetBrains Mono at 0.9375rem and wraps on a card under 9n + 42px. The stylesheet gives the revenue, impressions and CTR cards a second line's place from 13.5rem down for their type's longest line, 19 characters. The engaged views card's views line is the same kind of line, and its place was measured from the sample's "46,479 views" instead. Between 188px and its own wrap width the line takes two lines, the type keeps one, and the card's place adds nothing, so the card lands 21px taller than its placeholder and its row and everything under it move down.

| Run                             | Windows that move                   | Card                 | Held  | Landed   |
| ------------------------------- | ----------------------------------- | -------------------- | ----- | -------- |
| 123,456,789 views, 3-wide       | 1105px to 1131px (27)               | 188.25px to 194.75px | 165px | 185.98px |
| 1,234,567,890 views, 3-wide     | 1105px to 1203px (99)               | 188.25px to 212.75px | 165px | 185.98px |
| 1,234,567,890 views, Everything | 696px to 729px, 940px to 972px (67) | 202.78px to 212.75px | 165px | 185.98px |
| 1,234,567 views, 3-wide         | none                                |                      |       |          |

At 188px and under the place already holds: the 11.75rem rule keeps two more lines where the sample's ratio line needs one, and the views line takes the other.

**Recommended fix** — the stylesheet's own rule for a mono line, applied to the views line: a second line's place from 13.5rem down. In `apps/web/src/app.css`, inside `@container summary-card (max-width: 13.5rem)`:

```diff
 @container summary-card (max-width: 13.5rem) {
   :is([data-card-type="revenue"], [data-card-type="impressions"]) :is(.card, .placeholder-card) {
     --card-wrap-place: var(--card-detail-line);
   }
 
   [data-card-type="ctr"] :is(.card, .placeholder-card) {
     --card-wrap-place: calc(var(--card-head-line) + var(--card-detail-line));
   }
+
+  [data-card-type="engagedViews"] :is(.card, .placeholder-card) {
+    --card-wrap-place: var(--card-detail-line);
+  }
 }
```

The comment at `:1144-1148` changes with it: the 13.5rem entry names the engaged views card's views line beside the three it lists, and the 9.5rem entry at `:1155` no longer gives "46,479 views" as what the line was measured from.

**Remediation brief**

- **Design intent:** With `release_summary_rhythm` on, the placeholder knows a card's type and width and nothing of its data, so the page holds still only when no landed card is taller than its type's place at its width. The place is `--card-type-place` plus `--card-wrap-place`, which the `summary-card` container queries set by the card's width, and both the landed `.card` and `.placeholder-card` read it as their least height. A place larger than the content moves nothing, so every threshold errs wide. The blocks run from the widest threshold to the narrowest, and every rule in them has the same specificity, so a narrower block's rule for a type wins by its place in the file alone: the new rule goes in the 13.5rem block, before the 11.75rem and 9.5rem rules for the same card, which stay as they are.
- **Full surface:**
  - `apps/web/src/app.css:1193-1201`: the 13.5rem block, which gains the rule.
  - `apps/web/src/app.css:1218-1220` and `:1234-1236`: the engaged views rules at 11.75rem (two lines) and 9.5rem (three lines). No change: with a views line on two lines they still hold, as the ratio line needs one more at 167.75px and two more at 149.75px.
  - `apps/web/src/app.css:1144-1148` and `:1155`: the comment's 13.5rem and 9.5rem entries.
  - `apps/web/src/cards.ts:72-74`: `viewsLineOf`, which writes the line. No change.
  - `apps/site/test/screenshot/browser-walk.ts:8496-8548`: the walk's step for stillstats#317, which reads the sample channel's figures alone. A failing test first needs the summary's answer to carry a longer views line: the stub has no setter for the figures (`apps/site/test/screenshot/stub-api.ts:289`), and the walk already holds the summary read through `Fetch.enable` in `summaryLanding`.
  - `CONTEXT.md:62`: the **Card** entry's "never on its data". No change: the fix is what makes it hold for this line.
- **Must preserve:**
  - The sample channel lands where its placeholder holds it at every width: `node docs/reviews/stillstats-317/repro/scan.ts --cards 3 --from 600 --to 1700 --step 1` and `node docs/reviews/stillstats-317/repro/scan.ts --cards 0 --from 240 --to 1700 --step 1` each print "Every card landed where its placeholder held it." and exit 0, before and after.
  - At 1440px and 375px in Everything every height is as it is now: views 94px, engaged views 165px, the charts' top 768.55px at 1440px. No threshold reaches a card 368px or 335px wide. The walk's steps "the summary's cards are as tall as their type's lines with the summary rhythm on at 1440px" and "at 375px" hold them.
  - The walk's step "a card whose lines wrap lands in its placeholder's place with the summary rhythm on": its narrowest Everything card, 216.3px at 740px, is above 13.5rem, so the new rule does not reach it.
  - `apps/web/test/web.test.ts`, "each box a placeholder's text wraps in is a size container of its name, and every @container rule queries one of them": the new rule sits in an existing named query.
- **Intended, and said here so it is not read as a regression:** on a card 188px to 216px wide the engaged views card and its placeholder are 186px tall, where the sample's "46,479 views" needs 165px. In Everything that is the first row in windows from about 696px to 740px and from about 940px to 985px. The place holds the type's longest line, as the 13.5rem entry already says of the revenue card in the same row. If Nick prefers the shorter row there, 12.25rem is the threshold for 17 characters, up to 999,999,999 views: it leaves Everything as it is today, and a channel with a billion views in the range then moves the page 21px on a card 196px to 213px wide.
- **The fix's own failure:** a views line over 19 characters, 10 billion views or more in the range, still wraps above 13.5rem and moves the page by one line. Nothing in the walk covers it, since the stub's channel has 46,479 views. The scan below is the backstop.
- **Do not touch:**
  - A ratio line of 10× or more ("Views are 12.3× engaged views") takes one more line under 159px. Not run: no channel's views are ten times its engaged views.
  - The number's place. An engaged views figure of 11 characters overflows a 148px card sideways and changes no height (Reviewed and Dismissed, the amount with a currency code).
- **Proof:** `node docs/reviews/stillstats-317/repro/scan.ts --cards 3 --from 1100 --to 1135 --step 1 --data hundredMillionViews` from the repo root. It builds the web app, prints "27 widths move." and exits 1 now, and must print "Every card landed where its placeholder held it." and exit 0 after. `--data billionViews --from 1090 --to 1220` prints "99 widths move." now and must hold after, as must `--cards 0 --from 640 --to 1010 --data billionViews` ("67 widths move." now). `SKIP_BUILD=1` reuses `apps/web/dist`. To try the fix before it is written, save it as a stylesheet and name it in `APPEND_CSS`.

### 2. The Subscribers card lands a line taller than its placeholder on a card 176px to 177px wide when its threshold line starts longer than the sample's — LOW

- **Location:** `apps/web/src/app.css:1223-1231` (the 11rem block), `apps/web/src/app.css:1153-1154` (the comment that measures the line from "~51.7K to a Silver plaque"), `apps/web/src/cards.ts:187-203` (`thresholdLineOf`) and `:158-164` (`compactOf`, in the browser's locale)
- **Attribution:** pre-existing, untouched. The evidence is finding 1's: the base has no `--card-wrap-place`, the Subscribers card's place there is the 140px the head gives a card wider than 11rem, and the run with the wrap place zeroed moves at the same widths. The branch's threshold for this line is measured from the sample's text in English.
- **Real-world trigger:** a browser set to Russian on any channel between 1,000 and 100,000 subscribers, the sample channel included, since the locale writes the distance as "51,7 тыс.", three characters longer than "51.7K". In English it takes a channel between 10 and 100 million subscribers, "~48.3M to a Red Diamond plaque". Either way the card must be 176.25px to 176.75px wide, which is 3px of window width for a 3-column card (1057px to 1059px in the harness), and a 4-column card is never that narrow. LOW: a display move of one line on a 3px band. `release_summary_rhythm` is off in both environments.

**Evidence** — the Subscribers card's one more line starts at 11rem, 176px:

```css
/* apps/web/src/app.css:1223-1231 */
@container summary-card (max-width: 11rem) {
  [data-card-type="subscribersGained"] :is(.card, .placeholder-card) {
    --card-wrap-place: var(--card-head-line);
  }

  [data-card-type="subscribers"] :is(.card, .placeholder-card) {
    --card-wrap-place: var(--card-detail-line);
  }
}
```

**Failure mode** — the threshold line takes three lines when its first two words past the figure no longer fit beside it. The sample's "~51.7K to a Silver plaque" breaks after "~51.7K to a" and holds on two lines down to 158.75px. A line whose start is 15 characters, "~48.3M to a Red" or "~51,7 тыс. to a", needs 135px inside the card, so it takes three lines on any card under 177px. The place adds its third line only from 176px down, so between the two the card lands 21px taller than its placeholder. In the 3-wide layout the Subscribers card is alone in the last row, so the charts and everything under them move.

| Run                                      | Windows that move | Card                 | Held  | Landed   |
| ---------------------------------------- | ----------------- | -------------------- | ----- | -------- |
| 51.7M subscribers, English               | 1057px to 1059px  | 176.25px to 176.75px | 140px | 160.98px |
| The sample's 48.3K, browser in Russian   | 1057px to 1059px  | 176.25px to 176.75px | 140px | 160.98px |
| 588 and 992 subscribers, English         | none              |                      |       |          |
| The sample in de-DE, fi-FI, hi-IN, es-ES | none              |                      |       |          |

**Recommended fix** — give the line its third line's place from 11.75rem, 188px, which holds a start of up to 16 characters. In `apps/web/src/app.css`, the rule moves from the 11rem block to the 11.75rem block:

```diff
 @container summary-card (max-width: 11.75rem) {
   [data-card-type="ctr"] :is(.card, .placeholder-card) {
     --card-wrap-place: calc(2 * var(--card-head-line) + var(--card-detail-line));
   }
 
   [data-card-type="averageViewDuration"] :is(.card, .placeholder-card) {
     --card-wrap-place: var(--card-head-line);
   }
 
   [data-card-type="engagedViews"] :is(.card, .placeholder-card) {
     --card-wrap-place: calc(2 * var(--card-detail-line));
   }
+
+  [data-card-type="subscribers"] :is(.card, .placeholder-card) {
+    --card-wrap-place: var(--card-detail-line);
+  }
 }
 
 @container summary-card (max-width: 11rem) {
   [data-card-type="subscribersGained"] :is(.card, .placeholder-card) {
     --card-wrap-place: var(--card-head-line);
   }
-
-  [data-card-type="subscribers"] :is(.card, .placeholder-card) {
-    --card-wrap-place: var(--card-detail-line);
-  }
 }
```

The comment at `:1150-1154` changes with it: the Subscribers card's line moves from the 11rem entry to the 11.75rem entry, measured from the type's longest start in English, "~48.3M to a Red", three lines under 177px.

**Remediation brief**

- **Design intent:** as finding 1's. The Subscribers card's type keeps two lines for its threshold line (`--card-lines-place`, `app.css:1130-1132`), and the wrap place adds a third below the width at which the type's longest line needs it. The line's figure is written by the browser's locale (`compactOf`), so the threshold errs wide by a character: 16 characters at 9px and the card's 42px of padding and border is 186px, inside 11.75rem.
- **Full surface:**
  - `apps/web/src/app.css:1209-1221`: the 11.75rem block, which gains the rule.
  - `apps/web/src/app.css:1223-1231`: the 11rem block, which loses it and keeps the subscribers gained card's.
  - `apps/web/src/app.css:1150-1154`: the comment's 11.75rem and 11rem entries.
  - `apps/web/src/cards.ts:158-164` and `:187-203`: `compactOf` and `thresholdLineOf`, which write the line. No change.
  - `apps/site/test/screenshot/browser-walk.ts:8496-8548`: the walk's step, as in finding 1: a failing test first needs a longer line in the summary's answer (`subscriberTotal`, `apps/site/test/screenshot/stub-api.ts:319`) or the browser's locale changed.
- **Must preserve:**
  - The removed rule's behaviour: a card 11rem wide or less still gets the one line, since a card that narrow is inside the 11.75rem query too. No narrower block sets the Subscribers card's wrap place, so nothing overrides the moved rule.
  - The subscribers gained card's rule, which stays in the 11rem block.
  - Finding 1's Must preserve, all four entries: the two sample scans, the 1440px and 375px heights, the walk's steps and the container test. The walk's 3-wide widths give cards of 232px, 187px, 162px and 152.8px: at 187px the Subscribers card and its placeholder are both 161px after the fix, where they are 140px now, and the step still holds, as both read the one place.
- **Intended, and said here so it is not read as a regression:** on a card 176px to 188px wide the Subscribers card and its placeholder are 161px tall where the sample's line needs 140px. Only a 3-column card is that narrow.
- **The fix's own failure:** a start of 17 characters or more still takes a third line above 188px and moves the page by one line: a locale whose short form for thousands or millions runs to 11 characters. None was run. In English the longest start is 15 characters.
- **Do not touch:**
  - The line's wording, approved word for word in stillstats#153 (`apps/web/src/cards.ts:191-192`).
  - The one line's place at 11rem for "Subscribers gained", which held in every scan.
- **Proof:** `node docs/reviews/stillstats-317/repro/scan.ts --cards 3 --from 1050 --to 1065 --step 1 --data redDiamond` from the repo root prints "3 widths move." and exits 1 now, and must print "Every card landed where its placeholder held it." and exit 0 after. So must `node docs/reviews/stillstats-317/repro/scan.ts --cards 3 --from 1050 --to 1065 --step 1 --locale ru-RU`, which prints "3 widths move." now. `SKIP_BUILD=1` reuses `apps/web/dist`.

## Reviewed and Dismissed

- held: the sample channel in the 3-wide layout, `scan.ts --cards 3 --from 600 --to 1700 --step 1`, 1,101 widths, no card moved (attack 1).
- held: the built-in Everything layout from 240px to 1700px, 1,461 widths, no card moved (attack 2). It covers each layout and width of the ticket's own Proof script, which the repo does not hold.
- held: a views line of 15 characters, 1,234,567 views, 3-wide, no card moved (attack 3).
- held: the threshold line under 1,000 subscribers, at 588 and at 992 subscribers, no card moved (attack 6).
- held: the label as a button with `release_chart_toggles` on, 3-wide, no card moved (attack 7).
- held: device scale factors of 2 and 1.25, 3-wide, no card moved (attack 8).
- held: WebKit 26.0, 3-wide, 1,101 widths, no card moved (attack 9).
- held: the browser in de-DE, fi-FI, hi-IN and es-ES, 3-wide, no card moved (attack 10). Russian is finding 2.
- held: the number's `100cqi` reads `.card`'s own content box, 24.359px for 13 characters in 190px, with the new container around it (attack 11).
- held: Everything's heights at 1440px and 375px are the ticket's, held and landed (attack 12).
- cleared: the flag-off path, `apps/web/src/app.css:1165-1175`. Every new selector sits under `.summary-grid[data-rhythm]` or inside the `summary-card` query, and the only `summary-card` container is under `[data-rhythm]`.
- cleared: the toggletip inside a size container, `apps/web/src/components/ui/popover.tsx:36`. The popup draws in a portal outside the grid, so the container's containment cannot move or clip it.
- cleared: an unnamed query answered by the new container. `grep -n '@container' apps/web/src/app.css` shows every query named, and the container test pins that.
- cleared: edit mode, where the label wraps 28px sooner, `apps/web/src/app.css:1159-1162`. It draws no placeholder, so nothing lands, and the ticket left a threshold there to Nick.
- cleared: a message in place of a number, as on the free channel or with no revenue consent, `apps/web/src/app.css:1107-1108`. The stylesheet accepts that it grows its row, and the ticket lists it under Do not touch.
- cleared: an amount with a currency code on two lines, `apps/web/src/app.css:1100-1104`. Accepted in the stylesheet since stillstats#257, and under the ticket's Do not touch.
- cleared: an RPM over 19 characters, a label reworded longer, and a fallback font while the fonts load, `apps/web/src/app.css:1156-1159`. The ticket names each as the fix's own failure.
- cleared: the **Change** line's place with `release_card_comparison` on. stillstats#277, "The change line holds its place", is open for it.
- cleared: a larger or smaller root font size, `apps/web/src/app.css:1187-1237`. The thresholds, the type and the padding are all in rem, and only the 2px border is not: the tightest threshold, 9.5rem against a measured 149.75px, holds for any root size above 7.5px.
- cleared: a scrollbar that appears as the summary lands and narrows the cards. The placeholder already runs past the window (the charts' top at 856px and 523px of charts in a 900px window at 960px), so the page scrolls held and landed alike.
- cleared: the walk's step failing midway, `apps/site/test/screenshot/browser-walk.ts:8541-8545` and `:8058-8067`. Its `finally` restores the tier and the saved preferences, and `withSummaryRhythm` restores the flags and the window.
- cleared: the walk's step passing with nothing wrapped, `apps/site/test/screenshot/browser-walk.ts:8531-8535`. It fails when the paid channel's CTR card is over 265px wide, which also catches a 3-wide layout that was never saved.
- cleared: concurrency. The change is CSS and a read-only walk step: no writer, no retry, no event order.
- not run: Firefox. This machine has no Firefox build that playwright-core drives, and the app's own walk is Chrome's.
- not run: a locale whose short form for thousands runs to 11 characters. None was identified by execution, so it stands only as finding 2's named limit.

## Verdict

No break of MEDIUM or higher, so nothing here blocks the merge. Two LOW breaks, each a follow-up: finding 1 (the engaged views card's views line on a channel with 100 million views or more in the range) and finding 2 (the Subscribers card's threshold line on a 3px band of card widths). Both predate the branch, both sit behind `release_summary_rhythm`, which is off in both environments, and both are a threshold change whose appended form held in every scan.
