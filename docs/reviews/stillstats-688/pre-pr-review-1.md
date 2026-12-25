# Pre-PR review: stillstats#688 Share the Year report as an image

**Branch:** `stillstats-688-year-report-image` vs `origin/main` (merge-base `e7aa953f95391e242ce5214ec41248e8ec52de2f`, "Merge pull request #686 from nick-vogel/stillstats-679-year-report-checklist")
**Reviewed at:** HEAD `bc886929cb817dcec28883f915cb57b0a5f6dd8b` ("stillstats#688 Add the Year report's Share image button, its panel and the picture it makes") + 0 files with uncommitted changes, 21 files total, +3354 / −26. PR #690 was already open at this HEAD.
**Reviewed against:** stillstats#688 (its body and its comment on the draft spoken string), the approved mockup's script, `CONTEXT.md`, the repository's rules. A fresh review: no earlier review of this branch exists in `docs/reviews/`.
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6, 2 code-review agents + verify pass

Lengths below are in the picture's design units. One unit is 3 pixels in the file, and a Chat picture is 550 units wide, the width of Discord's own box for it.

## What was verified and how

| Check                               | Method                                                                                                                                                                            | Result                                                                                                                                                                                                |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types                               | `pnpm typecheck`                                                                                                                                                                  | Pass                                                                                                                                                                                                  |
| Lint                                | `pnpm lint`                                                                                                                                                                       | Pass (95 warnings, 2 infos, no error)                                                                                                                                                                 |
| Private terms                       | `node scripts/check-private-terms.mjs --range origin/main..HEAD`                                                                                                                  | Pass                                                                                                                                                                                                  |
| Full suite                          | Two parallel shards                                                                                                                                                               | 326 files, 8,362 passed, 1 expected fail                                                                                                                                                              |
| Tooling tests                       | `pnpm test:tooling`                                                                                                                                                               | 271 passed                                                                                                                                                                                            |
| Full browser walk                   | An untouched copy of HEAD                                                                                                                                                         | All 322 steps pass                                                                                                                                                                                    |
| CI on PR #690 at this HEAD          | `gh pr checks 690`                                                                                                                                                                | Every check that ran passed                                                                                                                                                                           |
| Text fit, with the app's real fonts | The real modules in headless Chrome, 104,412 layouts: all 231 picks of one to three metrics, both sizes, running and whole years, over invented reports in en-US, de-DE and fr-FR | Findings 1, 2 and 3. No text overlapped another, crossed a bar's edge or left the margins. The reports were chosen to be awkward, so the hit counts say nothing of how often a real channel meets one |
| Findings 1 to 5                     | `repro/picture-fit.test.ts` and `repro/panel-failures.test.ts`                                                                                                                    | 7 of 7 fail at HEAD                                                                                                                                                                                   |
| Findings 1 to 3, by eye             | Five pictures drawn by the real `drawYearImage` in Chrome, at HEAD and with `repro/fit.patch`                                                                                     | The faults show at HEAD, and are gone with the patch                                                                                                                                                  |
| The recommended fixes               | Applied in scratch copies                                                                                                                                                         | The repros go green, and all 74 tests of the branch's three test files stay green                                                                                                                     |
| New tests that can go red           | 14 rules broken one at a time in a scratch copy                                                                                                                                   | 6 turn a test red, 8 do not: finding 6                                                                                                                                                                |
| Printing with the panel open        | `Page.printToPDF` with 3 and with 11 cards, panel closed and open, in headless Chrome on macOS                                                                                    | The same page count both ways (1 and 2)                                                                                                                                                               |
| A theme change with the panel open  | Chrome, light to dark                                                                                                                                                             | The picture is drawn again                                                                                                                                                                            |
| Bundle                              | Read of an existing build                                                                                                                                                         | The panel is its own chunk, outside the first load                                                                                                                                                    |
| Not run                             | `test:evals` locally                                                                                                                                                              | Green in CI                                                                                                                                                                                           |
| Not run                             | Safari, Firefox, a real phone's share sheet, Discord                                                                                                                              | Not available here. The issue holds the last two as Nick's staging check                                                                                                                              |

**Overall:** The figures, changes, bars, events, privacy and keyboard behaviour hold. The picture's layout does not hold with three metrics: at ordinary figures it cuts a metric's name, and it can set totals too small to read. Fix findings 1, 2 and 6 before the merge. The patch for the first two has been run, and it closes finding 3 too.

