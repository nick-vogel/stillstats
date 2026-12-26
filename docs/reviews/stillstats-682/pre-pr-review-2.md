# Pre-PR review: stillstats#682 Remove the release_year_report flag (adversarial)

**Branch:** `stillstats-682-remove-year-report-flag` vs `main` (merge-base `ff4593f598d0fbb7e2f78dc455d9a3a7ffafd846`, Merge pull request #724 from nick-vogel/stillstats-712-revenue-below-zero)
**Reviewed at:** HEAD `980b55929229d094db2a66af1ecfbe63829086fb` (stillstats#682 pre-PR review 1), clean tree, 0 uncommitted and 0 untracked files. 18 files, +408 / −216.
**Reviewed against:** nick-vogel/stillstats#682 and its acceptance criteria, `AGENTS.md` and `.claude/rules/`. `pre-pr-review-1.md` was not used as a source of findings.
**Date:** 2026-12-26
**Reviewer:** Claude Opus 5.6 (effort not reported to the session), adversarial pass

The surface: `README.md`, `apps/api/flags/{production,staging}.json`, `apps/api/src/client-settings.test.ts`, `apps/site/test/screenshot/browser-walk.ts`, `apps/web/src/{App,HeaderMenu,Sidebar}.tsx`, `apps/web/src/sidebar.ts`, `apps/web/src/{app,client-settings,sidebar,year-image-panel,year-report-page}.test.ts`, `packages/api-types/src/flags.ts`, `packages/api-types/test/suite-flags.test.ts`, and the first review's doc and patch.

Local runs used Node 26.3.0, where `.node-version` names 24. The suites, builds and walk ran on temporary exports of HEAD, and of HEAD merged with `main` at `134ed769` (Merge pull request #732 from nick-vogel/stillstats-720-calendar-and-upload-cards), each installed from the frozen lockfile. The probes rendered the real `App` in happy-dom against `apps/web/src/fake-api.ts`, and were deleted after they held.

## What was verified and how

| Check                                                                           | Method                                                                                                                                 | Result                                           |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Attack 1: a settings answer with no value for the flag                          | `App` at `year-report?year=2025` with `flags` absent, `flags` empty, a leftover `false`, a leftover `true`, and a failed settings read | Held                                             |
| Attack 2: malformed years in the address                                        | `App` at nine addresses: no year, an empty, zero, negative, five-digit, unlisted, repeated, non-numeric and full-width year            | Held                                             |
| Attack 3: Back and Forward                                                      | List, then the sidebar's "Year report", then Back, then Forward                                                                        | Held                                             |
| Attack 4: a failed preferences read                                             | `App` at the report's address with `GET /api/me/preferences` refused                                                                   | Held                                             |
| Attack 5: a failed channels read                                                | `App` at the report's address with `GET /api/channels` refused                                                                         | Held                                             |
| Attack 6: a user with no channel                                                | `App` at the report's address with an empty channel list                                                                               | Held                                             |
| Attack 7: a late preferences read                                               | `App` at the report's address with the read held, then released                                                                        | Held                                             |
| Attack 8: a second channel in the address                                       | `App` at `year-report?channel=c-2&year=2025` with two channels                                                                         | Held                                             |
| Attack 9: a values file and the registry out of step                            | `pnpm flags check`, `pnpm flags list` on both environments, `pnpm flags set staging release_year_report true`                          | Held                                             |
| Attack 10: a clash with newer `main`                                            | Merged export: types, build, and `vitest run apps/api apps/web apps/site` with production's flag values                                | Held                                             |
| Attack 11: the sidebar's layout, tab order and press targets with one more item | The whole browser walk (`pnpm test:browser`) on HEAD                                                                                   | Held                                             |
| Attack 12: a leftover use of the flag                                           | `git grep release_year_report` on HEAD, and a search of the merged export                                                              | Held                                             |
| Attack 13: an old page against a new API                                        | Read, not run                                                                                                                          | Cleared                                          |
| Attack 14: concurrent writes and double submits                                 | Read, not run                                                                                                                          | Cleared                                          |
| Attack 15: a caller still passing the removed argument or prop                  | Read, with the type check                                                                                                              | Cleared                                          |
| Attack 16: the flag removed before its release                                  | Read of tag `2026.12.26`                                                                                                               | Cleared                                          |
| Setup: the full suite at the registry's defaults                                | `vitest run` on HEAD, in two shards                                                                                                    | 330 files, 8,590 tests pass, 2 expected failures |
| Setup: the flag-dependent suites at production's values                         | `vitest run apps/api apps/web apps/site` on HEAD with `STILLSTATS_SUITE_FLAGS` from `production.json`                                  | 203 files, 6,296 tests pass, 1 expected failure  |
| Setup: types, build and lint                                                    | `pnpm typecheck` and `pnpm build` on HEAD, `pnpm lint` in the worktree                                                                 | Pass                                             |
| Setup: private terms                                                            | `pnpm check:private --range main..HEAD`                                                                                                | Pass                                             |
| CI on the pull request                                                          | Not read in this pass                                                                                                                  | Not run                                          |

**Overall:** No attack produced a wrong result. "Year report" is in the sidebar and the Menu whatever the client settings say, and its address opens the report. The branch merges with `main` at `134ed769` without a conflict, and the merged tree passes the flag-dependent suites at production's values.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: attack 1, settings with no value for the flag. All five answers kept the address, showed the report for 2025 with its three cards, and kept the sidebar link.
- held: attack 2, malformed years. Every address opened the report. An unusable year fell back to the newest one, and a repeated `year` took the first.
- held: attack 3, Back and Forward. Back returned to `?window=last90`, and Forward reopened the report at the address it had.
- held: attack 4, a failed preferences read. The report opened for 2025 with its link in the sidebar, and the alert showed the failure.
- held: attack 5, a failed channels read. The address stayed, and the page showed the alert with no sidebar. No report can show, since no channel is known.
- held: attack 6, a user with no channel. The page showed "No channel is connected." and its connect button, with no sidebar. This is the app's screen for a user with no channel, not a flag effect.
- held: attack 7, a late preferences read. The link was there before and after the read landed, and the report opened.
- held: attack 8, a second channel in the address. The report opened for 2025.
- held: attack 9, the values files. Both files hold the registry's two flags, and the command refuses the removed name with "not in the flag registry".
- held: attack 10, newer `main`. The merge has no conflict, types and build pass, and 203 files with 6,309 tests pass, with 1 expected failure.
- held: attack 11, the browser walk. It passed with no content security policy violation in 334 steps. It covers the column at its minimum height with two channels, the tab order through "Year report", the Menu below the column, the report at three widths, and the reworked press in the sidebar's empty middle.
- held: attack 12, leftover uses. No code, test or values file names the flag, on HEAD or in the merged export. Only records under `docs/reviews/` do, which the ticket's criterion does not cover.
- cleared: attack 13, `apps/web/src/client-settings.ts:9`, the page reads its settings once, at load, so an open old page keeps the values it loaded. The API image ships the web app and the values file together.
- cleared: attack 14, `apps/web/src/sidebar.ts:90`, the change removes a synchronous read and one redirect effect. It adds no write, request or shared state.
- cleared: attack 15, `apps/web/src/Sidebar.tsx:165` and `:246` and `apps/web/src/HeaderMenu.tsx:145`, the only callers of `sidebarLinksOf` outside its tests, each pass two arguments. The type check would refuse a leftover prop.
- cleared: attack 16, `apps/api/flags/production.json` at tag `2026.12.26` holds the flag as `true`, and stillstats#681, the production flip, is closed.

## Verdict

No proven break: nothing from this pass blocks the merge, and there are no follow-ups.
