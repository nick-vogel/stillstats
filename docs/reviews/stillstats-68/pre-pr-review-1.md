# Pre-PR review: stillstats#68 Block previews and Settings refusals

**Branch:** `stillstats-68-block-refusals` vs `origin/main` (merge-base `ed45de335ab5e91067f02abc474a4b4c7f2e8b5e`, "Merge pull request #823 from nick-vogel/stillstats-800-app-test-lines")
**Reviewed at:** HEAD `47b98f11b57b953fff860507e4b12787f75072dd` ("stillstats#45 stillstats#64 stillstats#68 stillstats#71 redraw Settings when a block change is refused, and say what fits what the user holds now") + 0 files with uncommitted changes, 0 untracked files, 11 files total, +411 / −112
**Reviewed against:** Fresh review of both commits. Read stillstats#68, #45, #64 and #71, AGENTS.md, the global and repository rules, CONTEXT.md, ADRs 0022 and 0024, and stillstats#17 pre-PR review 1, finding 3 and approach decisions. No separate plan or previous review for #68.
**Date:** 2026-12-28
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check                       | Method                                                                                                                                                                                                                          | Result                                                                                                                                                                                                                                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                       | Checked origin, instructions, local merge-base, commit objects, working diff and status                                                                                                                                         | Clean at start. Two commits. Only review files added.                                                                                                                                                                                                                                                                            |
| Static checks               | `pnpm typecheck`, `pnpm lint`, `pnpm --filter @creator-analytics/web build`, `git diff --check ed45de33`                                                                                                                        | Passed on Node 24.22.1. Lint reported 125 warnings and 3 informational diagnostics across the repo. A separate Biome check of the ten changed source and test files and the two repro files was clean.                                                                                                                           |
| Public repository           | `pnpm check:private` and `pnpm check:private --range ed45de33..HEAD`                                                                                                                                                            | Both passed.                                                                                                                                                                                                                                                                                                                     |
| Web                         | Project Vitest configuration with only database global setup disabled in a temporary config                                                                                                                                     | Both changed web suites passed, 177 tests. A broader run including them and the app suites passed 790 tests in 11 files. The player fake logged disabled iframe loading.                                                                                                                                                         |
| Test audit                  | Served base App, Settings, subscribe and fake API modules via a temporary load hook. Kept the new strings available to the test imports. Read all changed assertions.                                                           | All 12 new Settings cases and the changed grant case failed on assertions against the base implementation. No removal-only or tautological tests found.                                                                                                                                                                          |
| Billing                     | Ran the base and current billing modules against the repository's fake Stripe with the same clock, price and subscription. Compared the preview payload without the new internal discriminator and checked the current confirm. | Plain and finished removal previews matched byte for byte and both adds succeeded. Pending and failed-update-plus-failed-release schedules previously returned a price. Both now refuse preview and confirm with `removal_pending`. Neither refused preview requested an invoice. None of the four previews released a schedule. |
| Route and documentation     | Traced both local removal guards, the only preview caller, the successful JSON projection, and the README change                                                                                                                | The route returns the refusal before projecting the price. The new discriminator stays internal.                                                                                                                                                                                                                                 |
| Adversarial Settings checks | `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/refusals.config.mts`                                                                                                                                            | Seven assertion failures reproduced findings 1 to 3. The isolated repro is outside the default suite.                                                                                                                                                                                                                            |
| Limits                      | Postgres integration, full suite, complete base checkout, live payment and browser checks                                                                                                                                       | Not run. No test database was configured and global setup starts one. The review excludes starting infrastructure and adding a worktree. Used individual base files, fake billing and rendered app tests. No claim about live charges or browser layout.                                                                         |

**Overall:** The four reported paths work with a successful refresh. A pending schedule blocks a quote, an ended subscription restores Checkout, a removal during confirmation gets an explanation, and the last paid Block line accounts for grants. Three related Settings failures still block the PR. The repros show incorrect screen state and advice. They show no duplicate charge or change to stored data.

## Approach decisions

