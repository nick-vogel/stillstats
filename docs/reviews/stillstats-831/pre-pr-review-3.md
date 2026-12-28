# Pre-PR review: stillstats#831 warm video list in-process time (adversarial)

**Branch:** `stillstats-831-warm-video-list-in-process` vs `origin/main` (merge-base `b35c322f`, "Merge pull request #820 from nick-vogel/stillstats-799-site-walk-lines")
**Reviewed at:** HEAD `bdd0512f` ("stillstats#831 pre-PR review 2") + 0 files with uncommitted changes, 0 untracked files at the start. Branch total against the merge-base: 4 files, +452 / −2, of which the code is `apps/api/src/video-history.ts` (+2 / −2, `heldCountOf`, from `f1d51e44` "stillstats#831 A history's partial days cost what the history holds, not the window's length"); the other three are review docs and the speed repro under `docs/reviews/stillstats-831/`
**Reviewed against:** nick-vogel/stillstats#831 (its three acceptance criteria and "What must stay true"); `AGENTS.md`; `.claude/rules/public-repository.md`, `testing.md`
**Date:** 2026-12-28
**Reviewer:** Claude Opus 5.5 (`claude-opus-5-5`), adversarial pass

## What was verified and how

All timings below are from one dev Mac (Node 26.3.0) at a load average of 23 to 36, each the median of 7 runs alternated base and head in one process, on synthetic seeds. They scope to those seeds and that machine, not to production's CPU.

| Check                                                                  | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Result                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: caller suites on the branch head                                | `pnpm exec vitest run apps/api/src/video-history.test.ts apps/api/src/upgrade-preview.test.ts apps/api/src/video-list.test.ts apps/api/src/video-detail.test.ts apps/api/src/sponsor-report.test.ts`                                                                                                                                                                                                                                                                       | 5 files, 307 tests passed                                                                                                                                                                                                                                                                                                                                                   |
| Setup: public repository check                                         | `node scripts/check-private-terms.mjs --range origin/main..HEAD` and `node scripts/check-private-terms.mjs`, with the private list present                                                                                                                                                                                                                                                                                                                                 | both exit 0 (the tree run again after this doc's repro was written)                                                                                                                                                                                                                                                                                                         |
| A1. Cost of a window after publish (callers: video list, video screen) | `node docs/reviews/stillstats-831/repro/after-publish-held-scan.ts`: the work `historyPartOf` in `apps/api/src/video-list.ts:425` does per request (`newestHistoryAverageOf` over every upload, `videoReachOf` per upload), on the head module and on the base's `video-history.ts`                                                                                                                                                                                        | **Broke.** Head is slower than base on `first1` from about 120 history days and on `first7` from about 730: `first1`, 2000 uploads, 730 days: base 5.4 to 5.8 ms, head 31.1 to 34.9 ms; `first1`, 5000 uploads, 1095 days: base 14.0 to 15.4 ms, head 106.2 to 117.7 ms; `first7`, 5000 uploads, 1095 days: base 64.9 to 79.2 ms, head 104.5 to 132.2 ms. Exit 1. Finding 1 |
| A2. Criterion 3, answers unchanged                                     | the same repro compares the JSON of both modules' answers (`newestHistoryAverage` and every row's `impressions`, `ctr`, `historyPartial`) on all 14 seeds before timing                                                                                                                                                                                                                                                                                                    | **Held.** No seed printed `ANSWERS DIFFER`                                                                                                                                                                                                                                                                                                                                  |
| A3. Criterion 2 on calendar windows and lifetime                       | the same repro, `last28` and `lifetime` seeds                                                                                                                                                                                                                                                                                                                                                                                                                              | **Held.** `lifetime`, 2000 uploads, 730 days: base 852 to 1,731 ms, head 21.6 to 26.7 ms; `last28`: base 60 to 70 ms, head 1.4 to 1.5 ms                                                                                                                                                                                                                                    |
| A4. Edge inputs, counted equivalence                                   | a scratch script in a `mktemp -d` folder: 20,000 seeded random cases through `historyPartialOf` and `qualifiesForNewestAverage`, base module against head: backwards ranges (end up to 10 days before start), empty held sets (1 in 4), held sets with gaps (1 day in 5 missing), range ends on and past the held days, anchors across 2024-02-29, the 2026-03-08 and 2026-11-01 clock changes and a year end, a null publish day (1 in 10), windows `first1` to `first90` | **Held.** 0 of 20,000 differ. Script deleted                                                                                                                                                                                                                                                                                                                                |
| A5. Audit of the recommended fix                                       | the head file with Finding 1's diff applied, in a `mktemp -d` folder, run through A4's 20,000 cases and A1's repro (head import pointed at it)                                                                                                                                                                                                                                                                                                                             | 0 of 20,000 differ; repro exit 0, every seed at or under base (`first1` 5000 uploads 1095 days 11.4 ms, `first7` same seed 9.3 ms, `lifetime` 1.3 ms). Folder deleted                                                                                                                                                                                                       |

