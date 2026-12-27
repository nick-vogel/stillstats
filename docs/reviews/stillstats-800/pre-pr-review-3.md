# Pre-PR review: stillstats#800 Web test removals (adversarial)

**Branch:** `stillstats-800-web-test-lines` vs `origin/main` (merge-base `0c0b1116261573da28bccba5a0b72ff0d696aaaf`, "Merge pull request #812 from nick-vogel/stillstats-804-scopes-and-refund")
**Reviewed at:** HEAD `fb3daa4ffce9c7499cc3b76f1eaa184daceadbe8` (stillstats#800 pre-PR review 2), clean checkout, 104 files total, +1,712 / −4,551
**Reviewed against:** [stillstats#800](https://github.com/nick-vogel/stillstats/issues/800), `AGENTS.md`, `.claude/rules/`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `CONTEXT.md` and ADRs 0010, 0013, 0014, 0020 and 0024
**Date:** 2026-12-27
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                 | Method                                                                                                                                                         | Result                                                                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope    | Checked origin, instructions, merge base, status and changed paths                                                                                             | Stillstats. 101 web test and helper files, +1,179 / −4,551, net 3,372 removed. Three prior review artifacts excluded from the attacks.                            |
| Baseline              | `pnpm test`                                                                                                                                                    | Passed across 356 files, 8,546 tests passed and two expected failures.                                                                                            |
| Static checks         | `pnpm typecheck`, `pnpm lint` and `pnpm check:private --range origin/main..HEAD`                                                                               | Passed. Lint reported warnings and informational diagnostics.                                                                                                     |
| Differential check    | Substitute one regression at a time in memory. Run the relevant web tests from HEAD, then substitute the merge-base test files with the same app and fixtures. | Four regressions escaped HEAD. Each failed one base assertion. The wider run with all four changes gave 4,304 passes across all 141 test files in `apps/web/src`. |
| Proposed assertions   | Load the recommendations below in memory and run the affected cases with and without those four changes                                                        | Seven passed on unchanged code. Each regression then failed its own assertion.                                                                                    |
| 1. Sponsor report     | Render the channel's last processed day in place of the report cutoff                                                                                          | Broke. 39 passed on HEAD. Base failed on the older video.                                                                                                         |
| 2. Connection event   | Forward the optional landing when the consent screen opens                                                                                                     | Broke. 87 passed on HEAD. Base caught the extra property.                                                                                                         |
| 3. Feedback save      | Reject only 5xx responses when saving Done                                                                                                                     | Broke. 83 passed on HEAD. Base rejected success on 404.                                                                                                           |
| 4. Thumbnail duration | Force US digits in the thumbnail wrapper                                                                                                                       | Broke. 36 passed on HEAD. Base failed on Arabic digits.                                                                                                           |
| 5. Theme read         | Let the first preferences response replace a newer local change                                                                                                | Held. The delayed Light response displaced Dark and failed the assertion.                                                                                         |
| 6. Revenue only       | Insert another note after the summary grid                                                                                                                     | Held. Both the zero and refused revenue cases caught it.                                                                                                          |
| 7. Edit mode          | Ignore moves of the Impressions card                                                                                                                           | Held. Place 8 failed the expected move to 7.                                                                                                                      |
| 8. Player             | Cue the next video with a generic frame title                                                                                                                  | Held. The retained step test read the wrong title.                                                                                                                |
| 9. Upgrade            | Change the web subscription block size from four to five                                                                                                       | Held. The pricing test caught the disagreement.                                                                                                                   |
| 10. Reload            | Ignore the time stored by a preceding page load                                                                                                                | Held. The test saw two reloads within five seconds.                                                                                                               |
| 11. Phone list        | Unwire Escape on the disclosure                                                                                                                                | Held. The test saw the row still expanded.                                                                                                                        |
| 12. Lazy chart        | Switch to the loaded chart component on the next render                                                                                                        | Held. The node identity check caught the remount.                                                                                                                 |

**Overall:** Four deletions violate #800's requirement that another test fail for the same regression. The production code is unchanged. The 12 attacks covered the seven test corrections and five other regression paths. They do not establish equivalence for every deleted assertion. The build and the PR's audit inventory were outside this local pass.

The repro uses the repository's Vitest config with database setup and transform caching disabled. An initial filename filter included database suites without setup, and cached transforms obscured the first comparison. The results above use web-only paths and fresh transforms. Each proof command below exits nonzero on a missed regression. Append `base` to run the old tests. A passing proof prints the failing assertion, which should match the failure described. Run the ordinary tests separately to check the unmodified app. The local Node version was v24.16.0, below the project's v24.22.1 minimum.

## Confirmed Issues

### 1. The printed sponsor report can use the channel date for an older video — MEDIUM

- **Location:** `apps/web/src/sponsor-report.test.ts:298-326`
- **Attribution:** Introduced. `git show` at the merge base has the older-video render at lines 343-358. `git log -S"an older video's report gives"` attributes its removal to `4937f3fa` (stillstats#800 remove the unneeded lines in the web app tests).
- **Real-world trigger:** A creator prints a sponsor report more than 30 days after publishing a video. Reusing the controls bar's date would make a sponsor think the first 30 days include later activity.

**Evidence**

`SponsorReport.tsx:244` renders `sponsorDataThroughOf(answer)`. The page test now checks only `longDateOf('2026-10-10')` for a video published on October 1.

**Failure mode**

Replacing that call with `dataThroughOf(answer.lastProcessedDay)` leaves the helper tests green. Only the old page test expected April 1, 2024 for the March 3 video when the channel had processed through November 16, 2026.

**Recommended fix**

Restore the single older-video render from the merge base. Give the report three complete windows and check the displayed cutoff against April 1. Keep the existing partial-window render.

**Remediation brief**

- **Design intent:** The report ends on the earlier of the last processed day and day 30 counted from the Pacific publish day. Only a rendered report proves which date the page passed to print.
- **Full surface:** Add the case after `apps/web/src/sponsor-report.test.ts:324`. Override `fakeSponsorReport` locally as at base. Its defaults at `apps/web/src/fake-api.ts:142-160` intentionally cover ten days. The only report page call is `apps/web/src/SponsorReport.tsx:244`, with the two formatters at `sponsor-report.ts:198` and `processing.ts:99` in the same directory.
- **Must preserve:** Keep the no-date, recent and Pacific-boundary checks at `sponsor-report.test.ts:196-218`, partial labels, print source and failure cases. Avoid deriving the expected cutoff from the report helper.
- **Do not touch:** The report calculation, shared fixture and print styles. The test concerns the displayed date only.
- **Proof:** `node docs/reviews/stillstats-800/repro/coverage.mjs report`

### 2. The connection-open event can pick up the upgrade landing — MEDIUM

- **Location:** `apps/web/src/consent.test.ts:34-52`
- **Attribution:** Introduced. The merge-base `git show` has both events at lines 85-93. `git log -S'a connection consent with a landing'` identifies `4937f3fa` (stillstats#800 remove the unneeded lines in the web app tests).
- **Real-world trigger:** A signed-in creator with no channel chooses Connect a channel from Upgrade. The app needs the return destination for navigation. Adding it to the opening event would change what gets tracked.

**Evidence**

The open check calls `openedEvent({ consent: 'connection' })`. Only the continuation check loops over the two landing cases.

**Failure mode**

Forwarding the available `landing` on open adds `landing: 'upgrade'` to `connect_channel_clicked`. The plain connection has no such property. The navigation test checks the request and redirect, so it stays green too.

**Recommended fix**

Exercise `openedEvent(connectionRequestOf(route))` for both `{}` and `{ upgrade: true }` in the existing opening test. Expect exactly `{ name: 'connect_channel_clicked' }` each time.

**Remediation brief**

- **Design intent:** The connection request carries the landing back to the API. The event contract in `apps/web/src/landing.ts:35,44` gives opening only a name and continuing only a name and consent kind.
- **Full surface:** Change `apps/web/src/consent.test.ts:34-36` only. `App.tsx:1876,943` passes the request from `consent.ts:120` to `openedEvent` at line 85. `analytics.ts:31-33` forwards all remaining properties. The paired continuation is at `consent.ts:90`.
- **Must preserve:** Keep the no-landing path, both continuation cases, revenue consent without a channel ID, and the actual upgrade return URL checked by `app-upgrade-and-feedback.test.ts:744-766`.
- **Do not touch:** Event definitions, telemetry, or redirect handling. No new interaction or event is needed.
- **Proof:** `node docs/reviews/stillstats-800/repro/coverage.mjs consent`

### 3. A missing feedback message can appear to save successfully — MEDIUM

- **Location:** `apps/web/src/admin-feedback.test.ts:62` and `apps/web/src/app-upgrade-and-feedback.test.ts:1246-1259`
- **Attribution:** Introduced. The merge-base `git show` includes the 404 at `admin-feedback.test.ts:141`. `git log -S'an unknown message'` traces its deletion to `4937f3fa` (stillstats#800 remove the unneeded lines in the web app tests).
- **Real-world trigger:** A message disappears after the admin opens the list, for example when the sender deletes their account. The admin ticks Done on the stale row.

**Evidence**

`apps/web/src/fake-api.ts:1378-1381` maps `'status'` to 500. The only other remaining save failure in the table is `'network'`.

**Failure mode**

With the save check narrowed to `response.status >= 500`, the client accepts the 404 error body as a saved message. The old test saw `ok: true`. Adding the 404 to the current screen test showed the box checked instead of unchecked.

**Recommended fix**

Add `['an unknown message', { status: 404, body: { error: 'not_found' } }]` to the Done failure table at `app-upgrade-and-feedback.test.ts:1246`. The existing fake accepts that response.

**Remediation brief**

- **Design intent:** A rejected save keeps the old checkbox state and shows the failure. A missing message during a save differs from a missing list page, which has its own screen.
- **Full surface:** Change just that failure table. `apps/api/src/routes/admin-feedback.ts:42-53` returns the 404 for both PUT and DELETE via `routes/admin.ts:13`. `apps/web/src/admin-feedback.ts:97-109` handles both verbs. `AdminFeedback.tsx:111-133` applies a successful response and line 74 reads its Done state.
- **Must preserve:** Keep the 500 and dropped connection rows, the assertions on the box and alert, both successful verbs at `app-upgrade-and-feedback.test.ts:1229-1244` and the distinct list read failures.
- **Do not touch:** The route, database, client or fake. No retry or fallback change is needed.
- **Proof:** `node docs/reviews/stillstats-800/repro/coverage.mjs feedback`

### 4. Thumbnail lengths can ignore the reader's digits — LOW

- **Location:** `apps/web/src/thumbnail.test.ts:51-54`
- **Attribution:** Introduced. The merge-base `git show` checks Arabic digits at lines 60-63. `git log -S"is written in the locale's own digits"` identifies `4937f3fa` (stillstats#800 remove the unneeded lines in the web app tests).
- **Real-world trigger:** A creator whose browser uses Arabic digits reads a video's duration. The value remains correct but the thumbnail could use a different numbering system from the player.

**Evidence**

The only direct example left is `lengthTextOf(754, 'en-US')`. The Arabic examples in `retention.test.ts` call `timeLabelOf` directly.

**Failure mode**

Forcing `'en-US'` in the thumbnail wrapper leaves the shared formatter unchanged. The base expected `١٢:٣٤` and got `12:34`.

**Recommended fix**

Keep the minute example and add `expect(lengthTextOf(3723, 'ar-EG')).toBe('١:٠٢:٠٣')`. Name the test for localized thumbnail durations so this one example also covers hours.

**Remediation brief**

- **Design intent:** The thumbnail owns the choice to show a length and passes the reader's locale to the shared formatter. Without a supplied locale the browser decides.
- **Full surface:** Edit `apps/web/src/thumbnail.test.ts:51-54`. `Thumbnail.tsx:32,52-56` uses `thumbnail.ts:63-64`, which delegates to `retention.ts:68`.
- **Must preserve:** Keep the default-language markup and missing-duration cases, and the shared formatter boundaries and digit sets in `retention.test.ts:62-76`.
- **Do not touch:** Production formatting or the player test. The player title check held in attack 8.
- **Proof:** `node docs/reviews/stillstats-800/repro/coverage.mjs thumbnail`

## Reviewed and Dismissed

- held: 5. The stale preferences response failed the theme test at `app-video.test.ts:698`.
- held: 6. Both Revenue only cases rejected the duplicate summary note at `app-video.test.ts:1099`.
- held: 7. The keyboard test at `app-edit-mode.test.ts:857` detected an immovable Impressions card.
- held: 8. The player test at `video-player.test.ts:268` caught the generic title on a reused frame.
- held: 9. The pricing test in `upgrade.test.ts` detected the changed web block size.
- held: 10. The second page load at `chunk-error.test.ts:143` exposed the disabled timestamp guard.
- held: 11. The Escape assertion at `phone-video-list.test.ts:283` caught the unhandled key. It claims collapse only.
- held: 12. The identity assertion at `lazy-chart-remount.test.ts:113` detected the remount after a mark.

## Verdict

Three MEDIUM merge blockers (1 to 3), one LOW follow-up (4), zero HIGH and zero CRITICAL. Restore the missing coverage and rerun the proofs and ordinary suite before merge.

## Remediation — 2026-12-27

| Finding    | Commit                                              | Proof                                                                                      | Comments added | Verify verdict                  |
| ---------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------- | ------------------------------- |
| 1 (MEDIUM) | `cbc0da33` stillstats#800 pre-PR review 3 finding 1 | red→green: `node docs/reviews/stillstats-800/repro/coverage.mjs report` (exit 1, then 0)   | 0              | proved by execution             |
| 2 (MEDIUM) | `11295a1f` stillstats#800 pre-PR review 3 finding 2 | red→green: `node docs/reviews/stillstats-800/repro/coverage.mjs consent` (exit 1, then 0)  | 0              | proved by execution             |
| 3 (MEDIUM) | `c1ceb37c` stillstats#800 pre-PR review 3 finding 3 | red→green: `node docs/reviews/stillstats-800/repro/coverage.mjs feedback` (exit 1, then 0) | 0              | proved by execution             |
| 4 (LOW)    | deferred                                            | not run                                                                                    | 0              | below MEDIUM, outside this pass |

With all three fixes in place, before they were committed, `pnpm lint` and `pnpm typecheck` were green. The full `pnpm test` (two shards, 356 files, 8,550 tests) had four failures, each a 5,000 ms test timeout in a file this pass did not change: `app-cards-and-layouts.test.ts`, `app-edit-mode.test.ts`, `phone-chart-options.test.ts` and `average-columns.test.ts` in `apps/web/src`. The machine's load average was about 62 on 14 cores just after the run, with other worktrees' suites running. A likely cause is that load, not measured. A rerun of those four files with the timeout unchanged passed all 156 tests. No single full run was green in this pass, so CI on the pushed head is the check for that. The local Node version was v26.3.0, above the project's range of v24.22.1 up to v25.

No verify agent ran, since the findings are MEDIUM, their proofs were executed, and they touch only test files.

## Approach decisions

- Coverage the line removal lost comes back at the seam that failed the regression: the rendered report for the sponsor cutoff, the event helpers for the consent events, and the admin feedback screen's Done failure table for a refused save. No deleted unit test of `saveDone` returns.
- Expected dates in the sponsor report's page tests are written out, never read from `sponsorDataThroughOf`.
