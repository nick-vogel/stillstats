# Pre-PR review: stillstats#799 phone width and layout fixes (adversarial)

**Branch:** `stillstats-799-site-walk-lines` vs `origin/main` (merge-base `1cf468d6`, Merge pull request #816 from nick-vogel/stillstats-671-rollback-rule-and-relay-alert)
**Reviewed at:** HEAD `0f597fd20c8081329fe183f05ec79370a08d96b6` (stillstats#799 record the remediation of pre-PR review 3), clean working tree, 31 branch files, +3338 / −4304
**Delta under review:** Re-check of `docs/reviews/stillstats-799/pre-pr-review-3.md`, added in `1d230494` (stillstats#799 pre-PR review 3, adversarial pass). Both commits below match the closure table. Together they change only `apps/site/test/screenshot/browser-walk.ts`, +523 / −506.
**Reviewed against:** stillstats#799, review 3's two MEDIUM findings and their remediation briefs, `AGENTS.md`, `testing`, `public-repository`, `tests-can-go-red` and `whole-surface-of-a-change`
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## Prior-review closure

Both findings are fixed. None are partially fixed or untouched.

1. `2b8e839b` (stillstats#799 pre-PR review 3 finding 1: phone sideways-scroll checks could not fail). The six page measurements and the toolbar button's right edge use the width the step requested. Shared helpers use the document's client dimensions.
2. `ad4346ca` (stillstats#799 pre-PR review 3 finding 2: 375px steps still drew the phone layout from before the release flags). The listed phone steps use production flags. The walk checks the table's fixed column at 640px and keeps the sticky bar and inline controls at desktop widths. The phone card order check selects its chart in the address.

## What was verified and how

I ran the builds and tests in a temporary export of HEAD with the worktree's dependencies. For each comparison I substituted the walk from the fix's parent in a separate temporary copy. Both fixes change the walk itself, so the changed steps are the regression tests. Node v24.16.0 is below the project's declared minimum of v24.22.1.

| Check             | Method                                                                                                                                                                              | Result                                                                                                                                                                                                                    |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finding 1         | `node docs/reviews/stillstats-799/repro/mobile-overflow-checks.ts` on the parent and HEAD, then five phone steps with and without a 600px element appended to the body on page load | Held. Seven matches on the parent, zero on HEAD. All five steps passed with ordinary content on both versions. With overflow the parent passed four and failed later on a button press. HEAD caught overflow in all five. |
| Finding 2         | `node docs/reviews/stillstats-799/repro/phone-production-layout.ts` on the parent and HEAD, then 14 steps covering column lines, Get more views, chart grouping and summary gaps    | Held. Eleven matches on the parent, zero on HEAD. At 375px production flags gave ten phone rows, Chart options and a bar that scrolled with the page. All 14 steps passed on both versions.                               |
| Full walk         | `pnpm test:browser` twice on HEAD                                                                                                                                                   | The first run failed only on history labels for the last 365 days at 375px. The second passed all 325 steps. Neither run reported a content security policy violation.                                                    |
| History labels    | Replayed the failing step alone on both parents and HEAD and compared the walk through line 5610                                                                                    | Passed on all three. The source through the step is identical. The first changed line is 6081. The cause of the first failure remains unknown.                                                                            |
| Site tests        | `pnpm exec vitest run apps/site/src/ apps/site/test/screenshot/`                                                                                                                    | 92 tests passed in 11 files.                                                                                                                                                                                              |
| Site typecheck    | `pnpm --filter @creator-analytics/site typecheck`                                                                                                                                   | Passed.                                                                                                                                                                                                                   |
| Lint              | `pnpm lint`                                                                                                                                                                         | Passed with 125 warnings and 3 informational diagnostics.                                                                                                                                                                 |
| Public repository | `pnpm check:private --range 1d230494..HEAD`                                                                                                                                         | Passed.                                                                                                                                                                                                                   |

**Overall:** Both original triggers now produce the expected result. The full rerun passed and neither comparison showed a regression from the fixes. This re-check covers the steps named in review 3 and the changes made to fix them. It does not count other phone steps.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Finding 1. The phone list, chart-first summary, What's new notice, 320px Chart options heading and Sort by toolbar each rejected the injected overflow and accepted the ordinary layout.
- held: Finding 2. The listed steps exercise the production phone controls where present and retain the desktop checks, including sideways scrolling of the fixed column in both colour schemes.

## Verdict

**No proven break.** 0 CRITICAL, 0 HIGH, 0 MEDIUM and 0 LOW. No merge blocker or follow-up from these two fixes.