## Approach decisions

- **Column widths:** a column asks for what its change, its label on two lines and its "Unavailable" need, and widths move through the existing `columnWidthsOf`. No second way to share width.
- **A total beside zero:** where the wider side of zero would set a total below 24 units, it runs over the whole column, in the two inks a total already has across its bar's end. This changes how such a picture looks next to the approved mockup, so Nick should see one before the merge.
- **A failed share:** only `AbortError` is silent. Every other rejection shows the approved message and offers "Save image".

## Confirmed Issues

### 1. A Chat picture of three metrics cuts a metric's name: "Average view durati…" — MEDIUM

- **Location:** `apps/web/src/year-image-block.ts:168-172`, `:195-201`, `:211-226`
- **Attribution:** introduced. The file is new in `bc886929`. The approved mockup's script shares widths the same way, but this is not among the limits the issue accepts.
- **Real-world trigger:** the creator ticks "Average view duration" beside the two metrics the panel opens with. Seen at 18,000,000 engaged views and $62,345.67 in en-US, 1,900,000 and US$6,789.10 in en-GB, and 190,000 and $678.90 in fr-FR.

**Evidence**

```ts
const needs = notes.map((note) =>
  note ? ruler.widthOf(note.text, note.styleOf(note.size)) + 1 : 0,
)
...
label: { lines: linesOf(ruler, metric.label, style, width, 2), style, ink: 'ink' },
```

**Failure mode:** a column's need counts its change alone. An average's change is short ("+0:14"), so its column gives width to the long changes beside it until its own label no longer fits on two lines, and `linesOf` cuts it with an ellipsis. The creator pastes a picture that reads "Average view durati…". The issue asks that no text is cut.

**Recommended fix:** `repro/fit.patch`, the parts in `columnsOf` and `widthInTwoLinesOf`. The label's narrowest two-line width joins the column's need, and where there is still not enough width the label shrinks instead of being cut.

**Remediation brief**

- **Design intent:** `columnsOf` lays out a block's metrics. Each column starts from its weight, and one that is short takes width from those with some to spare. An ellipsis is meant for the channel's name alone.
- **Full surface:** `year-image-block.ts`: the call to `columnWidthsOf` in `columnsOf`, the label's style in `columnsOf`, and the JSDoc of `columnWidthsOf`, which must then say that a label and an empty row count too. All of a block's columns go through here, in both sizes.
- **Must preserve:** changes of one size keep one size; labels of two sizes stand on one baseline; a very long currency still breaks its change before the percent (an accepted limit). `year-image-layout.test.ts` holds these.
- **Do not touch:** `linesOf` in `year-image-text.ts`, which the channel's name needs as it is.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts picture-fit`. The three "no metric name is cut" tests fail now and pass with `patch -p1 < docs/reviews/stillstats-688/repro/fit.patch`.

### 2. Net subscribers on both sides of zero shrinks its total, and revenue's with it, until neither can be read — MEDIUM

- **Location:** `apps/web/src/year-image-block.ts:256-259`, `:278-303`
- **Attribution:** introduced, in `bc886929`. The mockup's script does the same, and the issue does not accept it as a limit.
- **Real-world trigger:** a channel that lost about as many subscribers this year as it gained last year, with "Net subscribers" ticked beside the two opening metrics.

**Evidence**

```ts
return { toRight: right >= width / 2, room: (right >= width / 2 ? right : left) - inset * 1.9 }
...
const most = Math.min(lead ?? Number.POSITIVE_INFINITY, ...largest.slice(lead === null ? 0 : 1))
```

**Failure mode:** a total may use only the wider side of zero, which here is about half of a narrow column. The metrics after the first share one size, so revenue shrinks to match. At −12,000 after +13,000, both "−12,000" and "$43,215.50" are 7.7 units tall inside a bar about 100 tall, smaller than the 9-unit small print the issue already calls too small for Discord. At −1,200 after +1,300 both are 12.5, beside a first total of 36.

**Recommended fix:** `repro/fit.patch`, the parts in `totalSideOf` and its three callers. With the patch the −12,000 case draws both at about 20 units.

**Remediation brief**

