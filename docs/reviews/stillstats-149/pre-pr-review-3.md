# Pre-PR review: stillstats#149 The Subscribers card, the subscriber total and the distance to the next threshold (round 3, fresh)

**Branch:** `stillstats-149-subscribers-to-plaque` vs `origin/main` (merge-base `d226a61e`, "Merge pull request #224 from nick-vogel/stillstats-222-cap-test-workers")
**Reviewed at:** HEAD `b3685627` (stillstats#149 pre-PR review 2) + 0 files with uncommitted changes, 0 untracked files, 31 files total, +1373 / −89. 4 of the 31 are this review folder; the code, test and doc surface is 27 files.
**Delta under review:** none. This is a `--fresh` run: the whole working surface was reviewed again, not the delta since review 2.
**Reviewed against:** the epic stillstats#149 (its body is the spec) and the closed tickets #152 and #153; the open collector stillstats#229 with #230 to #233; `AGENTS.md`, `.claude/rules/` (public-repository, youtube-test-limits, row-level-security-tests) and the global rule layer; `CONTEXT.md`, ADR 0011 and ADR 0026; pre-PR reviews 1 and 2 (finding headings, Approach decisions, dismissals, closure table).
**Date:** 2026-12-04
**Reviewer:** 3 code-review agents (2 finders, 1 test audit) + verify pass

## What was verified and how

| Check                                                                             | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Result                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependencies                                                                      | `ls node_modules/.bin` in the worktree                                                                                                                                                                                                                                                                                                                                                                                                                                      | resolved                                                                                                                                                                                                                                                                                                                                                                                     |
| `pnpm typecheck`                                                                  | worktree, HEAD `b3685627`                                                                                                                                                                                                                                                                                                                                                                                                                                                   | pass                                                                                                                                                                                                                                                                                                                                                                                         |
| `pnpm lint`                                                                       | same                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | exit 0, 44 warnings, no error                                                                                                                                                                                                                                                                                                                                                                |
| `pnpm check:private` and `--range origin/main..HEAD`                              | same, private list present                                                                                                                                                                                                                                                                                                                                                                                                                                                  | pass, no hits                                                                                                                                                                                                                                                                                                                                                                                |
| The PR's own checks                                                               | `gh pr view 234 --json statusCheckRollup` at head `b3685627`                                                                                                                                                                                                                                                                                                                                                                                                                | all green: "Lint, type check and test", shards 1 to 4, "Build, smoke-run and push the images", CodeQL. The staging migrate and deploy jobs are skipped, as for any PR                                                                                                                                                                                                                        |
| The 7 touched vitest files at HEAD                                                | scratch checkout at `b3685627`, each file run alone, the repo's own `maxWorkers: 2`, Postgres from the suite's testcontainers setup                                                                                                                                                                                                                                                                                                                                         | pass: 1,123 tests (API summary 62, preferences 63, saved layouts 50, App 738, web summary 86, migration 3, fake Google 121)                                                                                                                                                                                                                                                                  |
| Base oracle (Phase 4.5)                                                           | scratch checkout at `d226a61e` with the 7 HEAD test files copied in                                                                                                                                                                                                                                                                                                                                                                                                         | 53 red at base: all 34 added tests and 19 modified ones. 28 are red by an assertion; 25 App tests are red only because their helper throws "No Subscribers card", so mutation covered those                                                                                                                                                                                                  |
| Modified tests green at base                                                      | the base's own test files run at HEAD                                                                                                                                                                                                                                                                                                                                                                                                                                       | 10 modified tests are green at base. 9 fail in their old form at HEAD, so they are live guards. The tenth is the Revenue only literal in `layout-migration.test.ts`, which replaced an import its sibling test could no longer use                                                                                                                                                           |
| Mutation of the branch's code                                                     | 39 one-line mutants in a scratch checkout at HEAD, each followed by the narrowest vitest run: `cards.ts` (thresholds, comparison, tilde, "about", exact branch, locale, no data, a Pro note, rounding), `summary-grid.ts`, the catalog entry and Everything in `layouts.ts`, `apps/api/src/channel-summary.ts`, `channel-snippet.ts` (parts, cache key, cache window, two calls, zero and missing counts), the fake's `statistics` guard, and two new events in the web app | 31 killed. 8 survive every suite: two new events (finding 1), minimum width 2 (finding 2), truncating rounding (finding 3), the fake's guard (a nit), two equivalent mutants and the cache key (all three dismissed below). A ninth survives its own file and dies in the cold-cache quota test                                                                                              |
| Finding 1, both halves                                                            | each mutant with the test as written, then with the recommended assertion                                                                                                                                                                                                                                                                                                                                                                                                   | as written both tests pass; with the fix the Done test fails on `[ 'subscriber_total_shown' ]` and the threshold test fails on the extra event; without a mutant both pass                                                                                                                                                                                                                   |
| Findings 2, 3 and 4, the recommended tests                                        | added in the scratch checkout, run at HEAD, then against the mutant                                                                                                                                                                                                                                                                                                                                                                                                         | green at HEAD (preferences 64, App Subscribers tests 30, API subscriber total tests 5); the width row fails on minimum width 2 and the 1,230 row fails on truncation                                                                                                                                                                                                                         |
| Finding 5                                                                         | `node docs/reviews/stillstats-149/repro/review-3-finding-5-blank-count.mjs packages/youtube-gateway/src/reads/channel-snippet.ts`                                                                                                                                                                                                                                                                                                                                           | `" " -> 0`, `"\t" -> 0`, `"0x10" -> 16`, `"1e3" -> 1000`                                                                                                                                                                                                                                                                                                                                     |
| Google's own pages (the vendor's docs, fetched 2026-12-04)                        | the Channels resource reference, the Data API revision history, the quota cost table, the Partner Program and Creator Awards help pages                                                                                                                                                                                                                                                                                                                                     | `statistics.subscriberCount` "is rounded down to three significant figures", and when the count is hidden "this value is returned only to the channel owner". `channels.list` costs 1 unit, and the revision history's entry of July 29, 2020 removed the extra cost per part. The Partner Program page gives 1,000 subscribers and no lower count. The four award thresholds match the code |
| Merge with current `origin/main`                                                  | `git merge-tree --write-tree HEAD origin/main`                                                                                                                                                                                                                                                                                                                                                                                                                              | clean. The PR is behind `origin/main` by the stillstats#217 and #218 merges                                                                                                                                                                                                                                                                                                                  |
| Scope leak in shared code (Phase 5 step 6)                                        | no differential harness                                                                                                                                                                                                                                                                                                                                                                                                                                                     | not needed: `summaryGridOf` gains one branch keyed on the new card type, and every App test the branch did not edit passes at HEAD                                                                                                                                                                                                                                                           |
| The whole `pnpm test`, `pnpm build`                                               | not run here                                                                                                                                                                                                                                                                                                                                                                                                                                                                | the PR's checks ran both at this head                                                                                                                                                                                                                                                                                                                                                        |
| `pnpm run test:browser` (the screenshot walk)                                     | not run                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | it needs a browser and a built site; its edits are the new card count and order                                                                                                                                                                                                                                                                                                              |
| A screen reader on the spoken line, and the real Google answer for a hidden count | not run                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | human steps, see Needs Further Investigation A and D                                                                                                                                                                                                                                                                                                                                         |
| Machine load                                                                      | `uptime` before each batch, 14 cores                                                                                                                                                                                                                                                                                                                                                                                                                                        | 5-minute load 15.0 at the start, 7.4 to 10.7 during the mutation runs. Suites ran one at a time                                                                                                                                                                                                                                                                                              |

