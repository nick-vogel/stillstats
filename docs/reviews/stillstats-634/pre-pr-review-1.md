# Pre-PR review: stillstats#634 Average viewed on the channel summary

**Branch:** `stillstats-634-average-viewed-card` vs `origin/main` (merge-base `b7ad6f66bdd9ce60660e854bda7995ddd1ff95e2`, Merge pull request #639 from nick-vogel/stillstats-633-average-viewed-flag)

**Reviewed at:** HEAD `b28745dab58c1d83d176060a8ef6eda614c1d1ca` (stillstats#634 Add the Average viewed card to the channel summary, behind release_average_viewed) + 0 uncommitted files, 0 untracked files at start, 31 files total, +1058 / −98

**Reviewed against:** [stillstats#634](https://github.com/nick-vogel/stillstats/issues/634), [parent #632](https://github.com/nick-vogel/stillstats/issues/632), [production flip #637](https://github.com/nick-vogel/stillstats/issues/637), `AGENTS.md`, repository and global review rules, `CONTEXT.md` (Layouts, Cards, Change), ADRs 0003, 0011 and 0013, and `docs/deploy.md` (Feature flags). Fresh review. No ticket plan or prior review found.

**Date:** 2026-12-21

**Reviewer:** Codex (gpt-6.3-astra) + verify pass

## What was verified and how

| Check              | Method                                                                                                                                                                                                     | Result                                                                                                                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and hygiene  | Local merge-base, diff, status, commit inspection, `git diff --check origin/main`, `pnpm check:private --range origin/main..HEAD`                                                                          | One commit, clean start, both checks passed.                                                                                                                                                    |
| Toolchain          | Installed dependencies, pnpm 10.13.1 and Node 26.3.0                                                                                                                                                       | Node is outside the declared 24.x range. The packages used here export source directly.                                                                                                         |
| Static checks      | Filtered pnpm typecheck for api, site, web, api-types, fake-google and youtube-gateway. Biome on the 31 files and `node lint/test-limits.mjs`                                                              | All six passed. Biome reported 59 warnings and no errors. Limits check passed.                                                                                                                  |
| Web and contracts  | Vitest on `apps/web/src`, `apps/web/test/initial-javascript.test.ts` and `packages/api-types`, with the repository plugins and only Postgres global setup omitted                                          | 4,171 passed across 123 files, including the production build against the unchanged 747,537-byte initial script budget.                                                                         |
| Flags              | Ran web source tests with staging values. Repeated the failing cases with base modules and with current production values.                                                                                 | Staging had 20 failures and 3,964 passes. All 20 passed on base modules. All 20 plus 22 new web cases passed on HEAD with production values. See 3.                                             |
| Differential check | Imported base sources from `git show` and HEAD together. Compared serialized results across four locales, four formats, zero and nonzero views, comparison settings and metric sets.                       | Byte-identical for 256 unaffected summary views, 120 CTR changes and both default built-in copies. Both old copies still validate.                                                              |
| Reports            | Called both pairs of gateway reads against the real fake-Google report handlers for all formats together and each individual format. Checked query filters, fractions, ordering, call counts and old keys. | 16 reads, 16 queries, 16 distinct keys, none reused its old key. Traced totals and both daily series through the API, including zero-fill.                                                      |
| Reset              | `node docs/reviews/stillstats-634/repro/reset.mjs` uses the Hono handler and an in-memory write echo                                                                                                       | 12 cards in production and 13 in staging. This checks the response shape only.                                                                                                                  |
| Hidden layouts     | Four temporary cases injected into the real App suite by the preserved Vitest config                                                                                                                       | All four failed at the persistence assertions. See 1 and 2.                                                                                                                                     |
| Chrome             | `pnpm test:browser`                                                                                                                                                                                        | All 308 steps passed, including the new 1280px and 375px light/dark checks. Six non-failing 401 console entries came from signed-out and subscription steps.                                    |
| Test audit         | Ran the new web tests with base production modules from `git show`, then perturbed the new guards and metric wiring in memory. Read all changed tests for removal and tautology patterns.                  | 15 red on the base modules. The seven compatibility cases that passed there each failed on a relevant mutation.                                                                                 |
| Checks omitted     | Postgres suites, full base checkout and live Google                                                                                                                                                        | Global setup starts Testcontainers. No infrastructure or second checkout started. The API integration tests and their full base oracle were not run. The live metric check is recorded in #634. |

**Overall:** The figure and percentage-point comparison work in the tested cases. The flag-off editor can erase a creator's saved card, and a layout with only that card loses its replacement prompt. The flag-on test suite also fails before the planned production flip.

## Approach decisions

- Keep the visible draft and its keyboard indices as in `layout-edit.ts`. Retain hidden cards and their positions separately for persistence, following the distinction between saved and displayed preferences in `App.tsx`.
- Use the existing layout replacement question whenever the complete current layout has cards. Keep the first-run and genuinely blank paths immediate.
- Give tests that require the previous catalog an explicit flag setting as in `phone-chart-first.test.ts:41` and `productionWithFlags`. Keep the suite-wide defaults intact.

- Hidden cards are kept by reinsertion at save time, not carried in the edit draft: `withHiddenCardsKept` (`apps/web/src/preferences.ts`) puts each hidden card of the layout a save replaces back at its index there, clamped to the end, beside `withCardsShown`, which takes them out for display. Done and the automatic end read the current stored layout, Save layout the saved layout it overwrites, Save as new the current layout.
- The replacement question reads one predicate in App (`layoutReplaced`): the layout on view or the draft with the stored hidden cards reinserted, given to the layout dialog as `replaces` and checked by `chooseLayout` with the dialog's own `applyLayoutQuestionOf`.
- A test that pins Everything or the Add card list without the card turns the flag off itself: `averageViewedOff` on the web fake, `productionWithFlags({ release_average_viewed: false })` in the API, as the flag pairs of this ticket do.

## Confirmed Issues

### 1. Saving a visible edit deletes the hidden Average viewed card — HIGH

- **Location:** `apps/web/src/App.tsx:1278`, `:1187`, `:1214`, `:1360–1381`.
- **Attribution:** Introduced. `git show origin/main:apps/web/src/App.tsx` at line 1259 drafts the stored layout. `git log -S'editDraftOf(from ?? shownSaved.layout' origin/main..HEAD` identifies the sole reviewed commit.
- **Real-world trigger:** A creator saves a layout with a resized Average viewed card, then opens it after a flag reversal or a failed settings read. They press Save layout or edit another card. A saved customization is silently lost.

**Evidence**

```ts
editDraftOf(from ?? shownSaved.layout ?? appliedCopyOf('everything', hiddenCards))
const layout = savedLayoutBodyOf(editDraft.layout)
updated = await updateSavedLayout(source.id, { layout: savedLayoutBodyOf(draft) })
const layout = finished ?? draft.layout
```

**Failure mode**: With Views, Average viewed at width 5, and Watch hours, the editor correctly shows two cards. Save layout without edits replaces the named layout with those two cards. Removing Watch hours and pressing Done writes just Views to the current layout. Re-enabling the flag cannot recover the omitted card from that copy. The API replaces the layout column as supplied (`apps/api/src/saved-layouts.ts:138`, `apps/api/src/preferences.ts:135–140`).

**Recommended fix**: Capture hidden cards with their original positions when starting a draft. Reinsert them in order, clamping positions to the new length, when producing the layout for persistence. Compare the reconstructed current layout with the full stored one. Reconstruct once for each save, including the completed layout passed to the common finish handler. A named layout may differ from its current copy. Preserve that destination's hidden entries when overwriting it, and keep the current copy's hidden entries when updating preferences.

**Remediation brief**

- **Design intent:** Flags control what the creator can see and edit. Current preferences and named layouts are separate copies. Done edits the former. Save layout also updates the source, and Save as new layout creates a separate copy.
- **Full surface:** `apps/web/src/layout-edit.ts:82–104,118–120,201–244,301` (draft, transformations and equality), `apps/web/src/App.tsx:719–725,1185–1200,1207–1223,1268–1285,1357–1382,1402–1426,1750` (display, saves, start, Done and automatic end), `apps/web/src/layout-dialog.ts:131–138` (source copy and removal of provenance). Extend `apps/web/src/app.test.ts:9089,9192,14902` with visible edits, no-op save, auto-exit, named copies and flag restoration.
- **Must preserve:** Visible-only keys, focus, announcements and move/resize indices, no write on unchanged Done, separate saved/current sources, and the failure handling and write lock covered by `app.test.ts:9356–9450`. A failed write must keep the retryable draft and its hidden data. Keep the existing rollback for automatic exit.
- **Do not touch:** Explicitly applying a built-in or resetting intentionally installs a fresh copy. See the built-in dismissal below.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-634/repro/layout.config.mts apps/web/src/app.test.ts -t 'review hidden layout.*(Save layout|Done)'` fails both cases now. Both must pass.

### 2. A layout containing only the hidden card can be replaced without confirmation — MEDIUM

- **Location:** `apps/web/src/App.tsx:719–725,869,1292–1300`, `apps/web/src/LayoutDialog.tsx:111–116`, `apps/web/src/ChannelSummaryFigures.tsx:723–730`.
- **Attribution:** Introduced. `git show origin/main:apps/web/src/App.tsx` at line 710 passes the whole layout through. `git log -S'withCardsShown(' origin/main..HEAD` identifies the reviewed commit as the first to filter it before the confirmation check.
- **Real-world trigger:** A creator starts blank, adds only Average viewed and presses Done. With the flag subsequently off they choose Revenue only, either in the Layout dialog or from Choose default layout. Replacement is deliberate in this path, but the creator loses the safeguard that normally lets them cancel.

**Evidence**

```ts
const replaces = !firstRun && layoutOf(saved).cards.length > 0
if (replaces && !window.confirm(applyLayoutQuestionOf(choice.name))) return
{shown && start && layout.cards.length === 0 && (
```

**Failure mode**: Both entry points see an empty list. In separate App runs with the confirmation stub set to decline, each wrote a Revenue only copy over the stored one-card layout. The exception in `CONTEXT.md` under Built-in layout is for no layout or one with no cards.

**Recommended fix**: Make replacement decisions using the full current layout, including the draft's retained cards from 1. Pass a common replacement predicate to the dialog and the empty-grid choice. Use the existing confirmation text once before applying a replacement. A declined choice must leave the picker usable.

**Remediation brief**

- **Design intent:** Hiding a card affects rendering. Replacing a layout is a separate operation on the complete list. The intentional no-confirmation shortcut belongs to genuinely blank layouts and the first run.
- **Full surface:** `apps/web/src/App.tsx:1149–1156,1292–1300,1411–1419,1797–1807` (apply, default choices, Start blank and dialog props), `apps/web/src/LayoutDialog.tsx:111–117` (current and replacement checks), `apps/web/src/ChannelSummaryFigures.tsx:712–730` and `apps/web/src/LayoutChoice.tsx:79–103` (empty-grid actions). Share `apps/web/src/layout-dialog.ts:30`'s question. Cover both entry points in `apps/web/src/app.test.ts:2957,9772,9877`.
- **Must preserve:** The current choice does nothing, acceptance writes once and tracks once, cancellation neither saves nor tracks. Keep focus, first-run behavior and the true empty-grid shortcut, including when the creator removed every card. Starting a blank draft must not implicitly discard hidden work.
- **Do not touch:** Keep hidden cards out of the menu, focus order and visible grid. A confirmed replacement still uses the new built-in exactly as selected.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-634/repro/layout.config.mts apps/web/src/app.test.ts -t 'review hidden layout.*asks before replacing'` fails both paths now. Both must pass. Also test acceptance and the existing truly blank cases.

### 3. Twenty web tests assume the flag is off and would block the production flip — MEDIUM

- **Location:** `apps/web/src/app.test.ts:1262,1946,7917,8456,9634` and the other assertions listed below. The API reset expectation at `apps/api/src/preferences.test.ts:149` has the same assumption.
- **Attribution:** Introduced. `git show origin/main:apps/web/src/fake-api.ts` and `git show origin/main:apps/api/src/preferences.ts` show unconditional default copies. `git log -S'const hidden = hiddenCardTypesOf' origin/main..HEAD` identifies the reviewed commit. All 20 cases passed with the same staging flags and base modules.
- **Real-world trigger:** The production values for [#637](https://github.com/nick-vogel/stillstats/issues/637) will match today's staging file. The required production-values job uses that JSON for the suites (`.github/workflows/ci.yml:128–149`). Today's production values still pass these cases.

**Evidence**

```ts
expect(api.preferences).toEqual(everythingSaved)
const everything = { ...answerDefaults, layout: appliedCopyOf('everything') }
```

**Failure mode**: Eighteen cases expect the old Everything copy after a reset, initial selection or apply. Two compare the complete Add card menu with the old list. The in-process API reset also returns 13 cards under staging values where the existing assertion constructs 12. The Postgres test itself was not run.

**Recommended fix**: Set `release_average_viewed: false` locally on the fake client settings in cases that deliberately pin the old layout or menu. Merge into the existing flag object, retaining the phone settings. Supply `productionWithFlags({ release_average_viewed: false })` to the old API reset case. Preserve explicit on/off coverage of the new behavior.

**Remediation brief**

- **Design intent:** An old stored copy keeps its cards. A freshly applied Everything follows the active flag. The suite inherits environment values unless a test deliberately specifies one, per `docs/deploy.md`.
- **Full surface:** Within `apps/web/src/app.test.ts`, apply and first-run expectations at 1262, 3004–3005, 9670, 9682, 9697, 9828, 9877. Reset expectations at 1946–1950 (two tests), 1999, 2017, 2793, 2807, 3056, 3478, 7392, 9634, 12688. Menu expectations at 7917 and 8456. Set the flag before render on the fake each case uses, following `apps/web/src/phone-chart-first.test.ts:41–46`. Pin the corresponding API fixture in `apps/api/src/preferences.test.ts:108–154` using `apps/api/test/start-api.ts:119`.
- **Must preserve:** Keep the old-copy layout seed, persistence and menu assertions, held-read races and the #634 on/off pairs. Run the cases with both values files and registry defaults. A general test helper must not silently override the suite's flag for other tests.
- **Do not touch:** The runtime reset and built-in behavior are correct. Keep the production-values job and values files unchanged.
- **Proof:** `STILLSTATS_SUITE_FLAGS="$(cat apps/api/flags/staging.json)" pnpm exec vitest run --config docs/reviews/stillstats-634/repro/layout.config.mts apps/web/src/app.test.ts -t '^(?!.*review hidden layout)'` gives 20 failures, 724 passes, four review cases skipped. Require zero failures. `node docs/reviews/stillstats-634/repro/reset.mjs` shows the response sizes beside the default fixture. With the database harness available run `STILLSTATS_SUITE_FLAGS="$(cat apps/api/flags/staging.json)" pnpm test apps/api/src/preferences.test.ts`.

### 4. Comment hygiene — LOW (aggregated)

Introduced by the reviewed commit. The base's six-metric descriptions matched its request. The added seventh metric makes them stale. `git log -S'averageViewDuration,averageViewPercentage' origin/main..HEAD` identifies the change. Apply `comments-must-be-load-bearing` in one batch.

- `apps/api/src/channel-summary.test.ts:8–11,356–357`: “six metrics” and the December 7 check → refer to the seven-metric check of December 21 in `channel-daily-series.ts`, and drop the repeated count beside the assertion.
- `apps/web/src/channel-summary.ts:219–220,233`: the summary inventory ends at duration and says “every metric by default” → include the conditional card and describe the default as the flag-off set.
- `apps/web/src/app.test.ts:14820–14821,15031` and `packages/api-types/src/layouts.ts:5–7`: Retention follows the duration metric → distinguish the list and detail from Retention, which keeps its own figure in both tested layouts (`app.test.ts:15051–15055`).
- `apps/web/src/app.test.ts:14869–14870`: ambiguous comparison with the duration toggle → delete the comparison. The adjacent assertions establish which card toggles.

## Needs Further Investigation

None beyond the unrun checks listed above.

## Reviewed and Dismissed

- **Built-in copies and no-op Done**: applying or resetting Everything with the flag off correctly gives the old layout. An unchanged Done also avoids a write. That guard does not cover Save layout or a changed draft.
- **Old API and cache entries**: the summary guards the optional field. Each of the four gateway reads has a distinct new key. The old keys in the regression test deliberately seed the prior release's shape.
- **Points, views and charts**: the new card subtracts percentage values directly. CTR still scales fractions by 100. The duration-style empty changes and the absent chart mapping are intentional. The phone's heading is shared with other cards and this card supplies no toggle.
- **Other screens**: the video list and detail still use duration. Retention continues showing its own percentage in both layouts. The ticket's “show what they show today” criterion and existing behavior agree. Changing Retention would be a regression.

## Minor / nits

None beyond 4.

## Test quality

The branch adds 31 parameter-expanded Vitest cases (22 web and nine API), plus four Chrome combinations. No removal-only or self-fulfilling tests found. Seven web cases stayed green against base modules because they protect old behavior. In-memory mutations forcing the flag on, removing the missing-field guard or changing the duration dependency turned all seven red. Retain them. Add the four persistence and confirmation cases from the repro to the normal App tests during remediation. Keep the temporary Vitest injection outside the product suite.

## Before opening the PR

- **CI readiness:** Resolve 1–3 and run the database-backed API tests with both flag settings. The staging-value failures are reproducible independently of the four added review probes.
- **Commit hygiene:** No application files changed during review. The report and its two repro files are uncommitted. Keep private material out of the PR.
- **Likely reviewer asks:** Include the numbered draft strings and recommendation required by #634. Recommend “Average viewed” to match the existing video label. Carry its spoken and edit-control uses through the wording review.

## Verdict

**Not ready to open a PR.** 0 CRITICAL, 1 HIGH, 2 MEDIUM, 1 LOW. Fix 1–3 first. The comment corrections in 4 can follow separately.

## Remediation, 2026-12-22

| Finding    | Commit                                                                          | Proof                                                                                                                                                                                                                                                                                                       | Comments added                               | Verify verdict      |
| ---------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------- |
| 1 (HIGH)   | `07bd624e` a save made with the flag off dropped the hidden Average viewed card | red to green: `pnpm exec vitest run apps/web/src/app.test.ts -t 'a save keeps the hidden card'` (4 cases: Save layout, Done, Save as new, Start blank)                                                                                                                                                      | 3 (helper doc, App note, test describe note) | fixed               |
| 2 (MEDIUM) | `58cf7669` a layout of only the hidden card was replaced with no question       | red to green: same command (2 cases: layout dialog, empty grid, a No then a Yes)                                                                                                                                                                                                                            | 3 (prop doc, App notes)                      | fixed               |
| 3 (MEDIUM) | `5f4a83ab` twenty web tests and one API test assumed release_average_viewed off | red to green: `STILLSTATS_SUITE_FLAGS="$(jq -c . apps/api/flags/staging.json)" pnpm exec vitest run apps/web/src/app.test.ts` (20 failed, then 750 passed) and `apps/api/src/preferences.test.ts` (1 failed, then 85 passed); whole `pnpm test apps/api apps/web apps/site` on staging values: 5,743 passed | 2 (helper doc, API test note)                | proved by execution |
| 4 (LOW)    | deferred                                                                        |                                                                                                                                                                                                                                                                                                             |                                              | end report          |

Blast radius: `vitest run apps/web packages/api-types` 4,221 passed after findings 1 and 2; `pnpm typecheck` and `pnpm lint` clean after the round. The verify pass found no introduced defect in 1 or 2. It noted, as not defects, that `withHiddenCardsKept` has no unit test of its own and that the automatic end path and a Save layout whose saved copy holds the hidden card at another index than the current copy are covered by reading, not by a test.

### Known regressions, deferred

None.

### Rework briefs

None.
