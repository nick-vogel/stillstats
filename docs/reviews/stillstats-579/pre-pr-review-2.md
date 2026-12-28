# Pre-PR review: stillstats#579 Retention on phones without a release flag (adversarial)

**Branch:** `stillstats-579-phone-retention-flag` vs `origin/main` (merge-base `f7b9fccbc19f5e39cebed968afe7b38f2b53d54c`, Merge pull request #828 from nick-vogel/stillstats-578-phone-controls-flag)  
**Reviewed at:** HEAD `8370ce4d9e338f7774be091a3d0387efe1a15afd` (stillstats#579 pre-PR review 1), clean checkout, 14 files total, +233 / −244  
**Reviewed against:** stillstats#579, the Retention checks in #576 and #568, ADRs 0019 and 0020, the feature flag contract in `docs/deploy.md` and the repository rules  
**Date:** 2026-12-28  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The diff covers both API values files, the flag registry and suite defaults, App, VideoDetail, AudienceRetention, RetentionComparison, the app stylesheet, the cold-load, chart options and phone Retention tests, the browser walk and one prior review record. The record counts toward the diff totals only.

## What was verified and how

| Check                               | Method                                                                                                                                                                  | Result                                                                                                                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout                            | Checked the origin, repository instructions, merge-base, commit objects and starting status                                                                             | Stillstats, clean, no project branch ancestor                                                                                                                                            |
| Project suite                       | `pnpm test`                                                                                                                                                             | 363 files passed, 8,503 tests passed and 2 expected failures. This run used Node v24.16.0, below the project minimum. The focused runs, Chrome checks and type checks used Node v24.22.1 |
| Production settings                 | Ran the flag, client settings, Retention, video player, cold-load and chart options suites with the production JSON in `STILLSTATS_SUITE_FLAGS`, without database setup | 187 tests passed in 10 files                                                                                                                                                             |
| Callers                             | Searched the tree for the retired prop and component calls. Ran type checks for the web app, site and API types                                                         | Passed. Both routes start in App. Only VideoDetailScreen passes the player to AudienceRetention                                                                                          |
| 1. Late response after two removals | Held the first response, removed two of five picks, crossed 640px twice, then released the first response                                                               | Held. Three matching picks in the address, legend and count, one comparison event for three                                                                                              |
| 2. Failed read after removal        | Rejected the curves request, checked the alert and address, then changed another pick                                                                                   | Held. No comparison event for the failed read. Only the remaining pick came back                                                                                                         |
| 3. Failed settings and player       | Rejected the settings request, sought the last point, then had the fake player report error 101                                                                         | Held. One seek to 82 seconds. The value remained readable without a seek button after failure                                                                                            |
| 4. Absent or stale settings         | Opened five picks after a network error at 639px, an HTTP error at 320px and an old false value at 375, 640, 720 and 1440px                                             | Held. Five removable picks below 640px and the ordinary legend from 640px                                                                                                                |
| 5. Layout parity                    | Compared Chrome element rectangles on the two routes against the merge-base web components and stylesheet with the flag on at 320, 375, 639, 640, 720 and 1440px        | Held. All 12 sets matched for the chart, legend, dates, buttons, controls, player, plots and point row where present                                                                     |
| 6. Phone order and touch            | Ran the two comparison steps from #576 in Chrome with empty flags                                                                                                       | Held. The curve and dated picks came first at 375 and 320px. At 375px a tap removed a curve without moving the list heading                                                              |
| 7. Long titles                      | Ran the two #716 steps from zero through five 100-character titles at 375 and 1280px                                                                                    | Held. Dates fit, titles were accessible in full and the list stayed put                                                                                                                  |
| 8. Plot and seek                    | Ran the six single-video phone steps in Chrome, including 639px and 20px text at 320 and 375px                                                                          | Held. Go to restored the selected time. A tap near the relative plot's top kept the plot still and moved the fake player                                                                 |
| 9. Walk reset                       | Ran the numbers table padding step without its old flag wrapper, then the next date wrapping step                                                                       | Held. Both tables kept their padding and the following step passed at all three widths                                                                                                   |
| 10. Regression sensitivity          | Ran HEAD's phone Retention tests with the five merge-base web source files in a temporary copy and no flag                                                              | Held. All 20 failed on the old phone behaviour and passed on HEAD                                                                                                                        |
| 11. Registry drift                  | Ran `pnpm flags check` and the API and suite flag tests, including missing, unknown and malformed values                                                                | Held. Both files matched the two remaining defaults, and invalid values were rejected                                                                                                    |
| 12. Residual flag reads             | Compared tracked matches for the exact name at the merge-base and HEAD, then searched for the prop across callers                                                       | Cleared for active code. All 27 matching lines outside the review archive disappeared. The literal repository search still finds the same 32 lines in 19 archived files                  |

**Overall:** The phone layout works even when the settings read fails. The comparison with the flag enabled on the base found no change at or above 40rem. The browser runs used the relevant walk steps in temporary builds with the sample API and fake player. They cover neither the whole browser walk nor VoiceOver on iOS.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: The late response restored neither removed pick and sent no extra event.
- held: The failed comparison read showed an alert and the next selection recovered from the current address.
- held: The single-video point survived a player refusal and offered no unusable action.
- held: Failed and stale settings left width in control of both phone and desktop layouts.
- held: The measured Retention elements matched the flag-enabled base on both sides of 40rem.
- held: Chrome drew the picks above the candidates at both phone sizes and the Remove tap updated the chart, count and address.
- held: Five long titles kept their full accessible names and left the read dates visible.
- held: The phone plots and Go to moved the player at the selected point, including the larger-text tap cases.
- held: Removing the extra reset around the padding checks left the next walk step working.
- held: The phone tests caught the old default layout when the flag was absent.
- held: The API values files and test defaults agree with the registry. These are fixed inputs at startup, with no concurrent writer in the change.
- cleared: `apps/web/src/RetentionComparison.tsx:239` and `apps/web/src/AudienceRetention.tsx:110` read width directly. The literal zero-match criterion in #579 needs the same archive exclusion as #578. All surviving hits are in unchanged review records and saved repros outside the test paths in `vitest.config.ts`. I treated those as audit history and left them intact.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings. No merge blocker from this pass.
