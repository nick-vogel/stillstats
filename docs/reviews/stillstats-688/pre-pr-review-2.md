# Pre-PR review: stillstats#688 Share the Year report as an image (adversarial)

**Branch:** `stillstats-688-year-report-image` vs `origin/main` (merge-base `e7aa953f95391e242ce5214ec41248e8ec52de2f`)
**Reviewed at:** HEAD `de6372a60173951e08f938b550ab3e01e3515397` (stillstats#688 pre-PR review 1), no uncommitted changes, 26 files total, +4063 / −26
**Reviewed against:** stillstats#688, `AGENTS.md` and `.claude/rules/`. The prior review doc was not read, as this pass attacks the code alone.
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6 (effort not shown to the session), adversarial pass

## What was verified and how

"Real fonts" means the branch's own `year-image*.ts`, bundled into a temporary folder and run in headless Chrome with the three shipped font files. The fuzz reports are random, so their counts show that a case is reachable. They are not a rate among real channels.

| Check                                              | Method                                                            | Result                                                                          |
| -------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Setup: the branch's Year report and landing suites | vitest on `apps/web/src/year-*.test.ts` and `landing.test.ts`     | 189 of 189 pass                                                                 |
| Setup: web type check                              | `pnpm --filter @creator-analytics/web typecheck`                  | passes                                                                          |
| Attack 1: awkward years in en-US and US dollars    | real fonts, 2 shards of 4,000 random reports, each in both sizes  | Broke: findings 1 and 2                                                         |
| Attack 2: 16 locales and every revenue currency    | real fonts, 1 shard of 4,000 random reports, each in both sizes   | Broke the same two ways. No overlap, and nothing past a margin                  |
| Attack 3: how large a channel meets the cut label  | real fonts, 96 three-metric Chat pictures over 6 sizes of channel | 14 of 96 cut, all at 10 million engaged views or more                           |
| Attack 4: a drawing that fails, then another year  | happy-dom repro                                                   | Broke: finding 3                                                                |
| Attack 5: a phone on its side                      | happy-dom repro at 844 by 390                                     | Broke: finding 4                                                                |
| Attack 6: two taps on Share, the first one failing | happy-dom repro                                                   | Broke: finding 5                                                                |
| Attack 7: two boxes ticked in one frame            | happy-dom                                                         | Held                                                                            |
| Attack 8: odd channel names                        | real fonts, 11 names in both sizes, with one and two metrics      | Held, 44 of 44                                                                  |
| Attack 9: a root theme that overrides the system's | real drawing, pixels read back                                    | Held                                                                            |
| Attack 10: the panel's code in the first load      | the built `apps/web/dist`                                         | Held                                                                            |
| Attack 11: exact file size                         | real drawing                                                      | Held                                                                            |
| The recommended fixes                              | each applied to a temporary copy, never to the tree               | the 7 repro tests and the existing Year report suites pass together, 185 of 185 |
| Browser walk, a real phone, Discord                | not run in this pass                                              | see Reviewed and Dismissed                                                      |

**Overall:** The figures, changes and bars come from the page's own cards, and no text overlapped in any fuzzed picture. Two promises about the picture's text do not hold: a metric's label can be cut with an ellipsis, and an earlier year can lose the words that explain its missing or short bar. Both are fixed in `year-image-block.ts` and should be fixed before the PR merges. The three panel breaks are small and can follow.

## Confirmed Issues

### 1. A Chat picture of three metrics cuts a metric's label with an ellipsis — MEDIUM

- **Location:** `apps/web/src/year-image-block.ts:211` (`columnWidthsOf`), seen at `:201`
- **Attribution:** introduced. `git log --oneline -S'columnWidthsOf' e7aa953f..HEAD` names `bc886929` (stillstats#688 Add the Year report's Share image button, its panel and the picture it makes), and the file does not exist on the base.
- **Real-world trigger:** the creator of a large channel keeps the two opening metrics and ticks "Average view duration" or "Average view percentage". In the en-US grid of attack 3, the label was cut in 14 of 96 pictures, 4 of 16 at 10 million engaged views and 10 of 16 at 30 million, and in none of the 64 at 3 million or fewer. Longer number formats reach it sooner: the mixed-locale shard cut one at 386,070 views, in es-ES with revenue in MKD. MEDIUM is the ceiling for a display fault.

**Evidence**

```ts
const need = needs[index] ?? 0
const kept = Math.max(need, index === 0 ? room * firstLeast : 0)
return { width, short: Math.max(0, need - width), spare: Math.max(0, width - kept) }
```

**Failure mode**: with engaged views down 6,914,000 (−40.0%) and revenue down $22,815.94 (−35.5%), the middle column gives up its width to its neighbours' changes, and its label is drawn as "Average" over "view durati…". The ticket's criterion is that no text is cut, and only a long channel name may end in an ellipsis. Its accepted limits name a broken change line and left-out earlier totals, never a label.

**Recommended fix**: a column keeps the width its label needs on two lines.

```diff
-  const widths = columnWidthsOf(room, spec, needs)
+  const labelNeeds = metrics.map(({ label }, index) =>
+    twoLineWidthOf(ruler, label, bodyStyle(spec.label[index === 0 ? 0 : 1])),
+  )
+  const widths = columnWidthsOf(room, spec, needs, labelNeeds)
```

```diff
-function columnWidthsOf(room: number, spec: BlockSpec, needs: number[]): number[] {
+function columnWidthsOf(
+  room: number,
+  spec: BlockSpec,
+  needs: number[],
+  labelNeeds: number[],
+): number[] {
```

```diff
-    const kept = Math.max(need, index === 0 ? room * firstLeast : 0)
+    const kept = Math.max(need, labelNeeds[index] ?? 0, index === 0 ? room * firstLeast : 0)
```

```diff
+function twoLineWidthOf(ruler: Ruler, label: string, style: TextStyle): number {
+  const words = label.split(' ')
+  const wide = (some: string[]) => ruler.widthOf(some.join(' '), style)
+  const breaks = words.map((_, at) => Math.max(wide(words.slice(0, at)), wide(words.slice(at))))
+  return Math.min(...breaks) + 1
+}
+
 function sumOf(numbers: number[]): number {
```

**Remediation brief**

- **Design intent:** each column starts from its weight, then one whose change does not fit on one line takes width from columns with some to spare. A change that still does not fit shrinks to `spec.least`, then breaks before its percent. That fallback is accepted in the ticket, so the label must win the width and the change must take the fallback.
- **Full surface:** `apps/web/src/year-image-block.ts:168-172` (the call), `:211-226` (`columnWidthsOf`, its one definition, with one caller) and `:201` (the label's two lines). `needs` also scales the changes at `:178-181`, so the label's width stays a separate list.
- **Must preserve:** `needs` holds the changes' widths alone. The first column keeps `firstLeast` of the room. The widths still add up to `room`, since the same `moved` is given and taken. `apps/web/src/year-image-layout.test.ts` pins the rest.
- **Do not touch:** `linesOf` in `year-image-text.ts`, whose ellipsis is right for the channel's name.
- **When the fix itself falls short:** if labels and changes together need more than the room, the changes give way through the fallback above. With the fix, no label was cut in the two shards rerun with real fonts (en-US seed 1 and the mixed-locale one, 8,000 reports).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . adversarial-fit -t "a label is never cut"` fails now and must pass after. Its amounts are ten times those that broke in Chrome, since the test's ruler runs narrower than the real fonts.

### 2. An earlier year loses its part-year days, its "Unavailable" or its zero — MEDIUM

- **Location:** `apps/web/src/year-image-block.ts:368` (`rowTextsOf`) and `:448` (`daysPlaceOf`)
- **Attribution:** introduced in `bc886929`, by the same evidence as finding 1.
- **Real-world trigger:** a channel that started partway through 2025 and has not gained subscribers on balance picks "Net subscribers" alone. With −1 in 2026 and 0 in 2025, the 2025 row holds nothing but its year. The "Unavailable" half needs YouTube to have refused one earlier year while net subscribers sit on both sides of zero in a three-metric Chat. In the two en-US shards, 33 of 6,290 pictures of a channel with a part year lost the days. Net subscribers are over-represented there, so read that as reachable and rare.

**Evidence**

```ts
for (let size = spec.row * 0.93; size >= spec.least; size -= 0.25) {
  const texts = rowTextsAt(ruler, columns, content, written, monoStyle(size))
  if (texts) return texts
}
...
return []
```

**Failure mode**: `daysPlaceOf` looks only past a bar or inside it, never to the left of zero. When zero stands at the column's right edge, neither has room, so `rowTextsAt` answers null at every size and `rowTextsOf` answers an empty list, which drops every text of every earlier row. The reader sees 2025 with no bar, no "0" and no "203 of 273 days". The function's own comment promises that a year with no bar always says why. The ticket says the days follow the page's rules, with net subscribers below zero and a part year both named.

**Recommended fix**: let the days stand to the left of zero, and let a row with no bar go as small as the days already may.

```diff
-    for (let size = spec.row * 0.93; size >= spec.least; size -= 0.25) {
+    const least = written ? spec.least : daysLeast
+    for (let size = spec.row * 0.93; size >= least; size -= 0.25) {
```

```diff
-      const room = { column, bar, after: Math.max(column.zero, bar?.to ?? 0) + 8, inside: 0 }
+      const room = {
+        column,
+        bar,
+        before: Math.min(column.zero, bar?.from ?? column.zero) - 8,
+        after: Math.max(column.zero, bar?.to ?? 0) + 8,
+        inside: 0,
+      }
```

```diff
       else if (place.x >= column.zero) room.after = Math.max(room.after, end)
+      else room.before = Math.min(room.before, place.x - 10)
```

```diff
   bar: { from: number; to: number } | null
+  before: number
   after: number
   inside: number
```

```diff
-    for (const { column, bar, after, inside } of rooms) {
+    for (const { column, bar, before, after, inside } of rooms) {
```

```diff
       if (bar && x >= Math.max(inside, bar.from + inset)) return { x, style, ink: 'ink' }
+      if (before - wide >= column.x) return { x: before - wide, style, ink: 'inkSoft' }
```

**Remediation brief**

- **Design intent:** every earlier year shows its total or none does. When they do not fit, the totals go first, and what must stay is the reason a bar is missing or short: a zero, "Unavailable", or the days of a part year.
- **Full surface:** `apps/web/src/year-image-block.ts:368-377` (`rowTextsOf`), `:391-411` (`rowTextsAt`), `:434-439` (`RowRoom`), `:445` (`daysLeast`, a module constant that `rowTextsOf` now reads too) and `:448-464` (`daysPlaceOf`).
- **Must preserve:** a place past the bar or inside it is still tried first at each size, so pictures that fit today do not move. Totals never go under `spec.least`. The smaller block of a Story leaves the days to the block above (`minor`). `apps/web/src/year-image-layout.test.ts`, "a year with part of its days says how many beside a bar of any length", pins the days.
- **Do not touch:** `totalPlaceOf`, which already tries the left of zero.
- **When the fix itself falls short:** one narrow case stays. In a three-metric Chat with zero near the middle of the net subscribers column, "Unavailable" can still find no room at size 8. With the fix, the two shards rerun with real fonts lost it in 3 of 16,000 pictures and lost the days in none. If that case is to close too, the text needs a place over the zero line, which is a design choice for Nick.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . adversarial-fit -t "says"` runs three tests that fail now and must pass after.

### 3. After the picture fails to draw, "Share image" stays broken on every other year — LOW

- **Location:** `apps/web/src/YearImageButton.tsx:52`
- **Attribution:** introduced in `bc886929`. The boundary is the app's own, used here with no `resetKey`.
- **Real-world trigger:** a browser that gives no canvas or refuses the PNG, such as one short of memory. No common path is known. The alert offers "Reload", which recovers.

**Evidence**

```tsx
{openedOn && (
  <ChunkErrorBoundary>
```

**Failure mode**: the boundary keeps its error for as long as `openedOn` is set. On another year the alert still stands beside the heading. A press on "Share image" opens nothing, and it sends `year_report_image_opened` for a panel that never opened.

**Recommended fix**

```diff
-        <ChunkErrorBoundary>
+        <ChunkErrorBoundary resetKey={`${channel} ${report?.selected.year}`}>
```

**Remediation brief**

- **Design intent:** the panel belongs to the report it opened on, and another year or channel closes it. Its error should go the same way. `report` is null while the next one is read, so the key changes even between two channels of one name.
- **Full surface:** `apps/web/src/YearImageButton.tsx:52` alone. Precedent: `apps/web/src/ChannelSummaryFigures.tsx:274` and `apps/web/src/App.tsx:1764`.
- **Must preserve:** the page stands and "Reload" is offered on the year that failed (`apps/web/src/year-image-panel.test.ts`, "a picture the browser cannot make leaves the page standing").
- **Do not touch:** `ChunkErrorBoundary` itself, which other screens share.
- **When the fix itself falls short:** a panel chunk that a deploy removed fails again on the next render, since `lazy` keeps its rejection. The alert then stays, and "Reload" is the right way out.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . adversarial-panel -t "after a drawing fails"`

### 4. A phone held sideways has no "Share" — LOW

- **Location:** `apps/web/src/YearImagePanel.tsx:106`
- **Attribution:** introduced in `bc886929`.
- **Real-world trigger:** a creator turns the phone on its side, 844 by 390 pixels, and opens the panel, or turns it while the panel is open. "Copy image" and "Save image" stand in for "Share", so the picture still gets out, which is why this is LOW.

**Evidence**

```ts
const way: Way = useWideViewport() ? 'copy' : 'share'
```

**Failure mode**: the ticket says a phone that can share a file has "Share". The code decides by width alone, and a phone on its side is wider than 40rem.

**Recommended fix**: treat a touch screen that is short and can share as a phone.

```diff
-  const way: Way = useWideViewport() ? 'copy' : 'share'
   const [can] = useState(() => ({ copy: canCopy(), share: canShare() }))
+  const [touch] = useState(() => window.matchMedia('(pointer: coarse)').matches)
+  const wide = useWideViewport()
+  const tall = usePickerPanel()
+  const way: Way = wide && (tall || !touch || !can.share) ? 'copy' : 'share'
```

```diff
-import { useWideViewport } from './wide-viewport.ts'
+import { usePickerPanel, useWideViewport } from './wide-viewport.ts'
```

**Remediation brief**

- **Design intent:** a computer copies and saves, and a phone shares. `pickerPanelQuery` in `apps/web/src/wide-viewport.ts` already tells a phone held sideways from a computer by its height.
- **Full surface:** `apps/web/src/YearImagePanel.tsx:17` and `:106-107`. `way` also decides the message (`:147`) and the buttons (`:199-208`), which follow it.
- **Must preserve:** a computer in a short window, or at 200% zoom, keeps "Copy image", which is why the pointer is read. A tablet with 40rem of height keeps "Copy image" too.
- **Do not touch:** `useWideViewport`, which other screens lay out by.
- **When the fix itself falls short:** a sideways phone that cannot share a file keeps today's "Copy image" and "Save image".
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . adversarial-panel -t "a phone on its side"`

### 5. A second tap on "Share" hides the message when the first share fails — LOW

- **Location:** `apps/web/src/YearImagePanel.tsx:116`
- **Attribution:** introduced in `bc886929`.
- **Real-world trigger:** a double tap on "Share" on a phone whose share sheet then fails. The double tap is ordinary and the failure is rare. "Save image" still appears.

**Evidence**

```ts
const say = (text: string) => press === presses.current && setSaid({ of: wanted, text })
```

**Failure mode**: the browser refuses the second share with `InvalidStateError`, which rightly says nothing. That press is still the newest, so when the first share fails, its approved message is dropped. The ticket says each failed share shows its message.

**Recommended fix**: a message gives way only to one from a later press, not to a later press that said nothing.

```diff
   const presses = useRef(0)
+  const spoken = useRef(0)
```

```diff
-    const say = (text: string) => press === presses.current && setSaid({ of: wanted, text })
+    const say = (text: string) => {
+      if (press < spoken.current) return
+      spoken.current = press
+      setSaid({ of: wanted, text })
+    }
```

**Remediation brief**

- **Design intent:** a message belongs to the pick it was said of, and an older press never speaks over a newer one. The doc comment at `apps/web/src/YearImagePanel.tsx:89-94` says "to the newest press" and needs the new rule.
- **Full surface:** `apps/web/src/YearImagePanel.tsx:89-94`, `:110` and `:112-133`.
- **Must preserve:** a cancelled share says nothing. A pick clears the message, which `said?.of === wanted` at `:147` does.
- **Behaviour that changes on purpose:** with two copies pending on one pick, the first to end may speak before the second. Before, it stayed silent.
- **Do not touch:** `isNoShare`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-688/repro/vitest.config.ts --root . adversarial-panel -t "a second tap on Share"`

## Reviewed and Dismissed

- held: text over text, or text past a margin. No case in 24,000 real-font pictures over three shards, 16 locales and every revenue currency.
- held: odd channel names. An empty name, spaces only, Arabic, Hebrew, Thai, 200 letters with no space, combining accents, joined emoji, a line break and a zero-width space all stayed inside the margins and within two or three lines, 44 of 44 pictures.
- held: two boxes ticked in one frame never pass three metrics.
- held: `data-theme="dark"` on a light system draws the dark ground, and the glow fades to the ground in both themes.
- held: the drawn Chat file is 1650 by 1050 pixels and the Story file 1080 by 1920.
- held: the panel's text is in the `YearImagePanel` chunk alone, and none of the scripts `apps/web/dist/index.html` names holds it.
- cleared: a figure, change or bar that differs from the page. `apps/web/src/year-image.ts:141`, every one is read from `yearCardsOf`, which the page's cards use.
- cleared: the no-revenue sentence drawn as a total. `apps/web/src/year-image.ts:75` and `:96`, revenue is neither ticked nor offered in a year with no figure for it.
- cleared: revenue as the large metric beside another. `apps/web/src/year-image.ts:140-144`, it is always placed last.
- cleared: the preview blocked by the content security policy. `packages/visual-system/src/content-security-policy.ts:29`, `img-src` allows `data:`.
- cleared: the report read again while the panel is open. `apps/web/src/ControlsBar.tsx:42`, `onBounds` changes only with the channel.
- cleared: a share refused because the fonts outlasted the tap. `apps/web/src/YearImagePanel.tsx:127-131`, the refusal shows its message and "Save image".
- cleared: an event that names a metric or a figure. `apps/web/src/year-image.ts:190`, it carries the size and a count.
- not run: the browser walk (`pnpm test:browser`). It drives the whole app as one script, and this pass drove Chrome on the picture's code alone. The branch's CI run is green.
- not run: a real phone's share sheet, Safari's clipboard and Discord's preview. None is available here, and the ticket has Nick try a phone and Discord on staging.

## Verdict

Five proven breaks: 2 MEDIUM and 3 LOW. Findings 1 and 2 block the merge. Findings 3, 4 and 5 are follow-ups.

## Remediation (2026-12-25)

| Finding       | Commit                                                                                                                                 | Proof                                                                                                                                                                                                                                 | Comments added                                 | Verify verdict      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------- |
| 1 (MEDIUM)    | `76474930` stillstats#688 pre-PR review 1 finding 1 and pre-PR review 2 finding 1: A Chat picture of three metrics cut a metric's name | red to green: "a label is never cut" of `repro/adversarial-fit.test.ts`, and "a metric between two long changes keeps its whole name" in `year-image-layout.test.ts`                                                                  | see review 1                                   | proved by execution |
| 2 (MEDIUM)    | `2a7d7e02` stillstats#688 pre-PR review 2 finding 2: An earlier year lost its part-year days, its "Unavailable" or its zero            | red to green: the three "says" tests of `repro/adversarial-fit.test.ts`, two new reports in the "no text of a picture overlaps or is cut" cases, and "a refused year between two long changes says so" in `year-image-layout.test.ts` | 0 new, 5 JSDoc rewritten. In the test, 2 lines | proved by execution |
| 3, 4, 5 (LOW) | not worked                                                                                                                             | outside this pass by its brief. Their repros still fail                                                                                                                                                                               | none                                           | deferred            |

**Finding 1 is one defect with review 1's finding 1,** so one commit closes both. The changes still scale by their own widths alone, as this brief asks.

**Finding 2 does not follow the recommended diff word for word.** The diff tried the left of zero in the same pass as today's places. In the comparison below, that moved 348 of the 40,000 pictures though they had room for every text, which the brief's own Must preserve rules out. The first pass is now the old one, unchanged, and only a picture in which it finds no room takes the wider pass, with the diff's places and sizes. "a year's days stand before zero only where they have no room past it" goes red with the diff as written.

**Still open, as the brief says:** with zero near the middle of a narrow column, "Unavailable" can find no room even at size 8, and the row's other words go with it. A place over the line at zero is a design choice for Nick.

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

## Approach decisions

- **Column widths:** a column keeps the width of its change on one line, its label on two, and "Unavailable" beside zero, through the existing `columnWidthsOf`, as review 1 decided.
- **An earlier year's words:** places and sizes that a picture uses only for want of room go in a second pass (`tight` in `rowTextsOf`), so a picture that fits never moves.