**Overall:** the branch's change returns the same counts as the base on every input tried and removes the lifetime and long-calendar cost the ticket chased (about 850 ms to about 25 ms on a 2000-upload, 730-day seed). It moves the cost onto the windows after publish instead: counting a short window now walks every held day of the whole history, once per upload and up to three times per upload per request, so a `first1` or `first7` list gets slower as a channel's history ages. Today's histories are too short for that to show much, so it is a LOW follow-up, and the recommended fix makes every window cheap at once.

## Confirmed Issues

### 1. A window after publish now walks the whole history for every upload, so "first day" and "first 7 days" lists get slower as the history ages — LOW

- **Location:** `apps/api/src/video-history.ts:84-90` (`heldCountOf`), reached through `historyPartialOf` (`:104`, `:110`) and `qualifiesForNewestAverage` (`:141`)
- **Attribution:** introduced by `f1d51e44` ("stillstats#831 A history's partial days cost what the history holds, not the window's length"). `git log --oneline --reverse -S'for (const day of held)' b35c322f..HEAD` names it first (the second hit, `3a1fce29`, is review 1's doc quoting it). The base walked the range's days (`git show b35c322f:apps/api/src/video-history.ts`, lines 84 to 90: `for (let day = range.startDate; day <= range.endDate; day = addDays(day, 1))`)
- **Real-world trigger:** a paid channel with a long stored history and many uploads opens the video list, or a video screen, on "First day" or "First 7 days". In a window after publish the held set spans every upload's window (`apps/api/src/video-list.ts:550-557`, `apps/api/src/video-detail.ts:224-234`), so it holds the whole history, while each upload's counted days are 1 or 7. LOW, capped: history only accrues while a channel is Pro (ADR 0022, ADR 0006: about 60 days of files at the first Pro, then one day a day), so on today's histories the regression is a millisecond or less (A1: `first1`, 400 uploads, 120 days, 1.1 ms base, 1.4 to 1.5 ms head). Upgrade to MEDIUM when a paid channel's held days times its uploads passes about 5 million, where the repro's head crosses the 100 ms bound the branch's own speed repro uses: check with `select channel_id, count(*) from reach_history_days group by channel_id order by 2 desc limit 5` against those channels' upload counts.

**Evidence**

```ts
function heldCountOf(range: DateRange, held: ReadonlySet<string>): number {
  let count = 0
  for (const day of held) {
    if (day >= range.startDate && day <= range.endDate) count += 1
  }
  return count
}
```

**Failure mode** — the per-request cost of the history part becomes uploads × held days × up to 3 (`newestHistoryAverageOf` calls `qualifiesForNewestAverage` once per upload, `videoReachOf` calls `historyPartialOf`, which counts twice), where the base paid uploads × window days × up to 3 with a dearer step (`addDays` builds a `Date`). For a window of 1 or 7 days the held set is the larger side once the history passes roughly 120 or 730 days on these seeds. Measured (A1): `first1`, 2000 uploads, 365 days: base 5.3 to 5.8 ms, head 17.3 to 18.7 ms; 730 days: base 5.4 to 5.8 ms, head 31.1 to 34.9 ms; 5000 uploads, 1095 days: base 14.0 to 15.4 ms, head 106.2 to 117.7 ms. The answers stay right (A2, A4); only the time moves. The branch's own speed repro (`repro/video-list-history-speed.test.ts`) seeds only `last28`, `last365`, `lifetime` and a custom range, so no window after publish was ever timed. The video screen's newest average (`apps/api/src/video-detail.ts:141-157`) runs the same `newestHistoryAverageOf` over every upload, so it carries the same cost; it was not timed separately.

**Recommended fix** — count held days in O(log n): sort each held set's days once, cached by the set, and count a range by two binary searches.

```diff
-/** How many of the range's days the history holds. */
-function heldCountOf(range: DateRange, held: ReadonlySet<string>): number {
-  let count = 0
-  for (const day of held) {
-    if (day >= range.startDate && day <= range.endDate) count += 1
-  }
-  return count
-}
+const sortedHeldDays = new WeakMap<ReadonlySet<string>, readonly string[]>()
+
+function indexFrom(days: readonly string[], day: string, onDay: boolean): number {
+  let low = 0
+  let high = days.length
+  while (low < high) {
+    const middle = (low + high) >>> 1
+    const at = days[middle] as string
+    if (at < day || (!onDay && at === day)) low = middle + 1
+    else high = middle
+  }
+  return low
+}
+
+/** How many of the range's days the history holds. */
+function heldCountOf(range: DateRange, held: ReadonlySet<string>): number {
+  if (range.startDate > range.endDate) return 0
+  let days = sortedHeldDays.get(held)
+  if (!days) {
+    days = [...held].toSorted()
+    sortedHeldDays.set(held, days)
+  }
+  return indexFrom(days, range.endDate, false) - indexFrom(days, range.startDate, true)
+}
```

A5 ran this diff with one extra line, a `days.length !== held.size` re-sort, which no caller needs (below), so it is left out here.

**Remediation brief**

- **Design intent:** a held set is the YYYY-MM-DD days the stored history holds (`reach_history_days.day`, a Drizzle `date` read as text, `packages/database/src/reach-history.ts:54`), so string order is day order and a set holds each day once. `heldCountOf` answers "how many of these days fall in the range, both ends included", and every caller compares it with a day count (`dayCountOf`, `videoWindowDays`). Its cost must not grow with the window's length (the branch's point: lifetime and long calendar windows) nor with the history's length per call (this finding): sort once per set, then count per call in O(log n). A set is never changed after its first count: `VideoHistoryRead.held` is built once in `readVideoHistory` (`apps/api/src/video-history.ts:278`), and `daysBetween` (`apps/api/src/upgrade-preview.ts:58-62`) fills its set before returning it; the `ReadonlySet` parameter holds callers to that, so the cache needs no staleness check.
- **Full surface:** `apps/api/src/video-history.ts:83-90` only. Its three call sites stay as they are: `historyPartialOf` (`:104`, `:110`) and `qualifiesForNewestAverage` (`:141`), reached from `apps/api/src/video-list.ts:439-457`, `apps/api/src/video-detail.ts:141-157` and `apps/api/src/upgrade-preview.ts:78-89`.
- **Must preserve:** every count byte for byte: a backwards range counts 0 (the base and head did so by an empty loop; the fix needs the explicit early return, since two binary searches on a backwards range give a negative number), both ends included, days outside the range ignored. Pinned by `apps/api/src/video-history.test.ts` (the three partial-days tests at lines 119, 133 and 149, and the newest-average tests from line 161), `apps/api/src/upgrade-preview.test.ts` (`comparisonOf`), `apps/api/src/video-list.test.ts` and `apps/api/src/video-detail.test.ts`, and by the answers comparison in both repros (`repro/after-publish-held-scan.ts`, and `repro/video-list-history-speed.test.ts` with `REPRO_ANSWERS_DIR`). `upgrade-preview.ts:87` builds a fresh one-use set per upload; the fix sorts each once, O(n log n) on a set that is already O(n) to build, with n bounded by the days from the reporting job's creation, so that path gets no slower in order.
- **Do not touch:** `historyDaysOf` in `apps/api/src/sponsor-report.ts:74-80`, which still walks a range day by day with `addDays`. It is base code that this branch does not change and that does not call `heldCountOf` (Reviewed and Dismissed, the sponsor report line); a change there is its own ticket.
- **Proof:** `node docs/reviews/stillstats-831/repro/after-publish-held-scan.ts` from the repo root. It exits 1 now (`first1` head/base 3.0 to 7.9 on the 365-day and longer seeds); after the fix it must exit 0, with no `ANSWERS DIFFER` line, and A5 saw every head figure at or below base. Then the five suites in the setup row above must stay green.

