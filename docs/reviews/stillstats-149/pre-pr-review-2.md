# Pre-PR review: stillstats#149 The Subscribers card, the subscriber total and the distance to the next threshold (round 2)

**Branch:** `stillstats-149-subscribers-to-plaque` vs `origin/main` (merge-base `d226a61e`, "Merge pull request #224 from nick-vogel/stillstats-222-cap-test-workers")
**Reviewed at:** HEAD `7fddcf4c` (stillstats#149 pre-PR review 1 remediation closure table) + 0 files with uncommitted changes, 0 untracked files, 30 files total, +1188 / −89
**Delta under review:** since `711cab17` (stillstats#153 The Subscribers card says how far the next threshold is), the commit pre-PR review 1 names. Three commits: `ac1ac66a` (finding 1), `baf067ec` (finding 2), `7fddcf4c` (closure table). Code delta: 2 files, +5 / −1 (`apps/web/src/app.test.ts`, `packages/releases/highlights/subscribers-card.md`); the rest is the review folder.
**Reviewed against:** pre-PR review 1 (its findings, Approach decisions and closure table); the epic stillstats#149 spec as distilled there; `.claude/rules/` (public-repository, youtube-test-limits) and the global rules in `~/.claude/rules/`; `packages/releases/highlights/` and their release notes.
**Date:** 2026-12-04
**Reviewer:** 1 code-review agent + verify pass

## What was verified and how

| Check                                                                     | Method                                                                                                                                                                                                                                           | Result                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                          | integration worktree                                                                                                                                                                                                                             | already up to date                                                                                                                                                                                                                                                                                                    |
| `pnpm typecheck`                                                          | integration worktree, HEAD `7fddcf4c`                                                                                                                                                                                                            | pass                                                                                                                                                                                                                                                                                                                  |
| `pnpm lint`                                                               | same                                                                                                                                                                                                                                             | **red at `7fddcf4c`**: one error, biome format on `docs/reviews/stillstats-149/pre-pr-review-1.md` (the closure table's column padding, added in `7fddcf4c`). This review's commit formats that file with `pnpm exec biome format --write`; lint then passes. Warnings only otherwise, all outside the branch's files |
| `pnpm check:private` and `--range origin/main..HEAD`                      | same, private list present                                                                                                                                                                                                                       | pass, no hits                                                                                                                                                                                                                                                                                                         |
| The 2 touched test files                                                  | `pnpm exec vitest run apps/web/src/app.test.ts packages/releases/test/release-content.test.ts` from the repo root, `TEST_DATABASE_ADMIN_URL` unset                                                                                               | pass: 2 files, 797 tests                                                                                                                                                                                                                                                                                              |
| Finding 2 closure, by execution                                           | scratch worktree at `7fddcf4c`, `git apply docs/reviews/stillstats-149/repro/finding-2-pro-note-mutant.patch`, then `pnpm exec vitest run apps/web/src/app.test.ts -t "a Free channel sees it with no Pro note"`                                 | the mutant is killed: `expected 'Subscribers588412 to 1,000 subscriber…' not to match /Pro\|Upgrade/`. The strengthened test can now go red                                                                                                                                                                           |
| Finding 2 setup, by trace                                                 | finder: `entitlementsOf` sets `paidTierOffered: true`; `earningDetailApi` keeps `fakeChannel.id` as the channel on view; the fake serves `api.entitlements` per request (`apps/web/src/fake-api.ts:939`); `canUpgradeOf` is true for the summary | holds; the sidebar shows Upgrade both before and after, and no Pro event fires on display, so the test's other comparisons keep their meaning                                                                                                                                                                         |
| Finding 1 closure                                                         | read the new line against the Must preserve list; `git grep -i "or pick Everything"` outside `docs/reviews`                                                                                                                                      | no hit; "On a computer or tablet" mirrors `layouts.md`; no em-dash, no exclamation, no count, no plaque promise; front matter unchanged                                                                                                                                                                               |
| Prior LOW findings 3 to 6                                                 | re-read each location at HEAD                                                                                                                                                                                                                    | all four still present, unchanged; line numbers in `app.test.ts` after `:8767` moved by 4                                                                                                                                                                                                                             |
| Merge with current `origin/main`                                          | `git merge-tree --write-tree HEAD origin/main`                                                                                                                                                                                                   | clean                                                                                                                                                                                                                                                                                                                 |
| `pnpm build`, the whole `pnpm test`, `pnpm run --if-present test:browser` | not run                                                                                                                                                                                                                                          | left to the run's merge gate; the delta touches one test and one highlight line                                                                                                                                                                                                                                       |
| Tautology audit (Phase 4.5)                                               | the delta modifies one test (finding 2's fix), audited by the mutant run above                                                                                                                                                                   | the test goes red on a Pro note in the card; no removal test, no self-computed expectation, no mocked unit                                                                                                                                                                                                            |
| Load before the test runs                                                 | 5-minute load average against 14 cores                                                                                                                                                                                                           | 6.01 and 4.92 before the touched suites; 9.05 before the mutant run (1-minute 23.49 from another session). No wait needed                                                                                                                                                                                             |

**Overall:** Both MEDIUMs from round 1 are closed and proved: the highlight no longer sends a creator to a click that does nothing, and the Free-channel test now fails on a Pro note in the card. The branch's only red was lint on round 1's own closure table, which this review's commit formats. No new defect is confirmed; the four LOW findings from round 1 stay open by decision and are carried forward below.

## Approach decisions

- Highlight copy (round 1 finding 1): change the copy, not the layout dialog. Re-applying the current built-in is a behaviour change to stillstats#128's dialog and out of this epic's scope. The wording mirrors `packages/releases/highlights/layouts.md`. Applied in `ac1ac66a`.
- Free-channel test (round 1 finding 2): strengthen the setup with the suite's own `entitlementsOf` (`apps/web/src/app.test.ts:259`), do not delete the test. Applied in `baf067ec`.
- `subscriberTotalOf` (finding 1 below): accept only a string of digits, and let the fake carry a raw string so the API seam can send a malformed count.

## Prior-review closure

| Prior finding                                                        | Severity | State                                                                | Evidence                                                                                                                                               |
| -------------------------------------------------------------------- | -------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. The highlight tells a creator on Everything to pick Everything    | MEDIUM   | fully fixed                                                          | `ac1ac66a`; the line now reads "On a computer or tablet, add the Subscribers card from Edit layout to see …"; checked against every Must preserve item |
| 2. The Free-channel "no Pro note" check cannot go red                | MEDIUM   | fully fixed                                                          | `baf067ec`; the round 1 mutant now fails the test (run in this review)                                                                                 |
| 3. `subscriberTotalOf`'s fallbacks untested, a blank count becomes 0 | LOW      | untouched, deferred by the closure table (LOW tail, eng-pipeline#34) | carried forward as finding 1                                                                                                                           |
| 4. The API seam tests' limits header omits the subscriber total      | LOW      | untouched, deferred                                                  | carried forward as finding 2                                                                                                                           |
| 5. Three Subscribers card tests repeat another test's rule           | LOW      | untouched, deferred                                                  | carried forward as finding 3                                                                                                                           |
| 6. Comment hygiene                                                   | LOW      | untouched, deferred                                                  | carried forward as finding 4                                                                                                                           |

Fully fixed: 2. Partially fixed: 0. Untouched: 4, all LOW and deferred by the closure table. No prior MEDIUM-or-higher finding stays open, and none was closed only by editing a comment or a doc (finding 1's fix is a copy change, which is the defect itself).

## Confirmed Issues

### 1. `subscriberTotalOf`'s fallbacks have no test, and a blank count becomes 0 — LOW

- **Location:** `packages/youtube-gateway/src/reads/channel-snippet.ts:19-25`
- **Attribution:** introduced in `c084a491` (stillstats#152 The Subscribers card shows the subscriber total), `git log -S'function subscriberTotalOf'`. Round 1 finding 3, deferred, unchanged since `711cab17`.
- **Real-world trigger:** none known. Google documents `subscriberCount` as a uint64 sent as a string. LOW, capped: upgrade to MEDIUM if Google is ever seen sending a blank or non-numeric count, since the card would then show a made-up 0, the "wrong result silently delivered" class. Check via the gateway's logged answers, if any are kept.

**Evidence**

```ts
if (subscriberCount === null || subscriberCount === undefined || subscriberCount === '') {
  return null
}
const total = Number(subscriberCount)
return Number.isFinite(total) ? total : null
```

**Failure mode:** `Number(' ')` and `Number('\t')` are `0`, so a blank count shows "0" with "1,000 to 1,000 subscribers", against the doc comment's "null when missing or not a number". `'0x10'` reads as 16 and `'1e3'` as 1000. The `''` and non-finite branches run in no test, which `test-every-fallback-path` fails: the fake always sends `String(number)` (`packages/fake-google/src/data-api/channels-list.ts:46`).

**Recommended fix**

```diff
-function subscriberTotalOf(subscriberCount: string | null | undefined): number | null {
-  if (subscriberCount === null || subscriberCount === undefined || subscriberCount === '') {
-    return null
-  }
-  const total = Number(subscriberCount)
-  return Number.isFinite(total) ? total : null
-}
+function subscriberTotalOf(subscriberCount: string | null | undefined): number | null {
+  return subscriberCount && /^\d+$/.test(subscriberCount) ? Number(subscriberCount) : null
+}
```

and, in `packages/fake-google/src/channel-data.ts:215`, `subscriberCount?: number | string`, sent as given (`String(...)` at `channels-list.ts:46` already does that for both), with a `test.for` over `''`, `' '` and `'abc'` in `apps/api/src/channel-summary.test.ts`'s "seam 1" describe asserting `subscriberTotal` is absent from the answer.

**Remediation brief**

- **Design intent:** the total is YouTube's figure passed through as given, never sharpened and never invented. Anything that is not a count Google gave is "no total", which the card shows as "No data".
- **Full surface:** `packages/youtube-gateway/src/reads/channel-snippet.ts:18-25` (the function and its doc comment); `packages/fake-google/src/channel-data.ts:211-215` (type and doc comment); `apps/api/src/channel-summary.test.ts` near `:426`.
- **Must preserve:** `'0'` gives 0, not null (the `withZero` case of the test at `apps/api/src/channel-summary.test.ts:426`, and the #152 assumption that a 0 Google answers shows "0"); a missing `statistics` part gives null (same test). The fake's existing `number` callers keep working.
- **Do not touch:** the `channelSnippet:v2` cache key (Reviewed and Dismissed in round 1).
- **Proof:** the new `test.for` rows fail on `' '` at HEAD (the answer carries `subscriberTotal: 0`) and pass after; `pnpm exec vitest run apps/api/src/channel-summary.test.ts packages/fake-google/src/fake-google.test.ts`.

### 2. The API seam tests' limits header does not say what the fake cannot show about the subscriber total — LOW

- **Location:** `apps/api/src/channel-summary.test.ts:1-3`, for the tests at `:368-444`
- **Attribution:** introduced. The header predates the branch; the four subscriber-total tests came in `c084a491`. Round 1 finding 4, deferred, unchanged.
- **Real-world trigger:** none; a rule gap (`.claude/rules/youtube-test-limits.md`). LOW.

**Evidence**

```ts
// Limits: these tests read from the fake Google server, so they cannot prove Google's real channel
// totals, which days its daily series leaves out, how late its last processed day runs or its real
// quota accounting. Nick reading his own channel's summary on the deployed product covers those.
```

**Failure mode:** "channel totals" here means the analytics totals over a window. Nothing says the fake cannot show Google's real `statistics.subscriberCount`, its rounding to three significant figures, its answer for a channel that hides its count, or whether it ever leaves the part out for `mine=true`.

**Recommended fix:** after the header's first sentence, add: "Nor can they show Google's real `statistics.subscriberCount`: its rounding to three significant figures, its answer for a channel that hides its count, or whether it ever leaves the part out." and end the header with "Nick reading his own channel's summary, the Subscribers card beside the count on his channel page, on the deployed product covers those."

**Remediation brief**

- **Design intent:** every test against `packages/fake-google` states in its file what only the real Google can show, and names the human step.
- **Full surface:** `apps/api/src/channel-summary.test.ts:1-3`. `packages/fake-google/src/fake-google.test.ts`'s header is general enough for its two new tests.
- **Must preserve:** the header's existing limits.
- **Do not touch:** the test bodies.
- **Proof:** none to run; `pnpm lint` stays green.

### 3. Three Subscribers card tests repeat a rule another test already asserts — LOW

- **Location:** `apps/web/src/app.test.ts:8752`, `:8906`, `:8914`
- **Attribution:** introduced: `:8752` in `c084a491`, `:8906` and `:8914` in `4a6f004e`. Round 1 finding 5, deferred, unchanged except that `baf067ec` moved the last two down by 4 lines.
- **Real-world trigger:** none; `tests-state-a-rule`, one rule one test. LOW.

**Evidence and failure mode**

- `:8752` "the subscriber total is in the browser language's compact notation" asserts the fr-FR figure `87,6 k`. `:8952` asserts the same figure and also the line; round 1's locale mutation turned only `:8952` red.
- `:8906` "under 1,000 the line is exact and holds no tilde, shown or spoken" asserts `not.toMatch(/~|about/)` on the 588 card. The `:8840` table's 588, 999 and 0 rows assert the exact shown and spoken text with `toEqual`; round 1's tilde mutation turned those rows red together with `:8906`.
- `:8914` "a line with a tilde never gives a screen reader the bare ~" checks the `~` sits in `aria-hidden`. The table's `spoken` value is the line with every `aria-hidden` element removed, so the 87,600 row already fails when a `~` reaches a screen reader, and `:8914`'s last line repeats that row.

**Recommended fix:** delete the three tests: `:8752-8758`, `:8906-8912` and `:8914-8928`.

**Remediation brief**

- **Design intent:** the #153 `test.for` table (`:8840`) is the one statement of each threshold's shown and spoken line; `:8952` is the one statement of the second locale.
- **Full surface:** the three test blocks above, nothing else.
- **Must preserve:** the `:8736` and `:8840` tables, `:8760` ("No data" styled as a sentence, `message: true`), `:8767` (the Free-channel test, round 1 finding 2's proof), `:8945` (no line without a total), `:8952`, `:8971`.
- **Do not touch:** `:8971`, the "no progress bar" test (Reviewed and Dismissed in round 1).
- **Proof:** `pnpm exec vitest run apps/web/src/app.test.ts` from the repo root stays green.

### 4. Comment hygiene — LOW (aggregated)

- `apps/web/src/Cards.tsx:80` — `// A screen reader reads the words, with "times" for the "×" sign it may not read so.` → `// A screen reader reads the words, with "times" for the "×" sign or "about" for the "~", which it may not read so.`
- `apps/web/src/video-list.ts:408` — `/** The label for a missing value, which the launch chart's day card shares. */` → `/** The label for a missing value, which the launch chart's day card and the Subscribers card share. */`
- `docs/audit-application.md:149` — `(`part=snippet,statistics`, `mine=true`, which now reads the channel's subscriber total too)` → `(`part=snippet,statistics`, `mine=true`, for the channel's creation date, title, handle and subscriber total)`. Re-pad the table with `pnpm format` if the column widths move.

## Needs Further Investigation

### A. The spoken line mixes English words with the locale's long compact number — confirm with a screen reader

Carried from round 1. In fr-FR the spoken text is "about 12,4 mille to a Silver plaque", read under the page's `lang="en"`. The #153 assumptions chose this on purpose. What would confirm or kill it: VoiceOver or NVDA reading the card with the browser language set to fr-FR, and Nick's call on whether the spoken number should follow the page's language instead.

### B. The audit application's demo walkthrough does not show the Subscribers card — Nick's call on #154

Carried from round 1. `docs/audit-application.md`'s walkthrough row "The channel summary" does not list the one screen that uses the newly read `statistics` part. Whether the demo must show it belongs with #154.

## Reviewed and Dismissed

- The Free-channel test checks only the card's own text, so a Pro note placed beside the card would pass. No card in the app carries a Pro gate anywhere: `AddCardMenu.tsx`, `layout-edit.ts`, `Cards.tsx` and `cards.ts` hold no `canUpgrade` or Pro text, and the summary's one `canUpgrade` link (`apps/web/src/ChannelSummaryFigures.tsx:191`) belongs to an ended channel's purge note, which this test's channel does not have. The test states the card's rule and now goes red on it.
- The highlight is listed in no release note (`packages/releases/notes/2026.12.4.md` names `layouts` and `youtube-studio-links`). Release notes are added in their own commits at release ("Release note for 2026.12.4", `c010d94b`), so a branch highlight waits for one by design.
- The highlight telling a new account whose Everything already holds the card to add it. The banner shows only highlights newer than the account (`apps/web/src/whats-new.ts:89`), and such a reader sees the card on the summary; the line stays a draft for Nick's word-for-word approval.
- The highlight offering a phone reader no route to the card. It follows `layouts.md`'s "On a computer or tablet", the Approach decision for round 1 finding 1, and Edit layout is offered only from 48rem.
- The `/Pro|Upgrade/` pattern matching inside a word such as "Progress". A false red is loud, and no card text holds such a word today.
- Round 1's dismissals stand unchanged: the `channelSnippet:v2` cache key, `ChannelSnippet`'s required `subscriberTotal`, Everything's 4-wide impressions and CTR, the layout dialog's no-op on the current layout, the privacy policy wording, Intl's half-up rounding, the card vanishing in the windows after publish, the per-channel total covered at the API seam, the approval comments, `:8971` as a live guard, and the 10 modified tests green at base.

## Minor / nits

- `apps/web/src/app.test.ts:8767`: the test's power rests on the Pro gate being open, and nothing asserts it is. A line such as `expect(sidebarText()).toContain('Upgrade')` before editing would keep a later change to `entitlementsOf`'s defaults from closing it silently.
- `packages/releases/highlights/subscribers-card.md:6`: "from Edit layout" does not say where Edit layout sits; `layouts.md` says "Open Layout in the sidebar … press Edit layout there". A copy choice for Nick's approval.
- Round 1's nits stand: the `:8707` test name, `channelRangeScoped` carrying the total, the line riding in `ratio` / `RatioLine`, the invisible U+202F in the fr-FR expectation, CLDR's ungrouped de-DE and ja-JP figures under 10,000, and the two tables' overlap.

## Test quality

Tests modified in the delta: 1 (`apps/web/src/app.test.ts:8767`, round 1 finding 2's fix). It goes red on the round 1 mutant at `7fddcf4c` (run in this review) and green without it. No test added, no removal test, no expectation computed with a production helper, no mocked unit under test. The branch's other tests were audited in round 1 and are unchanged.

## Before opening the PR

- **CI readiness:** typecheck, the touched suites and both private checks pass at `7fddcf4c`. Lint was red there on round 1's closure table; this review's commit formats `pre-pr-review-1.md`, and lint passes on the result. The whole `pnpm test`, `pnpm build` and the browser walk run at the merge gate. The branch merges cleanly with current `origin/main`.
- **Commit hygiene:** every commit carries a `stillstats#<n>` subject; `check:private --range` passes.
- **Likely reviewer asks:** the highlight's word-for-word approval (it changed in `ac1ac66a`), and #154's answer on whether Google needs a note about `channels.list` reading statistics.

## Verdict

Ready to open the PR, with follow-ups. Both round 1 MEDIUMs are fixed and proved by execution, and no new defect is confirmed. The confirmed count fell from 6 to 4, and all 4 are round 1's LOW tail, carried forward unchanged: they can ride along or become follow-up tickets. Gate: none beyond this review's commit, which turns lint green again.