The test audit agent stopped at its turn limit before it reported. Its 40 saved vitest reports were read directly, and the remaining checks were run by the orchestrator.

**Overall:** The data path, the card, the five thresholds and the layouts match the spec, and both MEDIUMs from round 1 stay fixed. One new MEDIUM stands: the two checks that say the card "sends no event" cannot see a new event, and one of them cannot fail on any event the app can send. Three new LOW test gaps were proved by mutation, and round 2's four LOW findings are still present. Fix finding 1 before the merge; it is a five-line test change that was run red and green in this review.

## Approach decisions

- Highlight copy (round 1 finding 1): change the copy, not the layout dialog. Applied in `ac1ac66a`.
- Free-channel test (round 1 finding 2): strengthen the setup with the suite's own `entitlementsOf`, do not delete the test. Applied in `baf067ec`.
- `subscriberTotalOf` (finding 5): accept only a string of digits, and let the fake carry a raw string so the API seam can send a malformed count.
- "Sends no event" (finding 1): assert the exact list of events, as `expect(trackCalls()).toEqual([[{ name: 'layout_saved' }]])` does at `apps/web/src/app.test.ts:9253`. A deny-list by word is not used.
- Minimum width (finding 2): one row in the catalog refusal table at `apps/api/src/preferences.test.ts:205`, beside the `charts` row.
- Rounding of the distance (finding 3): pin what ships today, Intl's default half-up rounding, with one table row. Changing the rounding is Nick's call and is not part of the fix.
- Each channel's own total (finding 4): a second creator's channel, set up as `apps/api/src/channel-summary.test.ts:1019` does.

## Prior-review closure

| Prior finding                                                                 | Severity | State       | Evidence                                                                                                                                   |
| ----------------------------------------------------------------------------- | -------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Round 1, 1. The highlight tells a creator on Everything to pick Everything    | MEDIUM   | fully fixed | `packages/releases/highlights/subscribers-card.md:6` reads "On a computer or tablet, add the Subscribers card from Edit layout to see ..." |
| Round 1, 2. The Free-channel "no Pro note" check cannot go red                | MEDIUM   | fully fixed | a Pro note added to the card's text fails the test at `apps/web/src/app.test.ts:8767` (mutant run in this review)                          |
| Round 2, 1. `subscriberTotalOf`'s fallbacks untested, a blank count becomes 0 | LOW      | untouched   | finding 5                                                                                                                                  |
| Round 2, 2. The API seam tests' limits header omits the subscriber total      | LOW      | untouched   | finding 6                                                                                                                                  |
| Round 2, 3. Three Subscribers card tests repeat another test's rule           | LOW      | untouched   | finding 7                                                                                                                                  |
| Round 2, 4. Comment hygiene                                                   | LOW      | untouched   | finding 8, with three more entries                                                                                                         |

Fully fixed: 2. Partially fixed: 0. Untouched: 4, all LOW, deferred by round 1's closure table. None was closed by editing a comment or a doc alone.

## Confirmed Issues

### 1. The two "sends no event" checks cannot see a new event for the card — MEDIUM

