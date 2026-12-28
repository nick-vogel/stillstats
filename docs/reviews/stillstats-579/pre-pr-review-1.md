# Pre-PR review: stillstats#579 Remove the phone retention release flag

**Branch:** `stillstats-579-phone-retention-flag` vs `origin/main` (merge-base `f7b9fccbc19f5e39cebed968afe7b38f2b53d54c`, Merge pull request #828 from nick-vogel/stillstats-578-phone-controls-flag)
**Reviewed at:** HEAD `34236a222afbcb2cade0e3eb80e76c779565f122` (Merge remote-tracking branch 'origin/main' into stillstats-579-phone-retention-flag), 0 uncommitted and 0 untracked files. 13 files total, +169 / -244.
**Reviewed against:** [stillstats#579](https://github.com/nick-vogel/stillstats/issues/579), #568, #576, the production confirmation in #577, the walk follow-up in #799 and #578, `CONTEXT.md`, ADRs 0004, 0010, 0019 and 0020, `AGENTS.md` and both rule layers. No previous #579 review or separate plan.
**Date:** 2026-12-28
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass (`--fresh`)

## What was verified and how

| Check                             | Method                                                                                                                                                                                                                          | Result                                                                                                                                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and release              | Checked origin, repository instructions, merge-base, status, #577 and the production values at tag `2026.12.26.1` and the merge-base                                                                                            | Clean Stillstats checkout. The flag was on in both versions. Nick confirmed the staging VoiceOver check in #577.                                                                                      |
| Removal                           | Searched the tracked tree for the exact key and prop, then repeated outside `docs/reviews/`. Ran `pnpm flags check`.                                                                                                            | Zero active matches. The unrestricted key search found 19 historical files, the same nine reviews and ten repros as at the base. Both environment files match the two remaining flags.                |
| Width and player                  | Traced both routes from App through video detail, audience retention and retention comparison. Compared the two CSS files after stripping comments.                                                                             | Both views use the inverse of `(min-width: 40rem)`. CSS identical. The desktop legend, player eligibility, seek and event paths are unchanged.                                                        |
| Static checks                     | `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, `git diff --check` against the merge-base                                                                                                        | Passed. Lint reported 132 warnings and three informational messages.                                                                                                                                  |
| Focused tests                     | Temporary config importing the repository Vitest config with `globalSetup: []`. Ran the four changed unit suites, API flag suites and site screenshot tests on Node 24.22.1.                                                    | 114 passed in 13 files.                                                                                                                                                                               |
| Wider tests                       | Same config for `apps/web/src`, `packages/api-types/test` and the three API flag suites. Separately ran the four changed suites and app screens with the production values.                                                     | 4,317 passed in 145 files on Node 26.3.0. The production selection passed 209 tests in five files on Node 24.16.0.                                                                                    |
| Settings failures and old clients | In a temporary test transform, exercised the 20 phone retention tests at 639px in place of 375px, keeping the 640px boundary checks. Failed the settings request, then supplied the old key as false and true in separate runs. | 20 passed in each run on Node 24.22.1.                                                                                                                                                                |
| Test audit                        | Read the changed tests and walk. Loaded the merge-base registry and four components from `git show` in a temporary config using the current test files.                                                                         | At old defaults 23 of 49 failed on behavior or values and 26 passed. With each version's production values the same 36 web cases passed on both versions. No full base checkout on this review route. |
| Browser                           | `pnpm test:browser` including both builds on Node 26.3.0                                                                                                                                                                        | All 324 steps passed with zero content security policy violations. The walk logged non-fatal 401 responses and simulated player blocks.                                                               |
| Tooling and evals                 | `pnpm test:tooling` and `pnpm test:evals`                                                                                                                                                                                       | 280 and 124 passed respectively on Node 24.22.1.                                                                                                                                                      |
| Full integration suite            | The root setup starts Postgres. The review procedure excludes starting infrastructure.                                                                                                                                          | Full database-backed suite not run. The browser walk and broader selection used the shell's Node version outside the project's requested range.                                                       |

**Overall:** Ready to open a PR with one LOW comment correction. The phone layout follows width even when settings are unreadable. The broader layout stays intact at 40rem and above. The only remaining references to the key are in the review archive.

## Approach decisions

- Keep past review evidence intact and report the unrestricted search separately, following #578. The literal zero-match criterion in #579 only holds outside that archive.

## Confirmed Issues

### 1. Comment hygiene — LOW

- **Pre-existing, untouched.** `apps/web/src/phone-retention.test.ts:7-9` says the walk “measures both at 375 and 320 pixels in Chrome”. Replace that claim with “The Chrome walk checks pick layout at 375 and 320 pixels and taps Remove and Go to at 375 pixels.” Keep the VoiceOver note. The walk returns before tapping Remove at 320px (`apps/site/test/screenshot/browser-walk.ts:10321-10324`), uses 375px for Go to (10423-10485) and taps the relative plot at 320px (10501-10513). The merge-base has the same claim at line 8 and the same width guards. The branch history search for that phrase returned no changes.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- The 19 archive files preserve prior evidence. They sit outside the active test selection. Changing them would alter the historical record.
- Empty flag overrides still reset intercepted reads, theme, viewport and navigation. The padding step sets its own viewport and navigates before both measurements. The following step does the same. The separate screenshot capture still reads production values.
- Settings still reads the subscription-ending flag at `apps/web/src/App.tsx:1845`. Its production value is false, which matches the walk's missing-key behavior. Keep the shared flag reader and the other registry entries.
- The 640px tests assert the phone behavior first. The desktop assertions preserve a live breakpoint contract. They do not test only the absence of a retired flag.

## Minor / nits

None beyond finding 1.

## Test quality

No new unit cases, removal-only tests or tautologies. The two obsolete flag-off cases and one alternate long-title walk row were removed. All 20 phone retention cases, both phone cold-load cases and the real registry expectation failed with the old modules at their defaults. The 26 green cases exercise existing behavior, including the Average viewed interaction from #635, desktop placeholders and the separate test registry. Keep them. No shared calculation changed.

## Before opening the PR

- **CI readiness:** No review blocker. The full project suite and independent gates still need green results before merge.
- **Commit hygiene:** Only this review document was added during the review. Keep temporary test configs and logs out of the branch.
- **Likely reviewer ask:** State the archive exception alongside the search result in the PR.

## Verdict

Ready to open a PR with follow-up. Zero CRITICAL, HIGH or MEDIUM findings. Finding 1 can follow separately.
