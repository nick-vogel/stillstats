# Pre-PR review: stillstats#698 RPM in the Year report (adversarial)

**Branch:** `stillstats-698-year-report-rpm` vs `origin/main` (merge-base `55882783017ed46d84e932a1a673a833011b684a`, Merge pull request #696)
**Reviewed at:** HEAD `66e59e7082136cbf145f67be33d3766e16f58718` (stillstats#698 pre-PR review 1), no uncommitted changes, 28 files total, +5433 / −171
**Reviewed against:** the issue stillstats#698 and its acceptance criteria, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-25
**Reviewer:** Opus 5.6 (effort level not visible to the session), adversarial pass

## What was verified and how

| Check                                                                | Method                                                                                                                                                             | Result                                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Setup: full suite on the branch head                                 | `pnpm test`                                                                                                                                                        | 329 files, 8559 passed, 2 expected fail                     |
| Setup: types, lint, private terms                                    | `pnpm -r typecheck`, `biome check apps packages`, `pnpm check:private --range origin/main..HEAD`                                                                   | all exit 0 (lint has 80 warnings, not compared to the base) |
| Setup: migration snapshot                                            | 0058's snapshot compared to 0057's and to the SQL                                                                                                                  | the check is the only change, and it matches the SQL        |
| 1. RPM differs from the channel screen's                             | 6000 random reports through `yearCardsOf` and the channel screen's `revenueCardOf`: 6 currencies, 7 locales, switch off and on, zero, negative and refused figures | held                                                        |
| 2. The change alters another metric                                  | 2500 random reports, the eleven other metrics on the page and in the picture, against the base's own modules                                                       | held                                                        |
| 3. RPM overlaps or is cut in the picture                             | 24,322 random pictures with RPM in every place, both sizes, 3 locales, by the layout test's own overlap rules and letter widths                                    | held                                                        |
| 4. A card with a sentence breaks the page or the print at 12 metrics | Chrome on a build of the head: no consent, outside the Partner Program, no revenue                                                                                 | held                                                        |
| 5. RPM below zero, beside a year of none and a refused year          | Chrome, page, print and the chat picture                                                                                                                           | held                                                        |
| 6. A selected year with no engaged views                             | Chrome, page, print and the panel's checklist                                                                                                                      | held                                                        |
| 7. The switch in Settings misses a place                             | Chrome, the real switch, then the card, its change and the picture's description                                                                                   | held                                                        |
| 8. The release before reads a choice that names RPM                  | the base's own `yearCardsOf`, `metricCountOf` and `nextMetricsOf`                                                                                                  | held, with a note below                                     |
| 9. An uncached visit costs more queries                              | `apps/api/src/year-report.test.ts` against the fake Google                                                                                                         | held                                                        |
| 10. The migration on stored choices                                  | `packages/database/test/year-report-rpm-migration.test.ts` in real Postgres                                                                                        | held                                                        |
| 11. Fast ticks, and saves that fail                                  | `apps/web/src/year-report-page.test.ts`                                                                                                                            | held                                                        |
| 12. The first load passes its budget                                 | `apps/web/test/initial-javascript.test.ts`                                                                                                                         | held                                                        |

**Overall:** No attack broke the branch. RPM agreed with the channel screen in every state tried, the other metrics are unchanged from the base, and the page and the picture held their layout. The repo's own browser walk was not run, so its steps for 12 metrics in dark mode are not confirmed by this pass.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: RPM equals the channel screen's RPM line. 6000 random reports, including no engaged views, amounts under a cent, amounts below zero and refused years. The en dash, "Unavailable", the change line and the panel's offer of RPM all matched an independent calculation.
- held: the eleven other metrics are equal to the base's cards, pictures and checklist in 2500 random reports, so the net subscribers line shared with RPM (`lineAroundZeroOf`) reads as it did.
- held: no overlap, cut text, missing label or text past the side margins in 24,322 random pictures with RPM. The letter widths are the layout test's, which leave out kerning.
- held: with 12 metrics and a sentence in both the revenue and the RPM card, the page prints on one sheet of A4 and of Letter, every row is full and nothing scrolls sideways at 1280, 728 and 390 pixels, in light mode. RPM is not offered in the picture.
- held: an RPM below zero beside a year with none and a refused year reads "-UZS 48,123.45", an en dash and "Unavailable", with "No figure for 2025 through Oct 13" to a screen reader. The page and print rules above hold, and the chat picture draws it on a number line with no overlap.
- held: a selected year with no engaged views shows an en dash with no change, keeps the other years' figures, and leaves RPM out of the picture's checklist.
- held: the switch in Settings changes the RPM card's figure, its change and the picture's spoken description in Chrome.
- held: the base's page draws every metric it knows from a choice that names RPM, and a tick saves a valid choice. A choice of RPM alone gives it no card until another box is ticked, which the comment in `packages/database/drizzle/0058_year_report_metrics_rpm.sql` states for a rollback. `release_year_report` is off in `apps/api/flags/production.json`, so no production creator can store such a choice today.
- held: five uncached years cost ten Analytics queries, two a year, and the revenue parts come from the query that already ran.
- held: stored choices read back unchanged after migration 0058, RPM is accepted, an unknown name is refused, and every choice the release before can write still saves.
- held: two fast ticks save in order, and a failed save puts back the last choice the server took.
- held: the first load is within its budget, which the branch does not change.
- cleared: `apps/web/src/YearImagePanel.tsx:111` and `:158`, the picture and its checklist both follow a change of the switch while the panel is open.
- cleared: `apps/web/src/App.tsx:754`, the page gets no channel before the preferences are read, so the wrong RPM is never shown first.
- cleared: `apps/web/src/year-report.ts:447`, an answer from an API image without the ad and Premium parts gives "Unavailable" with the switch on, never a wrong RPM.
- cleared: `apps/api/src/year-report-choice.ts:27`, two members who save at once each write a whole valid choice in one statement, and the last stays.
- cleared: `packages/database/drizzle/meta/_journal.json`, `origin/main` holds no other migration 0058, and this one's time is later than 0057's.
- cleared: `apps/web/src/year-report.ts:476`, a year whose total revenue is zero while its ad part is not would show the revenue card's sentence. No known YouTube answer has that shape, and the ticket asks for the same sentence on both cards.
- not run: the repo's browser walk (`pnpm test:browser`). A shorter Chrome script on a build of the head took its place for this change, in light mode and with the chat picture alone. Dark mode at 12 metrics, and a story picture drawn in Chrome, were not checked.
- not run: a real screen reader and a phone's real share sheet, which need a person on a device.

## Verdict

No proven break. Nothing here blocks the PR. No CI workflow runs `pnpm test:browser`, so run it once on this head before the merge to cover dark mode and the story picture.
