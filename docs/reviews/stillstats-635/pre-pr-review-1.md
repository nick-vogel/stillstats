# Pre-PR review: stillstats#635 Chart Average viewed by day, week, month and quarter

**Branch:** `stillstats-635-average-viewed-chart` vs `origin/main` (merge-base `8b449e071713f5ef10648944030bbda59fca24b1`, Merge pull request #640 from nick-vogel/stillstats-634-average-viewed-card)

**Reviewed at:** HEAD `2482062527e3e09a3312eae2c240e4bc37da21d9` (stillstats#635 Chart Average viewed by day, week, month and quarter) + 0 uncommitted files, 0 untracked files at start, 20 files total, +356 / -47

**Reviewed against:** [stillstats#635](https://github.com/nick-vogel/stillstats/issues/635) (parent #632, blocked by #634), `AGENTS.md`, the global rules (`~/.claude/rules/`, `~/.claude/docs/review/rules/`), the repo rules in `.claude/rules/` (public-repository, testing, youtube-test-limits), `CONTEXT.md` (Card, Change, Grouping, Running total), ADR 0013, and the stillstats#634 review docs' Approach decisions. Fresh review (`--fresh`). No ticket plan found.

**Date:** 2026-12-21

**Reviewer:** Claude (Opus 5.5), 3 code-review agents (2 finders, 1 test audit) + verify pass

## What was verified and how

| Check                     | Method                                                                                                                                                                                                                           | Result                                                                                                                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and hygiene         | merge-base, name-status, `git status --porcelain`, one commit                                                                                                                                                                    | One commit, clean tree before and after the review.                                                                                                                                                                 |
| Public repository         | `pnpm -s check:private --range origin/main..HEAD` with the private list at `~/.config/stillstats/private-terms.txt`; grep of added lines for em-dashes; read for real IDs, figures, names                                        | Exit 0. No em-dash in any added line. Test fixtures use sample figures only. Commit author is the noreply address.                                                                                                  |
| Typecheck and lint        | `pnpm typecheck`; `pnpm lint` (Biome + `node lint/test-limits.mjs`)                                                                                                                                                              | Both exit 0. The 4 Biome warnings in `browser-walk.ts` are on base lines the branch does not touch.                                                                                                                 |
| Touched web suites        | `pnpm exec vitest run apps/web/src/chart-grouping.test.ts apps/web/src/metric-charts.test.ts apps/web/src/metric-plot.test.ts apps/web/src/components.test.ts apps/web/src/phone-chart-options.test.ts apps/web/src/app.test.ts` | 6 files, 1,142 tests passed.                                                                                                                                                                                        |
| API preferences suite     | `pnpm exec vitest run apps/api/src/preferences.test.ts` (Postgres through the testcontainers globalSetup)                                                                                                                        | 87 passed.                                                                                                                                                                                                          |
| First-load JS budget      | `pnpm exec vitest run apps/web/test/initial-javascript.test.ts`                                                                                                                                                                  | 9 passed, budget held.                                                                                                                                                                                              |
| Base oracle for new tests | Scratch worktree at `8b449e07`, branch test files plus the branch `fake-api.ts` copied in, new tests run by name                                                                                                                 | 12 of 15 new cases red at base on a real assertion. 1 red only on a TypeError (green with a one-line series stub). 2 green at base (findings 2, 3).                                                                 |
| Whole surface             | grep of every `Record<ChartCard`, `readonly ChartCard[]` and `averageViewDuration` site in `apps/web/src` and `packages/`                                                                                                        | Every chart-card table carries `averageViewPercentage`; `detailCharts` and `singleChartCards` rightly leave it out.                                                                                                 |
| Grouping rule             | Read `averageViewedPartOf` and `pointOf`; base oracle on the chart-grouping tests                                                                                                                                                | sum(percent x engaged views) / sum(engaged views), 0 with no engaged views, no figure unless every day carries one. The API zero-fills a day with no row (`noChannelDay`, `apps/api/src/channel-summary.ts:53-61`). |
| Chart choice save paths   | Read `chart-choice.ts`, `chartChoiceToggledOf`, `chartChoiceSaveOf`, `route.ts` `chartChoiceOfText`, `Cards.tsx`, `ChartToggles.tsx`                                                                                             | Every press goes through `choose`; saves are deduplicated and in the fixed chart order.                                                                                                                             |
| Browser walk              | Read only                                                                                                                                                                                                                        | Not run (`pnpm test:browser`, headless Chrome walk, about 300 steps). The new `chartsLanding` call sits inside the existing 1280px/375px x light/dark loop with all three flags on.                                 |
| Live Google               | Not run                                                                                                                                                                                                                          | The one-channel check of the weighting against YouTube's own figure is recorded on the issue, not here.                                                                                                             |

**Overall:** The chart itself is right: the weighting, the zero cases, partial periods, the earlier line, the scale past 100%, Running total and the phone paths all hold, and the suites, typecheck, lint and budget pass. Three things block the PR. ADR 0013 deleted the rule it now makes an exception to, and the glossary says "never an average" one sentence before describing one. Two new tests pass unchanged at base. All three are small fixes.

## Approach decisions

- A period's Average viewed mirrors the average view duration precedent (`averageViewDurationPartOf`): no figure unless every day carries one, 0 with no engaged views, and a day YouTube has no row for arrives from the API as 0. Keep it.
- Hidden flagged cards are kept at save time, not carried in the visible state: `withHiddenCardsKept` for the layout (stillstats#634). The chart choice's equivalent should key off `hiddenCards` mapped through `cardChartsOf`, not a hard-coded card name (finding 5).
- A test that must show a flag-off rule asserts something the branch introduced (a save that keeps the hidden chart), not only an absence that held at base (findings 2, 3).

## Confirmed Issues

### 1. ADR 0013 drops the rule it makes an exception to, and the glossary contradicts itself — MEDIUM

- **Location:** `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md:11-15` and `:26`; `CONTEXT.md:207` (Grouping)
- **Attribution:** Introduced. `git show 8b449e07:docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md` holds "The product never adds, averages or divides average view percentage or relative retention. Each is already a ratio YouTube computes, and combining ratios without their underlying counts gives a number YouTube never reported. Both are shown only as YouTube returns them." The branch deleted that paragraph.
- **Real-world trigger:** A maintainer reads ADR 0013 to decide whether a new use of average view percentage is allowed (an average across videos, a ratio on the card). The ADR no longer states the rule, only "one exception to the rule against..." and "Every other use ... stays as before", so the rule and its reason are not in the record. Docs drift tops out at MEDIUM; it is MEDIUM because it misses an acceptance criterion ("ADR 0013 and the glossary say what is above") on the compliance record for YouTube's derived-metrics policy.

**Evidence**

```
On 2026-12-21 Nick approved one exception to the rule against adding, averaging or dividing average view percentage (stillstats#635). ...
Every other use of average view percentage stays as before. The product shows relative retention only as YouTube returns it and never adds, averages or divides it.
```
`CONTEXT.md:207`: "A grouped point is the sum of its days, its RPM, CTR and average view duration worked out from the period's own sums, never an average: ... Average viewed uses YouTube's own daily percentage under Day. For a week, month or quarter, Stillstats sums each day's percentage times its engaged views and divides by the period's engaged views..."

**Failure mode** Four gaps against the issue's ADR brief:

1. The ADR does not state the rule or its reason, so "the rule against" and "as before" point at nothing.
2. Unlike the average view duration sentence in paragraph 1 ("not Google's own"), the ADR never says outright that the period figure is not Google's own. "Stillstats computes this estimate itself" comes close but is not the issue's wording.
3. The closing paragraph (`:26`) lists what "is visibly a decision, not an oversight someone later fixes away" and leaves out the one item most likely to be "fixed": the weighted period figure.
4. The glossary's Grouping entry says "never an average" and then describes a weighted average with no "except". It never calls this an exception approved on 2026-12-21, and never says that relative retention and every other use stay as they were. The issue asks that "The glossary's Grouping, Running total and Change entries say the same".

**Recommended fix**
ADR, put back the rule paragraph before the Average viewed paragraphs, with the exception named:

```
-The Average viewed card shows YouTube's own average view percentage for the range.
+The product never adds, averages or divides average view percentage or relative retention, with the one exception below. Each is already a ratio YouTube computes, and combining ratios without their underlying counts gives a number YouTube never reported. Otherwise both are shown only as YouTube returns them.
+
+The Average viewed card shows YouTube's own average view percentage for the range.
```
In the exception paragraph: `-Stillstats computes this estimate itself.` → `+Stillstats computes this estimate itself, so it is not Google's own figure.`
Replace the last paragraph (`Every other use ... never adds, averages or divides it.`) with: `Relative retention, and every other use of average view percentage, stay under the rule above.`
In the closing paragraph (`:26`): after "a period's CTR and average view duration from its own sums," add "a period's Average viewed weighted by its days' engaged views,".
Glossary (`CONTEXT.md:207`): `never an average:` → `never an average of daily figures, with one exception:`, and after "...using only the days in the range." add: `It is the one exception to ADR 0013's rule against averaging average view percentage, approved by Nick on 2026-12-21, a figure Stillstats works out and not Google's own. Relative retention and every other use of average view percentage stay as YouTube returns them.`

**Remediation brief**

- **Design intent:** ADR 0013 is the compliance record for YouTube's derived-metrics policy. Each exception has to sit beside the rule it bends, with the method, the evidence and its limits, so that a later reader can tell a decision from an oversight. The glossary repeats the rule in plain terms for the Grouping, Running total and Change entries.
- **Full surface:** `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md:11`, `:13`, `:15`, `:26`; `CONTEXT.md:207`. `CONTEXT.md:191` (Change, "percentage points alone, never divided") and `:211` (Running total, "A rate (... Average viewed) keeps its own line") already say what the issue asks and stay as they are.
- **Must preserve:** No channel's figures anywhere in either file (public-repository rule). No em-dashes. The paragraph-1 average view duration sentence ("never an average of YouTube's daily figures") is about average view duration and stays as it is. `pnpm check:private` still passes.
- **Do not touch:** ADR paragraph 1's list; see Dismissed, "ADR paragraph 1 contradicts the exception".
- **Proof:** `git show 8b449e07:docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md | grep -n "never adds, averages or divides average view percentage"` finds the base rule; after the fix, the same grep on the working file finds it with "with the one exception below"; `grep -n "never an average" CONTEXT.md` shows the exception beside it. Prose has no test (`.claude/rules/testing.md` rule 2).

### 2. "A missing daily field leaves the other chosen charts drawn" passes unchanged at base — MEDIUM

- **Location:** `apps/web/src/app.test.ts:14977`
- **Attribution:** Introduced (single commit `24820625`, so not an earlier finding's proof).
- **Real-world trigger:** None for users. It is a coverage claim the branch does not have: the acceptance criterion "an answer whose days lack the figure ... draws no Average viewed chart and every other chart" has no test that could go red. The removal-test MEDIUM rule applies by analogy (tests-can-go-red).

**Evidence**

```ts
const { container } = await render('?card=watchTime,views,averageViewPercentage')
expect([...container.querySelectorAll('.metric-chart h2')].map((h) => h.textContent)).toEqual([
  'Watch hours',
  'Views',
])
expect(gridCardOf(container, 'averageViewPercentage')?.querySelector('[aria-pressed]')).toBeNull()
```

**Failure mode** At base there is no Average viewed chart and no toggle at all, so both assertions pass whatever the days carry (base oracle: green). A build that never draws the chart passes too, so nothing in the test shows that the missing field is what keeps the chart out.

**Recommended fix** Make it a pair, so one case is red at base and the other shows the field is the cause:

```ts
test.for([
  ['every day carries the figure', false, ['Watch hours', 'Views', 'Average viewed'], true],
  ['a day lacks the figure', true, ['Watch hours', 'Views'], false],
] as const)('%s: the Average viewed chart draws only then, the other chosen charts always', async ([, missing, headings, toggles]) => {
  const api = averageViewedApi(true)
  api.summaryDays = summaryDaysOf('2026-10-03', 2, (i) =>
    missing && i ? {} : { averageViewPercentage: 41 },
  )
  const { container } = await render('?card=watchTime,views,averageViewPercentage')
  expect([...container.querySelectorAll('.metric-chart h2')].map((h) => h.textContent)).toEqual(headings)
  expect(gridCardOf(container, 'averageViewPercentage')?.querySelector('[aria-pressed]') !== null).toBe(toggles)
})
```

**Remediation brief**

- **Design intent:** The chart draws only when every day carries YouTube's figure (`daysCarryAverageViewPercentage`, `views-chart.ts:105`), as average view duration does, so an answer from the previous API image draws every other chart and no Average viewed chart.
- **Full surface:** `apps/web/src/app.test.ts:14977-14991` only.
- **Must preserve:** The assertion that Watch hours and Views still draw when the field is missing. Helpers `averageViewedApi`, `summaryDaysOf` (`summary-charts-fixture.ts`), `gridCardOf`, `render`.
- **Do not touch:** `averageViewedPartOf` (Dismissed, "a mixed period gets no figure").
- **Proof:** `pnpm exec vitest run apps/web/src/app.test.ts -t 'the Average viewed chart draws only then'` passes on the branch. To see it red, temporarily make `daysCarryAverageViewPercentage` return `false` in `apps/web/src/views-chart.ts` and watch the first case fail, then restore it.

### 3. The phone test's flag-off case passes unchanged at base — MEDIUM

- **Location:** `apps/web/src/phone-chart-options.test.ts:370-418`, the `false` case, especially `:400-404`
- **Attribution:** Introduced.
- **Real-world trigger:** None for users; a coverage claim for "With the flag off, every chart, the chart choice and Chart options are as they are today" on the phone that cannot go red.

**Evidence**

```ts
if (!on) {
  expect(dialog.textContent).not.toContain('Average viewed')
  expect(grid.querySelector('[data-card-type="averageViewPercentage"]')).toBeNull()
  return
}
```
The earlier assertions in the `false` case (first card `engagedViews`, heading `Engaged views and views`) also held at base.

**Failure mode** Base oracle: the `false` case is green at base. Every assertion is an absence or a fallback that held before the chart existed.

**Recommended fix** Give the flag-off case the behaviour the branch added: in the sheet, press Views and Done, then assert the saved choice still holds `averageViewPercentage`. Base drops it (red at base; `chartChoiceToggledOf` filters through a `chartCards` without it).

```ts
if (!on) {
  expect(dialog.textContent).not.toContain('Average viewed')
  await click(buttonIn(dialog, 'Views'))
  await click(buttonIn(dialog, 'Done'))
  expect(
    api.requests
      .filter(({ method, path }) => method === 'PUT' && path === '/api/me/preferences')
      .at(-1)?.body,
  ).toEqual({ chartChoice: ['views', 'averageViewPercentage'] })
  return
}
```
Before copying, confirm the save path string against `savePreferences` in `app.test.ts:2650` and the exact expected order against `chartCards` (`packages/api-types/src/preferences.ts:23-40`). If the sheet's Done does not save, assert on the save the Views press makes. The alternative, if Nick prefers fewer tests: delete the `false` case and let `app.test.ts:14962` carry the flag-off rule.

**Remediation brief**

- **Design intent:** With the flag off, the card and its chart are hidden but a saved choice that holds the chart keeps it across presses, so turning the flag on again restores it (`chart-choice.ts:60-66`; layouts keep hidden cards the same way through `withHiddenCardsKept`).
- **Full surface:** `apps/web/src/phone-chart-options.test.ts:390-404`.
- **Must preserve:** The `true` case unchanged (first chart, no "Show numbers as", Add a chart, card label toggle). The file's header states its jsdom limits and names the Chrome walk; keep it.
- **Do not touch:** `chart-choice.ts` `keepViewed` in this commit (finding 5 is its own change).
- **Proof:** `pnpm exec vitest run apps/web/src/phone-chart-options.test.ts -t 'Average viewed on a phone'` passes. To see it red, temporarily remove `'averageViewPercentage'` from the save in `chart-choice.ts:65` (save `chartChoiceSaveOf(next)` with an address override) or run the file at base in a scratch worktree.

### 4. "Average viewed plots both lines above 100% without clipping or rescaling" does not exercise the scale it names — LOW

- **Location:** `apps/web/src/metric-plot.test.ts:380`
- **Attribution:** Introduced.
- **Real-world trigger:** None; a test name that overclaims (tests-state-a-rule). The real scale rule is covered by `app.test.ts:14939` (top label "160%" set by the earlier line).

**Evidence**

```ts
const scene = sceneWithEarlier([day(0), day(120)], [day(160), day(80)], 'averageViewPercentage', yDomainOf(160))
```
**Failure mode** The test hands the plot its own domain, so it never runs `metricChartsOf` / `withEarlierScalesOf`. At base it is red only on a TypeError (no `stackedSeries.averageViewPercentage`); with a one-line series stub at base it passes. What it actually guards is that the series reads each day's `averageViewPercentage`.

**Recommended fix** Rename to the rule it guards: `'the Average viewed series plots each day's percentage, the earlier range's too'`. Keep the body.

**Remediation brief**

- **Design intent:** `stackedSeries` maps each chart to the numbers it plots; the scale comes from `lineOf` and `widerOf` in `metric-charts.ts`, tested through the app.
- **Full surface:** `apps/web/src/metric-plot.test.ts:380`.
- **Must preserve:** The body and its point expectations.
- **Do not touch:** `yDomainOf`.
- **Proof:** `pnpm exec vitest run apps/web/src/metric-plot.test.ts -t 'Average viewed series'` passes.

### 5. The chart choice keeps one hard-coded hidden chart instead of every hidden card's charts — LOW

- **Location:** `apps/web/src/chart-choice.ts:60-66`
- **Attribution:** Introduced.
- **Real-world trigger:** None today: `flaggedCardTypes` (`packages/api-types/src/layouts.ts:109-111`) holds only `averageViewPercentage`. The next flagged card with a chart would lose its saved chart on a flag-off press under an address override, with nothing to warn. LOW, capped: upgrade if `flaggedCardTypes` gains a second entry whose `cardChartsOf` is non-empty, check with `grep -n -A4 "export const flaggedCardTypes" packages/api-types/src/layouts.ts`.

**Evidence**

```ts
const keepViewed =
  hiddenCards?.has('averageViewPercentage') &&
  saved.chartChoice?.includes('averageViewPercentage')
save(chartChoiceSaveOf(keepViewed ? [...next, 'averageViewPercentage'] : next))
```
**Failure mode** It compares a card type set to a chart name; it works only because both are spelled `averageViewPercentage`. The layout side already keeps every hidden card generally (`withHiddenCardsKept`, `preferences.ts:206`) and `cardChartsOf` (`metric-charts.ts:717`) maps a card type to its charts (nearest-in-repo-precedent).

**Recommended fix**

```ts
const hiddenCharts = [...(hiddenCards ?? [])].flatMap(cardChartsOf)
const kept = saved.chartChoice?.filter((chart) => hiddenCharts.includes(chart)) ?? []
save(chartChoiceSaveOf([...next, ...kept]))
```
with `cardChartsOf` imported from `./metric-charts.ts`, and the two-line comment above it kept, reworded for every hidden card's charts.

**Remediation brief**

- **Design intent:** An address can override the chart choice with only the visible charts. While a flag hides a card, a press must still save the chosen charts of that hidden card, so turning the flag on restores them. With the flag on nothing is hidden, and an address override saves the address's set, as for every other chart.
- **Full surface:** `apps/web/src/chart-choice.ts:1-13` (import), `:60-66`.
- **Must preserve:** `app.test.ts:14962` (both cases) and the flag-on behaviour: `hiddenCards` is empty with the flag on, so `kept` is empty and the save is `next` alone. `chartChoiceSaveOf` deduplicates and orders, so appending a chart already in `next` is safe.
- **Do not touch:** `chartChoiceToggledOf` (Dismissed, "duplicate save").
- **Proof:** `pnpm exec vitest run apps/web/src/app.test.ts -t 'a flag-off save keeps the hidden chart'` passes before and after (a refactor). There is no second flagged card to show red, so the guard is the type: `cardChartsOf` takes a `CardType`.

### 6. With the flag off, an address naming only Average viewed now lands on the fallback chart — LOW

- **Location:** `apps/web/src/route.ts:269-272` (`chartChoiceOfText`) reached through `packages/api-types/src/preferences.ts:34`
- **Attribution:** Introduced. At base `chartCards` lacked the name, so `chartChoiceOfText` skipped it and the saved choice applied.
- **Real-world trigger:** A link copied while `release_average_viewed` was on (`/app/?card=averageViewPercentage`), opened where it is off: a flag rollback, or staging to production before the flip. Reasoned from code, not executed. The charts card then shows the default chart pressed and unavailable (`chartFallbackOf`), not the user's saved choice. After any flag-off press, the address also carries `averageViewPercentage` (`chart-choice.ts:66` writes `next`). Against "With the flag off, every chart, the chart choice ... as they are today". No plausible user path while production runs the flag as planned, so LOW.

**Evidence**

```ts
function chartChoiceOfText(text: string | null): ChartCard[] {
  const names = new Set((text ?? '').split(','))
  return chartCards.filter((card) => names.has(card))
}
```
**Recommended fix** In `useChartToggles`, read the address choice without the hidden cards' charts, and treat an address choice left empty as no address choice, so the saved choice applies as at base. Leave `route.ts` flag-agnostic.

**Remediation brief**

- **Design intent:** The route parser knows no flags. The flag is read in the app (`hiddenCards`, `App.tsx:696`) and given through `usePreferences`.
- **Full surface:** `apps/web/src/chart-choice.ts:52-56` (where `chosen` is read). Follow-up ticket material; not a PR gate.
- **Must preserve:** Flag on: the address choice exactly as today. Finding 5's save of hidden charts.
- **Do not touch:** `route.ts` parsing.
- **Proof:** a new app test with the flag off, saved choice `['watchTime']`, address `?card=averageViewPercentage`: the Watch hours chart draws. Red on the branch today, reasoned; confirm it red first.

### 7. Test names that say less, or more, than the test — LOW

- **Location / entries:**
  - `apps/web/src/chart-grouping.test.ts:645`: one test, two rules. Split into "a period with no engaged views is 0%" and "a period with a day missing the figure has none".
  - `apps/api/src/preferences.test.ts:645`: "... with release_average_viewed %s" though no API code reads that flag (grep of `apps/api/src` finds no non-test mention). Rename to "... whatever release_average_viewed" and keep both cases, or one case.
  - `apps/web/src/app.test.ts:14962`: the `''` case has no address override. Rename to "... with or without an address override %s".
  - `apps/web/src/app.test.ts:14920`: also asserts `.metric-charts-modes` is absent; add "and no Show numbers as" to the name, or move that assertion to the Running total test.
- **Attribution:** Introduced.
- **Proof:** `pnpm exec vitest run apps/web/src/chart-grouping.test.ts apps/web/src/app.test.ts -t 'Average viewed'` and `pnpm exec vitest run apps/api/src/preferences.test.ts -t 'Average viewed'` pass. One batch commit, no per-entry brief.

### 8. Comment hygiene — LOW (aggregated)

- `apps/web/src/metric-charts.ts:404-409`: "The average view duration chart's are in minutes and seconds ... The revenue, RPM, subscribers gained, net subscribers and average view duration charts' are null when they do not show." → add "The Average viewed chart's are percents to one decimal, from "0%" (stillstats#635)." and add Average viewed to the null list.
- `apps/web/src/metric-charts.ts:631`: "...and the average view duration chart only when each day carries its own (stillstats#295)." → "...the average view duration and Average viewed charts only when each day carries its own (stillstats#295, stillstats#635)."
- `apps/web/src/metric-charts.ts:652-654`: "...and the average view duration chart (stillstats#295)." → "...the average view duration chart (stillstats#295) and the Average viewed chart (stillstats#635)."
- `apps/web/src/metric-charts.ts:675-677`: add "So does the Average viewed chart, after the average view duration chart, which needs every day's own figure (stillstats#635)."
- `apps/web/src/chart-choice.ts:47-49`: "...and the average view duration chart (stillstats#295); the detail screen's `charts` leave them out." → "...the average view duration chart (stillstats#295) and the Average viewed chart (stillstats#635); ..."
- `apps/web/src/cards.ts:174-178`: the comment "YouTube's own average view percentage for the channel ..." now sits on `averageViewedTextOf`, which also formats the chart's scale and its grouped figures (Stillstats estimates). → On `averageViewedTextOf`: "A percent (22.5 for 22.5%) in the locale's percent with up to one decimal place, as the video list writes one, in full past 100% ... so 40.05 shows as 40.1%." On `averageViewedCardOf`: "YouTube's own average view percentage for the channel (stillstats#634), which toggles the Average viewed chart (stillstats#635). Nothing grades or colours it (ADR 0011)."
- `apps/web/src/views-chart.ts:100`: "Already a percent, including values above 100 for uploads that loop." → "A point's average view percentage, a percent that can pass 100 on an upload that loops, or null for one that carries none: a video's day, or a day of an answer from before the field. A day's is YouTube's own, a period's a figure Stillstats works out, weighted by engaged views (`averageViewedPartOf`, ADR 0013, stillstats#635)." Add on `daysCarryAverageViewPercentage`: "Whether every day carries its average view percentage (stillstats#635)."
- `packages/api-types/src/channel-summary.ts:155-158` (`ChannelDay.averageViewPercentage`): add "The charts weight a period's days by their engaged views (ADR 0013, stillstats#635)."
- `packages/api-types/src/preferences.ts:34`: add above the entry `// The Average viewed card's chart, YouTube's own figure for each day (stillstats#635).`, as its neighbours carry.
- `apps/web/src/fake-api.ts:520`: add `/** The days the channel summary answers for a format, in place of \`summaryDays\`; set, the answer follows the query's format. */`
- `apps/site/test/screenshot/browser-walk.ts:11164-11170`: the step's header lists only the card checks → add "and with Average viewed as the only chart, the chart's height and the table's top (stillstats#635)." `:11218` "with Average viewed first" → "with Average viewed as the only chart".

## Needs Further Investigation

### A. Placeholder place for a chart the answer cannot draw: what would confirm it

With the flag on, a saved choice holding Average viewed and an answer from the previous API image (deploy window only), the placeholder may hold a chart place the answer does not fill (`chartsExpectedOf` counts by metric set). Average view duration has the same shape. Confirm by tracing `chartsExpectedOf` in `metric-charts.ts` with that choice and an answer without the daily field, or a walk step with a stripped fake answer.

### B. Release order of the API and the web app: what would confirm it

The API accepts `averageViewPercentage` in `chartChoice` (pinned by `preferences.test.ts:645`). A web build that saves it before the API that accepts it is live gets `400 invalid_preference`. Confirm in `docs/deploy.md` that the API image rolls before, or with, the web build.

## Reviewed and Dismissed

- Duplicate `averageViewPercentage` in a save: `chartChoiceSaveOf` rebuilds from `chartCards.filter`, so it saves once (`preferences.ts:106-108`).
- `keepViewed` firing with the flag on, or for a layout that only lacks the card: `hiddenCards` comes from flags alone (`hiddenCardTypesOf`, `layouts.ts:124`).
- Inserting the chart mid-`chartCards` changing saved choices or addresses: the address, API and database read names, not positions; `singleChartCards` is separate.
- Another chart-choice save path dropping the hidden chart: card labels, heading toggles, the phone sheet and Add a chart all call `choose`.
- A mixed period (some days with the figure, some without) gets no figure: mirrors `averageViewDurationPartOf`, and the chart does not draw then anyway; the API zero-fills a day with no row.
- ADR paragraph 1 contradicts the exception ("never an average of YouTube's daily figures"): that clause is about average view duration.
- Scale rounding or clipping past 100%: `lineOf` takes the plain maximum, `widerOf` takes in the earlier line, `yDomainOf` neither clips nor caps.
- One video's charts change: `VideoDay` has no such field and `summaryOnlyCharts` holds the chart.
- `summaryDaysByFormat` leaking into other tests: the fake is installed per test and the field is set in one test.
- Flag off, turning off the last visible chart lands on the fallback: the documented stillstats#342/#351 design for a chosen chart the screen cannot draw, reachable only after a flag rollback.

## Minor / nits

- `averageViewedPartOf` (`chart-grouping.ts:223-234`) checks every day inline where its precedent calls `daysCarryAverageViewDuration`; `if (!daysCarryAverageViewPercentage(days)) return {}` then a plain sum would mirror it.
- `averageViewedHoverOf` (`metric-charts.ts:463`) shows "0%" for a point with no figure where `averageViewDurationHoverOf` shows an empty value. Unreachable today: both ranges come from one answer, and the chart draws only when every day carries the figure.
- No unit test sees a non-null Average viewed scale label or a non-English percent; the app tests cover `en-US`.
- A top below 0.05 labels both scale ends "0%", as average view duration's `timeLabelOf` does.
- `components.test.ts:1001` reads its expected headings from `metricChartsText.headings`, an older pattern the branch extends.

## Test quality

Tests added or reworked: 15 cases. Red at base on a real assertion: 12. Red only on a TypeError, green with a stub: 1 (finding 4). Green at base: 2 (findings 2, 3). Removal-only tests: none (the absence assertions sit beside positive ones). Self-fulfilling expectation: `components.test.ts:1001` (older pattern, nit). Mocked units, call-shaped asserts, snapshots, copy tests: none.

## Before opening the PR

- **CI readiness:** typecheck, lint, the touched web suites, the API preferences suite and the JS budget pass locally. `pnpm test:browser` not run in this review; run it before the PR, since the issue requires the walk to hold the chart's place.
- **Commit hygiene:** one commit, clean tree. Commit this doc with `stillstats#635 pre-PR review 1`.
- **Likely reviewer asks:** the PR body must list the new strings as drafts, numbered with a recommendation ("Average viewed by day/week/month/quarter", the hover label). Show the weighting test red for a plain average and for a weighting by views, as the acceptance criterion asks (the test comment states 80 and 32; the PR needs the red runs).

## Verdict

Not ready as-is; ready once findings 1, 2 and 3 (all MEDIUM) are fixed. Findings 4, 5, 7 and 8 are cheap and belong in the same pass. Finding 6 can ship as a follow-up ticket. No CRITICAL or HIGH.

## Remediation on 2026-12-21

| Finding    | Commit                                                              | Proof                                                                                                                                                                                                                                                                           | Comments added | Verify verdict                              |
| ---------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------- |
| 1 (MEDIUM) | `42e76c8f` restore the rule for Average viewed                      | Manual comparison with `8b449e07`. The rule was absent before the fix. Afterward, `grep -n "never adds, averages or divides average view percentage" docs/adr/0013*.md` shows the restored rule and exception, and `grep -n "never an average" CONTEXT.md` names the exception. | 0              | Fixed by inspection. Privacy checks passed. |
| 2 (MEDIUM) | `57997c6f` test Average viewed with complete and missing daily data | `pnpm exec vitest run apps/web/src/app.test.ts -t 'the Average viewed chart draws only then'` failed for complete data when the chart was disabled and for incomplete data when one day sufficed. Both cases passed after restoration.                                          | 0              | Fixed, proved by execution.                 |
| 3 (MEDIUM) | `03f2aef9` check the phone saves the hidden chart                   | `pnpm exec vitest run apps/web/src/phone-chart-options.test.ts -t 'Average viewed on a phone'` failed with the flag off when the save omitted Average viewed. Both cases passed after restoration.                                                                              | 0              | Fixed, proved by execution.                 |

Before each commit the default suite, production suite with CI flags and browser walk passed sequentially with two workers. The default suite had one expected failure on each run. The browser walks reported the same nonfatal HTTP 401 messages as the previous walk. Both modified tests passed Biome. The repository typecheck and privacy checks on the tree and all three commits passed. No production edits remain.

### Known regressions, deferred

None introduced. Lower severity findings were outside this pass. Reset remains with stillstats#638.

### Rework briefs

None.

### Remediation approach decisions

- Keep the rule and its rationale beside the one exception in ADR 0013. Identify the source of the estimate as the average view duration decision does, and repeat its limits in Grouping.
- Vary only the daily field in paired chart cases, following the adjacent format cases. Count toggles on the card so a missing card cannot satisfy the missing-field case.
- Exercise the phone sheet and inspect the last saved chart choice, following the flag-off preference check in the app test. Preserve both hidden-card checks and the existing flag-on case.