- Keep the preview read-only. Share the schedule predicates with confirmation and leave release to confirmation.
- Guard the refusal refresh against newer state using an operation identity, following the session check on Disconnect and the identity check on layout saves in App.
- Keep alert ownership in App and distinguish a pending-removal refusal from other add failures. Keep the wording in the lazy Settings module.
- When the refresh fails, explain the refusal using only facts known from the refusal itself. Nick approves the wording.

## Confirmed Issues

### 1. An older refusal response can reverse a newer Settings update on screen — MEDIUM

- **Location:** `apps/web/src/App.tsx:1052-1059,1099-1104,1819-1821`
- **Attribution:** Introduced. `git show ed45de33:apps/web/src/App.tsx` lines 1093-1100 returned after the removal preview alert. `git log -S'refuseBlockChange' ed45de33..HEAD` identifies the HEAD commit adding the write. The unpick repro passed with the base components.
- **Real-world trigger:** A scheduled cut has taken effect since Settings opened. The creator tries to remove another Block. While the refusal's follow-up read is slow, they add a Block or take a channel out of Pro. Both controls remain available.

**Evidence**

```ts
const held = await readEntitlements().catch(() => null)
if (held) setEntitlements(held)
showError(refusalMessageOf(answer, 'Pro', textsOf(held)))
```

**Failure mode.** Holding the response as of request time let the add complete and show 12 slots, including a grant. Releasing the earlier response changed the screen to 8 slots and restored last-Block advice while the fake still held two paid Blocks. In the second run the successful unpick freed the slot, then the old answer removed the pick button. The session guard on the alert cannot distinguish two actions in one session.

**Recommended fix.** Give each refusal read an identity and invalidate it when another refusal read supersedes it or a newer authoritative entitlement result lands. Invalidate on a successful add before its follow-up read, too. Check that identity and the session after the await, before publishing either state or an alert. A failed or cancelled newer action alone supplies no replacement state.

**Remediation brief**

- **Design intent:** Settings renders one entitlement snapshot. A refusal may repair stale controls, but an older snapshot must never replace newer accepted work. A refusal that still applies must retain its explanation if its read fails.
- **Full surface:** In `apps/web/src/App.tsx`, state at 607, session guard at 722-727, initial read at 866, Disconnect at 987-990, pick/unpick at 1010 and 1023, Checkout reconciliation at 1039, refusal helper at 1052-1059, add at 1078-1095, removal preview at 1099-1104, confirm at 1118-1123 and keep at 1133-1137. Route published snapshots through one invalidation point. Cover both orderings beside `apps/web/src/app-screens.test.ts:2479`.
- **Must preserve:** Existing success toasts, events, session checks, chooser close and disabled-button cleanup. Keep the original refusal when its own read fails with no intervening update. Exercise a failed late read as well as a successful late one. Keep the pick controls usable.
- **Do not touch:** Billing quantities or schedule handling. The fake retained the right state in both runs.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/refusals.config.mts -t 'a late refusal read'` fails twice. After the fix the newer capacity and free channel must remain visible and the obsolete last-Block alert must stay gone.

### 2. Keeping a Block leaves the alert telling the creator to keep it — MEDIUM

- **Location:** `apps/web/src/App.tsx:1076-1078,1086-1088,1130-1137`
- **Attribution:** Pre-existing, exposed. Base App lines 1060-1084 and 1131-1139 already used different alert owners. `git log -S'clearAlertFrom(removeBlockAlert)' ed45de33..HEAD` has no entry. The HEAD commit found by `git log -S'keepBeforeAddText' ed45de33..HEAD` adds the instruction and makes Keep reachable directly after a refused preview. The base preview left no Keep button.
- **Real-world trigger:** Another tab scheduled a removal. In the stale tab the creator tries to add, then follows the new instruction to keep the Block.

**Evidence**

```ts
const showError = alertOnFailure(addBlockAlert)
if ('refusal' in preview) return refuseBlockChange(preview, textsOf, showError)
```

The success path of Keep only calls `clearAlertFrom(removeBlockAlert)`.

**Failure mode.** The success toast says "Your block stays." Add returns and Keep disappears. The alert still says "A block is already set to end. Keep it first to add another."

**Recommended fix.** Retain the refusal code with the alert or use a distinct source for a pending-removal add. Clear that specific alert on successful Keep along with the ordinary removal alert. A successful add must still clear its own refusal. Avoid matching translated text or clearing every error.

**Remediation brief**

- **Design intent:** App keeps a single alert tagged with its source. An action clears its own resolved failure. Here Keep also resolves the condition that prevented Add.
- **Full surface:** `apps/web/src/App.tsx:240,348,387,640-645,723-727,1052-1059,1076-1090,1130-1137`. Cover both add preview and confirm in `apps/web/src/app-screens.test.ts:2557-2582` and the Keep flow at 2404-2444.
- **Must preserve:** Unrelated alerts, the declined-card event, successful Keep's toast and event, and a failed Keep's own error and refresh. Do not clear on press while the result is unknown.
- **Do not touch:** The pending-removal eligibility check or the wording for a confirmed local removal.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/refusals.config.mts -t 'keeping the block'` reaches the success toast and restored Add button, then fails on the surviving alert.

