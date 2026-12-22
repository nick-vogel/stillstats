# Pre-PR review: stillstats#634 Average viewed after a preferences reset (adversarial)

**Branch:** `stillstats-634-average-viewed-card` vs `origin/main` (merge-base `b7ad6f66`, Merge pull request #639 from nick-vogel/stillstats-633-average-viewed-flag)

**Reviewed at:** HEAD `7dd76606b6e25fb50f2eda2c21418c742233db86` (stillstats#634 pre-PR review 4 remediation closure). The branch diff covers 36 files, +2,011 / −112. The checkout began with no tracked changes and seven untracked files under `repro/`.

**Reviewed against:** [Pre-PR review 4](pre-pr-review-4.md), finding 1, its preservation requirements and its remediation table. Re-check only.

**Delta under review:** The only matching commit after `37fb34cc` (stillstats#634 pre-PR review 4) agrees with the table. Commit `b971cd4c` (stillstats#634 pre-PR review 4 finding 1: a reset whose answer lost its body left the old layout to be saved back) changed two files, +65 / −4.

**Date:** 2026-12-21

**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                                                           | Method                                                                                                                                                                                                                                                        | Result                                                                                                                                               |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                                              | Checked origin, AGENTS.md, commit objects, subjects and the fix diff. Loaded the parent App.tsx from a temporary copy made with `git show b971cd4c^:apps/web/src/App.tsx` through a Vitest load hook. Used Node 24.16.0 and Vitest with both caches disabled. | Same test inputs against the parent and HEAD.                                                                                                        |
| Existing suites                                                 | `pnpm exec vitest run --no-cache --no-fsModuleCache apps/web/src/{app,preferences}.test.ts` and the same command for `apps/web/src/{card-change,chart-grouping}.test.ts`                                                                                      | 846 and 347 passed respectively. Happy DOM logged disabled iframe loads.                                                                             |
| A. Original interrupted body                                    | `pnpm exec vitest run --no-cache --no-fsModuleCache --config docs/reviews/stillstats-634/repro/reset-body.config.mts --root .` and both new App cases matching `loses its body`                                                                               | Held. All three saved three cards on the parent and eleven on HEAD with a stable flag. Both App cases saw one DELETE.                                |
| B. Ordinary resets                                              | Selected App tests matching `Reset preferences` and ran `pnpm exec vitest run --no-cache --no-fsModuleCache --config docs/reviews/stillstats-634/repro/flag-reset.config.mts --root .`                                                                        | Held. All 26 selected App cases and both flag transitions passed on both versions, including late reads, failed DELETE, queued changes and rollback. |
| C. Interrupted body with a changed flag and successful recovery | Successful GET control in the proof below                                                                                                                                                                                                                     | Held. The parent saved three cards. HEAD kept all twelve expected after removing Charts.                                                             |
| D. Interrupted body with a changed flag and failed recovery     | Failed GET case in the same proof                                                                                                                                                                                                                             | Broke. The original alert disappeared and the next edit dropped Average viewed. See finding 1.                                                       |

**Overall:** The retry recovers the server layout when the read succeeds. When it fails, the tab treats a guess based on its startup flags as confirmed. The next edit can still overwrite part of the reset without warning.

## Prior-review closure

Zero fully fixed, one partially fixed, none untouched. Review 4 finding 1 explicitly required the original error to remain visible and stale edits to be prevented when recovery failed. The remediation table records a deliberate local fallback instead. The original repro passes, but that fallback fails the stated preservation check.

## Confirmed Issues

### 1. A failed recovery read hides the reset warning and lets an edit drop Average viewed — MEDIUM

- **Location:** `apps/web/src/App.tsx:411–419,1082–1095,1291–1306,1381–1405`
- **Attribution:** Introduced. `git show b7ad6f66:apps/web/src/App.tsx` shows a fixed Everything at 1054. The base layouts had no Average viewed flag. `git log --oneline --reverse -S'readPreferences().catch(fallback)' b7ad6f66..HEAD` identifies `b971cd4c`. The parent showed the original body error but saved the old three-card subset after the edit. The missing warning is a regression. The incorrect save is the unclosed part of review 4 finding 1, counted once.
- **Real-world trigger:** A creator leaves Settings open across an Average viewed rollout. A connection drop interrupts the response after the server commits the reset and also prevents the immediate recovery read. Once connectivity returns, the creator removes Charts. This requires a flag transition and a network interruption. A fresh reset can restore the card. The fake tests the sequence, without measuring its frequency.

**Evidence**

```ts
return readPreferences().catch(fallback)
```

```ts
clearPreferences(() =>
  preferencesAnswerOf({ layout: appliedCopyOf('everything', hiddenCards) }),
)
```

**Failure mode**

The tab opened with the flag off. The server switched it on and saved thirteen cards including Average viewed. The interrupted body produced an alert on the parent. HEAD showed no alert after the failed GET, marked the local twelve-card copy known and let the creator edit it. Removing Charts saved eleven cards. The expected twelve included Average viewed. The successful GET control preserved it.

**Recommended fix**

Keep the queued recovery read. If it fails, return a distinct committed-reset result carrying the original body error. Complete the known reset effects once, show the cause and explain that the layout needs a refresh. Keep the layout unconfirmed and prevent edits based on either the old draft or the guessed copy until a fresh post-reset read succeeds. A failed refresh must leave the warning and guard in place. Never repeat DELETE.

**Remediation brief**

- **Design intent:** The DELETE status establishes that the reset committed. Only a server answer establishes which cards it saved. The tab's flags decide what it can display. The full saved layout supplies the hidden cards for the next edit.
- **Full surface:** In `apps/web/src/App.tsx`, keep the GET at 265–269 inside the operation at 411–419 and 1083–1087. Distinguish a committed reset with unknown layout at 574–590 and 1088–1105. Protect against the initial read at 819–832 clearing that state. Use the existing alert path at 669–677 and 1552. Guard stale draft creation and saves at 1291–1306, 1381–1405, 1426–1446 and 1834, including automatic completion. Keep serialization through `apps/web/src/preferences.ts:488–495`. Extend `apps/web/src/app.test.ts:1936–2030,15050–15117` so the failed-read case checks the warning, no stale save, one DELETE and a correct edit after refresh. The existing failed-read case assumes immediate editing even without a confirmed layout. Make that edit follow recovery.
- **Must preserve:** Confirmation and failed-status alerts, late-read suppression, queued non-layout changes and rollback, support refresh, URL cleanup, reset toast and event once per committed reset. Keep A–C green. A second read failure must preserve the original cause and leave the server's reset intact, as required by `test-every-fallback-path`.
- **Do not touch:** The hidden-card placement algorithm, saved layout formats, rounding or API routes. The successful recovery control already saves the right layout.
- **Proof:** `pnpm exec vitest run --no-cache --no-fsModuleCache --config docs/reviews/stillstats-634/repro/reset-recovery.config.mts --root .` runs the recovery comparison, `repro/reset-recovery.test.ts`, which the reviewer kept outside the repository. The failed-read case must show the original cause and either prevent editing or save exactly the server's reset minus Charts after recovery.

## Reviewed and Dismissed

- held: A. With an unchanged flag, both recovery outcomes saved Everything minus Charts and the regression cases issued one DELETE.
- held: B. Ordinary reset behavior and both flag transitions passed on the parent and HEAD.
- held: C. A successful recovery GET kept Average viewed through the edit even after the flag changed.

## Verdict

One MEDIUM merge blocker, zero CRITICAL, zero HIGH and zero LOW. Close the failed recovery path in finding 1 before merge.