- **Design intent:** a total stands from the zero line on its wider side, drawn in ink, then again inside its own bar in the bar's ink. That second pass already makes a total readable across its bar's end, so one that starts at the column's left edge needs no new drawing.
- **Full surface:** `year-image-block.ts`: `totalSideOf`, and its callers `largestTotalsOf`, `clearOf` inside `totalSizesOf`, and `totalMarksOf`. All must agree on whether a total runs across, or it is measured in one place and drawn in another. Update the JSDoc of `totalSideOf` with the change, and say there why 24.
- **Must preserve:** a total with 24 units or more beside zero stays where it is; the first metric's total is the largest; the others share one size. The tests "the first metric has the largest total" and "a year below zero draws to the left of the line at zero" hold these.
- **Do not touch:** the zero line's own marks, which stay beside the bars.
- **Proof:** the same command as finding 1. "a total is never set smaller than the 9 units of the small print" fails now (7.66) and passes with the patch.
- **Escalation:** Nick looks at one such picture, since it differs from the mockup.

### 3. A refused year can lose its "Unavailable" and its days, and shows a bare year — LOW

- **Location:** `apps/web/src/year-image-block.ts:368-377`
- **Attribution:** introduced, in `bc886929`.
- **Real-world trigger:** three metrics on Chat, a very large channel, and an earlier year whose read YouTube refused. Seen at 90,000,000 engaged views and $315,000 in en-US with "Average view duration" ticked. LOW because it needs all of these at once. Upgrade to MEDIUM if refused earlier years turn out to be common on staging.

**Evidence**

```ts
    for (let size = spec.row * 0.93; size >= spec.least; size -= 0.25) {
      const texts = rowTextsAt(ruler, columns, content, written, monoStyle(size))
      if (texts) return texts
    }
  }
  return []
```

**Failure mode:** when one text has no room at the smallest size, `rowTextsAt` answers null for every row, and `[]` drops every "Unavailable", every zero and every count of days. The row reads "2024" with nothing beside it, which looks like a year of nothing. It also breaks the function's own comment: "A year with no bar always says why".

**Recommended fix:** `repro/fit.patch`: the same column need as finding 1 also counts the width of an empty row's text at the smallest size. In the sweep above, no row lost its text with the patch.

**Remediation brief**

- **Design intent:** earlier totals are all shown or all left out, but a year with no bar always says why.
- **Full surface:** `columnsOf` in `year-image-block.ts`, as in finding 1. `rowTextsOf` stays as it is.
- **Must preserve:** the all-or-none rule for totals ("every earlier year shows its total or none does").
- **Do not touch:** `daysLeast` and `daysPlaceOf`, which a test sweeps over every bar length.
- **Proof:** the same command as finding 1. "a year whose read was refused says so beside it" fails now and passes with the patch.

### 4. A share the browser refuses with `InvalidStateError` says nothing and offers no file — LOW