### 3. The refusal messages assume account facts that the refresh did not establish — MEDIUM

- **Location:** `apps/web/src/block-refusals.ts:60-86` and `apps/web/src/App.tsx:1057-1059`
- **Attribution:** Introduced for the failed-read decisions. The HEAD commit adds the null branches, verified with `git log -S'held === null || held.removal' ed45de33..HEAD` and `git log -S'endedTextOf' ed45de33..HEAD`. Base App lines 1066-1069 and 1093-1099 had no preview refresh. The paid-only last-Block message and raw code on an unpaid account already existed on base (`subscribe.ts:106,114`, `refusals.ts:5-24`), as the base component runs also showed.
- **Real-world trigger:** A refusal arrives, then the next request fails. A schedule may exist only at Stripe, a grant can remain after a cut, or a subscription may have become unpaid while Settings was open.

**Evidence**

```ts
return held === null || held.canSubscribe ? { not_subscribed: subscriptionEndedText } : {}
removal_pending: held === null || held.removal ? keepBeforeAddText : openChangeAddText,
last_block: lastBlockTextOf(held?.grants ?? []),
```

**Failure mode.** Four rendered cases failed. An unrecorded schedule led to instructions to use Keep with no such control. A user whose grant was still visible was told cancellation stops Pro. An unpaid user was told the subscription had ended and to subscribe again. When that user's read succeeded, Manage remained available but the alert was "Reading Pro failed: not_subscribed". The shared map has no entry for that code. The paid and ended status sets in `packages/entitlements/src/entitlements.ts:35-40,193-195,244,275,339-341` explain how an unpaid subscription fails the block check while still allowing management.

**Recommended fix.** Give each ambiguous refusal a readable fallback that describes the blocked action without assuming a specific remedy. Reserve Keep for a confirmed local removal, the support path for a confirmed missing local removal, and subscription-ended advice for confirmed eligibility to subscribe. Explain that only the last paid Block can be cancelled in the Portal without promising what happens to grants when the read fails. Provide a neutral explanation for a successful read without subscribe eligibility. Submit the new wording for approval.

**Remediation brief**

- **Design intent:** The status code describes why the operation failed. The follow-up read determines which actions are available. A missing result cannot establish that a grant is absent, a schedule is recorded, or a subscription has ended.
- **Full surface:** `apps/web/src/block-refusals.ts:22-54,60-87` for the two maps and shared subscription case, `apps/web/src/App.tsx:1052-1059` for null delivery, `apps/web/src/Settings.tsx:286-335` for corresponding controls. Adjust the failed-read expectation at `apps/web/src/app-screens.test.ts:2600-2610` and add the other cases beside it, including removal as well as add. Include new strings in `apps/web/src/settings.test.ts:302-310,516-522`.
- **Must preserve:** Keep the prior screen on read failure, show the original reason, release busy controls and send no new success event. Keep the successful-read branches for paid-only, granted, ended, recorded removal and unrecorded schedule. Exercise the declined-card path with a failed refresh so the decline remains visible.
- **Do not touch:** Shared errors for other screens, the API's status vocabulary, or the grants and paid quantity calculation.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/refusals.config.mts -t 'a failed refresh|an unpaid subscription'` fails four assertions. Add positive branch assertions for the approved alternatives in the app suite.

