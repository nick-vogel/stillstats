# Pre-PR review: stillstats#149 The Subscribers card, the subscriber total and the distance to the next threshold

**Branch:** `stillstats-149-subscribers-to-plaque` vs `origin/main` (merge-base `d226a61e`, "Merge pull request #224 from nick-vogel/stillstats-222-cap-test-workers")
**Reviewed at:** HEAD `711cab17` (stillstats#153 The Subscribers card says how far the next threshold is) + 0 files with uncommitted changes, 0 untracked files, 27 files total, +829 / −89
**Reviewed against:** the epic stillstats#149 (its spec) and its children #152 and #153 (read with `gh`; #154 is a `ready-for-human` question and carries no code); `.claude/rules/` (public-repository, row-level-security-tests, youtube-test-limits) and the global rules in `~/.claude/rules/`; `AGENTS.md`; `CONTEXT.md`; ADR 0026 as added; migration 0051. The run's per-ticket assumptions for #152 and #153 were read as recorded decisions. This is the folder's first review, run with `--fresh`.
**Date:** 2026-12-04
**Reviewer:** 2 code-review agents + a tautology-audit agent + verify pass

## What was verified and how

| Check                                                                     | Method                                                                                                                               | Result                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                          | scratch worktree at HEAD `711cab17`                                                                                                  | ok, lockfile up to date                                                                                                                                                                                                                           |
| `pnpm typecheck`                                                          | same                                                                                                                                 | pass                                                                                                                                                                                                                                              |
| `pnpm lint`                                                               | same                                                                                                                                 | pass (1239 files, warnings only)                                                                                                                                                                                                                  |
| The 7 touched test files                                                  | `pnpm exec vitest run` on each from the repo root, Testcontainers Postgres, `TEST_DATABASE_ADMIN_URL` unset                          | pass: 7 files, 1123 tests                                                                                                                                                                                                                         |
| `pnpm check:private` and `--range origin/main..HEAD`                      | same, private list present                                                                                                           | pass, no hits                                                                                                                                                                                                                                     |
| `pnpm build`, the whole `pnpm test`, `pnpm run --if-present test:browser` | not run                                                                                                                              | left to the run's merge gate; the scratch worktree had no Fontshare fonts, which the browser walk needs                                                                                                                                           |
| Load before the test runs                                                 | 5-minute load average against 14 cores                                                                                               | 3.94, 6.59, 6.63, 6.71; the audit agent read 4.49 to 5.09. No wait needed                                                                                                                                                                         |
| Tautology audit (Phase 4.5)                                               | scratch worktree at `d226a61e`, the branch's 7 changed test files copied in; then six mutations of `apps/web/src/cards.ts` at HEAD   | 34 new tests (rows counted): all red at base, 9 on an assertion and 25 only through the `No Subscribers card` helper throw, then checked by mutation; 29 modified: 10 green at base, each a live guard of a changed expectation. Findings 2 and 5 |
| Finding 1 repro                                                           | `repro/findings-1-2-repro.patch`, test "finding 1", run in a scratch worktree at HEAD                                                | green at HEAD, which proves the defect: picking Everything on 0051's copy saves nothing and draws no Subscribers card                                                                                                                             |
| Finding 2 proof                                                           | `repro/finding-2-pro-note-mutant.patch` (a Pro note gated on `canUpgrade`) at HEAD; then the same with the test's setup offering Pro | the mutant survives the test as written (1 passed); with Pro offered it is killed (`expected 'Subscribers588412 to 1,000 subscriber…' not to match /Pro\|Upgrade/`), and without the mutant the strengthened test passes                          |
| `subscriberTotalOf` parsing                                               | `node -e` on `Number(' ')`, `Number('\t')`, `Number('0x10')`, `Number('1e3')`                                                        | `0 0 16 1000` (finding 3)                                                                                                                                                                                                                         |
| `channelSnippet:v2` cache key                                             | grep of the whole repo for the key and for `ChannelSnippet`                                                                          | no other reader or writer of the key; old rows expire in 6 hours and the hourly sweep deletes them; nothing else builds a `ChannelSnippet`                                                                                                        |
| Migration 0051 against the new Everything                                 | read the SQL and `layout-migration.test.ts`                                                                                          | 0051 is unchanged; its test now pins 0051's literal JSON; every user who existed then holds an Everything copy without the card (finding 1)                                                                                                       |
| Formatter edge cases                                                      | finder ran Node Intl over 0, 999, 1,000, 99,950, 100,000, 999,999, 100,000,000 and fr-FR, de-DE, ja-JP                               | the spec's lines hold at every threshold edge; locale points in Needs Further Investigation A and the nits                                                                                                                                        |

**Overall:** The data path holds: one `channels.list` request carries the snippet and the statistics at 1 unit under the same scope and cache, the total is absent rather than 0 when Google sends none, and nothing is stored. The card, its five thresholds, the "about" text and the layouts match the spec. Two MEDIUMs stand: the "What's new" highlight tells existing creators on Everything to pick Everything, which does nothing for them, and the Free-channel test's "no Pro note" check cannot go red because its fake offers no Pro. Fix those two before the PR; 3 to 6 are LOW.

## Approach decisions

- Highlight copy (finding 1): change the copy, not the layout dialog. Re-applying the current built-in is a behaviour change to stillstats#128's dialog ("a click on the current layout asks nothing, saves nothing and sends nothing", `apps/web/src/app.test.ts:3050`) and out of this epic's scope. The new wording mirrors `packages/releases/highlights/layouts.md`, "On a computer or tablet, press Edit layout".
- Free-channel test (finding 2): strengthen the setup with the suite's own `entitlementsOf` (`apps/web/src/app.test.ts:259`, as `freeApi` at `:14084` does), do not delete the test.
- `subscriberTotalOf` (finding 3): accept only a string of digits, and let the fake carry a raw string so the API seam can send a malformed count.

## Confirmed Issues

### 1. The "What's new" highlight tells a creator on Everything to pick Everything, which does nothing for them — MEDIUM

- **Location:** `packages/releases/highlights/subscribers-card.md:6`
- **Attribution:** introduced. `git log -S'or pick Everything' d226a61e..HEAD` names `4a6f004e` (stillstats#153 The Subscribers card says how far the next threshold is); `7466c4cf` reworded the rest of the line and kept the clause.
- **Real-world trigger:** an existing creator opens "What's new" after the release, opens Layout, and clicks Everything, which is already marked current. Migration 0051 gave every user who existed then an Everything copy (or Revenue only) with no Subscribers card, and every creator who picked Everything before this release holds such a copy too. The click does nothing: no question, no save, no card. On a phone, where Edit layout is not offered, the only way to the card is Revenue only and back, which the line does not say. MEDIUM: wrong copy, no data harmed.

**Evidence**

```md
Add the Subscribers card from Edit layout, or pick Everything, to see your subscriber total and how far it is from the next of YouTube's own subscriber thresholds.
```

`apps/web/src/layout-dialog.ts:103` marks a built-in current by its source alone (`current: builtIn === key`), and `apps/web/src/LayoutDialog.tsx:112` returns on it (`if (choice.current) return`).

**Failure mode:** a creator on 0051's Everything copy follows the highlight, clicks Everything, and the summary stays without the Subscribers card. Proved by the "finding 1" test in `repro/findings-1-2-repro.patch`, green at HEAD: `confirm` not called, `savesOf(api)` empty, no card drawn.

**Recommended fix:** replace the body line with:

```md
On a computer or tablet, add the Subscribers card from Edit layout to see your subscriber total and how far it is from the next of YouTube's own subscriber thresholds.
```

**Remediation brief**

- **Design intent:** a built-in layout is applied by copying it (`appliedCopyOf`), and the layout dialog marks the current built-in by the copy's `from.builtIn` source, not by its cards. A click on the current layout is a deliberate no-op (stillstats#128). A release therefore never changes a stored layout, and a creator who already holds a copy reaches a new card only through "Add card" in Edit layout, which is offered from 48rem.
- **Full surface:** `packages/releases/highlights/subscribers-card.md:6` only. The title on line 2 is correct as it stands.
- **Must preserve:** 7466c4cf's fix, a line that promises no plaque (it holds under 1,000) and names "the next of YouTube's own subscriber thresholds"; no count, no animation, no em-dash, no exclamation (ADR 0018); the front matter `screen: /app/`. `pnpm exec vitest run packages/releases/test/release-content.test.ts` stays green. The copy stays a draft for Nick's word-for-word approval, as the #153 assumptions record.
- **Do not touch:** the layout dialog's no-op on the current layout (see Reviewed and Dismissed), and migration 0051.
- **Proof:** `grep -c 'pick Everything' packages/releases/highlights/subscribers-card.md` prints `1` now and `0` after. The behaviour the old copy relied on, in a scratch worktree at HEAD: `git apply docs/reviews/stillstats-149/repro/findings-1-2-repro.patch && pnpm exec vitest run apps/web/src/app.test.ts -t "repro: stillstats#149"`, where "finding 1" passes because the defect exists.

### 2. The "a Free channel sees it with no Pro note" check cannot go red: its fake API offers no Pro — MEDIUM

- **Location:** `apps/web/src/app.test.ts:8767` (the assertion at `:8798`)
- **Attribution:** introduced. `git log -S'a Free channel sees it with no Pro note' d226a61e..HEAD` names `c084a491` (stillstats#152 The Subscribers card shows the subscriber total).
- **Real-world trigger:** none in production. This is a claim of coverage the branch does not have: the spec's "No Entitlement check and no Pro note: a Free channel sees the same card" has no test that can fail. MEDIUM per the tautology audit's rubric.

**Evidence**

```ts
const api = earningDetailApi(revenueOnlySaved)
// ...
const card = container.querySelector('[data-card-type="subscribers"]')
expect(card?.textContent).not.toMatch(/Pro|Upgrade/)
```

`installFakeApi`'s entitlements default to "Pro not offered" (`apps/web/src/fake-api.ts:553`, `paidTierOffered: false` at `:1112`), and every Pro prompt in the app is gated on `canUpgradeOf`, which returns false without `paidTierOffered` (`apps/web/src/can-upgrade.ts:17`).

**Failure mode:** `repro/finding-2-pro-note-mutant.patch` adds a Pro note to the Subscribers card behind `canUpgrade`, the way a real entitlement gate would. At HEAD the test passes with the mutant in place. With the setup below it fails on the mutant (`expected 'Subscribers588412 to 1,000 subscriber…' not to match /Pro|Upgrade/`) and passes without it.

**Recommended fix**

```diff
   test('adding the Subscribers card leaves the video list, the video detail screen and the sidebar as they were, sends no event, and a Free channel sees it with no Pro note', async () => {
     const api = earningDetailApi(revenueOnlySaved)
+    api.entitlements = entitlementsOf(
+      { canSubscribe: true },
+      { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
+    )
     api.summaryDays = api.days
     api.summarySubscriberTotal = 588
```

**Remediation brief**

- **Design intent:** the Subscribers card needs no stored history, so it is free for every channel (spec, ADR 0006): no entitlement check and no Pro note. Pro prompts appear only where Pro is offered and the creator may subscribe the channel on view (`canUpgradeOf`).
- **Full surface:** `apps/web/src/app.test.ts:8767-8768`. `entitlementsOf` (`:259`) and `fakeChannel` are already in scope in the file.
- **Must preserve:** the rest of the test: no event while editing, the saved layout ending in `{ type: 'subscribers', width: 4 }`, the figure `588`, and the video list, sidebar and video detail compared before and after. With Pro offered the sidebar shows "Upgrade" both before and after, so its comparison still holds; this was run.
- **Do not touch:** the test's other assertions; the duplicate tests of finding 5 are separate.
- **Proof:** in a scratch worktree at HEAD, `git apply docs/reviews/stillstats-149/repro/finding-2-pro-note-mutant.patch && pnpm exec vitest run apps/web/src/app.test.ts -t "a Free channel sees it with no Pro note"`: passes before the fix (the defect), fails after it. Without the mutant, the fixed test passes.

### 3. `subscriberTotalOf`'s fallbacks have no test, and a blank count becomes 0 — LOW

- **Location:** `packages/youtube-gateway/src/reads/channel-snippet.ts:19-25`
- **Attribution:** introduced in `c084a491` (`git log -S'function subscriberTotalOf'`). The #152 review pass raised the missing test as a LOW (F1.1) and it stayed open.
- **Real-world trigger:** none known. Google documents `subscriberCount` as a uint64 sent as a string. LOW, capped: upgrade to MEDIUM if Google is ever seen sending a blank or non-numeric count, since the card would then show a made-up 0, the "wrong result silently delivered" class. Check via the gateway's logged answers, if any are kept.

**Evidence**

```ts
if (subscriberCount === null || subscriberCount === undefined || subscriberCount === '') {
  return null
}
const total = Number(subscriberCount)
return Number.isFinite(total) ? total : null
```

**Failure mode:** `Number(' ')` and `Number('\t')` are `0`, so a blank count shows "0" with "1,000 to 1,000 subscribers", against the doc comment's "never 0 for a missing count". `'0x10'` reads as 16 and `'1e3'` as 1000. The `''` and non-finite branches run in no test, which `test-every-fallback-path` fails: the fake always sends `String(number)` (`packages/fake-google/src/data-api/channels-list.ts:46`).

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
- **Full surface:** `packages/youtube-gateway/src/reads/channel-snippet.ts:19-25`; `packages/fake-google/src/channel-data.ts:211-215` (type and doc comment); `apps/api/src/channel-summary.test.ts` near `:426`.
- **Must preserve:** `'0'` gives 0, not null (the `withZero` case of the test at `apps/api/src/channel-summary.test.ts:426`, and the #152 assumption that a 0 Google answers shows "0"); a missing `statistics` part gives null (same test). The fake's existing `number` callers keep working.
- **Do not touch:** the `channelSnippet:v2` cache key (Reviewed and Dismissed).
- **Proof:** the new `test.for` rows fail on `' '` at HEAD (the answer carries `subscriberTotal: 0`) and pass after; `pnpm exec vitest run apps/api/src/channel-summary.test.ts packages/fake-google/src/fake-google.test.ts`.

### 4. The API seam tests' limits header does not say what the fake cannot show about the subscriber total — LOW

- **Location:** `apps/api/src/channel-summary.test.ts:1-3`, for the tests at `:368-444`
- **Attribution:** introduced. The header predates the branch; the four subscriber-total tests came in `c084a491`.
- **Real-world trigger:** none; a rule gap (`.claude/rules/youtube-test-limits.md`). LOW.

**Evidence**

```ts
// Limits: these tests read from the fake Google server, so they cannot prove Google's real channel
// totals, which days its daily series leaves out, how late its last processed day runs or its real
// quota accounting. Nick reading his own channel's summary on the deployed product covers those.
```

**Failure mode:** "channel totals" here means the analytics totals over a window. Nothing says the fake cannot show Google's real `statistics.subscriberCount`, its rounding to three significant figures, its answer for a channel that hides its count, or whether it ever leaves the part out for `mine=true`.

**Recommended fix:** after the third line's first sentence, add: "Nor can they show Google's real `statistics.subscriberCount`: its rounding to three significant figures, its answer for a channel that hides its count, or whether it ever leaves the part out." and end the header with "Nick reading his own channel's summary, the Subscribers card beside the count on his channel page, on the deployed product covers those."

**Remediation brief**

- **Design intent:** every test against `packages/fake-google` states in its file what only the real Google can show, and names the human step.
- **Full surface:** `apps/api/src/channel-summary.test.ts:1-3`. `packages/fake-google/src/fake-google.test.ts`'s header is general enough for its two new tests.
- **Must preserve:** the header's existing limits.
- **Do not touch:** the test bodies.
- **Proof:** none to run; `pnpm lint` stays green.

### 5. Three Subscribers card tests repeat a rule another test already asserts — LOW

- **Location:** `apps/web/src/app.test.ts:8752`, `:8902`, `:8910`
- **Attribution:** introduced: `:8752` in `c084a491`, `:8902` and `:8910` in `4a6f004e`. The #153 review passes raised the overlap as LOW (F1.7, F2.10).
- **Real-world trigger:** none; `tests-state-a-rule`, one rule one test. LOW.

**Evidence and failure mode**

- `:8752` "the subscriber total is in the browser language's compact notation" asserts the fr-FR figure `87,6 k`. `:8948` asserts the same figure (`figure: '87,6 k'`) and also the line; the audit's locale mutation turned only `:8948` red.
- `:8902` "under 1,000 the line is exact and holds no tilde" asserts `not.toMatch(/~|about/)` on the 588 card. The `:8836` table's 588, 999 and 0 rows assert the exact shown and spoken text with `toEqual`; the audit's tilde mutation turned those rows red together with `:8902`.
- `:8910` "a line with a tilde never gives a screen reader the bare ~" checks the `~` sits in `aria-hidden`. The table's `spoken` value is the line with every `aria-hidden` element removed, so the 87,600 row already fails when a `~` reaches a screen reader, and `:8910`'s last line repeats that row word for word.

**Recommended fix:** delete the three tests: `:8752-8758`, `:8902-8908` and `:8910-8924`.

**Remediation brief**

- **Design intent:** the #153 `test.for` table (`:8836`) is the one statement of each threshold's shown and spoken line; `:8948` is the one statement of the second locale.
- **Full surface:** the three test blocks above, nothing else.
- **Must preserve:** the `:8736` and `:8836` tables, `:8760` ("No data" styled as a sentence, `message: true`), `:8941` (no line without a total), `:8948`, `:8967`.
- **Do not touch:** `:8967`, the "no progress bar" test (Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run apps/web/src/app.test.ts` from the repo root stays green.

### 6. Comment hygiene — LOW (aggregated)

- `apps/web/src/Cards.tsx:80` — `// A screen reader reads the words, with "times" for the "×" sign it may not read so.` → `// A screen reader reads the words, with "times" for the "×" sign or "about" for the "~", which it may not read so.` (raised in the #153 review as F2.1, still open; `cards.ts` widened its two matching comments)
- `apps/web/src/video-list.ts:408` — `/** The label for a missing value, which the launch chart's day card shares. */` → `/** The label for a missing value, which the launch chart's day card and the Subscribers card share. */`
- `docs/audit-application.md:149` — `(`part=snippet,statistics`, `mine=true`, which now reads the channel's subscriber total too)` → `(`part=snippet,statistics`, `mine=true`, for the channel's creation date, title, handle and subscriber total)`. "Now ... too" narrates the change; re-pad the table with `pnpm format` if the column widths move.

## Needs Further Investigation

### A. The spoken line mixes English words with the locale's long compact number — confirm with a screen reader

In fr-FR the spoken text is "about 12,4 mille to a Silver plaque", and for a total of 999,000 "about mille to a Gold plaque", read under the page's `lang="en"`. The #153 assumptions chose this on purpose (the number follows the locale as the shown text does). What would confirm or kill it: VoiceOver or NVDA reading the card with the browser language set to fr-FR, and Nick's call on whether the spoken number should follow the page's language instead.

### B. The audit application's demo walkthrough does not show the Subscribers card — Nick's call on #154

`docs/audit-application.md`, the walkthrough row 14 "The channel summary", lists the cards to show the reviewer, and the Subscribers card is the only screen that uses the newly read `statistics` part. The list was already partial before this branch. Whether the demo must show it belongs with #154, the `ready-for-human` question of whether Google needs a note.

## Reviewed and Dismissed

- The cache key bump to `channelSnippet:v2` — deliberate (recorded in the #152 assumptions, mirroring `channelTotals:v3` and `uploads:v5`); no other code reads or writes the key, and old rows expire in 6 hours and the hourly sweep deletes them.
- `ChannelSnippet` gaining a required `subscriberTotal` — only the read's `fetch` builds one; `channel-list.ts` and `web-entry.ts` pick out `title` and `handle` only, and `audience.ts` ignores the new field of `channelRangeScoped`.
- Everything's impressions and CTR at 4 wide, so an impressions or CTR card added through "Add card" lands 4 wide (`addedWidthOf`, `apps/web/src/layout-edit.ts:196`) — a recorded #152 assumption; no stored layout moves.
- The layout dialog doing nothing on a click on the current layout — stillstats#128's behaviour, tested at `apps/web/src/app.test.ts:3050`; finding 1 fixes the copy instead.
- The privacy policy not naming the subscriber total — covered by "showing your channel's numbers ... in your channel summary" and "the analytics results Stillstats shows you ... for a short time only" (`apps/site/privacy.html`), copy approved word for word.
- Intl's half-up rounding making 99,950 read "100K" — YouTube rounds the total down to three significant figures, so no real total has a fourth figure (#152 F1.9).
- The card vanishing in the windows after publish — the whole summary grid is not drawn there (`ChannelSummaryFigures.tsx:270`), for every card alike; the spec does not ask otherwise.
- No web test that each channel shows its own total — the API seam test "the summary carries the subscriber total of the channel in the route" covers it, and the web passes the answer through.
- The "for Nick's approval word for word" comments at `apps/web/src/cards.ts:61` and `apps/web/src/layout-edit.ts:33` — the repo's convention for a draft awaiting approval (`cards.ts:56`, `whats-new.ts:26`).
- `:8967` "the card holds no progress bar, percentage, link or note about the awards" — not a removal test: nothing was removed, it states ADR 0026's condition 3, and it goes red the day someone adds one of those to the card.
- The 10 modified tests green at base (the two `notACard` rows, the two 0051 literals in `layout-migration.test.ts`, the six `slice(6, 8)` edits) — each would fail at HEAD in its old form; live guards, none an earlier fix's proof.

## Minor / nits

- `apps/web/src/app.test.ts:8707`: the test name reads "after CTR, impressions, CTR and Subscribers"; "Everything draws impressions, CTR and Subscribers a third wide each in one row, …" says the rule.
- `channelRangeScoped` now carries the subscriber total, which has nothing to do with a range (#152 F1.4).
- The line rides in `ratio` / `RatioLine`, and `compactOf` takes `'long'` as a flag (#153 F2.2, F2.3); both recorded as assumptions.
- `:8964`'s fr-FR expectation holds an invisible literal U+202F where ` ` would show it (#153 F2.11).
- de-DE and ja-JP compact notation draws no grouping under 10,000 ("9990"), CLDR's own pattern.
- The `:8736` and `:8836` tables overlap on four figures; each still asserts something the other does not (`message: false`, 1.23M; the line).

## Test quality

Tests added: 34, counting `test.for` rows (API 4, preferences 1, fake-google 2, App #152 10, App #153 17), all red at base; 25 of them red only through the helper throw at base, then checked by six mutations of `cards.ts` at HEAD. Tests modified: 29, of which 10 green at base, all live guards. Tautology shapes: one test that cannot go red (finding 2), three duplicates (finding 5). No removal test, no expectation computed with a production helper (the migration test lost the one it had), no mocked unit under test. Not run: `apps/site/test/screenshot/browser-walk.ts`, a full-check browser walk; its edits are the new card count and order.

## Before opening the PR

- **CI readiness:** lint, typecheck and the touched suites pass at `711cab17`. The whole `pnpm test`, `pnpm build` and the browser walk run at the merge gate.
- **Commit hygiene:** five commits, each with a `stillstats#<n>` subject; `check:private --range` passes.
- **Likely reviewer asks:** the highlight's approval (finding 1 changes its draft), and #154's answer on whether Google needs a note about `channels.list` reading statistics.

## Verdict

Not ready as-is. Gate: fix findings 1 and 2 before the PR opens. Findings 3 to 6 are LOW and can ride along or become follow-ups.

## Remediation — 2026-12-04

| Finding    | Commit                                                                                                                                            | Proof                                                                                                                                                                                                                                                                                                                                                 | Comments added | Verify verdict                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------------- |
| 1 (MEDIUM) | `ac1ac66a` stillstats#149 pre-PR review 1 finding 1: the What's new highlight told a creator on Everything to pick Everything, which does nothing | red→green: `grep -c 'pick Everything' packages/releases/highlights/subscribers-card.md` printed 1, then 0; `release-content.test.ts` green (59)                                                                                                                                                                                                       | 0              | proved by execution                       |
| 2 (MEDIUM) | `baf067ec` stillstats#149 pre-PR review 1 finding 2: the Free channel's no Pro note check could not go red, since its fake offered no Pro         | red→green: with `repro/finding-2-pro-note-mutant.patch` in a scratch worktree, `pnpm exec vitest run apps/web/src/app.test.ts -t "a Free channel sees it with no Pro note"` passed on the old test and fails on the new one (`expected 'Subscribers588412 to 1,000 subscriber…' not to match /Pro\|Upgrade/`); without the mutant the new test passes | 0              | proved by execution                       |
| 3 (LOW)    | — deferred                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                                                     | —              | LOW tail, left for Nick (eng-pipeline#34) |
| 4 (LOW)    | — deferred                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                                                     | —              | LOW tail, left for Nick (eng-pipeline#34) |
| 5 (LOW)    | — deferred                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                                                     | —              | LOW tail, left for Nick (eng-pipeline#34) |
| 6 (LOW)    | — deferred                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                                                     | —              | LOW tail, left for Nick (eng-pipeline#34) |

Preserve suites after both fixes: `pnpm exec vitest run apps/web/src/app.test.ts packages/releases/test/release-content.test.ts` from the repo root, 2 files, 797 tests passed; `pnpm typecheck` passed; `pnpm check:private --range origin/main..HEAD` passed. No fix touched a shared computation core, so no verify agent ran.

### Known regressions, deferred

- None.

### Rework briefs

- None; no rework pass was needed.

Both fixes followed the Approach decisions above as recorded: the copy changed and the layout dialog did not, and the Free-channel test was strengthened with `entitlementsOf` rather than deleted.
