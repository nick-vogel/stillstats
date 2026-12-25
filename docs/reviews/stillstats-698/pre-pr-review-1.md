# Pre-PR review: stillstats#698 Add RPM to the Year report's metrics

**Branch:** `stillstats-698-year-report-rpm` vs `origin/main` (merge-base `55882783`, "Merge pull request #696 from nick-vogel/stillstats-695-share-image-order")
**Reviewed at:** HEAD `a9cce417` ("stillstats#698 Add RPM to the Year report's metrics") + 0 files with uncommitted changes, 0 untracked files, 26 files total, +5,221 / −171, of which 4,133 lines are the generated `0058_snapshot.json`
**Reviewed against:** stillstats#698 (it has no comments), the repository's rules, `CONTEXT.md`, ADR 0013, and the approach decisions in `docs/reviews/stillstats-677/`, `-679/`, `-688/` and `-695/`. Run with `--fresh`; no earlier review of this branch exists.
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6, 2 code-review agents + verify pass

## What was verified and how

| Check                                 | Method                                                                                                                                        | Result                                                                                                                                                           |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types and lint                        | `pnpm typecheck`, `pnpm lint`                                                                                                                 | Pass. Lint: 100 warnings, 2 infos, no error. `apps/web/src`, `apps/api/src` and `packages` have 72 warnings at the merge-base and at HEAD                        |
| Private terms                         | `node scripts/check-private-terms.mjs`, alone and with `--range origin/main..HEAD`, and the newer script on `origin/main` over the same range | Exit 0 each time                                                                                                                                                 |
| Full suite                            | `pnpm exec vitest run` in two parallel shards, Postgres included                                                                              | 8,559 passed, 2 expected fails                                                                                                                                   |
| Tooling and eval suites               | `pnpm test:tooling`, `pnpm test:evals`                                                                                                        | 277 and 133 passed                                                                                                                                               |
| First-load budget                     | `apps/web/test/initial-javascript.test.ts`, in the suite                                                                                      | Pass, and the budget is not changed                                                                                                                              |
| Browser walk                          | The whole walk in a scratch checkout of HEAD                                                                                                  | All 328 steps pass, the 12-metric page at three widths in both modes and the 12-metric print on A4 and Letter among them                                         |
| Browser walk in three parts           | The same checkout, with steps skipped by part                                                                                                 | Two summary-screen steps after the Year report's failed. They fail the same way at the merge-base when split, and pass in the whole walk, so the split caused it |
| The other eleven metrics              | One agent compared cards and image at the merge-base and at HEAD over 350 random reports in 3 locales, the switch alternating                 | All 11,550 comparisons are identical, net subscribers' reworked change line among them                                                                           |
| RPM in any place of the image         | The layout test's own rules, with RPM first, second and third beside every ordered pair of eight other metrics, both sizes                    | No overlap and no cut text. One equality rule fails for an order without RPM at the merge-base too (see Dismissed)                                               |
| RPM in any place, second method       | One agent drew 20,800 pictures: every order of one to three of eight metrics, over all the test's reports and four harsher ones               | No overlap, no cut text, nothing past a margin. Letter widths come from the test's ruler                                                                         |
| Migration                             | Snapshots 0057 and 0058 compared by script; the migration test in Postgres; the migration tests with 0058 altered                             | Only the ids and the one check differ. The "unchanged" and "release before" tests go red when 0058 truncates the table or drops a name                           |
| Analytics queries                     | No file of the gateway is in the diff; the unedited query-count test passes                                                                   | No query is added. The revenue read has held all three amounts under the same cache key since the first public commit                                            |
| The two metric lists                  | A name added to the API types alone, then `tsc` in `apps/api`                                                                                 | The type check fails, so the lists cannot drift apart unseen                                                                                                     |
| The en dash for a screen reader       | A page test on a scratch copy, before and after the fix below                                                                                 | Red, then green: issue 1                                                                                                                                         |
| New tests against the base            | The nine changed or new test files at the merge-base, then again with a naive RPM added there                                                 | See Test quality                                                                                                                                                 |
| Merge with `origin/main` (`8365522e`) | `git merge-tree`                                                                                                                              | No conflict, and `main` has no migration 0058                                                                                                                    |
| Not run                               | A real screen reader, Safari, a real phone, real Google figures, the deployed API                                                             | Not available here                                                                                                                                               |

