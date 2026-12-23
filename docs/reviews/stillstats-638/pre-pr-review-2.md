# Pre-PR review: stillstats#638 Remove the release_average_viewed flag (adversarial)

**Branch:** `stillstats-638-remove-average-viewed-flag` vs `origin/main` (merge-base `22463b7cbde255e1db1a3143f9c920afc89cb532`, Merge pull request #657 from nick-vogel/stillstats-637-flip)
**Reviewed at:** HEAD `f50830c00034aca9dc4826fdc86622b059fadf10` (stillstats#638 pre-PR review 1), clean tree at start. 38 files, +621 / -896, two commits (`53f06670` stillstats#638 Remove the release_average_viewed flag; `f50830c0` the review doc).
**Reviewed against:** nick-vogel/stillstats#638 and its acceptance criteria, `AGENTS.md`, `.claude/rules/`, `CONTEXT.md` (Card). Prior review docs skipped, as the adversarial pass requires.
**Date:** 2026-12-23
**Reviewer:** Claude Opus 5.5 (medium effort), adversarial pass

## What was verified and how

| Check                                                                                      | Method                                                                                                                                      | Result                                                                                       |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Full suite at HEAD (setup)                                                                 | `pnpm test` (Testcontainers Postgres), includes `apps/web/test/initial-javascript.test.ts` and `apps/api/src/preferences.test.ts`           | green: 307 files, 8,001 passed, 1 expected fail                                              |
| Flag values vs registry (setup)                                                            | `pnpm --silent flags check`                                                                                                                 | green: both values files hold the registry's 2 flags                                         |
| Flag search (acceptance)                                                                   | `git grep -n release_average_viewed -- . ':!docs/reviews'`                                                                                  | no hits (exit 1)                                                                             |
| Web build (acceptance: JS budget)                                                          | `pnpm --filter @creator-analytics/web build`, plus the budget test in the suite                                                             | built; budget test green                                                                     |
| Attack 1: reset whose reply is lost and whose follow-up read fails                         | repro `docs/reviews/stillstats-638/repro/reset-lost-reply-toast.test.ts`                                                                    | **broke**: the error alert and the "Your preferences are reset." success toast show together |
| Attack 2: address names only Average viewed, a chart toggle whose save fails               | happy-dom render of App on `?card=averageViewPercentage`, `failNext('PUT /api/me/preferences')`, press Views                                | held: Views chart gone and `views` out of the address after the failure                      |
| Attack 3: answer without the figure (earlier API image), address names both average charts | happy-dom render with `summaryAverageViewPercentage = {}` and days without the figure, on `?card=averageViewPercentage,averageViewDuration` | held: no card, no Average viewed chart, no Average viewed column                             |
| Attack 4: user with no layout, first preferences read fails                                | happy-dom render with `preferences = {}` and `failNext('GET /api/me/preferences')`                                                          | held: the summary grid holds the Average viewed card                                         |
| Attack 5: DELETE answer holds the card                                                     | `apps/api/src/preferences.test.ts` in the full suite                                                                                        | held                                                                                         |

**Overall:** One proven break, LOW: on the rare reset whose reply is lost and whose follow-up read also fails, the new warning shows beside the success toast, so the creator is told both that the reset failed and that it worked. Everything else attacked held or could not reach the change. No merge blocker.

## Confirmed Issues

### 1. A reset whose reply is lost and whose follow-up read fails shows the error alert and the success toast at once — LOW

- **Location:** `apps/web/src/App.tsx:1077` and `apps/web/src/App.tsx:1095`
- **Attribution:** introduced. At base, `resetPreferences` only cleared the reset alert and then showed the success toast (`git show 22463b7c:apps/web/src/App.tsx | grep -n -A14 'async function resetPreferences'`: `clearAlertFrom(resetAlert)` and, further down, `showSuccess(preferencesResetNotice)`, with no `showError`). Commit `53f06670` (stillstats#638 Remove the release_average_viewed flag) added `if (bodyError !== undefined) showError(bodyError)` for acceptance criterion 4, and left the unconditional `showSuccess` below it.
- **Real-world trigger:** the connection drops after the DELETE's status arrives and before its body, and the follow-up GET fails too. Rare, and it needs two network failures in a row. LOW, capped: no data is wrong (the screen shows Everything, which is what the server saved), only the two messages contradict each other.

**Evidence**

```ts
    if (bodyError !== undefined) showError(bodyError)
    else clearAlertFrom(resetAlert)
    ...
    track(preferencesResetEvent)
    showSuccess(preferencesResetNotice)
```

**Failure mode:** render Settings, make the DELETE's `response.json()` throw and the next `GET /api/me/preferences` fail, press "Reset preferences". The page shows `p[role="alert"]` reading `TypeError: connection closed` and, in the Notifications region, the toast `Your preferences are reset.` In this app an alert from `resetAlert` is the failure of a reset (the `start(resetPreferences, resetAlert)` catch puts every other reset failure there), so the alert says the reset failed while the toast says it worked. The repro run fails with `expected 'Your preferences are reset.' not to be 'Your preferences are reset.'`.

**Recommended fix**

```diff
     track(preferencesResetEvent)
-    showSuccess(preferencesResetNotice)
+    if (bodyError === undefined) showSuccess(preferencesResetNotice)
```

Then add to the existing test at `apps/web/src/app.test.ts:15181` (`after a reset whose reply is lost and whose follow-up read fails, the creator sees a warning, cleared by a later clean reset`), right after its alert assertion, `expect(toastText()).toBeNull()`, and after the later clean reset, `expect(toastText()).toBe(preferencesResetNotice)`. See the first one red before the fix.

**Remediation brief**

- **Design intent:** a reset whose status landed is a reset the server saved. When neither its body nor a follow-up read arrives, the app shows the fallback Everything (now identical to the server's) and, per acceptance criterion 4 of #638, a warning. The warning and a success toast must not both claim the outcome. The warning stays, since criterion 4 asks for it; the toast goes on that one path only. If Nick prefers the toast and no alert, that is the "PR shows why none is needed and Nick has agreed" branch of criterion 4, and the fix becomes removing the `showError` call instead.
- **Full surface:** `apps/web/src/App.tsx:1095` (the toast); the test at `apps/web/src/app.test.ts:15181`. `clearPreferences` at `apps/web/src/App.tsx:409-424` stays as it is.
- **Must preserve:** every other step of `resetPreferences` on the lost-reply path: `track(preferencesResetEvent)` (the reset happened), `setConfirmedSaved`, `setServerPreferencesKnown(true)`, the `setSaved` merge of changes made during the reset, `readSupport()`, `setFailedSave(null)`, and the `navigate(routeWithoutPreferences(...), { replace: true })`. The success toast on a normal reset and on a lost reply whose follow-up read succeeds: `apps/web/src/app.test.ts:1384` (`expect(toastText()).toBe(preferencesResetNotice)`) and the test `after a reset whose reply is lost and whose follow-up read succeeds, no warning shows` in the `Average viewed without a release flag (stillstats#638)` describe. The alert text and its clearing by a later clean reset, held by the test at `apps/web/src/app.test.ts:15181`.
- **Do not touch:** the chart toggle revert and the missing-figure path (attacks 2 and 3, held).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-638/repro/vitest.config.ts --root .` fails now and passes after the fix; then `pnpm exec vitest run apps/web/src/app.test.ts -t 'Average viewed without a release flag'`.

## Reviewed and Dismissed

- held: a chart toggle whose save fails, on an address naming only Average viewed (`?card=averageViewPercentage`), goes back on screen and in the address (happy-dom render, attack 2).
- held: an answer without the figure leaves the card, the chart and the numbers table column out even when the address names both average charts (happy-dom render, attack 3).
- held: a user with no layout whose first preferences read fails sees the Average viewed card (happy-dom render, attack 4).
- held: the API's DELETE answers Everything holding the card (`apps/api/src/preferences.test.ts`, full suite green).
- held: the first load stays within its JavaScript budget (`apps/web/test/initial-javascript.test.ts` in the full suite, and `vite build` succeeds).
- held: the flag values files match the registry, so the API starts (`pnpm flags check`).
- cleared: `docs/reviews/stillstats-632/repro/grouped-table-width.ts` and `docs/reviews/stillstats-636/repro/adversarial-table-width.ts` still name the flag; they are earlier reviews' preserved repros, the audit trail, not product code or tests, and the default suite does not include `docs/`.
- cleared: `apps/web/src/client-settings.ts:29`, a web bundle cached from before the deploy reads the now-missing flag as off, and its own flag-off code puts the hidden card back on every save, so a deploy-window tab cannot drop the card.
- cleared: `apps/web/src/metric-set.ts:26`, `everyMetric` gaining `averageViewPercentage` changes no caller: no code compares a set to `everyMetric` by identity (`git grep -n everyMetric`), and every consumer only asks `has`.
- cleared: `apps/web/src/chart-choice.ts:57-62`, a toggle under an address override saves the address's set and so drops a saved-only Average viewed chart; that is the rule for every chart since stillstats#342, not a flag-off leftover.
- cleared: `apps/web/src/chart-choice.ts:57-62`, a press on a video's screen keeps every chosen chart that screen cannot draw (`chartChoiceToggledOf`), so Average viewed stays chosen for the summary.
- cleared: `packages/api-types/src/layouts.ts`, Everything now holds 13 cards, under `maxLayoutCards = 32`.
- cleared: `apps/web/src/App.tsx:1077`, `bodyError !== undefined` misses a body error only if `response.json()` rejects with `undefined`, which it never does.
- cleared: `apps/web/src/App.tsx` `setSaved((current) => ({ ...afterReset, ...saves.changedSince(mark, current ?? {}) }))`, a change made during a lost-reply reset still queues behind it and stays; that path is unchanged from base.
- not run: the browser walk (`pnpm test:browser`), which needs headless Chrome and a full site build; its card counts (10 cards, 13 places) were read against `builtInLayouts.everything` only.
- not run: a real two-image deploy window (old API image with new web, and the reverse); covered only by the cleared reading above and the optional `averageViewPercentage` field.

## Verdict

One proven break, LOW (finding 1): a follow-up, not a merge blocker. No MEDIUM or higher break.