- **Location:** `apps/web/src/YearImagePanel.tsx:128`, `:256-259`
- **Attribution:** introduced, in `bc886929`.
- **Real-world trigger:** the Web Share specification rejects with `InvalidStateError` while an earlier share is pending (https://www.w3.org/TR/web-share/). WebKit bug 216913 reports iOS 14 leaving a finished share pending until the page is loaded again (https://bugs.webkit.org/show_bug.cgi?id=216913). Whether a current iOS still does was not established. LOW, capped: upgrade to MEDIUM if, on staging on an iPhone, a second "Share" after a completed or cancelled one does nothing.

**Evidence**

```ts
return reason instanceof DOMException && ['AbortError', 'InvalidStateError'].includes(reason.name)
```

**Failure mode:** on a phone "Share" is the only button. When every share is refused this way, each press does nothing, no message shows, and "Save image" never appears. The issue asks that each failed share shows its message and leaves "Save image" working, and allows silence for a cancel alone.

**Recommended fix**

```diff
         if (way === 'copy') say(yearImageText.copied)
+        else setSaid(null)
       },
       (reason: unknown) => {
-        if (way === 'share' && isNoShare(reason)) return
+        if (way === 'share' && isCancelled(reason)) {
+          setSaid(null)
+          return
+        }
         setRefused(true)
```

```diff
-function isNoShare(reason: unknown): boolean {
-  return reason instanceof DOMException && ['AbortError', 'InvalidStateError'].includes(reason.name)
+function isCancelled(reason: unknown): boolean {
+  return reason instanceof DOMException && reason.name === 'AbortError'
 }
```

**Remediation brief**

- **Design intent:** a message belongs to one pick and to the newest press. A double press while the sheet is opening now sets the failure message behind the sheet, so the first share's end clears it. That is what the two `setSaid(null)` calls are for.
- **Full surface:** `YearImagePanel.tsx`: `send`, and `isNoShare` with its JSDoc, which names the pending share as a silent case and must stop doing so.
- **Must preserve:** a cancel shows nothing and sends no event; a success on a phone shows nothing; `navigator.share` still runs from the press. The phone tests in `year-image-panel.test.ts` hold these.
- **Do not touch:** the promise `copy` hands to `ClipboardItem`, which Safari needs inside the press.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts panel-failures`. "a share that never opens says so and offers the file" fails now and passes with the diff.

### 5. After one failed drawing, "Share image" stays dead on every year until a reload, and still counts as opened — LOW

- **Location:** `apps/web/src/YearImageButton.tsx:29-37`, `:51-64`
- **Attribution:** introduced, in `bc886929`.
- **Real-world trigger:** a drawing that fails once: no canvas, or no PNG from it. No ordinary way to meet that is known, so LOW, capped. Upgrade if GlitchTip shows "This browser gave no canvas" or "This browser made no file" from a real session.

**Evidence**

```tsx
      {openedOn && (
        <ChunkErrorBoundary>
          <Suspense fallback={null}>
```

**Failure mode:** the boundary has no `resetKey` and no key, so it stays failed. The "This view could not load" alert follows the creator to another year. A press there opens nothing, and still sends `year_report_image_opened`, which the README says is sent each time the panel opens.

**Recommended fix**

```diff
   const [openedOn, setOpenedOn] = useState<YearReportAnswer | null>(null)
+  const [opening, setOpening] = useState(0)
```

```diff
     setOpenedOn(report)
+    setOpening(opening + 1)
     track(yearImageOpenedEvent)
```

```diff
-        <ChunkErrorBoundary>
+        <ChunkErrorBoundary key={opening}>
```

**Remediation brief**

- **Design intent:** each opening starts afresh, so each gets its own boundary. A chunk that failed to load stays failed until a reload, and its alert with "Reload" is right.
- **Full surface:** `YearImageButton.tsx` alone. On the year where it failed, the button stays inert until the year changes or the page reloads, because `openedOn` still holds that report. The alert's "Reload" covers that.
- **Must preserve:** focus returning to the button on close; another year or channel closing the panel; the alert on a first failure ("a picture the browser cannot make leaves the page standing").
- **Do not touch:** `usePicture`'s `throw`, which is the branch's deliberate way to show the app's own message.
- **Proof:** the same command as finding 4. "after a drawing that failed, another year opens the panel again" fails now and passes with the diff.

### 6. Several of the picture's and the panel's rules have no test that can fail — MEDIUM

- **Location:** `apps/web/src/year-image-layout.test.ts:12-44`, `apps/web/src/year-image-panel.test.ts`, `apps/site/test/screenshot/browser-walk.ts:8421`
- **Attribution:** introduced, in `bc886929`.
- **Real-world trigger:** findings 1 to 3 shipped under a green suite whose test is named "no text of a picture overlaps or is cut".

**Evidence:** the first row is findings 1 to 3, and the last was probed in Chrome. Each other rule was broken alone in a scratch copy, and all 74 tests stayed green.

| Rule with no test that can fail                                                      | What to add                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No label is cut, no total is unreadable, a refused year says why, with three metrics | Bring the cases of `repro/picture-fit.test.ts` into `year-image-layout.test.ts`, with its measured letter widths. With the present ruler, one width for every letter, the three label cases of that file pass, and `picks` never sets an average beside a count and revenue |
| A message belongs to the newest press (`YearImagePanel.tsx:116`)                     | Two copies of one pick that settle in the other order                                                                                                                                                                                                                       |
| A change of theme draws again (`:98-103`)                                            | In the walk, switch the scheme with the panel open and check that the preview's `src` changes. This was run by hand in Chrome and works                                                                                                                                     |
| `InvalidStateError` (`:258`)                                                         | The repro of finding 4                                                                                                                                                                                                                                                      |
| "Save image" on a drawing that then fails (`:141-143`)                               | Press it on a held drawing, fail that drawing, and check that no file and no event leave                                                                                                                                                                                    |
| The fonts' wait ends (`year-image-draw.ts:97-105`)                                   | `document.fonts.load` that never settles, with fake timers                                                                                                                                                                                                                  |
| No PNG, and no canvas (`year-image-draw.ts:45`, `:85`)                               | `toDataURL` answering `data:,`, and `getContext` answering null. The first was broken and stayed green, the second was read, since the only test that calls `drawYearImage` mocks it                                                                                        |
| A total that would end at its bar's end steps back (`year-image-block.ts:288-296`)   | A total whose bar ends inside its last figure                                                                                                                                                                                                                               |
| The part of a total inside its bar is in the bar's ink (`year-image-block.ts:323`)   | Check the ink of the mark with `within`                                                                                                                                                                                                                                     |
| The page does not scroll sideways with the panel open (`browser-walk.ts:8421`)       | Compare `document.documentElement.scrollWidth` with the window's width on its own. The present filter drops an element whose `overflow-x` is `visible`, and the page's is. A 3,000px box put on the page in Chrome was not caught                                           |

**Failure mode:** a later change can break any of these with every check green.

**Recommended fix:** the right-hand column, one commit for each file.

**Remediation brief**

- **Design intent:** pure layout is tested through a stand-in ruler, the panel in happy-dom with the drawing mocked, and real pixels in the walk alone. Keep each new test at the cheapest of the three that can see its rule.
- **Full surface:** the three files above, and a new `apps/web/src/year-image-draw.test.ts`. The comment at `year-image-layout.test.ts:12-14` says the walk shows the real fonts' widths, but no step checks fit: correct it. The name of the test at `year-image-panel.test.ts:525` claims "a drawing left behind lands nowhere", which it cannot see, since the panel is already closed. The test at `:358` holds that rule, so drop the claim from the name.
- **Must preserve:** no real waits in `pnpm test` (`.claude/rules/testing.md`).
- **Do not touch:** the 74 present tests' assertions.
- **Proof:** break each rule as its row says and watch its new test go red, then restore it.

## Needs Further Investigation

None beyond the two staging checks: finding 4's second share on an iPhone, and the issue's own paste into Discord and share from a phone.

## Reviewed and Dismissed

- "Every year through Dec 28" on a picture with one year: the approved mockup draws the same line.
- A narrow desktop window gets "Share" or its missing message, and a wide phone gets "Copy image": the mockup picks the way out by the same 40rem width.
- The walk leaves requests held when a step fails: `withFlags` disables `Fetch` in its own `finally`.
- Printing with the panel open cuts the page short: the PDF has the same page count open and closed. Browsers with inset scrollbars were not tried.
- A `ClipboardItem` that throws at once leaves no message: no browser the app's build targets was found that does so.
- A slow first "Share" outlasts the browser's press: it shows the approved failure message and "Save image", which is the designed end.
- A failed drawing on a later pick takes the whole panel down: deliberate, and a test states it.
- The small print names a year whose bars are all zero: it shares `viewCountChangesOn` with the page's own note, so the two agree.
- The German description's `not.toContain('..')` checks only an absence: it goes red when the rule it states, one full stop, breaks.
- A blank channel name: `channelTitleOf` falls back to the channel's ID.

## Minor / nits

- `year-image-block.ts:252`: the one-unit least width of a bar always grows to the right, so a year just below zero draws on the far side of the line.
- `year-image-text.ts:99-101`: a word too long for a line always starts a new one, so "My" before a long name with no spaces stands alone.
- `year-image-draw.ts:66`: the ellipsis of a cut right-to-left name lands at its start.
- `YearImagePanel.tsx:233`: the fallback after `??` cannot run, as the effect sets the drawing before any press.
- `YearImageButton.tsx:53`: nothing shows that a press was taken while the panel's code loads on a slow connection.

## Test quality

Tests added: 74 across three new files, and two steps in the browser walk. Run against `$BASE`: not done, since every module they import is new and an import error proves nothing. Rules were broken at HEAD instead: 6 of 14 turned a test red. Removal tests found: 0. Tautologies found: 0, but one walk check cannot fail and one test name claims more than it sees (finding 6).

## Before opening the PR

- **CI readiness:** PR #690 is open and green at this HEAD.
- **Commit hygiene:** commit this folder. `repro/` holds two test files, their config and `fit.patch`, and none of it runs in `pnpm test`.
- **Likely reviewer asks:** a picture of finding 2's fix, since it departs from the mockup.

## Verdict

**Not ready to merge.** The gate is findings 1, 2 and 6 (MEDIUM). Finding 3 closes with the same patch as 1 and 2. Findings 4 and 5 (LOW) can follow, but both fixes are a few lines and already tried. No finding is CRITICAL or HIGH: every figure, change and bar matched the page's own.

## Remediation (2026-12-25)

| Finding    | Commit                                                                                                                                 | Proof                                                                                                                                                                               | Comments added                                                                  | Verify verdict      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `76474930` stillstats#688 pre-PR review 1 finding 1 and pre-PR review 2 finding 1: A Chat picture of three metrics cut a metric's name | red to green: the three "no metric name is cut" tests of `repro/picture-fit.test.ts`, and "a metric between two long changes keeps its whole name" in `year-image-layout.test.ts`   | 1 JSDoc and 1 rewritten. In the test, 2 JSDoc and the Limits header rewritten   | proved by execution |
| 2 (MEDIUM) | `a24a10fe` stillstats#688 pre-PR review 1 finding 2: Net subscribers on both sides of zero shrank the totals until none could be read  | red to green: "a total is never set smaller" of `repro/picture-fit.test.ts`, and "no total is smaller than the small print" in `year-image-layout.test.ts`                          | 1 JSDoc and 1 rewritten, as the brief asks. In the test, 1 JSDoc and 1 line     | proved by execution |
| 3 (LOW)    | `2a7d7e02` stillstats#688 pre-PR review 2 finding 2: An earlier year lost its part-year days, its "Unavailable" or its zero            | closed with that finding. "a year whose read was refused says so beside it" passes                                                                                                  | see review 2                                                                    | proved by execution |
| 6 (MEDIUM) | `5819f11a` (layout), `25958f29` (panel), `78931a6a` (drawing), `d22d449c` (walk)                                                       | each rule of the table broken alone turns its new test or walk step red, and all pass as the code stands. The table's first row came with findings 1 and 2 and review 2's finding 2 | 1 Limits header in the new file. The walk's header and 1 step comment rewritten | proved by execution |
| 4, 5 (LOW) | not worked                                                                                                                             | outside this pass by its brief. Their repros still fail                                                                                                                             | none                                                                            | deferred            |

**Finding 1 leaves out one step of `repro/fit.patch`,** the label that shrinks when no width is left. Nothing reaches it: with the measured widths the widest label needs 88 units on two lines, and the narrowest column starts at 115 and never gives away what it needs.

**Finding 2 keeps one case where it was.** Where every year is below zero, a total still ends at the line at zero, since running across the column would give it no more width. The patch would have moved it to the left edge. The 24 units have no source in the review, so the reason in the code, near the size of the year on the same row, is this pass's own reading.

**Finding 6's `InvalidStateError` row has another test than the one it names.** The repro asks for the fix of finding 4, which this pass leaves open, so it would be red. The new test checks that a second press while the sheet is open leaves no message once that share is done, which holds before and after that fix.

**For Nick:** a picture of finding 2 still needs his look, since it differs from the mockup.

At `d22d449c`: `pnpm typecheck`, `pnpm lint` (95 warnings and 2 infos, the counts of review 1) and `node scripts/check-private-terms.mjs --range origin/main..HEAD` pass. The full suite passes in two shards (327 files, 8,381 tests, and 1 expected failure), and so does `pnpm test:tooling` (271 tests). The whole `pnpm test:browser` passes (322 steps). `pnpm test:evals` was not run. Local runs used Node 26.3.0, while the repository pins 24.

**The two layouts compared.** 20,000 invented reports, each in both sizes, through the layout of `bc886929` and of `2a7d7e02`, with the measured letter widths. The reports are awkward on purpose, so a count says a case is reachable and not how often a real channel meets it.

| Of 40,000 pictures                         | Before | After |
| ------------------------------------------ | ------ | ----- |
| A metric's name is cut                     | 168    | 0     |
| A part year's days are missing             | 216    | 3     |
| "Unavailable" is missing                   | 113    | 4     |
| A zero is missing                          | 96     | 1     |
| A total is smaller than 9 units            | 20     | 2     |
| Two texts overlap, or one is past a margin | 0      | 0     |

Both totals still under 9 units are revenue of ten digits in Uzbek som beside two other metrics, with no line at zero.

In headless Chrome with the app's real fonts, 12,000 other invented pictures at `2a7d7e02` held no cut name, no overlap, nothing past a margin and no total under 9 units.

No fix was critical or high, and each has an executed proof, so no verify agent ran. The comparison above stands in for the differential run over the layout.
