# Pre-PR review: stillstats#410 Tests set own flags for release_chart_toggles (adversarial)

**Branch:** `stillstats-410-tests-set-own-flags` vs `origin/main` (merge-base `e9efe676cd251a3595440f661c64dd116fce1dc2` Merge pull request #404 from nick-vogel/stillstats-398-data-through-in-range)
**Reviewed at:** HEAD `d88f692a08a90ea702ddf8cb38711ffb3bf3e4da` (`stillstats#410 review pass 1 finding 1: five tests of other epics' rules carried #297's removal marker, so they now tell #297 to keep them and drop the flag pin`), clean worktree, 4 files total, +494 / −226 (`apps/web/src/app.test.ts`, `apps/web/src/chart-grouping.test.ts`, `apps/web/src/chart-toggles.test.ts`, `apps/web/src/summary-notes.test.ts`).
**Reviewed against:** `stillstats#410` and its four acceptance criteria; parent epic `stillstats#246` and cleanup ticket `stillstats#297`; `AGENTS.md`; `.claude/rules/public-repository.md`; global rules (`tests-can-go-red`, `tests-state-a-rule`, `comments-must-be-load-bearing`, `whole-surface-of-a-change`). No prior review doc was read.
**Date:** 2026-12-11
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

Every executed attack ran against HEAD `d88f692a` on Node 26.3.0 and Vitest 5.1.2 with `globalSetup: []` (via temporary configs deleted after runs, and the preserved `docs/reviews/stillstats-410/repro/vitest.config.ts` for Finding 1). Scratch probes that held were deleted; the single confirmed break reproduces directly against `apps/web/src/app.test.ts` through the preserved config.

| Check                                                                                                                                    | Method                                                                                                                                                                                                                                                                                                                                                                                     | Result                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Setup: static checks                                                                                                                     | `pnpm --filter @creator-analytics/web typecheck`, `pnpm exec biome check` on all 4 changed files, `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                           | typecheck passed; biome 0 errors; `check:private` passed |
| Setup: Postgres-backed suites                                                                                                            | not run (`apps/api/` DB suites, `apps/worker/`, `packages/database/`, `apps/web/test/web.test.ts`, `apps/site/test/site.test.ts`): branch changes only 4 happy-dom web test files and no API, worker, DB, or product code                                                                                                                                                                  | not run                                                  |
| 1. Full web suite under default flags, exact `#296` flip JSON, and `release_chart_toggles` + `release_summary_rhythm`                    | executed in Vitest across all 96 non-DB web test files (`apps/web`, 3,990 tests) with `STILLSTATS_SUITE_FLAGS` unset and with `'{"release_card_comparison":false,"release_chart_grouping":false,"release_chart_toggles":true,"release_summary_rhythm":false}'`, plus all 94 files under `apps/web/src` (3,854 tests) with `'{"release_chart_toggles":true,"release_summary_rhythm":true}'` | held                                                     |
| 2. Non-web, non-DB suites under exact `#296` flip JSON                                                                                   | executed in Vitest across `apps/extension`, `apps/site` (non-DB files), `packages/api-types`, `scripts`, and `apps/api/src/{flags,flag-values,flags-command}.test.ts` (60 files, 1,459 tests) with `STILLSTATS_SUITE_FLAGS='{"release_card_comparison":false,"release_chart_grouping":false,"release_chart_toggles":true,"release_summary_rhythm":false}'`                                 | held                                                     |
| 3. Exact `stillstats#410` AC 1 proof commands                                                                                            | executed both proof commands in Vitest: `app.test.ts`, `chart-grouping.test.ts`, `summary-notes.test.ts` with `{"release_chart_toggles":true}` (820/820 passed), and `chart-toggles.test.ts` with `{"release_chart_toggles":true,"release_summary_rhythm":true}` (56/56 passed), plus default flags (876/876 passed)                                                                       | held                                                     |
| 4. Combined `release_chart_grouping: true` and full `staging.json` flip on the 4 modified suites                                         | executed `apps/web/src/{app,chart-grouping,chart-toggles,summary-notes}.test.ts` under `staging.json` (all 4 flags on), under `{"release_chart_grouping":true}`, and under `{"release_chart_grouping":true,"release_chart_toggles":true}`                                                                                                                                                  | broke: finding 1                                         |
| 5. Combined `release_card_comparison: true` + `release_chart_toggles: true` and explicit-false / partial `STILLSTATS_SUITE_FLAGS` matrix | executed all 4 modified files under `{"release_card_comparison":true,"release_chart_toggles":true}` (876/876 passed), plus `chart-grouping`, `chart-toggles`, and `summary-notes` under all-false JSON and `{"release_chart_toggles":false,"release_summary_rhythm":true}` (109/109 passed each)                                                                                           | held                                                     |
| 6. Test-order sensitivity and shared-state leak attack (`--sequence.shuffle`)                                                            | executed all 4 modified files with `--sequence.shuffle` under `STILLSTATS_SUITE_FLAGS='{"release_chart_toggles":true}'` (876/876 passed)                                                                                                                                                                                                                                                   | held                                                     |
| 7. Red-provability and flag-on DOM execution probe on new flag-on setups                                                                 | executed temporary happy-dom probe verifying `stackedPlots('on')` renders `.metric-charts-toggled` with 2 plots only when `chartChoice` is passed (1 plot without it), and the flag-on placeholder renders `.placeholder-chart-toggles` and `.placeholder-chart` only with revenue consent                                                                                                 | held                                                     |
| 8. AC 2 expectation-preservation and product-code diff audit                                                                             | inspected `git diff e9efe676..HEAD --name-status` and every `expect(` line in the diff                                                                                                                                                                                                                                                                                                     | held                                                     |
| 9. AC 3 and `#297` rule-coverage audit across all 32 touched tests                                                                       | audited all 26 `app.test.ts` tests (19 with flag-on counterparts, 7 flag-off-only checked against `chart-toggles.test.ts:875` and `video-chart-toggles.test.ts:204,240`), 5 other-epic tests, and 1 `chart-toggles.test.ts` test                                                                                                                                                           | cleared                                                  |
| 10. AC 4 audit (`apps/web/src/chart-grouping.test.ts:183`)                                                                               | inspected `git diff e9efe676..HEAD -- apps/web/src/chart-grouping.test.ts` hunks (`:486`, `:523`) and lines `183-190`                                                                                                                                                                                                                                                                      | cleared                                                  |
| 11. Comment accuracy and helper contract audit                                                                                           | read `withChartToggles`, `revenueOnlyDetailApi`, `paidApi`, `paidApiWith`, `Placeholder.tsx:261-409`, `metric-charts.ts:620-633,809-834`, `summary-notes.test.ts:1-9,122-130,217-370`, and `chart-grouping.test.ts:489-552`                                                                                                                                                                | cleared                                                  |

**Overall:** Every acceptance criterion of `stillstats#410` for the `#296` production flip holds: all 96 non-DB web test files (3,990 tests) and 60 non-web non-DB test files (1,459 tests) pass under default flags and under the exact `#296` production-flip JSON (`release_chart_toggles: true`), all 94 `apps/web/src` suites (3,854 tests) also pass with both `release_chart_toggles` and `release_summary_rhythm` on, shuffled runs show zero state leakage, zero product code or existing expectations changed, and `chart-grouping.test.ts:183` is untouched. One **LOW** test-suite break was proved by execution: the two brand-new `release_chart_toggles: on` running-total tests added in `apps/web/src/app.test.ts:3532` and `:13989` assert `release_chart_grouping: false` headings and values (`'RPM'`, `'Impressions click-through rate'`, `'CTR 4.0%'`) without pinning `release_chart_grouping: false`, doubling `app.test.ts`'s failures under `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}'` from 2 pre-existing flag-off tests to 4 (including these 2 permanent post-`#297` tests). There are no merge blockers for `#410` or `#296`.

## Confirmed Issues

### 1. Two new `release_chart_toggles`-on tests in `apps/web/src/app.test.ts` fail when `STILLSTATS_SUITE_FLAGS` enables `release_chart_grouping` — LOW

- **Location:** `apps/web/src/app.test.ts:3532-3565`, `apps/web/src/app.test.ts:13989-14010`
- **Attribution:** introduced by this branch. `git log --oneline --reverse -S"every chart of the saved chart choice" e9efe676cd251a3595440f661c64dd116fce1dc2..HEAD -- apps/web/src/app.test.ts` and `git log --oneline --reverse -S"paidApiWith" e9efe676cd251a3595440f661c64dd116fce1dc2..HEAD -- apps/web/src/app.test.ts` both point to commit `e5cfa985` (`stillstats#410 Every test that fails with release_chart_toggles on in production's values sets its own flags, so the flip PR can pass`). On `$BASE` (`e9efe676`), `apps/web/src/app.test.ts` had only the two pre-existing flag-off tests (`grep -c` gives 1 for each); commit `e5cfa985` added these two new `release_chart_toggles: on` tests as their permanent post-`#297` homes without pinning `release_chart_grouping: false`, raising `app.test.ts` failures under `release_chart_grouping: true` from 2 (both flag-off, removed by `#297`) to 4.
- **Real-world trigger:** test-suite only; no production user path is affected. CI's `flag-values` job (`.github/workflows/ci.yml:131-144`) runs `pnpm test` with `STILLSTATS_SUITE_FLAGS=$(jq -c . apps/api/flags/production.json)` whenever any flag in `production.json` is `true`, and local staging runs use `apps/api/flags/staging.json` (`release_chart_grouping: true`). These two new tests do not fail `#296`'s flip PR (where `release_chart_grouping` is `false`), but because they are intended to survive `#297`, they will fail epic `#245`'s flip PR (`stillstats#283`) when `release_chart_grouping` turns on in production. **LOW, capped for no production user path.**

**Evidence**

```ts
// apps/web/src/app.test.ts:3532-3539, :3556-3561
  test('Everything applied from the layout dialog brings back every metric card, every chart of the saved chart choice in the saved mode and the windows after publish, with no reload, with release_chart_toggles on', async () => {
    withChartToggles(
      revenueOnlyApi({
        chartMode: 'aggregate',
        chartChoice: ['engagedViews', 'watchTime', 'revenue', 'rpm'],
      }),
      true,
    )
    // ...
    expect(headingsIn(container)).toEqual([
      'Engaged views',
      'Watch hours',
      'Estimated revenue',
      'RPM',
    ])
```

```ts
// apps/web/src/app.test.ts:13989-14009
  test.for(chartToggleStates)(
    'the impressions and CTR charts read each day daily, and the sum and the channel CTR to date as a running total, with release_chart_toggles %s',
    async (toggles) => {
      paidApiWith(toggles, ['impressions', 'ctr'])
      // ...
      await click(buttonNamed(container, 'Running total'))
      const running = [
        await chartNamed(container, 'Impressions').readAfter('End'),
        await chartNamed(container, 'Impressions click-through rate').readAfter('End'),
      ]
```

**Failure mode**

Under `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true,"release_chart_toggles":true}'` (and under `apps/api/flags/staging.json` or `{"release_chart_grouping":true}` alone), `stillstats#382` keeps RPM and CTR on their own daily rates in Running total mode and heads them `'RPM by day'` and `'Impressions click-through rate by day'`. Executed against HEAD `d88f692a` via `docs/reviews/stillstats-410/repro/vitest.config.ts`: both new tests fail — `:3556` with `AssertionError: expected 'RPM', received 'RPM by day'`, and `:14002` with `Error: No Impressions click-through rate chart` (and with that heading matched, CTR reads `'CTR 2.0%'` rather than `'CTR 4.0%'`).

**Recommended fix**

```diff
--- a/apps/web/src/app.test.ts
+++ b/apps/web/src/app.test.ts
@@ -3530,13 +3530,17 @@ describe('the channel summary and its charts in Revenue only (stillstats#102)',
   // With the toggles on, the saved chart choice of the four charts shows them in the layout's card
   // order, and the engaged views chart's heading names engaged views alone (stillstats#293).
   test('Everything applied from the layout dialog brings back every metric card, every chart of the saved chart choice in the saved mode and the windows after publish, with no reload, with release_chart_toggles on', async () => {
-    withChartToggles(
+    const api = withChartToggles(
       revenueOnlyApi({
         chartMode: 'aggregate',
         chartChoice: ['engagedViews', 'watchTime', 'revenue', 'rpm'],
       }),
       true,
     )
+    api.clientSettings = {
+      ...api.clientSettings,
+      flags: { ...api.clientSettings.flags, release_chart_grouping: false },
+    }
     const { container } = await render()
     expect(cardsIn(container)).toHaveLength(1)
 
@@ -13989,7 +13993,11 @@ describe("a paid channel's impressions and CTR history in the channel summary (c
   test.for(chartToggleStates)(
     'the impressions and CTR charts read each day daily, and the sum and the channel CTR to date as a running total, with release_chart_toggles %s',
     async (toggles) => {
-      paidApiWith(toggles, ['impressions', 'ctr'])
+      const api = paidApiWith(toggles, ['impressions', 'ctr'])
+      api.clientSettings = {
+        ...api.clientSettings,
+        flags: { ...api.clientSettings.flags, release_chart_grouping: false },
+      }
       const { container } = await render()
       const daily = [
         await chartNamed(container, 'Impressions').readAfter('End'),
```

**Remediation brief**

- **Design intent:** `apps/web/src/fake-api.ts` seeds `api.clientSettings.flags` from `STILLSTATS_SUITE_FLAGS`, so any test that asserts `release_chart_grouping: false` running-total behaviour (`stillstats#382` changes RPM's heading to `'RPM by day'` and CTR's heading to `'Impressions click-through rate by day'` with daily CTR in Running total mode) must pin `release_chart_grouping: false` explicitly on that test's fake API — the same pattern this branch already uses at `apps/web/src/chart-toggles.test.ts:1402-1407` for `release_summary_rhythm: false`. Keeping the pin inside these two tests rather than inside `revenueOnlyApi` or `paidApiWith` ensures sibling tests (such as `:14014`) continue exercising the live suite value of `release_chart_grouping`. When `stillstats#285` later removes `release_chart_grouping`, TypeScript (`pnpm --filter @creator-analytics/web typecheck`) will flag both pins so the tests are updated to `#382`'s post-flag headings/values rather than leaving stale flag pins behind.
- **Full surface:** `apps/web/src/app.test.ts:3533-3539` and `apps/web/src/app.test.ts:13992`. No other new test added by this branch fails under `release_chart_grouping: true`, `release_summary_rhythm: true`, or `release_card_comparison: true`.
- **Must preserve:** Both tests' `release_chart_toggles` settings (`true` at `:3533`, `'off'` and `'on'` at `:13989`), every existing expectation unchanged, `paidApiWith` unpinned for `release_chart_grouping` so `:14014` keeps reading the suite flag, and all 876 tests across the 4 modified files passing with `STILLSTATS_SUITE_FLAGS` unset, with `{"release_chart_toggles":true}`, and with `{"release_chart_toggles":true,"release_summary_rhythm":true}`.
- **Do not touch:** `apps/web/src/chart-grouping.test.ts:183` (explicitly excluded by `stillstats#410` AC 4, belongs to epic `#245` / `#283`), `apps/web/src/app.test.ts:3501` (pre-existing flag-off `Everything` test that `#297` removes with `release_chart_toggles`), and all product code.
- **Proof:** `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true,"release_chart_toggles":true}' pnpm exec vitest run --config docs/reviews/stillstats-410/repro/vitest.config.ts --root . apps/web/src/app.test.ts -t "Everything applied from the layout dialog brings back every metric card, every chart of the saved chart choice|the impressions and CTR charts read each day daily, and the sum and the channel CTR to date as a running total, with release_chart_toggles on"` (fails 2/2 on HEAD `d88f692a`; must pass 2/2 after the fix, alongside default flags and `STILLSTATS_SUITE_FLAGS='{"release_chart_toggles":true}'`).

## Reviewed and Dismissed

- held: full web suite under default flags, exact `#296` production-flip JSON, and `release_chart_toggles` + `release_summary_rhythm` — all 96 non-DB web test files (3,990 tests) passed under both unset `STILLSTATS_SUITE_FLAGS` and `{"release_card_comparison":false,"release_chart_grouping":false,"release_chart_toggles":true,"release_summary_rhythm":false}`, and all 94 files under `apps/web/src` (3,854 tests) passed under `{"release_chart_toggles":true,"release_summary_rhythm":true}`.
- held: non-web, non-DB suites under exact `#296` production-flip JSON — all 60 non-DB test files (1,459 tests) across `apps/extension`, `apps/site`, `packages/api-types`, `scripts`, and `apps/api/src/{flags,flag-values,flags-command}.test.ts` passed with zero failures.
- held: exact `stillstats#410` AC 1 proof commands — `app.test.ts`, `chart-grouping.test.ts`, and `summary-notes.test.ts` passed 820/820 with `{"release_chart_toggles":true}`, `chart-toggles.test.ts` passed 56/56 with `{"release_chart_toggles":true,"release_summary_rhythm":true}`, and all 4 files passed 876/876 without `STILLSTATS_SUITE_FLAGS`.
- held: combined `release_card_comparison: true` + `release_chart_toggles: true` and explicit-false / partial `STILLSTATS_SUITE_FLAGS` matrix — all 4 modified files passed 876/876 under `{"release_card_comparison":true,"release_chart_toggles":true}`, and `chart-grouping.test.ts`, `chart-toggles.test.ts`, and `summary-notes.test.ts` passed 109/109 under all-false JSON and under `{"release_chart_toggles":false,"release_summary_rhythm":true}`.
- held: test-order sensitivity and shared-state leak attack (`--sequence.shuffle`) — all 4 modified files passed 876/876 in shuffled order under `STILLSTATS_SUITE_FLAGS='{"release_chart_toggles":true}'`, showing no `setViewport`, `api.clientSettings`, or portal leakage between tests.
- held: red-provability and flag-on DOM execution probe — verified in happy-dom that `stackedPlots('on')` renders `.metric-charts-toggled` with 2 plots only when `chartChoice` is supplied (1 plot without it), that the flag-on placeholder setup renders `.placeholder-chart-toggles` and `.placeholder-chart` only with `revenueConsentedAt` set (an empty `charts` cell without it), and that the new flag-on tests for `Everything`, RPM switch, impressions/CTR history, free-channel fallback, and Pro channel each observe flag-on rendering.
- held: AC 2 expectation-preservation and product-code diff audit — `git diff e9efe676..HEAD` touches only the 4 test files (`app.test.ts`, `chart-grouping.test.ts`, `chart-toggles.test.ts`, `summary-notes.test.ts`) with zero product code edits and zero altered expectations on existing tests.
- cleared: AC 3 and `#297` rule-coverage audit — all 26 previously-failing tests in `apps/web/src/app.test.ts` are accounted for: 19 rules that outlive `release_chart_toggles` now have flag-on tests named for their rules, and the remaining 7 (`:2649`, `:2716`, `:2745`, `:2780`, `:3446`, `:3459`, `:14351`) test retired flag-off behaviour or behaviour already covered under `release_chart_toggles: true` in `apps/web/src/chart-toggles.test.ts:875` (Revenue only upload markers) and `apps/web/src/video-chart-toggles.test.ts:204,240` (video impressions/CTR cards staying plain beside toggle cards, `chart_toggled` event); the 5 tests from other epics (`chart-grouping.test.ts:492,538`, `summary-notes.test.ts:220,238,352`) correctly instruct `#297` to keep them and drop the pin rather than deleting them.
- cleared: AC 4 audit (`apps/web/src/chart-grouping.test.ts:183`) — `git diff e9efe676..HEAD -- apps/web/src/chart-grouping.test.ts` touches only lines `:486` and `:523`, leaving `:183-190` untouched.
- cleared: comment accuracy and helper contract audit — `withChartToggles` spreads `api.clientSettings` and `flags` without clobbering other suite flags; `revenueOnlyDetailApi(saved)` and `paidApi(saved)` default to `{}` preserving every existing caller; `Placeholder.tsx:261-409` and `metric-charts.ts:620-633,809-834` confirm `rpmShownIn(metrics)` excludes RPM without an engaged-views card (`app.test.ts:7998-8002`); and `summary-notes.test.ts:122-130` confirms `cardButtonsIn` selects `.summary-grid .card button`, matching the `#297` comments and the updated Limits header.

## Verdict

Ready to open PR with one **LOW** follow-up (or quick pre-merge fix): **0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW** — no merge blockers for `stillstats#410` or the `#296` production flip (`release_chart_toggles: true`). Finding 1 (`apps/web/src/app.test.ts:3532-3565` and `:13989-14010` failing when `STILLSTATS_SUITE_FLAGS` enables `release_chart_grouping`) is a test-only break with no production user path that can be fixed before merge or tracked ahead of `#283`.

## Remediation — 2026-12-11

Scope: CRITICAL, HIGH and MEDIUM, the default. This review confirmed none, so no finding was in scope. Finding 1 is LOW and deliberately deferred, unworked, for Nick to opt in to (eng-pipeline#34). No code changed this round, so no typecheck, suite run or verify agent was needed: the tree's code is the one this review ran its checks on at `d88f692a`.

| Finding | Commit                                                                                                                                                                  | Proof                                                                                                                                                                                                                                                                                                                                                                                         | Comments added | Verify verdict                                                                                                                                                                                                           |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 (LOW) | — deferred                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                             | —              | LOW tail, default scope (eng-pipeline#34). Fails only once `release_chart_grouping` is on, so it does not gate `#296`'s flip; it must land before `#283`'s flip PR.                                                      |
| 1 (LOW) | `d074ffba` stillstats#410 pre-PR review 1 finding 1: two new release_chart_toggles-on tests failed once release_chart_grouping is on, so they now pin it off themselves | red→green: `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true,"release_chart_toggles":true}' pnpm exec vitest run --config docs/reviews/stillstats-410/repro/vitest.config.ts --root . apps/web/src/app.test.ts -t "<the brief's two test names>"` failed 2/2 before, passed after, and passed under unset flags, `{"release_chart_toggles":true}` and `{"release_chart_grouping":true}` | 0              | proved by execution: the 4 modified files pass 876/876 with `STILLSTATS_SUITE_FLAGS` unset, `{"release_chart_toggles":true}` and `{"release_chart_toggles":true,"release_summary_rhythm":true}`; `pnpm typecheck` passes |

Opt-in, 2026-12-11: Nick opted finding 1 in from the LOW tail, since this branch introduced it and it would fail CI on #245's flip PR #283. The pin sits in the two tests alone, as the brief's Recommended fix shows. Under `{"release_chart_grouping":true,"release_chart_toggles":true}`, `apps/web/src/app.test.ts` now fails only the pre-existing flag-off Everything test at `:3501`, which the brief's Do not touch names and `#297` removes.

## Approach decisions

- A test that asserts `release_chart_grouping: false` behaviour pins that flag off on its own fake API (`api.clientSettings.flags`), never inside a shared helper such as `revenueOnlyApi` or `paidApiWith`, so sibling tests keep reading the suite value. Mirrors `apps/web/src/chart-toggles.test.ts`'s pin of `release_summary_rhythm: false`.
