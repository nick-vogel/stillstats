# Pre-PR review: stillstats#578 Remove the phone controls release flag

**Branch:** `stillstats-578-phone-controls-flag` vs `origin/main` (merge-base `b35c322f01886b8e086f7b05adb57b6c1ebb29af`, Merge pull request #820 from nick-vogel/stillstats-799-site-walk-lines)
**Reviewed at:** HEAD `61a56ed35981c021dd52d39199314730fd6244a2` (stillstats#578 Remove the release_phone_controls flag), one commit, 0 uncommitted and 0 untracked files. 27 files, +496 / -719.
**Reviewed against:** [stillstats#578](https://github.com/nick-vogel/stillstats/issues/578), including the walk follow-up from #799, [stillstats#568](https://github.com/nick-vogel/stillstats/issues/568), `CONTEXT.md`, ADRs 0010, 0011 and 0025, `AGENTS.md`, the repository and global rules, and the reviewer rubric. No earlier review or separate plan for #578.
**Date:** 2026-12-28
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass (`--fresh`)

## What was verified and how

| Check                   | Method                                                                                                                                                                                                                                                                  | Result                                                                                                                                                                                                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production prerequisite | Read `apps/api/flags/production.json` at tag `2026.12.26.1` and at the merge-base                                                                                                                                                                                       | On in both                                                                                                                                                                                                                                                                              |
| Registry and readers    | `pnpm flags check`, `git grep release_phone_controls -- ':!docs/reviews'`, search for the exact prop and removed hook                                                                                                                                                   | Both values files match the two remaining flags. No active references. The unrestricted search at HEAD found 39 files, all historical reviews and repros.                                                                                                                               |
| Width and settings      | Traced the bar, Audience, Year report, summary and its placeholder, charts, list controls and rows, and video detail. Compared the two width queries and server defaults. Compared CSS after stripping comments.                                                        | Both queries use `(min-width: 40rem)`. The phone branch is its inverse, independent of settings. CSS identical. Retention keeps its own gate.                                                                                                                                           |
| Type and hygiene        | `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, `git diff --check HEAD^`                                                                                                                                                                 | Passed. Lint reported 125 warnings and 3 infos on the reviewed tree.                                                                                                                                                                                                                    |
| Focused tests           | Temporary config importing the root Vitest config with `globalSetup: []`. Ran `apps/web/src/phone-`, placeholder, extension product API, suite flags and API flags and flags-command, first with defaults and separately with `STILLSTATS_SUITE_FLAGS` from production. | 296 passed in 15 files in each run                                                                                                                                                                                                                                                      |
| Wider test selection    | Same temporary config, `apps/web`, `packages/api-types`, extension product API, API web entry and client settings                                                                                                                                                       | 4,580 passed. All 22 failures stopped at `packages/database/test/harness.ts:47` before assertions because the skipped setup supplies worker database URLs. These were 3 web build, 12 web entry and 7 client settings cases. No infrastructure started. Full database suite unverified. |
| Other suites            | `pnpm test:tooling`, `pnpm test:evals`                                                                                                                                                                                                                                  | 280 and 124 passed respectively                                                                                                                                                                                                                                                         |
| Browser                 | `pnpm test:browser` including the web and site builds                                                                                                                                                                                                                   | Passed all 325 steps with no CSP violation. The walk logged non-fatal 401 responses and simulated player blocks.                                                                                                                                                                        |
| Test audit              | Read all nine changed unit test files and the walk. Substituted the merge-base web components, width hook module and registry from `git show` using a temporary test config.                                                                                            | Five sampled tests failed on assertions against the old implementation and passed at HEAD. The phone row case needed a longer outer test timeout to see the inner assertion. No full base checkout under this review route.                                                             |
| Desktop bar mutation    | Ran `node docs/reviews/stillstats-578/repro/desktop-bar.mjs` against the walk and tried the recommended predicate in a temporary copy                                                                                                                                   | The step accepted a moving bar on all three screens at 720x450. The audited change caught all three.                                                                                                                                                                                    |

Local runs used Node 26.3.0. The project requests Node 24. No shared calculation changed. The edits in `summary-grid.ts` and `controls-bar.ts` are comments only.

**Overall:** The phone controls, chart order, Chart options, rows, Filters and Columns no longer depend on the release flag. No product regression found. Both findings are LOW and can follow the PR.

## Approach decisions

- Keep the earlier review records intact, as in the removals in #501, #638 and #682. Search active files separately.
- Measure distance from the viewport edge in either direction, as the same walk does at `apps/site/test/screenshot/browser-walk.ts:1938`.

## Confirmed Issues

### 1. The desktop check accepts a bar that scrolls above the screen — LOW

- **Location:** `apps/site/test/screenshot/browser-walk.ts:11218-11229`
- **Attribution:** Pre-existing, untouched. The branch rewrote the step but kept the same one-sided check. `git show HEAD^:apps/site/test/screenshot/browser-walk.ts` has `on.stuckTop > 0.5` at line 11271. `git log --oneline -S'on.stuckTop > 0.5' HEAD^..HEAD` shows the replacement in the reviewed commit.
- **Real-world trigger:** A future style change that lets the bar scroll at 200% zoom would pass this check. LOW because the current product held the bar at the top on every screen measured. The gap affects the walk's evidence for #568.

**Evidence**

```ts
if (bar.hasSelect || bar.hasRadios !== expectRadios || bar.stuckTop > 0.5) {
  problems.push(`${screenName} at ${label}, bar changed: ${JSON.stringify(bar)}`)
}
```

**Failure mode.** Chrome measured 0px after scrolling on Channel, Audience and one video at both desktop sizes. With only the 720x450 bar changed to relative positioning in the page, all three tops measured -212.21875px and the step still passed. The separate inset check at line 5167 runs at 1280px, so a 720px-only regression escapes it.

**Recommended fix.** Replace `bar.stuckTop > 0.5` with `Math.abs(bar.stuckTop) > 0.5`.

**Remediation brief**

- **Design intent:** From 40rem up, the controls stay at the viewport top once the page scrolls past their starting position. Below that width the bar scrolls away. The walk reads actual geometry after a 400px scroll.
- **Full surface:** Change only the shared condition at `apps/site/test/screenshot/browser-walk.ts:11228`. Lines 11198-11227 supply the three routes, both sizes, the role checks and the measured position. A search for `stuckTop` found no second predicate in the walk.
- **Must preserve:** Keep the half-pixel tolerance, Format radio and select checks, both viewport sizes, all three routes, scroll reset, per-screen diagnostics and cleanup. The temporary change passed the normal step and detected only the three deliberately moved bars.
- **Do not touch:** The phone scroll-away check, the separate inset check and the production styles. See Reviewed and Dismissed.
- **Proof:** From the root, run `pnpm test:browser` to build the fixtures and exercise the normal walk, then `node docs/reviews/stillstats-578/repro/desktop-bar.mjs`. The latter exits 1 on HEAD with “The walk accepted a bar that scrolled away at 720x450”. After the change it must exit 0, reporting only the three 720x450 failures in the altered page.

### 2. Comment hygiene — LOW

Introduced by the removal. Both lines already existed at the merge-base. The branch removed the flag-off cases and the bar's size comparison that the headers still describe. `git grep -n 'desktop/flag-off' -- apps/web/src` finds exactly these two lines.

- `apps/web/src/phone-controls-bar.test.ts:5` replace “unchanged desktop/flag-off boxes” with “desktop Format segments and bar position after scrolling”.
- `apps/web/src/phone-video-list.test.ts:5-6` replace “unchanged desktop/flag-off table boxes” with “the switch back to a desktop table at 720px”.

## Needs Further Investigation

None. The database-dependent checks remain a verification gap.

## Reviewed and Dismissed

- Historical references belong to preserved review evidence outside the test runner. No runtime reader, active test or environment value uses the retired flag.
- The table rules at a maximum width of 40rem still serve the exact boundary. The tests render the desktop table and segments at 640px. The separate height condition controls the picker panel alone.
- The phone bar should scroll away. The real desktop bar stays at the top. Finding 1 concerns the test only.
- Empty flag overrides in the walk still restore the viewport, theme and stub state. The shared marked-row selector matches both the phone list item and the desktop table row, and the walk still checks the selected title.
- The missing database fixture explains all 22 setup failures. The branch changed neither the harness nor those three test files.

## Minor / nits

None beyond finding 2.

## Test quality

No new unit cases. The edits adapt coverage to the permanent phone layout and retire the alternate layout. The five sampled checks covered the registry, chart order, Chart options, Format and phone rows. None passed against the base modules. No removal-only test or self-fulfilling assertion found. Finding 1 covers the one-sided geometry check.

## Before opening the PR

- **CI readiness:** The full suite with Postgres and the remaining independent gates still need green results before merge.
- **Commit hygiene:** Only the review and its reproduction belong to this pass.
- **Likely reviewer ask:** The unqualified flag search still finds historical review evidence. The active tree is clear.

## Verdict

Ready to open a PR with follow-ups. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW. Neither finding blocks opening the PR. This review does not authorize a merge.
