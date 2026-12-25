# Pre-PR review: stillstats#679 the Year report's metrics checklist and eight more metrics (adversarial)

**Branch:** `stillstats-679-year-report-checklist` vs `origin/main` (merge-base `6085947137a7fdb993f7d92fd005c93ef4e2283b`)
**Reviewed at:** HEAD `6f83eec8b5cb9d7846e032ee42bd5ad1510d54b8` (stillstats#679 pre-PR review 1) + 0 files with uncommitted changes, 24 files total, +2634 / −149
**Reviewed against:** nick-vogel/stillstats#679 and the rules in `.claude/rules/`. The prior review doc was not read, by the pass's own rule, so a finding here can repeat one there.
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6 (effort not reported to the session), adversarial pass

## What was verified and how

| Check                                                                                       | Method                                                                                        | Result                          |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------- |
| Setup: the page's two suites on the branch head                                             | `pnpm exec vitest run apps/web/src/year-report-page.test.ts apps/web/src/year-report.test.ts` | 95 passed                       |
| Setup: the full suite and the whole browser walk                                            | not run in this pass                                                                          | CI's state was not checked here |
| 1. A save fails after the creator left the page                                             | App in happy-dom, fake API                                                                    | **Broke**, finding 1            |
| 2. Two ticks inside one round trip, then a reload                                           | headless Chrome, stub API                                                                     | **Broke**, finding 2            |
| 3. A refused choice, another year, and back while it is read again                          | App in happy-dom, fake API                                                                    | **Broke**, finding 3            |
| 4. Two queued saves that both fail                                                          | App in happy-dom, fake API                                                                    | Held                            |
| 5. Net subscribers' change, 35 pairs of years from −250 to 250                              | plain test on `yearCardsOf`                                                                   | Held                            |
| 6. Neither average ever shows a percent change                                              | plain test, 120 combinations of values and views                                              | Held                            |
| 7. The views note against a second reading of the rule                                      | plain test, 338 combinations of last day, creation day and year                               | Held                            |
| 8. The checklist from each of the 2,047 possible choices                                    | plain test                                                                                    | Held                            |
| 9. Counts in the billions, and a year of likes below zero                                   | plain test                                                                                    | Held                            |
| 10. Keyboard focus once two saves fail, at 1280x844, 390x844 and 844x390                    | headless Chrome, stub API                                                                     | Held                            |
| 11. The window widened while the phone's sheet is open                                      | headless Chrome, stub API                                                                     | Held                            |
| 12. 1 to 11 cards at ten widths from 320px to 1920px, with sample figures and with billions | headless Chrome, stub API                                                                     | Held                            |

**Overall:** No break is a merge blocker. The figures, the note, the order, the last ticked box and the layout held under every input tried. The three breaks are all LOW, and all in how the choice's reads and saves meet a page that has moved on. Findings 1 and 3 have a fix that was run; finding 2 is a follow-up with a decision in it.

## Confirmed Issues

### 1. A save that fails after the creator leaves the page is undone without a word — LOW

- **Location:** `apps/web/src/year-report-choice.ts:115`
- **Attribution:** introduced. The file is new on this branch: `git log --oneline --reverse -S'year-report-metrics' 60859471..HEAD -- apps/web/src/year-report-choice.ts` gives `86e56175` (stillstats#679 Add the Year report's metrics checklist and the eight other metrics).
- **Real-world trigger:** a creator ticks a metric on a slow or dropping connection, opens another screen from the sidebar before the save answers, and the save fails. On return the metric is gone, with no notice then or later.

**Evidence**

```ts
void savesOf(channelId)(() => saveChoice(channelId, metrics)).then((failure) =>
  change(channelId, (current) => {
```

**Failure mode**: the failure goes only into the state of the page that made the save. Once that page has unmounted, the text has nowhere to show. The repro ticks Views, opens the Audience screen, fails the save and returns: the cards are the old ones, as they should be, and no alert shows. The ticket asks that "a failed save restores the choice before it and says so".

**Recommended fix**: keep a failure that no mounted page can show, and hand it to the page's next read of that channel's choice. The diff also holds finding 3's fix, as both change the same effect.

```diff
-import { useEffect, useState } from 'react'
+import { useEffect, useRef, useState } from 'react'
@@
+const unseenFailures = new Map<string, string>()
+
 const pathOf = (channelId: string) => `/api/channels/${channelId}/year-report-metrics`
@@
+  const mounted = useRef(false)
+  useEffect(() => {
+    mounted.current = true
+    return () => {
+      mounted.current = false
+    }
+  }, [])
+
   useEffect(() => {
     if (channelId === null || known) return
-    return latestOnly(
+    const cancel = latestOnly(
@@
         const stored = body.metrics
-        setChoices((all) => ({ ...all, [channelId]: { stored, picked: null, failure: null } }))
+        const failure = unseenFailures.get(channelId) ?? null
+        unseenFailures.delete(channelId)
+        setChoices((all) => ({ ...all, [channelId]: { stored, picked: null, failure } }))
       },
       (message) => setRefused({ read, message }),
     )
+    return () => {
+      cancel()
+      setRefused(null)
+    }
   }, [channelId, read, known])
@@
-    void savesOf(channelId)(() => saveChoice(channelId, metrics)).then((failure) =>
+    void savesOf(channelId)(() => saveChoice(channelId, metrics)).then((failure) => {
+      if (failure === null) unseenFailures.delete(channelId)
+      else if (!mounted.current) unseenFailures.set(channelId, failure)
       change(channelId, (current) => {
@@
         return { stored, picked: null, failure }
-      }),
-    )
+      })
+    })
```

**Remediation brief**

- **Design intent:** saves queue per channel at module level, so they outlive the page, and a page opened again waits for them before it reads the choice. A failure should travel the same way. The page's own state stays the place it shows, and it shows until the next change.
- **Full surface:** `apps/web/src/year-report-choice.ts:87` (the read) and `:115` (the save). `apps/web/src/YearReport.tsx:86` is the hook's one caller and needs no change.
- **Must preserve:** a failure seen on the page is not shown a second time after leaving it, which the `mounted` check holds. A failed save followed by a later one that works says nothing. A failure belongs to its own channel. The tests under "a metric choice's save (stillstats#679)" in `apps/web/src/year-report-page.test.ts` pin the last two.
- **If the fix itself fails:** with the return's own read refused, the page shows that refusal and the kept text waits for the next read that works. A full reload drops the kept text, and the cards then show what the server holds.
- **Do not touch:** the save queue's order (`savesOf`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-679/repro/vitest.config.ts --root . adversarial-choice`, the first test. It fails on the branch head. With the diff above applied in memory, both of its tests, `year-report-page.test.ts` and `repro/choice-failures.test.ts` passed together, 44 tests. Type check and lint were not run on the diff.

### 2. A reload right after two fast ticks loses the second — LOW

- **Location:** `apps/web/src/year-report-choice.ts:115`
- **Attribution:** introduced for this choice, by `86e56175`. It follows the app's own pattern: the saved preferences wait in the same kind of queue (`apps/web/src/App.tsx:623`), and that code is untouched here.
- **Real-world trigger:** two ticks inside one round trip, then a reload or a closed tab before the first save answers. It needs a slow connection or a quick hand, and the creator can tick the metric again.

**Evidence**

```ts
export function writeQueue(): <T>(write: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve()
  return (write) => {
    const written = last.then(write)
```

**Failure mode**: the second save is not sent until the first answers, so it exists only in the page. The repro stores Likes, ticks Views and Shares with the first answer 1.5 seconds away, and reloads. The page showed Views, Likes and Shares before, and Views and Likes after. The ticket asks that the choice "survives a reload".

**Recommended fix**: a follow-up, not a change in this PR. On `pagehide`, send the newest unsent choice of each channel with `keepalive: true`. This was not built or run. The decision in it: that request can overtake a save still in flight, which is the order the queue exists to hold, so either accept that small window or give the saves an order the server can check. Whatever is chosen fits the preferences' queue too.

**Remediation brief**

- **Design intent:** one save at a time per channel, so the server keeps the last tick. Each save carries the whole list, so only the newest unsent one matters.
- **Full surface:** `apps/web/src/year-report-choice.ts:41` to `:47` and `:112` to `:123`, and `apps/web/src/preferences.ts:434` if the queue itself changes, with its users at `apps/web/src/App.tsx:623` and `:683`.
- **Must preserve:** the order of two fast saves while the page lives, pinned by "two fast ticks are saved one after the other, and the last stays" in `apps/web/src/year-report-page.test.ts`. A page restored by Back must be able to send the same list again without harm, which a whole-list save allows.
- **If the fix itself fails:** a refused or dropped `keepalive` request leaves the choice as it is lost today, and the next load shows what the server holds.
- **Do not touch:** the API's save, which is not part of this branch.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-679/repro/reload-loses-queued-tick.ts`. It prints `BROKE` and exits 1 on the branch head.

### 3. An old refusal shows while the choice is being read again — LOW

- **Location:** `apps/web/src/year-report-choice.ts:83`
- **Attribution:** introduced by `86e56175`, in a new file.
- **Real-world trigger:** the read of the choice fails on 2026, the creator picks 2025, and goes back to 2026 before the second read answers. The page says the read failed while a new one is out, then corrects itself when it lands.

**Evidence**

```ts
refusal: !known && refused?.read === read ? refused.message : null,
```

**Failure mode**: the refusal is kept under the channel and year it was read for and is never cleared, so a return to that year finds it again. The report's own refusal does not do this, since a new view replaces the old one.

**Recommended fix**: clear the refusal in the effect's cleanup, the `cancel()` and `setRefused(null)` lines of finding 1's diff.

**Remediation brief**

- **Design intent:** a refusal speaks for one attempt at the read. While an attempt is out, the page shows its loading places.
- **Full surface:** `apps/web/src/year-report-choice.ts:87` to `:103`.
- **Must preserve:** a refused read still shows its reason in place of the cards, and the next year reads it again, pinned by "a choice that could not be read shows why in place of the cards, and the next year reads it again" in `apps/web/src/year-report-page.test.ts`. The cleanup must still cancel the older read, so a late answer never lands over a newer one.
- **If the fix itself fails:** a new attempt that is refused sets its own text, so a refusal is never hidden for good.
- **Do not touch:** the report's own read in `apps/web/src/YearReport.tsx`, which does not have the defect.
- **Proof:** the command of finding 1, the second test. Red on the branch head, green with the diff applied in memory.

## Reviewed and Dismissed

- held: two queued saves that both fail put the stored choice back, with one notice. Ran in App on happy-dom.
- held: net subscribers' change shows a percent only when the year before is above zero and this year is not below it. Ran 35 pairs, with the rises, falls, two years below zero and a year before of zero the ticket names.
- held: neither average's change held a percent sign, on sight or spoken, in 120 combinations, a year before with no views included.
- held: the views note named exactly the dates the counted days reach across in 338 combinations, each side of both dates included.
- held: from each of the 2,047 choices, no allowed tick or untick gave an empty choice or one out of order.
- held: billions of views keep a count and a percent. A year of likes below zero, which the ticket gives no rule for and this pass did not establish YouTube reports, keeps them too.
- held: with two failed saves the focused box becomes the disabled last one, and Chrome moves focus to the page's body. Tab still goes to the next box, and Escape closes the checklist with focus back on the button, at all three sizes. The failure text was in view at each.
- held: widening the window with the sheet open closes it, and leaves nothing inert and the page free to scroll.
- held: 1 to 11 cards filled every row at 320, 360, 390, 640, 728, 900, 1024, 1150, 1280 and 1920px, with no sideways scroll and no clipped figure or change, sample figures and billions alike. One card alone took half the row at 1280 and 1920px.
- cleared: a tick adds no Analytics query. `apps/web/src/year-report-choice.ts:58`, a tick sends only the choice's own save, and the cards come from the answer already held.
- cleared: the event carries nothing private. `apps/web/src/landing.ts:149`, its type holds the metric's name and on or off alone.
- cleared: the default changing between years of one channel. `packages/youtube-gateway/src/youtube-gateway.ts:689`, "not monetized" is Google's 403 to the channel's revenue read, not a property of a year with no revenue.
- cleared: a save answered with a page of HTML, as from a proxy. `apps/web/src/year-report-choice.ts:68`, the failed parse lands in the same catch as a lost connection.
- cleared: the date range picker after its field moved to `PickerField`. `apps/web/src/PickerField.tsx`, the label, the button, the chevron and every class are the ones it had.
- not run: two members changing the choice at once. Each save carries the whole list by the contract of stillstats#678, so the last one wins by design.

## Verdict

Three proven breaks, all LOW, and no merge blocker. Findings 1 and 3 share one small fix in one file. Finding 2 is a follow-up, since its fix needs a decision on the order of saves.
