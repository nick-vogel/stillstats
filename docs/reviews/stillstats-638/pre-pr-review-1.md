# Pre-PR review: stillstats#638 Remove the release_average_viewed flag

**Branch:** `stillstats-638-remove-average-viewed-flag` vs `origin/main` (merge-base `22463b7cbde255e1db1a3143f9c920afc89cb532`, Merge pull request #657 from nick-vogel/stillstats-637-flip)
**Reviewed at:** HEAD `53f06670c1a94e52992040e9eaff13afa3766476` (stillstats#638 Remove the release_average_viewed flag), clean tree, 0 uncommitted and 0 untracked files at review time. 37 files, +461 / -896, one commit.
**Reviewed against:** nick-vogel/stillstats#638 and its acceptance criteria, finding 1 of `docs/reviews/stillstats-634/pre-pr-review-5.md` (which this ticket closes), findings 5 and 6 of `docs/reviews/stillstats-635/pre-pr-review-1.md` and the epic review findings listed on #632 (as named in the issue), `AGENTS.md`, `.claude/rules/`, the global rules and the reviewer rubric, and `CONTEXT.md` (Card). No plan or spec doc names this issue.
**Date:** 2026-12-23
**Reviewer:** 2 code-review agents + 1 base-oracle agent + verify pass (Claude Opus 5.5, `--fresh`)

## What was verified and how

| Check                                       | Method                                                                                                                                                                | Result                                                                                                                                                                                                           |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck                                   | `pnpm typecheck`                                                                                                                                                      | green                                                                                                                                                                                                            |
| Lint                                        | `pnpm lint`                                                                                                                                                           | green (exit 0; 88 warnings, none new to this diff's concern)                                                                                                                                                     |
| Private terms                               | `pnpm check:private --range origin/main..HEAD`, with the list                                                                                                         | green                                                                                                                                                                                                            |
| Touched test files                          | `pnpm exec vitest run $(git diff --name-only 22463b7c -- '*.test.ts')`                                                                                                | green: 16 files, 1,886 tests                                                                                                                                                                                     |
| Full suite                                  | `pnpm test` (Testcontainers Postgres)                                                                                                                                 | green: 307 files, 8,001 passed, 1 expected fail                                                                                                                                                                  |
| Flag search (acceptance)                    | `git grep -n release_average_viewed -- ':!docs/reviews'`                                                                                                              | no hits                                                                                                                                                                                                          |
| Removed helpers search                      | `git grep -nE 'hiddenCards\|hiddenCardTypesOf\|flaggedCardTypes\|layoutWithout\|withCardsShown\|withHiddenCardsKept\|keepViewed' -- ':!docs/reviews'`                 | no hits outside one describe title in `app.test.ts`                                                                                                                                                              |
| Base oracle, web tests                      | HEAD's 13 changed web test files copied over a scratch worktree at `22463b7c`, run there                                                                              | 18 new-named tests: 17 red, 1 green (`after a reset whose reply is lost and whose follow-up read succeeds, no warning shows`). All of the stillstats#638 tests in `app.test.ts` except that one are red at base. |
| Base oracle, API test                       | HEAD's `apps/api/src/preferences.test.ts` at base                                                                                                                     | 1 red (DELETE holds the card); 2 green, both renamed from base's `with release_average_viewed %s` pairs, so earlier proofs kept                                                                                  |
| Missing-figure path (acceptance)            | Read `channel-summary.ts:315`, `metric-charts.ts:650`, `numbers-table.ts:395`; tests `app.test.ts:14960`, `average-columns.test.ts:279`, `numbers-table.test.ts:1279` | holds: card, chart and column each still check the answer for the figure                                                                                                                                         |
| `everyMetric` gains `averageViewPercentage` | Every consumer read (ControlsBar, DateRangePicker, VideoList, cards, channel-summary, controls-bar, date-range-picker, metric-charts, numbers-table)                  | no change on other screens; no identity comparison against `everyMetric`                                                                                                                                         |
| Browser walk                                | not run                                                                                                                                                               | needs headless Chrome and a full build; the walk's counts (10 cards, 13 places) and card lists were checked by reading against `builtInLayouts.everything`                                                       |
| JS budget (acceptance)                      | not run                                                                                                                                                               | needs a production build; the diff only removes web code                                                                                                                                                         |

**Overall:** The flag is gone from the registry, both values files, the API, the web app, the fakes and the walk, and every flag-off path with it. The finding from #634 and the five low findings from #635 and #632 are closed, each with a test that is red at base. No finding is MEDIUM or above. Four LOW findings remain: a lost-body reset shows a failure alert beside the success toast, two of the new tests add no coverage, the last caller of a test helper went without the helper, and some comments are stale.

## Confirmed Issues

### 1. A reset whose reply body is lost and whose follow-up read fails shows a failure alert beside the "reset" success toast — LOW

- **Location:** `apps/web/src/App.tsx:1069-1095`
- **Attribution:** Introduced. At base the same path ran `clearAlertFrom(resetAlert)` with no alert (`git show 22463b7c:apps/web/src/App.tsx | grep -n -A20 'async function resetPreferences'`). `showError(bodyError)` arrives in `53f06670`.
- **Real-world trigger:** A creator presses Reset preferences, the DELETE's status arrives, the connection drops while its body is read, and the follow-up GET fails too. Rare: it needs a drop in a window of milliseconds. User path: Settings, Reset preferences, on a flaky mobile connection.

**Evidence**

```ts
const showError = alertOnFailure(resetAlert)
...
if (bodyError !== undefined) showError(bodyError)
else clearAlertFrom(resetAlert)
...
track(preferencesResetEvent)
showSuccess(preferencesResetNotice)
```

**Failure mode**: The alert reads `TypeError: The connection closed while the body was read` (the raw `String(reason)` that `alertOnFailure` writes, pinned by `app.test.ts:15181`), and the success toast says the preferences were reset, at the same time. The reset did commit on the server, and with the flag gone the fallback layout (`appliedCopyOf('everything')`) is exactly what the server saved (`apps/api/src/preferences.ts:150`), so nothing on screen is actually wrong. The creator is told both that it worked and that it failed.

**Recommended fix**: Acceptance criterion 4 lets the PR either keep a warning or show why none is needed, with Nick's agreement. This is Nick's call, so the brief offers both and the remediator does only the one recorded in a Remediation scope note:

- (a) Keep the warning and drop the contradiction: when `bodyError` is set, skip `showSuccess(preferencesResetNotice)` and keep everything else (tracking, confirmed state, address clean-up).
- (b) Drop the warning: revert `clearPreferences` to return the answer alone, call `clearAlertFrom(resetAlert)` unconditionally, and state in the PR that the fallback now equals the server's reset, so there is nothing to warn about.

**Remediation brief**

- **Design intent:** A DELETE whose status landed has committed. Only the server's answer, or a read of it, says what it saved; the fallback stands in for both, and since the flag went it is byte-identical to the server's reset. The reset alert is keyed `resetAlert` and only a later clean reset clears it.
- **Full surface:** `apps/web/src/App.tsx:403-422` (`clearPreferences`), `apps/web/src/App.tsx:1066-1096` (`resetPreferences`), `apps/web/src/app.test.ts:15181-15196` (warning test), `apps/web/src/app.test.ts:15198-15206` (no-warning test).
- **Must preserve:** One DELETE only (`app.test.ts:15043-15079`, `test.for` both cases); the status-error path, where `assertAnswered` throws before the `try` and `start(resetPreferences, resetAlert)` shows the alert with no toast; the reset toast and `preferences_reset` event once per clean reset; queued changes kept through `saves.changedSince`; the session guard in `alertOnFailure`.
- **Do not touch:** The fallback layout itself, which matches the server (Dismissed below).
- **Proof:** `pnpm exec vitest run apps/web/src/app.test.ts -t 'reply is lost'`. Under (a), extend the warning test to assert the toast text is not `preferencesResetNotice` and see it red first. Under (b), the warning test is replaced by one asserting no alert after a lost body and failed read, red against HEAD.

### 2. Two of the new stillstats#638 tests add no coverage — LOW

- **Location:** `apps/web/src/app.test.ts:15159-15179`, `apps/web/src/app.test.ts:15198-15206`
- **Attribution:** Introduced (`git log --oneline -S'the next layout edit keeps the Average viewed card' 22463b7c..HEAD` gives `53f06670`).
- **Real-world trigger:** None. A test-suite cost and a coverage claim, with no user path.

**Evidence**

```ts
test('after a reset whose reply is lost and whose follow-up read fails, the next layout edit keeps the Average viewed card', ...
    expect(saved).toContain('averageViewPercentage')
```

against the existing `test.for` at `app.test.ts:15043`, case `['read again with that read failed', true]`:

```ts
expect(reset).toEqual(appliedCopyOf('everything').cards)
expect(api.preferences.layout?.cards).toEqual(reset.filter(({ type }) => type !== 'charts'))
```

**Failure mode**: The first test runs the same steps as the existing case (Revenue only, reset with a lost body and failed read, Videos, edit, remove Charts, Done) and asserts less: `toContain` rather than the full card list. Since `appliedCopyOf('everything')` now holds the card, the existing case already pins it (it is red at base too, per the oracle). One rule, one test (`tests-state-a-rule`). The second test, "follow-up read succeeds, no warning shows", passes unchanged at base (base oracle); it guards only finding 1's new branch against over-warning (`tests-can-go-red`).

**Recommended fix**: Delete the test at 15159-15179. Keep the no-warning test only if finding 1 goes with option (a), where it is the negative control for the warning branch; delete it under option (b). Fold `stubLostResetBody` into the existing `test.for` only if both new reset tests survive and it removes duplication; otherwise leave the existing test as it is.

**Remediation brief**

- **Design intent:** The existing `test.for` at 15043 is #634's proof of the reset recovery and now holds Average viewed through `appliedCopyOf('everything')`.
- **Full surface:** `apps/web/src/app.test.ts:15135-15206` (`stubLostResetBody` and the three reset tests).
- **Must preserve:** `app.test.ts:15043-15079` unchanged; the warning test at 15181 (or its replacement under finding 1).
- **Do not touch:** The other stillstats#638 tests at 15208-15250, each red at base.
- **Proof:** `pnpm exec vitest run apps/web/src/app.test.ts -t 'loses its body'` stays green after the deletion, and the oracle result above records that the deleted test asserted nothing beyond it.

### 3. `productionWithFlags` is left with no caller — LOW

- **Location:** `apps/api/test/start-api.ts:118-121`
- **Attribution:** Introduced (exposed). Its only callers were in `apps/api/src/preferences.test.ts` at base (`git show 22463b7c:apps/api/src/preferences.test.ts | grep -n productionWithFlags`: lines 26, 115, 173, 200, 648), all removed in `53f06670`.
- **Real-world trigger:** None; dead test helper (`leave-the-code-better`, on a module the change's callers read).

**Evidence**

```ts
/** Production's client settings with the suite's flags, and these flags as given. */
export function productionWithFlags(flags: Record<string, boolean>): ClientSettingsAnswer {
```

`git grep -n productionWithFlags -- apps packages` finds only the definition.

**Recommended fix**: Delete the function and its doc comment. The next flag test that needs it can bring it back.

**Remediation brief**

- **Design intent:** `productionWithNothingSet` (line 109) stays; it is `startApi`'s default.
- **Full surface:** `apps/api/test/start-api.ts:118-121`.
- **Must preserve:** `productionWithNothingSet` and `startApi`'s `clientSettings` default at line 146.
- **Do not touch:** `docs/reviews/stillstats-496/repro/new-channel-switch-api.test.ts`, a review repro that imports it and never runs (audit trail; see Dismissed).
- **Proof:** `pnpm typecheck && git grep -n productionWithFlags -- apps packages` (no hits after).

### 4. Comment hygiene — LOW (aggregated)

- `apps/web/src/LayoutDialog.tsx:91-92`: "Whether an apply replaces a layout of cards, a card a release flag hides counting (stillstats#634), so a click on a layout asks first." → "Whether an apply replaces a layout of cards, so a click on a layout asks first."
- `apps/web/src/fake-api.ts:548-550`: "absent unless set, when the answer leaves it out, as the previous API image's did, and for a format the record leaves out." → "42.5 for every format by default (`installFakeApi`); delete it for an answer that leaves it out, as the previous API image's did, and leave a format out for a record without it." (A test author trusting "absent unless set" writes a missing-figure test that silently has the figure.)
- `apps/web/src/channel-summary.test.ts:1044`: "Everything's metric set with the flag on, the card in it." → "Everything's metric set, the card in it."
- `apps/web/src/card-change.test.ts:707-708`: "The fake API answers 41.3 for the range, with the flag on and the card in the layout." → "The fake API answers 41.3 for the range, with the card in the layout."
- `packages/api-types/src/layouts.ts:153-154`: short line "one of its own. Migration 0051 wrote these" → re-flow the paragraph to the file's width.
- `apps/site/test/screenshot/browser-walk.ts:192` and `:11248`, `apps/web/src/numbers-table.test.ts:1122`: lines left short where a clause was cut → re-flow.

## Reviewed and Dismissed

- The lost-body fallback layout in `resetPreferences` (`App.tsx:1075`): `appliedCopyOf('everything')` equals the server's reset in `apps/api/src/preferences.ts:150`, so the next edit keeps the card. Not a defect; finding 1 is about the messages only.
- An API answer without the figure: card, chart and table column each still check for it (`channel-summary.ts:315`, `metric-charts.ts:650`, `numbers-table.ts:395`), with tests at `app.test.ts:14960`, `average-columns.test.ts:279`, `numbers-table.test.ts:1279`.
- `everyMetric` now holds `averageViewPercentage`: no consumer on another screen changes (the video list's column keys off `averageViewDuration`, detail charts drop it through `summaryOnlyCharts`), and nothing compares a set to `everyMetric` by identity.
- Removed helpers dropped only flag behaviour: `withCardsShown` and `withHiddenCardsKept` returned their input unchanged when nothing was hidden, so the `shownSaved` memo, `saveLayoutAsNew`, `updateSavedLayout`, `layoutReplaced` and `finishEditing`'s `changed` keep their behaviour.
- The walk's padding step now uses `?card=engagedViews`: the address drives `chartChoiceOf`, and `averageColumnsOf(['engagedViews'])` is empty, so the channel table has no average column, as the step intends.
- Deploy ordering: one image serves the API and `/app` (`docs/deploy.md`), and the web app reads client settings once at load, so an open tab keeps its flag. A stale bundle reading the flag as off would only hide the card, and its edits put the stored card back through `withHiddenCardsKept`.
- `clientSettings` dropped from `preferencesRoute`: still passed to the client settings route, and the stub API's `flags` still feeds its client settings answer.
- Review repros under `docs/reviews/stillstats-632`, `-636`, `-653`, `-496` still name the flag or the two-argument `appliedCopyOf`: audit trail, outside `vitest.config.ts`'s include, and the acceptance search covers code, tests and flag values. Leave them.
- The two API tests green at base (`PUT of a layout holding the Average viewed card...`, `Average viewed saves in chartChoice alone (stillstats#635)`): renames of base's `with release_average_viewed %s` pairs, the earlier tickets' proofs. Keep.
- `ChannelSummaryFigures.tsx:265` "with the flag on": refers to `release_phone_controls`, still read. Accurate.

## Minor / nits

- `apps/web/src/app.test.ts:15222`: the name says the toggle "goes back on screen and in the address", but the screen before the press showed only Watch hours (from `?card=watchTime`) and after the failed save shows the saved choice, Watch hours and Average viewed, with the address cleared. The behaviour is the acceptance criterion's; the name could say "goes back to the saved choice and clears the address".
- `apps/web/src/phone-chart-options.test.ts:376-380`: the Average viewed phone test still overrides both phone flags, where `optionsApi(true, ...)` already sets `release_phone_controls`.

## Test quality

Tests added: 18 new-named web tests and 3 new-named API tests. Green against `$BASE`: 1 web (`...follow-up read succeeds, no warning shows`, finding 2) and 2 API (renamed earlier proofs, kept). Tautology shapes found: 0 (no self-fulfilling, mocked-unit, call-shaped, snapshot, copy or removal tests). One duplicate (finding 2). 25 unchanged test bodies are red at base too: their shared setup at base turned the flag off, so they now exercise the card; consistent with the removal.

## Before opening the PR

- **CI readiness:** typecheck, lint, private-terms check and the full suite are green at `53f06670`. The browser walk and the JS budget were not run here; run `pnpm test:browser` and the budget check before the PR, as the acceptance criteria name both.
- **Commit hygiene:** one commit, clean tree. Commit this doc as `stillstats#638 pre-PR review 1`.
- **Likely reviewer asks:** which way acceptance criterion 4 went (finding 1), and the walk and budget results.

## Verdict

Ready to open the PR with follow-ups. Zero CRITICAL, HIGH or MEDIUM findings. Findings 1 to 4 are LOW. Finding 1 needs Nick's choice between options (a) and (b) to settle acceptance criterion 4 cleanly; the criterion is met as it stands, since a warning does show. Run the browser walk and the budget check before the PR opens.