## Reviewed and Dismissed

- held: backwards counted ranges count 0 on head as on base (A4, 20,000 random cases).
- held: an empty held set counts 0 and gives the same `historyPartial` (A4).
- held: range ends on, before and past the held days, inclusive at both ends (A4).
- held: ranges across 2024-02-29, the 2026-03-08 and 2026-11-01 clock changes and a year end (A4).
- held: a null publish day in `qualifiesForNewestAverage` stays false (A4).
- cleared: `packages/database/src/reach-history.ts:54`, held days that are not YYYY-MM-DD text cannot reach the string comparison, since Drizzle's `date` reads as that text and `apps/api/src/upgrade-preview.ts:60` builds its sets with `addDays`.
- cleared: `apps/api/src/video-history.ts:115` and `:286`, a range bound that is not YYYY-MM-DD cannot reach it either, since every counted range comes from `wholeWindowOf`, `videoRangeOf` or `addDays` over a publish day or a validated window (`customRangeOfDays` for a custom range).
- cleared: `apps/api/src/video-history.ts:84-90`, concurrency does not apply: a synchronous pure function over a set no caller changes after building it.
- cleared: `apps/api/src/video-history.ts:84-90`, failure paths do not apply: no I/O and no throw in the changed lines; `readVideoHistory` is unchanged by the diff.
- held: the upgrade screen's `comparisonOf` (`apps/api/src/upgrade-preview.ts:70-93`): `upgrade-preview.test.ts` passed on head and A4 found `qualifiesForNewestAverage` equal on every case; its per-upload set is already built in O(history) there, so head adds no order of cost.
- held: the video screen (`apps/api/src/video-detail.ts:157`): `video-detail.test.ts` passed on head. Its newest average shares Finding 1's cost, named in that finding's surface.
- cleared: `apps/api/src/sponsor-report.ts:74`, the sponsor report counts held days with its own `historyDaysOf` and never calls `heldCountOf`.
- held: criterion 3, answers byte for byte, on 14 synthetic seeds (A2) and the 5 caller suites.
- held: criterion 2 on `last28` and `lifetime` (A3). The windows after publish are Finding 1.
- cleared: `apps/api/src/video-history.ts:86-87`, the request timings gain no channel, video or user id, since the diff touches only those two lines.
- cleared: `apps/api/src/video-history.ts:86-87`, ADR 0025's stale uploads answers and #218's no-rebuild path are untouched for the same reason.
- cleared: `.claude/rules/testing.md` rule 4, criterion 2's "test that fails on today's code" lives in `repro/video-list-history-speed.test.ts` outside the default suite by that rule, as its header says, so its absence from `pnpm test` is by design.
- held: `.claude/rules/public-repository.md`, `check-private-terms.mjs` on the commit range and the tree with the private list, both exit 0.

## Verdict

One proven break, LOW: Finding 1, a follow-up, not a merge blocker. Its cost is capped by how short stored histories are today, and it grows by a day a day. No MEDIUM or higher break. The counts the branch changed stay correct on every input tried, and the lifetime and calendar windows the ticket targeted are fast on head.
