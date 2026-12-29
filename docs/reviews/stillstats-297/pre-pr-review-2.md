# stillstats#297 pre-PR review 2 (Gemini)

Re-review of `stillstats-297-remove-chart-toggles-flag` over `419df25a..4cbbe192`: the five review 1 remediation commits (63cc5979, 2c4b44c1, e1ae5a91, 7c04fe21, 166f2813), the merge of origin/main 0af23249 (PR #557, stillstats#284), and the CodeQL fix 4cbbe192. Reviewer: Gemini 4 Neon (high).

## Checks run

- `pnpm check:private --range origin/main..HEAD`: passed, with the private list present.
- `pnpm flags check` and `pnpm typecheck`: passed. The registry holds two flags.
- `git grep -l 'release_card_comparison\|release_chart_toggles'`: matches only under `docs/reviews/` and `evals/tasks/`. `release_chart_grouping` and `release_date_range_picker` stay in `packages/api-types/src/flags.ts`, both values files, `apps/api/src/client-settings.test.ts` and `packages/api-types/test/suite-flags.test.ts`.
- Targeted Vitest runs: 10 suites, 847 tests passed.
- `~/.claude/bin/red-check 419df25a` on the seven web test files touched: 233 of 347 "new" tests green on 419df25a, all pre-existing tests whose titles changed (in e1ae5a91, 63cc5979, 7c04fe21, and the merge from #557). No `tests-can-go-red.md` violation.
  - The restored grouping-off test (`apps/web/src/placeholder.test.ts:695-717`) went red in an isolated copy with `Placeholder.tsx:242` changed to `chartModesShownOf(held, true)`: "expected 'heading' to be 'toolbar'".
  - The new single-chart upload marker check (`apps/site/test/screenshot/browser-walk.ts:7851-7879`) opens `/app/?card=engagedViews` and measures the row count, the mirror's absence, `underAxis` and `rowInside` from Chrome's DOM, so a mirror row on one chart or a misplaced lone row throws.
- The CodeQL fix (`apps/web/src/components.test.ts:2934-2935`): `cardLabelsIn` through the file's existing `textOf` returns the same labels as the old tag strip on well-formed card markup; all nine detail-screen tests pass.
- The merge 0af23249 (`git show --remerge-diff`, and the twelve auto-merged files both sides touched): all ten conflict resolutions are clean; `apps/api/src/routes/channel-summary.ts:67` and `apps/site/test/screenshot/stub-api.ts:1377` read the earlier days with `release_chart_grouping` alone; no test or walk step from either side lost its rule.

## Standards

All five review 1 Standards findings are resolved.

1. **LOW** (`comments-must-be-load-bearing.md`, `whole-surface-of-a-change.md`). Comments that still name more than one chart flag, in files the merge touched: `apps/web/src/summary-charts-fixture.ts:13` ("the chart grouping and layout"), `apps/api/src/channel-summary.test.ts:2483-2487` ("the chart flags on too", "with the flags on in staging"), `apps/api/src/channel-history.test.ts:654` ("the chart flags on"), `apps/site/test/screenshot/stub-api.ts:330` and `:418` ("the API's chart flags on"), and `apps/web/src/chart-toggles.test.ts:960` ("with both flags on").

## Spec

No findings. Both review 1 Spec findings are resolved: the grouping-off check is restored, and the upload markers step chooses its own charts and checks the single-chart row. Both removed flags stay removed, no flag was added, and the API and stub read the earlier days with `release_chart_grouping` alone.

**Summary:** Standards 1 finding (LOW). Spec 0 findings.