**Overall:** RPM does what the ticket asks: the figure, the change, the bars, the image and its spoken description all follow the Settings switch, and no other metric moved. No defect of medium severity or higher was found. One low accessibility gap and seven comments are left. The branch can open its PR.

## Approach decisions

- **A sign a screen reader may not read has words beside it.** The sign is `aria-hidden` and the words are `visually-hidden`. Precedent: `changeLineOf` in `apps/web/src/card-change.ts` and the change line in `MetricCard` (`apps/web/src/Cards.tsx`).
- **A figure below zero:** RPM's change is the difference alone, by net subscribers' rule (stillstats#679). Estimated revenue keeps its percent, the channel screen's rule, as `docs/reviews/stillstats-677/pre-pr-review-1.md` recorded.
- **An average with no views keeps its change line empty** (`change: null`), carried from stillstats#679. RPM with no engaged views follows it.
- **An answer without the two amounts** gives the whole revenue's RPM with the switch off, and "Unavailable" with it on, never a wrong figure.

## Confirmed Issues

### 1. A year with no RPM gives a screen reader only a bare en dash — LOW

- **Location:** `apps/web/src/year-report.ts:519-524`, drawn at `apps/web/src/YearReport.tsx:376` and `apps/web/src/Cards.tsx:87`
- **Attribution:** introduced. `noFigure` does not exist at the merge-base, where every card and row held a number or a word.
- **Real-world trigger:** a reader with a screen reader ticks RPM on a channel that had no engaged views in one of the years on view, such as a first partial year with nothing uploaded. The selected year's own card needs revenue in a year with no engaged views, which is rarer. LOW: the dash is right on sight, and it is what the ticket asks to show. What VoiceOver or NVDA says for a lone en dash was not tried here. Raise it to MEDIUM if either stays silent on it.

**Evidence**

```ts
const writtenOf = (value: number | null) =>
  value === null ? yearReportText.noFigure : textOf(value, locale)
```

```tsx
<td className="year-value">{value}</td>
```

**Failure mode:** with 2025 at no engaged views, the text left for a screen reader in its row is "–", and with 2025 selected the card's number is "–" too, beside an empty change line. The change line of the same card says "No figure for 2025 through Dec 28" for the same gap. Proved by the page test in `repro/heard-en-dash.patch`, which fails with `"–"` where it wants `"No figure for 2025"`.

**Recommended fix** (tried on a scratch copy: types pass, and so do the 543 tests of the web app's `year*` files, `cards.test.ts` and `components.test.ts`)

```diff
--- a/apps/web/src/cards.ts
+++ b/apps/web/src/cards.ts
@@ export interface Card extends Figure {
   ratio?: RatioLine | null
+  spoken?: string
--- a/apps/web/src/Cards.tsx
+++ b/apps/web/src/Cards.tsx
@@ export function MetricCard({
-  card: { label, text, change, detail, ratio, message, consentButton, chart, detailChart },
+  card: { label, text, spoken, change, detail, ratio, message, consentButton, chart, detailChart },
@@
-          {text}
+          {spoken === undefined ? text : <SpokenText text={text} spoken={spoken} />}
         </dd>
       )}
       {change === null && <dd className="card-detail card-change" aria-hidden="true" />}
@@ at the end of the file
+export function SpokenText({ text, spoken }: { text: string; spoken: string }) {
+  return (
+    <>
+      <span aria-hidden="true">{text}</span>
+      <span className="visually-hidden">{spoken}</span>
+    </>
+  )
+}
--- a/apps/web/src/YearReport.tsx
+++ b/apps/web/src/YearReport.tsx
@@
-import { MetricCard } from './Cards.tsx'
+import { MetricCard, SpokenText } from './Cards.tsx'
@@ function YearBars
-        {rows.map(({ year, selected, days, value, bar }) => {
+        {rows.map(({ year, selected, days, value, spoken, bar }) => {
@@
-              <td className="year-value">{value}</td>
+              <td className="year-value">
+                {spoken === undefined ? value : <SpokenText text={value} spoken={spoken} />}
+              </td>
--- a/apps/web/src/year-report.ts
+++ b/apps/web/src/year-report.ts
@@ export interface YearRow {
   value: string
+  spoken?: string
@@
+const noFigureFor = (period: string) => `No figure for ${period}`
+
 function figureCardOf(
@@
       text: writtenOf(current),
+      ...(current === null && {
+        spoken: noFigureFor(yearHeadOf(answer.selected.year, answer, locale).name),
+      }),
@@
         value: value === undefined ? yearReportText.unavailable : writtenOf(value),
+        ...(value === null && { spoken: noFigureFor(String(year)) }),
```

**Remediation brief**

- **Design intent:** `figureCardOf` turns each year's totals into a card and one row a year. A figure is `undefined` when its read was refused ("Unavailable"), and `null` when the year has none (an en dash). Only RPM can be `null`. On sight nothing changes; a screen reader hears words in place of the dash.
- **Full surface:** `Card` (`apps/web/src/cards.ts:24`), `MetricCard` (`apps/web/src/Cards.tsx:34-89`), `YearRow` (`apps/web/src/year-report.ts:225`), `figureCardOf` (`apps/web/src/year-report.ts:506`), `YearBars` (`apps/web/src/YearReport.tsx:340-376`). The share image needs no change: its alternative text already says "No figure for 2025 through Dec 28" through the change line, and it names no earlier year's number.
- **Must preserve:** the dash on sight and in print; `--chars` counted from `text`; "Unavailable" as plain text; the empty change line of a year with no RPM. `year-report.test.ts`, `year-report-page.test.ts`, `year-image.test.ts` and `components.test.ts` hold these.
- **Do not touch:** the bare dash in the image's own rows, and revenue's percent below zero (Dismissed).
- **The words are a draft.** "No figure for …" is approved for the change line (stillstats#278), and this is a new place for it, so list it on stillstats#698 for Nick.
- **Proof:** `git apply docs/reviews/stillstats-698/repro/heard-en-dash.patch && pnpm exec vitest run apps/web/src/year-report-page.test.ts -t "hears in words"` fails now and passes with the fix. The patch is the regression test, so keep it applied.

### 2. Comment hygiene — LOW (aggregated)

- `apps/web/src/year-report.ts:289` — "given how `figure` writes it" → "given its plain `lineOf` and how `textOf` writes it". The function has no `figure`.
- `apps/web/src/year-report.ts:40-43` — the header says the page's text was approved in stillstats#675, but for two strings → name `noFigure` too, the en dash stillstats#698 asks for.
- `apps/web/src/YearReport.tsx:116` — "so no RPM shows with the wrong one" → "so none shows before the saved switch is known. A failed read counts it as off, as on the channel screen" (`App.tsx:876-880`).
- `apps/web/src/year-image-rows.ts:112` — "A year with no bar says why, as a zero or as "Unavailable"." → "A year with no bar shows a zero, "Unavailable" or, with no RPM, an en dash."
- `packages/database/src/year-report-metrics.ts:5-6` — "The API's test of a choice of all twelve metrics keeps the two in step." → "The type check of the API's save (`apps/api/src/year-report-choice.ts`) keeps the two in step." The test holds a list of its own and stays green when a name is added to the API types alone; the type check does not.
- `packages/database/test/year-report-rpm-migration.test.ts:18` — "which is all it can read or store" → "which is all it can store". It reads a row that names `rpm`, as 0058's own comment says.
- `apps/api/src/year-report.test.ts:1-6` — the `// Limits:` header does not name the new amounts → add "or the ad and YouTube Premium parts it answers beside a year's estimated revenue" to what the fake server cannot prove.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- After a recovery from below zero, the revenue card shows a percent and RPM does not — each follows a recorded rule: revenue the channel screen's (stillstats#677), RPM the page's own for net subscribers (stillstats#679), which the ticket points to. Making revenue match is its own decision.
- The previous release drops `rpm` from a stored choice when its reader ticks a box, and shows no card for a choice of `rpm` alone — a page already open across the deploy, or a rollback. That code cannot change here, its reads and saves work, the refused empty save puts the choice back and says so, and the flag is off in production.
- The switch changing while the image's panel is open — Settings is another page and leaving the report closes the panel. The one route left is a failed save rolling back after the reader returns, and the picture's memo does depend on the switch.
- An answer where the selected year has the two amounts and an earlier year does not — one release of the API writes every year of an answer. Run anyway: the earlier year reads "Unavailable".
- `{ ...revenue.value, currency }` letting other fields out — the read builds exactly the three amounts, and the API's test compares the whole object.
- The API test that sets the report beside the channel summary may compare one cached revenue read with itself — its literal expectation comes first and stands alone, and the comparison still fails if either route changes an amount.
- The migration test deletes the row naming `rpm` before it plays the previous release — Postgres checks the new row only, so the old row cannot affect the save.
- "A circle leaves the names, bars, totals and changes beside it as they are" fails when RPM's orders are widened — a total differs by under half a unit in size. The merge-base does the same with engaged views, average view percentage and estimated revenue, and nothing overlaps.
- The word `fall` in `lineAroundZeroOf` repeating `sumLineOf`'s choice — both callers agree with their own line, and the shared file serves the channel screen too.

## Minor / nits

- `apps/web/src/year-image-layout.test.ts:969-971`: of the two allowances for the long currency, `['bars', 'line']` is never used, and `['line']` is used by one order alone. A mismatch prints `drawn: undefined`.
- `packages/database/test/year-report-rpm-migration.test.ts`: the "unchanged" test must run first. Shuffled, two of four seeds fail. The suite is not shuffled.
- No browser walk step of the Year report turns the RPM switch on. The page and image tests cover it.

## Test quality

At the merge-base, 105 of the 381 tests in the nine files are red and 276 are green, with no import or compile failure. Many web tests were red there only because no RPM card exists, so they ran again with a naive RPM that ignores currency, the switch and zero.

- **Sound:** 21 of the 22 RPM card tests in `year-report.test.ts`, all five in `year-image.test.ts`, the page's switch and consent tests and the panel's four fail on real assertions against the naive RPM.
- **Green at the merge-base, and right to keep:** the migration's "unchanged" and "release before" tests, "the switch changes no other card", and the opening metrics with RPM on the page. Each guards something this change could have broken.
- **Weak, no action needed:** "RPM by its label" in `year-report-metrics.test.ts` was already refused as an unknown name, "a year below zero draws left of the zero its card marks" tests bar code net subscribers' tests hold, and 51 of the 52 layout cases with the new orders pass with the naive RPM, so they show that the text fits and not that the figure is right.
- **Edited assertions:** the number line count is not weaker and is now right for three lines. The numbers check is looser for one report (nits).
- **Tautology shapes and removal tests found:** none.

## Before opening the PR

- **CI readiness:** types, lint, the full suite, tooling, evals and the walk are green locally on Node 26.3.0. The repository pins 24, which CI uses.
- **Commit hygiene:** this doc and `repro/` go with the branch. It is one merge behind `main`, with no conflict.
- **Likely reviewer asks:** the ticket wants any new string listed on it as a draft, and it has no comment yet. List the en dash, "Unavailable" as the RPM card's own sentence, and issue 1's words if it is worked.

## Verdict

**Ready to open the PR, with follow-ups.** Nothing found blocks it. Issues 1 and 2 are LOW, and can go in before the PR or as a follow-up.
