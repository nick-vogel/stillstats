# Pre-PR review: stillstats#68 Re-check of review 3 (Block refusals in Settings)

**Branch:** `stillstats-68-block-refusals` vs `origin/main` (merge-base `b35c322f`, "Merge pull request #820 from nick-vogel/stillstats-799-site-walk-lines")
**Reviewed at:** HEAD `50a92e095b817cab07e804a54182b2589a027d47` ("stillstats#68 note Nick's approval of the texts"). Clean at entry, 0 untracked files. Branch total 21 files, +1499 / −143.
**Delta under review:** Re-check of `docs/reviews/stillstats-68/pre-pr-review-3.md`. One fix commit, two files, +24 / −1.
**Reviewed against:** review 3 and its remediation record, AGENTS.md, `.claude/rules/`, the global rules.
**Date:** 2026-12-28
**Reviewer:** Claude (Opus 5.5), re-check, one reader

## Scope

- `939f6795` stillstats#68 pre-PR review 3 finding 1: a slow removal preview hid the alert of a declined card

The subject search after `1509db3e` (stillstats#68 pre-PR review 3) also matches `2b8e839b` and `ad4346ca`. Both are stillstats#799 commits that came in with the merge of `main`; they answer `docs/reviews/stillstats-799/`, not this doc, and are out of scope. The closure table cites `939f6795` alone, which matches.

## What was verified and how

| Check                             | Method                                                                                                                                                                                                                                                                                  | Result                                                                                                                                                                                      |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finding 1 proof                   | `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/decline.config.mts`                                                                                                                                                                                                     | 2 of 2 pass on HEAD.                                                                                                                                                                        |
| Earlier repros                    | `refusals.config.mts` and `late.config.mts` in the same folder                                                                                                                                                                                                                          | 7 of 7 and 6 of 6 pass.                                                                                                                                                                     |
| Red before the fix                | A temporary Vitest config whose `load` hook serves `939f6795^:apps/web/src/App.tsx` in place of the working file (the only difference between that parent and HEAD in `App.tsx`), over `app-screens.test.ts`, `settings.test.ts` and all three repro files, with database setup omitted | Parent: exactly 4 fail, the two new cases in `app-screens.test.ts:2736` and the two in `repro/decline.test.ts`. All other 202 pass. HEAD: 206 of 206 pass.                                  |
| Regression, same input both sides | Same config, one case: two presses of "Remove a block" with both previews held, the first refused `removal_pending`, the second released                                                                                                                                                | Parent: chooser open, alert cleared. HEAD: chooser open beside "Another change to your blocks was still open. Reload this page…". Saved as `repro/double-remove.test.ts` (finding 1 below). |
| Static                            | `pnpm --filter web exec tsc --noEmit -p .`, Biome on both changed files and the new repro, `pnpm check:private` with the list                                                                                                                                                           | All pass.                                                                                                                                                                                   |
| Runtime                           | Node 24.16.0 from Homebrew `node@24`, below the `>=24.22.1` floor; the only Node 24 on this Mac                                                                                                                                                                                         | pnpm warns on the engine; nothing failed for it.                                                                                                                                            |
| Not run                           | The full database-backed suite, browser walk, live payments                                                                                                                                                                                                                             | Out of scope for a re-check; the fix touches one guard in `App.tsx` and its app test.                                                                                                       |

**Overall:** Review 3 finding 1 is closed: a card decline that lands while a removal preview is pending now keeps its alert in both orders. The guard is broader than review 3 asked, so the refusal of an earlier "Remove a block" press now survives a later press's chooser. That is a LOW regression with no likely user path, and it does not block the PR.

## Prior-review closure

1. **Fixed.** `removeBlock` captures the outcome counter before the preview and calls `blockChangeAccepted()` only when it is unchanged (`apps/web/src/App.tsx:1141-1145`). A decline during the preview neither bumps the counter nor gets cleared, in both response orders. The chooser still opens. An uncontested retry after a refusal still clears it, since the counter is captured after that refusal's bump.

One of one fully fixed, zero partial, zero untouched. Not closed by prose.

## Approach decisions

- Keep the ordering of Pro snapshots separate from the ordering of alerts. Keep the refusal texts in Settings and use only confirmed account facts. (Review 3.)
- Keep the shared alert for completed Block changes. A successful removal preview may resolve an earlier preview failure, but it cannot settle a later payment attempt. (Review 3.)
- **Revised here.** Review 3's remediation recorded "Opening the chooser clears the alert only when no add, removal or keep has gone through or been refused since Remove was pressed." That reading counts a refused removal _preview_ as an outcome, which contradicts the line above. The rule becomes: opening the chooser clears the alert unless an add, a confirmed removal or a keep was refused since Remove was pressed. A refused preview from another press is superseded by this chooser, as before the fix.

## Confirmed Issues

### 1. A later removal chooser no longer clears the refusal of an earlier removal preview — LOW

- **Location:** `apps/web/src/App.tsx:1141-1145`
- **Attribution:** Introduced by `939f6795` (stillstats#68 pre-PR review 3 finding 1: a slow removal preview hid the alert of a declined card). Same input on its parent clears the alert; on HEAD it stays.
- **Real-world trigger:** The creator presses "Remove a block" twice while the first preview is slow (the button stays enabled until the chooser opens, `apps/web/src/Settings.tsx:323-327`), and the two reads get different answers: the first refused, the second a preview. That needs a block change in another tab landing between the two reads. No plausible user path, so LOW. It is a misleading display only: confirming the removal still goes to the API, which refuses it if a change is open. No charge or stored quantity changes.

**Evidence**

```ts
const outcome = blockOutcome.current
const preview = await readBlockRemoval()
if ('refusal' in preview) return refuseBlockChange(preview, textsOf, showError)
// An add refused meanwhile, for a declined card say, keeps its alert beside the chooser.
if (blockOutcome.current === outcome) blockChangeAccepted()
```

`refuseBlockChange` bumps `blockOutcome` for every refusal (`App.tsx:1095`), the refused preview of the first press included, so the second press's success skips the clear.

**Failure mode.** Two held previews, first refused `removal_pending`, second released. HEAD shows the chooser beside "Another change to your blocks was still open. Reload this page, then try again…". The fix's parent showed the chooser alone. `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/double-remove.config.mts` fails on HEAD and passes against the parent.

**Recommended fix.** Count the outcomes the preview must not clear separately from the counter that drops stale refusal reads. Only a refusal of an add, a confirmed removal or a keep moves it.

```diff
   const blockOutcome = useRef(0)
+  const blockChangeRefusals = useRef(0)
@@ async function refuseBlockChange(
     answer: RefusalAnswer,
     textsOf: BlockRefusalTextsOf,
     showError: (reason: unknown) => void,
+    preview = false,
   ) {
     blockOutcome.current += 1
+    if (!preview) blockChangeRefusals.current += 1
     const outcome = blockOutcome.current
@@ async function removeBlock(textsOf: BlockRefusalTextsOf) {
     const showError = alertOnFailure(blockAlert)
-    const outcome = blockOutcome.current
+    const refusals = blockChangeRefusals.current
     const preview = await readBlockRemoval()
-    if ('refusal' in preview) return refuseBlockChange(preview, textsOf, showError)
-    // An add refused meanwhile, for a declined card say, keeps its alert beside the chooser.
-    if (blockOutcome.current === outcome) blockChangeAccepted()
+    if ('refusal' in preview) return refuseBlockChange(preview, textsOf, showError, true)
+    if (blockChangeRefusals.current === refusals) blockChangeAccepted()
     setRemovalPreview(preview)
   }
```

The new ref and the new parameter each need a load-bearing comment per `comments-must-be-load-bearing`, replacing the removed one: what a refusal of a change means for the chooser. The `refuseBlockChange` doc comment (`App.tsx:1084-1089`) gains a sentence on the parameter.

**Remediation brief**

- **Design intent:** `blockOutcome` orders alerts: every refusal or accepted change bumps it, and a refusal whose fresh read returns after a later bump drops its text. A removal preview only reads choices. It may clear advice it supersedes, including an earlier preview's refusal, but an add, a confirmed removal or a keep that was refused while it was pending owns the alert, since that alert tells the creator what happened to a change they made.
- **Full surface:** `apps/web/src/App.tsx:765-771` (ref and `blockChangeAccepted`), `:1084-1100` (`refuseBlockChange` and its doc comment), `:1139-1147` (`removeBlock`). The other `refuseBlockChange` callers stay on the default `preview = false`: `addBlock` preview refusal `:1118` and post refusal `:1128`, `confirmRemoval` `:1161`, `keepBlock` `:1175`. An add's _preview_ refusal at `:1118` counts as a change refusal under this diff; that keeps today's behavior for it, which no case contradicts. Add the double-press case to `apps/web/src/app-screens.test.ts` beside `:2736`, modelled on `repro/double-remove.test.ts`.
- **Must preserve:** Both orders of `app-screens.test.ts:2736` and `repro/decline.test.ts` (a decline during the preview keeps its alert, chooser open). `repro/refusals.test.ts` (7) and `repro/late.test.ts` (6). The `while the read after a refusal is on its way` block at `app-screens.test.ts:2684` and the keep cases at `:2757`. A refused preview still shows its own alert when no later preview succeeds. A preview refusal still bumps `blockOutcome`, so a stale refusal read from earlier drops. The chooser opens on every successful preview. Suites: `app-screens.test.ts`, `settings.test.ts`.
- **Failure of the fix itself:** if a change refusal lands during the preview and a third action then succeeds, `blockChangeAccepted` from that action still clears the alert, as today. Nothing new to cover.
- **Do not touch:** Pro snapshot ordering (`proTurns`), the fake's quantities, the billing API, the refusal copy (approved by Nick, `50a92e09`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/double-remove.config.mts` fails now and must pass. Then `decline.config.mts`, `refusals.config.mts`, `late.config.mts` in the same folder, and the two suites above.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- An add that _succeeds_ during the preview: its own `blockChangeAccepted` already cleared the alert and bumped the counter, so the skipped clear changes nothing on screen.
- A network failure of an add during the preview: `showError` writes it without bumping the counter, so the preview clears it, the same as on the parent. Not changed by the fix.
- A retry after a rendered or still-reading refusal: the counter is captured after that refusal's bump, so the clear still runs and a pending read drops. Covered by the existing app cases, which pass on both sides.
- A plain double press where both previews succeed: the first clears and bumps, the second skips a clear of an already clear alert.

## Minor / nits

None.

## Test quality

One new parameterized case, two runs (`app-screens.test.ts:2736`). Both fail against the fix's parent and pass on HEAD, and they assert the rendered chooser and the alert text, not internals. No tautology shape.

## Before opening the PR

- **CI readiness:** typecheck, Biome and the private-terms check pass. Full database-backed suite not run here.
- **Commit hygiene:** commit this doc with `repro/double-remove.config.mts` and `repro/double-remove.test.ts`.
- **Likely reviewer asks:** whether finding 1 is fixed now or filed as a follow-up.

## Verdict

**Ready to open the PR, with one follow-up.** 0 critical, 0 high, 0 medium, 1 low. Review 3 finding 1 is closed by its fix. Finding 1 here is a LOW regression of that fix with no likely user path; fix it in this branch through `/pr-review-remediate` or send it to the follow-up collector.