- **Location:** `apps/web/src/app.test.ts:9001-9003` and `apps/web/src/app.test.ts:8792-8795`, `:8807`
- **Attribution:** introduced. `:8792` and `:8807` came in `c084a491` (stillstats#152 The Subscribers card shows the subscriber total), `git log -S'eventsWhileEditing'`. `:9001` came with the #153 describe in `4a6f004e` (stillstats#153 The Subscribers card says how far the next threshold is): `git show d226a61e:apps/web/src/app.test.ts | grep -c stringMatching` prints 1, the unrelated use now at `:10830`.
- **Real-world trigger:** none for a creator today: the app sends no event for the card. The cost is a later change that adds one, which both tests would pass. MEDIUM per the tautology audit: the tests claim cover for "no OpenPanel event" (story 36, ADR 0026 condition 4) that the branch does not have.

**Evidence**

```ts
expect(vi.mocked(track).mock.calls.map(([event]) => event)).not.toContainEqual(
  expect.stringMatching(/subscri|plaque|threshold|milestone/i),
)
```

```ts
const eventsWhileEditing = vi.mocked(track).mock.calls.map(([event]) => event)
await click(buttonNamed(editBarIn(container), 'Done'))
```

**Failure mode:** every event the app sends is an object, such as `{ name: 'video_window_changed', window: 'last90' }`, and `expect.stringMatching` equals strings only. So the check at `:9001` passes whatever is sent: with `track({ name: 'subscriber_threshold_passed' })` fired when the total reaches 100,000, the test "passing a threshold between two reads names the next one, and shows no banner or toast and sends no event" still passes. In the other test the list is read before "Done", so an event sent by the save is seen only by `:8807`, which looks for the exact text `"subscribers"`: with an event `subscriber_total_shown` sent on "Done", the test still passes. Both were run in this review.

**Recommended fix**

```diff
     await addCardFrom(buttonNamed(editBarIn(container), 'Add card'), 'Subscribers')
-    const eventsWhileEditing = vi.mocked(track).mock.calls.map(([event]) => event)
     await click(buttonNamed(editBarIn(container), 'Done'))
+    const eventsThroughDone = vi.mocked(track).mock.calls.map(([event]) => event)
 
-    expect(eventsWhileEditing).toEqual([])
+    expect(eventsThroughDone).toEqual([])
```

```diff
-    expect(vi.mocked(track).mock.calls.map(([event]) => event)).not.toContainEqual(
-      expect.stringMatching(/subscri|plaque|threshold|milestone/i),
-    )
+    expect(vi.mocked(track).mock.calls.map(([event]) => event)).toEqual([
+      { name: 'video_window_changed', window: 'last90' },
+    ])
```

**Remediation brief**

- **Design intent:** adding, saving or showing the Subscribers card sends nothing to OpenPanel, and passing a threshold sends nothing either. The date range choice the threshold test uses to force a second read sends its own `video_window_changed`, and that is the only event allowed there. `finishEditing` (`apps/web/src/App.tsx:1315`) sends no event on "Done".
- **Full surface:** `apps/web/src/app.test.ts:8792-8795` and `:9001-9003`. `grep -n stringMatching apps/web/src/app.test.ts` finds no other use on an event list.
- **Must preserve:** `vi.mocked(track).mockClear()` at `:8788` and `:8992`; the last line of the first test, `:8807`, which still covers the visit to the video detail screen after "Done"; the toast and banner assertions at `:8999-9000`. Moving the read of the list to after "Done" keeps everything sent while editing in it.
- **Do not touch:** the Pro note check at `:8802-8803` (round 1 finding 2's proof).
- **Proof:** from the repo root, with Docker running for the suite's Postgres. Before the fix both runs pass, which is the defect. After it the first fails with `expected [ 'subscriber_total_shown' ] to deeply equal []` and the second on the extra event.

```sh
R="$PWD/docs/reviews/stillstats-149/repro"; W="$(mktemp -d)/proof"
git worktree add --detach "$W" HEAD && (cd "$W" && pnpm install --frozen-lockfile --prefer-offline && git apply "$R/review-3-finding-1-event-on-done-mutant.patch" && pnpm exec vitest run apps/web/src/app.test.ts -t "adding the Subscribers card"); git worktree remove --force "$W"
```

```sh
R="$PWD/docs/reviews/stillstats-149/repro"; W="$(mktemp -d)/proof"
git worktree add --detach "$W" HEAD && (cd "$W" && pnpm install --frozen-lockfile --prefer-offline && git apply "$R/review-3-finding-1-event-on-threshold-mutant.patch" && pnpm exec vitest run apps/web/src/app.test.ts -t "passing a threshold between two reads"); git worktree remove --force "$W"
```

Without a mutant, `pnpm exec vitest run apps/web/src/app.test.ts -t "Subscribers"` passes after the fix (29 tests, run in this review).

### 2. Nothing fails when the Subscribers card's minimum width drops below the subscribers gained card's — LOW

- **Location:** `packages/api-types/src/layouts.ts:66`, `apps/api/src/preferences.test.ts:137-148`
- **Attribution:** introduced in `c084a491`, `git log -S"subscribers: { metrics: [], group: 'subscribers', minWidth: 3"`.
- **Real-world trigger:** none today: the entry holds 3, as #152 asks. LOW, capped: a test gap with no user path.

**Evidence**

```ts
subscribers: { metrics: [], group: 'subscribers', minWidth: 3, rows: 3 },
```

```ts
cards: [...mixedLayout.cards, { type: 'subscribers', width: 3 }],
```

**Failure mode:** #152 asks that "its minimum width and height match the subscribers gained card". With `minWidth: 2` all 738 App tests and all 63 preferences tests pass: the test named "at its minimum width" saves width 3, which any minimum of 3 or less accepts. The height is guarded: `rows: 2` fails two App tests.

**Recommended fix**

```diff
     [
       'a layout with a card narrower than its minimum',
       layoutBody({ cards: [{ type: 'charts', width: 5 }] }),
     ],
+    [
+      'a layout with a Subscribers card narrower than its minimum',
+      layoutBody({ cards: [{ type: 'subscribers', width: 2 }] }),
+    ],
```

**Remediation brief**

- **Design intent:** the card catalog gives each card type its minimum width, and the API refuses a saved layout that holds a card narrower than it (`isLayout`, stillstats#126). The Subscribers card's minimum is 3, the subscribers gained card's.
- **Full surface:** the refusal table at `apps/api/src/preferences.test.ts:205`. No production code changes.
- **Must preserve:** the test at `:137`, which shows width 3 is accepted; every other row of the table.
- **Do not touch:** the `notACard` rows (live guards, see Reviewed and Dismissed).
- **Proof:** with the row added, the run below fails with `expected { status: 200, … } to deeply equal { status: 400, … }`; without the mutant `pnpm exec vitest run apps/api/src/preferences.test.ts` passes (64 tests, run in this review).

```sh
R="$PWD/docs/reviews/stillstats-149/repro"; W="$(mktemp -d)/proof"
git worktree add --detach "$W" HEAD && (cd "$W" && pnpm install --frozen-lockfile --prefer-offline && git apply "$R/review-3-finding-2-min-width-mutant.patch" && pnpm exec vitest run apps/api/src/preferences.test.ts); git worktree remove --force "$W"
```

### 3. No test pins how the distance is rounded, and the spec's "at most three significant figures" is false from 1,010 to 9,990 — LOW

- **Location:** `apps/web/src/cards.ts:152-158` (`compactOf`), `:181-197` (`thresholdLineOf`); the table at `apps/web/src/app.test.ts:8840`
- **Attribution:** introduced in `4a6f004e`, `git log -S'function compactOf'`.
- **Real-world trigger:** a channel with 1,010 to 9,990 subscribers, the only band where the threshold is two orders above the total. A total of 1,230 gives a distance of 98,770, shown as "~98.8K to a Silver plaque". YouTube has already rounded the total down, so the real distance is 98,761 to 98,770 and the line overstates it by 30 to 39. The tilde says the figure is approximate, so this is LOW: an imprecise display, not a wrong one.

**Evidence**

```ts
return new Intl.NumberFormat(locale, {
  notation: 'compact',
  maximumSignificantDigits: 3,
  ...(long && { compactDisplay: long }),
}).format(value)
```

**Failure mode:** the epic says the distance "always has at most three significant figures, so compact notation loses nothing". That holds in four bands and fails in this one: 100,000 − 1,010 = 98,990 reads "~99K", the same as a total of 1,000. The table's only row in the band is 1,000, whose distance has two figures, so the rounding never runs in a test: with `roundingMode: 'trunc'` added, all 29 Subscribers tests pass.

**Recommended fix**

```diff
+    {
+      total: 1_230,
+      figure: '1.23K',
+      shown: '~98.8K to a Silver plaque',
+      spoken: 'about 98.8 thousand to a Silver plaque',
+    },
     {
       total: 87_600,
```

**Remediation brief**

- **Design intent:** ADR 0026 condition 2: the distance is "the threshold minus the total as YouTube's API gives it, rounded", and "no sharper than the total". The code rounds to three significant figures with Intl's default, half-up. The row pins that. Whether the line should round down instead, so it never overstates, is Nick's call and changes the expected text to "~98.7K".
- **Full surface:** the `test.for` table at `apps/web/src/app.test.ts:8840`. No production code changes.
- **Must preserve:** the table's nine rows, and the fr-FR test at `:8952`.
- **Do not touch:** `compactOf`'s `'long'` flag and the line riding in `ratio` (recorded #153 assumptions).
- **Proof:** with the row added, the run below fails on the 1,230 row; without the mutant `pnpm exec vitest run apps/web/src/app.test.ts -t "Subscribers"` passes (30 tests, run in this review).

```sh
R="$PWD/docs/reviews/stillstats-149/repro"; W="$(mktemp -d)/proof"
git worktree add --detach "$W" HEAD && (cd "$W" && pnpm install --frozen-lockfile --prefer-offline && git apply "$R/review-3-finding-3-trunc-mutant.patch" && pnpm exec vitest run apps/web/src/app.test.ts -t "Subscribers"); git worktree remove --force "$W"
```

### 4. No test holds two channels with different totals, so "each channel's own total" is asserted nowhere — LOW

- **Location:** `apps/api/src/channel-summary.test.ts:369-382`; `apps/web/src/fake-api.ts:470-474`
- **Attribution:** introduced in `c084a491`, `git log -S'of the channel in the route'`.
- **Real-world trigger:** none known. The read cache and the gateway are per channel (`singleflightKey(channelId, cacheKey)`, `packages/youtube-gateway/src/youtube-gateway.ts:476`), and the total rides in the snippet read every other figure uses. LOW, capped: upgrade to MEDIUM, the tenant isolation class, if the test below ever fails.

**Evidence**

```ts
test('the summary carries the subscriber total of the channel in the route, as Google gives it', async ({
  web,
}) => {
  const api = await startApi(web)
  const { browser, channelId } = await connectedCreator(api, {
    ...channel,
    subscriberCount: 87600,
  })
```

**Failure mode:** story 27 asks for each channel's own total. The test's name says "of the channel in the route" and it connects one channel, so an answer that carried another channel's total would pass. `grep -n subscriberCount apps/api/src/*.test.ts` finds one channel, `UC-summariser`, in all five uses. The web fake holds one `summarySubscriberTotal` for every channel. Round 1 dismissed the missing web test by pointing at this API test.

**Recommended fix:** replace the test at `:369-382` with

```ts
test("each channel's summary carries its own subscriber total, as Google gives it", async ({
  web,
}) => {
  const api = await startApi(web)
  const { browser, channelId } = await connectedCreator(api, {
    ...channel,
    subscriberCount: 87600,
  })
  const other = await signIn(api, otherCreator)
  api.google.pickChannel('UC-other-summariser')
  api.google.setChannel('UC-other-summariser', { ...channel, subscriberCount: 588 })
  await connect(other)
  const otherChannelId = (await channelsOf(other)).channels[0]?.id
  if (!otherChannelId) throw new Error('The other creator has no connected channel')

  const summary = await readSummary(browser, channelId)
  const otherSummary = await readSummary(other, otherChannelId)

  expect(summary.status).toBe(200)
  expect(summary.body.subscriberTotal).toBe(87600)
  expect(otherSummary.body.subscriberTotal).toBe(588)
})
```

**Remediation brief**

- **Design intent:** the total belongs to the channel in the route, like every other figure on the channel summary, and one creator never sees another channel's figure.
- **Full surface:** `apps/api/src/channel-summary.test.ts:369-382`. `otherCreator` (`:31`), `signIn`, `connect` and `channelsOf` are already in the file, used the same way at `:1019-1024`. No production code changes.
- **Must preserve:** the pass-through of 87,600 as Google gives it, which this test keeps; the three tests after it.
- **Do not touch:** the web fake's single `summarySubscriberTotal`: the web passes the answer through, so the API seam is where the rule lives.
- **Proof:** `pnpm exec vitest run apps/api/src/channel-summary.test.ts -t "subscriber total"` passes at HEAD with the test in place (run in this review as an added test: 5 passed). It is red at `d226a61e` like the test it replaces, where the answer has no `subscriberTotal`.

### 5. `subscriberTotalOf`'s fallbacks have no test, and a blank count becomes 0 — LOW

- **Location:** `packages/youtube-gateway/src/reads/channel-snippet.ts:18-25`
- **Attribution:** introduced in `c084a491`, `git log -S'function subscriberTotalOf'`. Round 2 finding 1 and round 1 finding 3, unchanged.
- **Real-world trigger:** none known. Google documents `subscriberCount` as an unsigned integer sent as a string. LOW, capped: upgrade to MEDIUM if Google is ever seen sending a blank or non-numeric count, since the card would then show a made-up 0, a wrong result silently delivered. Check the gateway's logged answers, if any are kept.

**Evidence**

```ts
if (subscriberCount === null || subscriberCount === undefined || subscriberCount === '') {
  return null
}
const total = Number(subscriberCount)
return Number.isFinite(total) ? total : null
```

**Failure mode:** `Number(' ')` is 0, so a blank count shows "0" over "1,000 to 1,000 subscribers", against the doc comment's "null when missing or not a number". `'0x10'` reads as 16 and `'1e3'` as 1000. The `''` and non-finite branches run in no test, which `test-every-fallback-path` fails: the fake always sends `String(number)`. The function's own body was run on those inputs in this review.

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

and, in `packages/fake-google/src/channel-data.ts:215`, `subscriberCount?: number | string`, sent as given (`String(...)` at `packages/fake-google/src/data-api/channels-list.ts:46` already does that for both), with a `test.for` over `''`, `' '` and `'abc'` in the "seam 1: the channel summary's subscriber total" describe of `apps/api/src/channel-summary.test.ts`, asserting the answer has no `subscriberTotal`.

**Remediation brief**

- **Design intent:** the total is YouTube's figure passed through as given, never sharpened and never invented. Anything that is not a count Google gave is "no total", which the card shows as "No data".
- **Full surface:** `packages/youtube-gateway/src/reads/channel-snippet.ts:18-25` (the function and its doc comment); `packages/fake-google/src/channel-data.ts:211-215` (the type and its doc comment); `apps/api/src/channel-summary.test.ts`, after the test at `:426`.
- **Must preserve:** `'0'` gives 0, not null (the `withZero` case of the test at `:426`); a missing `statistics` part gives null (same test). The fake's `number` callers keep working. The fix drops two readings on purpose: a fraction such as `'12.5'` and a negative such as `'-5'` become null, since neither is a count.
- **Do not touch:** the `channelSnippet:v2` cache key (Reviewed and Dismissed).
- **Proof:** `node docs/reviews/stillstats-149/repro/review-3-finding-5-blank-count.mjs packages/youtube-gateway/src/reads/channel-snippet.ts` prints `" " -> 0` now and `" " -> null` after, with `"0" -> 0` on both sides. The new `test.for` rows are expected to fail on `' '` at HEAD, where the answer carries `subscriberTotal: 0`; that run was not made in this review. After the fix `pnpm exec vitest run apps/api/src/channel-summary.test.ts packages/fake-google/src/fake-google.test.ts` passes.

### 6. The API seam tests' limits header does not say what the fake cannot show about the subscriber total — LOW

- **Location:** `apps/api/src/channel-summary.test.ts:1-3`, for the tests at `:368-444`
- **Attribution:** introduced. The header is the same at `d226a61e`; the four subscriber total tests came in `c084a491`. Round 2 finding 2, unchanged.
- **Real-world trigger:** none; a rule gap (`youtube-test-limits`). LOW.

**Evidence**

```ts
// Limits: these tests read from the fake Google server, so they cannot prove Google's real channel
// totals, which days its daily series leaves out, how late its last processed day runs or its real
// quota accounting. Nick reading his own channel's summary on the deployed product covers those.
```

**Failure mode:** "channel totals" here means the analytics totals over a window. Nothing says the fake cannot show Google's real `statistics.subscriberCount`: its rounding, what the owner of a channel that hides its count receives, or whether the part is ever left out for `mine=true`. The fake answers either the whole part or none of it.

**Recommended fix:** make the header read

```ts
// Limits: these tests read from the fake Google server, so they cannot prove Google's real channel
// totals, which days its daily series leaves out, how late its last processed day runs or its real
// quota accounting. Nor can they show Google's real `statistics.subscriberCount`: its rounding to
// three significant figures, what it answers the owner of a channel that hides its count, or
// whether it ever leaves the part out. Nick reading his own channel's summary on the deployed
// product, the Subscribers card beside the count on his channel page, covers those.
```

**Remediation brief**

- **Design intent:** every test file against `packages/fake-google` states what only the real Google can show, and names the human step.
- **Full surface:** `apps/api/src/channel-summary.test.ts:1-3`. The header of `packages/fake-google/src/fake-google.test.ts` already covers its two new tests ("they cannot prove Google answers the same").
- **Must preserve:** the header's existing limits.
- **Do not touch:** the test bodies.
- **Proof:** none to run; `pnpm lint` stays green.

### 7. Three Subscribers card tests repeat a rule another test already asserts — LOW

- **Location:** `apps/web/src/app.test.ts:8752`, `:8906`, `:8914`
- **Attribution:** introduced: `:8752` in `c084a491`, `:8906` and `:8914` in `4a6f004e`. Round 2 finding 3, unchanged.
- **Real-world trigger:** none; `tests-state-a-rule`, one rule one test. LOW.

**Evidence and failure mode:** across the 39 mutants none of the three was ever the only test to fail.

- `:8752` "the subscriber total is in the browser language's compact notation" asserts the fr-FR figure. `:8952` asserts the same figure and the line; hard-coding `en-US` in `compactOf` fails both together.
- `:8906` "under 1,000 the line is exact and holds no tilde, shown or spoken" fails only with the 588, 999 and 0 rows of the `:8840` table, which assert the exact shown and spoken text.
- `:8914` "a line with a tilde never gives a screen reader the bare ~" fails only with the table's rows from 1,000 up. The table's `spoken` value is the line with every `aria-hidden` element removed, so a `~` that reaches a screen reader already fails the 87,600 row.

**Recommended fix:** delete the three tests: `:8752-8758`, `:8906-8912` and `:8914-8928`.

**Remediation brief**

- **Design intent:** the #153 `test.for` table (`:8840`) is the one statement of each threshold's shown and spoken line; `:8952` is the one statement of the second locale.
- **Full surface:** the three test blocks, nothing else.
- **Must preserve:** the `:8736` and `:8840` tables, `:8760` ("No data" as a sentence) and `:8945` (no line without a total), which are not duplicates: one mutant fails each alone. `:8767`, `:8952`, `:8971` and `:8986`.
- **Do not touch:** `:8971`, the "no progress bar" test (Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run apps/web/src/app.test.ts` from the repo root stays green.

### 8. Comment hygiene — LOW (aggregated)

- `apps/web/src/Cards.tsx:80` — `// A screen reader reads the words, with "times" for the "×" sign it may not read so.` → `// A screen reader reads the words, with "times" for the "×" sign or "about" for the "~", which it may not read so.`
- `apps/web/src/video-list.ts:408` — `/** The label for a missing value, which the launch chart's day card shares. */` → `/** The label for a missing value, which the launch chart's day card and the Subscribers card share. */`
- `docs/audit-application.md:149` — ``(`part=snippet,statistics`, `mine=true`, which now reads the channel's subscriber total too)`` → ``(`part=snippet,statistics`, `mine=true`, for the channel's creation date, title, handle and subscriber total)``. Re-pad the table with `pnpm format`.
- `CONTEXT.md:132` — `The Subscribers card names the next one the channel has not reached, as a distance from the subscriber total (ADR 0026).` → `From 1,000 subscribers the Subscribers card names the next one the channel has not reached, as a distance from the subscriber total; under 1,000 it names 1,000 subscribers, and from 100,000,000 it names nothing (ADR 0026).`
- `apps/web/src/cards.ts:163` — `Sources: Google's Creator Awards` → `Sources, read 2026-12-04: Google's Creator Awards`
- `packages/youtube-gateway/src/reads/channel-snippet.ts:29-30` — `1 unit whatever the parts, from the Data API's quota cost page, checked 2026-12-04.` → `1 unit, from the Data API's quota cost page, whatever the parts since the revision history's entry of July 29, 2020, both checked 2026-12-04.`

The first three are round 2's. The first two were true at `d226a61e` and went stale when the branch gave the line an "about" reading and a second user of the label.

## Needs Further Investigation

### A. The spoken line mixes English words with the locale's number words — confirm with a screen reader

Carried from rounds 1 and 2. In fr-FR the spoken text is "about 12,4 mille to a Silver plaque" under the page's `lang="en"`, and at a total of 999,000 it is "about mille to a Gold plaque", with no digit. In ja-JP, hi-IN and ar-EG the long form has no words, so the spoken text is the shown text with "about" in front. The #153 assumptions chose the locale's number on purpose. What settles it: VoiceOver or NVDA reading the card with the browser language set to fr-FR, and Nick's call on whether the spoken number should follow the page's language.

### B. What Google has on file no longer matches what `channels.list` reads — Nick's call on #154

Carried from rounds 1 and 2, and widened. The audit application's walkthrough row "The channel summary" does not show the one screen that uses the `statistics` part. The record of the justification as submitted (`docs/oauth-verification.md:132`) names the channel ID, title and creation date, and is rightly left as submitted. Whether Google needs a note belongs with #154.

### C. The privacy policy's list of what the product reads does not name the subscriber total — Nick's call, with #154

`apps/site/privacy.html:52` lists what is read: "your channel's name, handle and creation date", the uploads list, and "the analytics of your channel and your videos", ending in "subscribers gained". The subscriber total is a new field read from Google and is in none of those. Round 1 dismissed this on the strength of "showing your channel's numbers ... in your channel summary", which says what the numbers are used for, not which are read. The sentence is approved word for word, and the spec's list of documents that change with the code leaves the policy out. What settles it: Nick's decision on whether "the analytics of your channel" covers the total, or whether the sentence gains "and subscriber total" with his approval.

### D. What Google answers the owner of a channel that hides its subscriber count

Story 20 depends on it. Google's Channels reference says of `statistics.subscriberCount`: "If `hiddenSubscriberCount` is `true`, this value is returned only to the channel owner", which matches the spec. Nothing has observed it: the fake answers the whole part or none. If Google sent "0" there, the card would show a made-up zero. What settles it: Nick hiding the count on his channel and reading the card on the deployed product. Finding 6 writes this limit into the test file.

## Reviewed and Dismissed

- The cache key bump to `channelSnippet:v2`: deliberate. With the old key every test still passes, as nothing in a test holds a row cached before the deploy; without the bump such a row would show "No data" for up to 6 hours.
- `ChannelSnippet` gaining a required `subscriberTotal`: only the read's `fetch` builds one, and `channel-list.ts`, `web-entry.ts` and `audience.ts` look the read up by name and ignore the field.
- Everything's impressions and CTR at 4 wide, which also makes a newly added impressions or CTR card 4 wide: a recorded #152 assumption Nick confirmed, filed as stillstats#233.
- A rollback, or a tab loaded before the deploy, meeting a stored layout that holds the new card type: filed as stillstats#230, to settle before the release that ships the card. The stale tab is one more path to the same throw and belongs on that ticket.
- The "Card" and "Built-in layout" glossary entries not naming the Subscribers card: filed as stillstats#231.
- The highlight being listed in no release note: release notes are written at release, filed as stillstats#232.
- The highlight's "from Edit layout" not saying where Edit layout sits, and its reader who already holds the card: the copy follows `layouts.md` and stays Nick's to approve word for word, and the banner shows only highlights newer than the account (`apps/web/src/whats-new.ts:89`).
- A 500-subscriber Partner Program count missing from the closed list: Google's Partner Program page, read 2026-12-04, gives 1,000 subscribers in both of its routes and no lower count.
- The locale argument of `subscribersCardOf`: dropping it fails no App test because the app never passes one (`apps/web/src/ChannelSummaryFigures.tsx:373`) and the browser's default applies. Hard-coding `en-US` fails both fr-FR tests.
- `total < 1000 ? total.toLocaleString(locale) : compactOf(total, locale)`: the exact branch gives the same text as compact notation for every whole number under 1,000, so removing it fails nothing. Harmless; see the nits.
- "With no subscriber total" tested twice (`:8760` and `:8945`): not duplicates. Dropping `message: true` fails only the first, and giving the card a line fails only the second.
- `docs/oauth-verification.md` saying the product "stores the total nowhere": the same sentence names the cache, and "at most six hours" is the document's wording for every cached read, unchanged from `d226a61e`.
- The comment in migration 0051 that the test "keeps in step" the JSON with the built-in layouts, which is no longer true: 0051 shipped in release 2026.12.4 and never changes, and the header at `packages/database/test/layout-migration.test.ts:13` now says so.
- The "for Nick's approval word for word" comments at `apps/web/src/cards.ts:61` and `apps/web/src/layout-edit.ts:33`: the repo's convention for drafted copy, as at `cards.ts:56`.
- `:8971` "the card holds no progress bar, percentage, link or note about the awards": not a removal test. Nothing was removed; it states ADR 0026's condition 3 and fails the day one is added.
- The 10 modified tests green at base: nine fail in their old form at HEAD and the tenth follows its sibling's change of source; none is an earlier fix's proof.
- Intl's half-up rounding of the main figure: YouTube rounds the total down to three significant figures, so the figure never has a fourth to round.
- The whole summary grid not drawing in the windows right after a publish, and the layout dialog doing nothing on a click on the current layout: both predate the branch and apply to every card.

## Minor / nits

- `apps/api/src/channel-summary.test.ts:384` and `:405`: the names say "one channels.list request" and "no new channels.list call", and `statisticsCallPartsOf` counts only calls that ask for the statistics. A second, snippet-only call passes the first test and is caught by the cold-cache quota test at `:1518`. "…for the statistics" in both names would say what is asserted.
- `packages/fake-google/src/data-api/channels-list.ts:45`: with the `requested.includes('statistics')` guard removed, the fake's 121 tests and the API summary's 62 all pass. A fake test that asks `part=snippet` of a channel with a count and gets no `statistics` would hold it.
- `apps/web/src/cards.ts:210`: the `total < 1000` branch is redundant with `compactOf`.
- `apps/web/src/app.test.ts:8707`: the name reads "after CTR, impressions, CTR and Subscribers"; "Everything draws impressions, CTR and Subscribers a third wide each in one row, …" says the rule.
- `apps/web/src/app.test.ts:8736`: four of the table's five totals are also rows of the `:8840` table. It still asserts two things that table does not, `message: false` and 1.23M.
- `apps/web/src/app.test.ts:8767`: the Pro note check rests on the Pro gate being open; `expect(sidebarText()).toContain('Upgrade')` before editing would keep a later change to `entitlementsOf` from closing it silently.
- de-DE, ja-JP and es-ES have no short compact form for thousands, so a creator there reads "87.600" and "~12.400 to a Silver plaque", and under 10,000 the figure is ungrouped ("1230"). CLDR's own patterns. The only second-locale test is fr-FR.
- `channelRangeScoped` now carries the subscriber total, which has nothing to do with a range (#152 F1.4, recorded).
- `apps/web/src/app.test.ts:8968`: the fr-FR expectation holds an invisible literal U+202F where an escape would show it.

## Test quality

Tests added: 34, counting `test.for` rows (API 4, preferences 1, fake Google 2, App #152 10, App #153 17). Red at `d226a61e`: all 34; 25 of them only through the helper throw, then checked by mutation at HEAD. Tests modified: 29, of which 10 are green at base and none is vacuous. Tautology shapes found: one assertion that cannot fail and one deny-list by word (finding 1), three duplicates (finding 7). No removal test, no expectation computed with a production helper, no mocked unit under test, no copy test. Unguarded rules found by mutation: the minimum width (finding 2) and the rounding of the distance (finding 3). Not run: `apps/site/test/screenshot/browser-walk.ts`.

## Before opening the PR

- **CI readiness:** the PR, nick-vogel/stillstats#234, is open and its checks are green at `b3685627`. Typecheck, lint and both private checks pass locally. The branch is behind `origin/main` and merges cleanly. This review's doc and its five repro files are untracked, and `pnpm exec biome check docs/reviews/stillstats-149` passes on them.
- **Commit hygiene:** ten commits, each with a `stillstats#<n>` subject; `check:private --range origin/main..HEAD` passes.
- **Likely reviewer asks:** #154's answer, with items B and C above; stillstats#230 before the release that ships the card; the screen reader check in item A.

## Verdict

Not ready to merge as-is, by one finding. Gate: fix finding 1, the two "sends no event" checks, a five-line change to two tests that this review ran red and green. No CRITICAL or HIGH is confirmed, and nothing a creator would see is wrong. Findings 2 to 8 are LOW and can ride along or become follow-ups; 2, 3 and 4 are each one small test addition that already passes on the branch. Items B, C and D are Nick's, and none blocks the code.

## Remediation, 2026-12-04

Scope: Confirmed findings 1 to 8, all of them, LOW tail included at Nick's request. For finding 3 the rounding is pinned as it ships and left unchanged. Needs Further Investigation A to D are Nick's and untouched.

| Finding             | Commit                                                                                                          | Proof                                                                                                                                                                                                                                                                                                                    | Comments added                                                               | Verify verdict                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM)          | `dece6c7d` the two "sends no event" checks could not see a new event for the card                               | red→green: both `review-3-finding-1-*-mutant.patch` applied, `pnpm exec vitest run apps/web/src/app.test.ts -t "adding the Subscribers card\|passing a threshold between two reads"` fails 2 (`expected [ 'subscriber_total_shown' ] to deeply equal []` and the extra event); without them `-t "Subscribers"` passes 29 | 0                                                                            | fixed, proved by execution                                                                                    |
| 3 (LOW)             | `1cdd26b5` no test pinned how the distance to the next threshold is rounded                                     | red→green: `review-3-finding-3-trunc-mutant.patch` applied, `-t "Subscribers"` fails on the 1,230 row only; without it 30 pass                                                                                                                                                                                           | 0                                                                            | fixed, proved by execution; rounding unchanged, Nick's call                                                   |
| 7 (LOW)             | `24ba5ecd` three Subscribers card tests repeated a rule another test already asserts                            | `pnpm exec vitest run apps/web/src/app.test.ts` passes, 736 (739 less the three)                                                                                                                                                                                                                                         | 0                                                                            | fixed                                                                                                         |
| 2 (LOW)             | `60b851c7` nothing failed when the Subscribers card's minimum width dropped below the subscribers gained card's | red→green: `review-3-finding-2-min-width-mutant.patch` applied, `pnpm exec vitest run apps/api/src/preferences.test.ts` fails the new row (`status: 200` vs `400`); without it 64 pass                                                                                                                                   | 0                                                                            | fixed, proved by execution                                                                                    |
| 4 (LOW)             | `bb75b58c` no test held two channels with different totals                                                      | red→green: with the answer's `subscriberTotal` hard-coded to 87600 in `apps/api/src/channel-summary.ts:224`, the old test passed and the new one fails `expected 87600 to be 588`; without it `-t "subscriber total"` passes 4                                                                                           | 0                                                                            | fixed, proved by execution                                                                                    |
| 5 (LOW)             | `3b63dceb` a blank subscriber count from Google became a total of 0                                             | red→green: the new `test.for` fails on `" "` against the old gateway; after the fix `repro/review-3-finding-5-blank-count.mjs` prints `" " -> null`, `"0" -> 0`, and `vitest run apps/api/src/channel-summary.test.ts packages/fake-google packages/youtube-gateway` passes 209                                          | 0 new (2 existing doc comments rewritten, in the brief's surface)            | fixed, proved by execution. The disprove agent dispatched for 5 and 6 did not report before the session ended |
| 6 (LOW)             | `f9e7275a` the limits header did not say what the fake cannot show about the subscriber total                   | none executable; the claim "the fake answers the whole part or none" checked against `packages/fake-google/src/data-api/channels-list.ts:45`                                                                                                                                                                             | 3 (the header's new sentences, the rule `youtube-test-limits` requires them) | fixed, by reading                                                                                             |
| 8 (LOW, aggregated) | `381069b7` six comments and docs no longer matched the code beside them                                         | each entry read against its code; biome re-padded the audit table                                                                                                                                                                                                                                                        | 0 new (6 existing comments corrected)                                        | excluded from verify                                                                                          |

Phase 1 typecheck caught finding 5's first test shape (`test.for([[''], ...])` destructured to `string \| undefined` under `exactOptionalPropertyTypes`); fixed in the same commit by autosquash, re-run red against the old gateway and green after.

Phase 2 verify (one `pr-review-finder` agent on findings 5 and 6, the two whose fixes were not wholly proved by a mutant): 5 fixed, with the note that only the `" "` row went red at the old gateway and that the dropped `Number.isFinite` check lets a 309-digit count become `Infinity`; 6 half-fixed, the human step did not cover a hidden count. One rework pass, then one scoped re-verify: both reworks fixed, nothing introduced.

| Rework | Commit                                                                 | Proof                                                                                                                          | Comments added                        | Re-verify verdict |
| ------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- | ----------------- |
| 5      | `4ef9d370` the hex and exponent counts the fix was for had no test     | red→green: against the gateway at `20afede6` the rows fail on `" "`, `"0x10"` and `"1e3"` (3 failed, 3 passed); at HEAD 6 pass | 0                                     | fixed             |
| 6      | `728748dc` the human step did not cover a channel that hides its count | none executable; biome clean                                                                                                   | 0 new (the header sentence rewritten) | fixed             |

### Known regressions, deferred

- None. The `Infinity` reading of a count over 308 digits is not reachable through the API: rows of 310 and 400 digits pass the no-total assertion with or without a finite check (run by the remediator and again by the re-verify agent), so the check was not restored. The re-verify agent noted a 20-digit count passes through as 1e20, which is a count, Google's uint64, and in the intent.

### Rework briefs

- Finding 5: pin the headline readings the fix closes, `"0x10"` and `"1e3"`, as rows that fail against the `Number()` gateway; preserve the digits-only rule, `"0"` giving 0 and the existing rows; proof, the rows run red against `20afede6`'s gateway and green at HEAD.
- Finding 6: the header's human step covers the hidden-count limit as well as the rounding; preserve the header's existing limits and the test bodies; proof, biome check on the file stays clean.

### Approach decisions (round 3 remediation)

- Finding 4's red proof: a constant-total mutant in `apps/api/src/channel-summary.ts` (not kept under `repro/`), since the cross-channel test passes at HEAD and the single-channel test it replaces passed the same mutant.
- Finding 5's rows: `test.for` over plain strings, as `apps/api/src/notification-email.test.ts:53` does, not one-element tuples, which `exactOptionalPropertyTypes` rejects.