### 4. Comment hygiene — LOW (aggregated)

- `apps/web/src/app-screens.test.ts:2482` says the owner helper runs `meanwhile` on confirmation. Only `whileAsked` installs that behavior at 2521-2526. Delete the owner helper's comment. Introduced in HEAD, verified by `git log -S'meanwhile' ed45de33..HEAD -- apps/web/src/app-screens.test.ts`.
- `apps/web/src/App.tsx:316-319` describes the preview refusal only for a user without a live paid subscription. Include a pending removal there. The wording predates the branch (base lines 319-322) and the new schedule check expands the paid-user path.

## Needs Further Investigation

None beyond the execution limits above.

## Reviewed and Dismissed

- Releasing a finished schedule in a price preview would change billing state on a read. The current preview leaves it attached and confirmation releases it. The fake recorded no release from preview.
- Treating a grant as an extra paid Block would offer removal where only cancellation is allowed. The one-paid-Block decision is correct. The grant changes the explanation.
- The successful preview route projects only public fields. The internal result tag does not change the response shape.

## Minor / nits

None beyond finding 4.

## Test quality

The branch adds one API test and 12 rendered web cases. It extends the schedule status matrix, finished-removal test, grant rendering and punctuation checks. The API proof drives the two failing schedule operations and checks both responses. The unchanged allowed outcomes in the matrix guard against blanket refusal. The web assertions observe branches through the rendered text and controls. The failed-read case currently expects Keep even when unavailable, so revise that expectation with finding 3. The database-backed test oracle remains unrun.

## Before opening the PR

- **CI readiness:** Resolve findings 1 to 3 and run the seven preserved cases, the changed suites and the full project checks with the database harness available.
- **Commit hygiene:** Only this review and its two repro files were added during review. No implementation edit or commit.
- **Copy:** Nick's word-for-word approval remains open for the new advice.

## Verdict

**Not ready to open a PR.** 0 critical, 0 high, 3 medium, 1 low. Findings 1 to 3 block opening. Finding 4 can follow. All four original scenarios have substantive fixes, with no documentation-only closure. The additional failure and recovery paths above remain open.

## Remediation — 2026-12-28

| Finding                                  | Commit                 | Proof                                                                                                                                                                                                                                                                                                                                                                                   | Comments added | Verify verdict        |
| ---------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | --------------------- |
| 1. A late read reversed a newer update   | `a9a52620`             | Two of the three new tests in `app-screens.test.ts` ("while the read after a refusal is on its way") failed before the fix and pass after it. The third, a second refusal whose own read fails, passed before and holds the rule that only a state that landed replaces a read: it fails when a read is dropped for one that was only asked for. Both `a late refusal read` cases pass. | 6              | proved by execution   |
| 2. Keep left the alert that says to keep | `8e79be60`             | "keeping the block clears the advice to keep it" failed for the price and the confirm, and passes.                                                                                                                                                                                                                                                                                      | 1              | proved by execution   |
| 3. A failed read led to a guess          | `4dd71c81`             | Seven of the eight new cases failed before the fix and pass. The eighth, a declined card with a failed read, passed before and holds the decline alert. All four repro cases pass.                                                                                                                                                                                                      | 1              | proved by execution   |
| 4. Comment hygiene (LOW)                 | `a9a52620`, `6209664e` | Prose. The owner helper's comment is gone, and the preview's comment names a pending change.                                                                                                                                                                                                                                                                                            | 0              | read against the code |

The screen, settings and repro suites pass. The full checks ran after the last fix.

### Approach decisions

- **One order for every read and change of the Pro state.** Each read takes a turn when it is asked, and each change ends the turns before it. A read is shown only when nothing later is on screen, and a refusal picks its text from the later of the two. The first read, Disconnect, Checkout, picks and the block changes all go through it.
- **One alert for the three block changes.** An add, a removal and a keep share one alert source, so any of them that goes through clears what an earlier one said. Before, Keep could not clear the alert of an add.
- **A refusal still waiting for its read is dropped once a later block change has an outcome.** A channel picked or taken out meanwhile does not drop it.
- **A failed read gets texts that name no control and no grant.** The texts are new and wait for Nick's word.
