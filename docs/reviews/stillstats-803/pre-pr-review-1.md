# Pre-PR review: stillstats#803 Fix the small confirmed bugs the audit found

**Branch:** `stillstats-803-small-bugs` vs `origin/main` (merge-base `128748e1`, Merge pull request #833 from nick-vogel/stillstats-801-web-code-lines)
**Reviewed at:** HEAD `7c3267dc` (stillstats#803 Wait for the history labels before the walk measures them), clean checkout, no uncommitted or untracked files, 61 files total, +1,215 / −168
**Reviewed against:** stillstats#803 (body, acceptance criteria, "What must stay true"), `AGENTS.md`, `.claude/rules/` (public-repository, testing, row-level-security-tests, youtube-test-limits), the global rules and the reviewer rubric. No prior review of this branch; run with `--fresh`.
**Date:** 2026-12-28
**Reviewer:** 3 code-review agents + 1 test-audit agent + verify pass (Claude Opus 5.5)

## What was verified and how

| Check                                           | Method                                                                                                                                                                                     | Result                                                                                                                                                                                                                                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint                                            | `pnpm lint`                                                                                                                                                                                | Exit 0. 134 warnings tree-wide, none on a line the branch adds (Biome's GitHub reporter over the 58 changed source files, matched against `git diff -U0 128748e1`)                                                                                                              |
| Type check                                      | `pnpm typecheck`                                                                                                                                                                           | Passed, every package                                                                                                                                                                                                                                                           |
| Build                                           | `pnpm build`                                                                                                                                                                               | Passed                                                                                                                                                                                                                                                                          |
| Full suite                                      | `pnpm test` (local Postgres through the config's `globalSetup`)                                                                                                                            | 363 files, 8,540 passed, 2 expected fail                                                                                                                                                                                                                                        |
| Tooling suite                                   | `pnpm test:tooling`                                                                                                                                                                        | Passed                                                                                                                                                                                                                                                                          |
| Eval suite                                      | `pnpm test:evals`                                                                                                                                                                          | Passed                                                                                                                                                                                                                                                                          |
| Public repository                               | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`, with the private list present                                                                                     | Both exit 0                                                                                                                                                                                                                                                                     |
| Em-dashes in shipped copy                       | `git diff 128748e1 \| grep '^+.*—'`                                                                                                                                                        | Only in `evals/tasks/replay-220-bundle-budget/start.patch`, inside the old review doc text the patch deletes. Not shipped copy                                                                                                                                                  |
| Base-checkout oracle (Phase 4.5)                | Scratch worktree at `128748e1`, the branch's 25 changed test files copied in, run on the root and tooling configs; `answer-types.ts` checked with `tsc` and a one-offence-removed mutation | Every new behavioural test red at base on a real assertion, except two companion guards (Test quality). Worktree removed                                                                                                                                                        |
| Whole surface of the int4 fix (item 7)          | `git grep '::integer\|::int\b' -- apps packages ':!*.test.ts'`                                                                                                                             | One remaining sum cast to `integer` on impressions: finding 1                                                                                                                                                                                                                   |
| Postgres behaviour of that cast                 | `psql -h /tmp -d postgres -Atc "select sum(x)::integer from (values (2000000000),(2000000000)) t(x)"`                                                                                      | `ERROR: integer out of range`; the same with `::float8` answers `4000000000`                                                                                                                                                                                                    |
| One rounding rule for average viewed (item 1)   | `grep` for `averageViewPercentage`, `averageViewedTextOf` and `style: 'percent'` across `apps/web/src` and `apps/extension/src`                                                            | Every screen that shows it goes through `average-viewed.ts` (card, metric charts, numbers table, year report, sponsor report, video list, phone list through `metricCellsOf`). `retention.ts` and `retention-comparison.ts` format the audience watch ratio, a different figure |
| YouTube player `destroy` before ready (item 10) | Fetched `https://www.youtube.com/iframe_api` and the `www-widgetapi.js` it names (`/s/player/e03ac44d/`), read 2026-12-28                                                                  | `X.prototype.destroy` is on `YT.Player`'s prototype from construction, so `created?.destroy()` before `onReady` is defined                                                                                                                                                      |
| Node pipe writes, eval comments                 | Node's `doc/api/process.md`, "A note on process I/O", read from `nodejs/node` main 2026-12-28                                                                                              | "Pipes (and sockets): synchronous on Windows, asynchronous on POSIX", which matches the new "macOS and Linux" comments                                                                                                                                                          |
| Eval start patch                                | Finder C: `git apply --cached --check` of `start.patch` against a temporary index                                                                                                          | Applies on HEAD; reversing the #220 merge does not, so the start patch is needed, as for the #279, #287 and #316 replays                                                                                                                                                        |
| Browser walk                                    | `pnpm test:browser`                                                                                                                                                                        | Not run: it needs the licensed fonts and Chrome walk time. The branch's new walk steps (three margins, focus-mode drag highlight, history labels wait) were read, not executed                                                                                                  |

**Overall:** Every item in the issue is fixed, each with a test that is red at the base, and the full suite, type check, lint, build and the private-terms check pass. The answer shapes hold (impressions still answer as a JSON number, refusals reuse each field's existing code). One whole-surface gap remains: the channel summary's impressions sum keeps the 32-bit cast the branch removed from its twin in the video history, reachable only past 2.1 billion impressions for one video on one day. Two comments say more than the code does.

## Approach decisions

- Big numbers in Postgres sums: cast the `sum()` to `float8`, as `video-history.ts:245` now does and as the `clicks` sum beside it always did. The driver reads a `bigint` as text, so `::bigint` would change the answer's type.

## Confirmed Issues

### 1. The channel summary's impressions sum still casts to a 32-bit integer — LOW

- **Location:** `apps/api/src/channel-history.ts:42`
- **Attribution:** Pre-existing, untouched. `git show 128748e1:apps/api/src/channel-history.ts | grep -n '::integer'` gives line 42 at the base as well. The branch fixed the twin in `apps/api/src/video-history.ts:245` (c2a0c642, "stillstats#803 Fix five small faults in the API's reads, layouts and activity days") and left this one, which `whole-surface-of-a-change` fails.
- **Real-world trigger:** one video passing 2,147,483,647 impressions on one reporting day, summed across its traffic sources. No creator plausibly reaches that, so the severity is capped at LOW. Upgrade to MEDIUM if any stored day comes near it: `select max(s) from (select sum(impressions) s from reach_history group by channel_id, video_id, day) t;` on production, run by Nick.

**Evidence**

```ts
impressions: sql<number>`sum(${reachHistory.impressions})::integer`,
clicks: sql<number>`sum(${reachHistory.impressions} * ${reachHistory.ctr})::float8`,
```

`reach_history.impressions` is an `integer` column (`packages/database/src/reach-history.ts:29`), Postgres sums it to `bigint`, and the cast back to `integer` raises.

**Failure mode** — two traffic sources of one video on one day at 2,000,000,000 impressions each: the grouped row's sum is 4,000,000,000, the cast raises `integer out of range` (shown by the `psql` check above), and the channel summary read and the earlier-period read (`earlierHistoryOf`, line 158) answer 500 instead of the figures.

**Recommended fix**

```diff
-      impressions: sql<number>`sum(${reachHistory.impressions})::integer`,
+      impressions: sql<number>`sum(${reachHistory.impressions})::float8`,
```

**Remediation brief**

- **Design intent:** `reachOver` reads `reach_history` grouped by video and day (one row per traffic source per video per day is stored), and adds the rows in JavaScript into each day's and the range's impressions and clicks, keeping only held days and counted videos. Both sums come back as JS numbers; `float8` keeps them numbers without the 32-bit limit, exactly as the video history now does.
- **Full surface:** `apps/api/src/channel-history.ts:42` only. The tree-wide `git grep '::integer'` finds no other sum cast to `integer` on impressions (the rest are `count(*)` and parameter casts).
- **Must preserve:** the answer's `history.impressions` and each `daily[].impressions` stay JSON numbers (older extensions and the web app read them as numbers). Pinned by `apps/api/src/channel-history.test.ts` (seam 1 describes at lines 89, 159, 191) and the video history's `impressions from one traffic source that add past a 32-bit integer are answered whole` test in `apps/api/src/video-history.test.ts:404`.
- **Do not touch:** `apps/api/src/admin-feedback.ts` paging (left alone by decision, per the issue). The `count(*)::integer` casts in `packages/database/drizzle/*.sql` are counts, not sums of impressions.
- **Proof:** add a seam 1 test to `apps/api/src/channel-history.test.ts`, mirroring `video-history.test.ts:404`: a Pro channel (`subscribeOwner`) with two `reach_history` rows for one video on one held day at 2,000,000,000 impressions each, under traffic sources 5 and 9 (the stored row key includes `trafficSourceType`), and a `reach_history_days` row for that day; read the summary and expect status 200 and `history.impressions` 4,000,000,000. Red before the fix with a 500. Run `pnpm vitest run apps/api/src/channel-history.test.ts`.

### 2. Comment hygiene — LOW (aggregated)

- `apps/site/test/screenshot/browser-walk.ts:1990` — "a file dragged over a chip, one with a thumbnail and one without, turns the chip's border to the stage's accent" → "a drag over a chip, one with a thumbnail and one without, turns the chip's border to the stage's accent" (the step dispatches synthetic `DragEvent`s with no file; the slot's `onDragEnter` does not read `dataTransfer`, so the check holds, but it carries no file)
- `apps/web/src/LayoutNameDialog.tsx:26-27` — "counted as the API counts it, an emoji as one: `maxLength` counts most emoji as two" → "counted as the API counts it, by code point, so an emoji of one code point counts as one where `maxLength` counts two" (a flag counts as 2, a skin-toned emoji as 2, a joined family as 5 to 7, in the field and the API alike)

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/web/src/LayoutNameDialog.tsx:34` cuts by code point and can split a flag or a joined emoji at the 50 edge (a stray regional indicator, a family with a trailing joiner) — the API counts code points too (`feedbackLengthOf`, `packages/api-types/src/feedback.ts:58`), so field and API agree exactly, which is item 4. The base's `maxLength` cut by UTF-16 unit and split the same clusters, and worse, surrogate pairs. Not a regression. A grapheme-aware cut would make the field refuse what the API takes, so it is a product choice, not a fix.
- `apps/web/src/youtube-player.ts:208` `created?.destroy()` before ready — `destroy` is on `YT.Player`'s prototype from construction (`www-widgetapi.js`, verified above).
- `evals/check-graders.mjs`, `evals/task.mjs` and their tests: "Node writes to a pipe asynchronously on macOS and Linux" — matches Node's process docs (verified above).
- `apps/extension/src/surfaces/content-list.ts:369-383` asks for every chunk again on a retry, the answered one included — one extra request to Stillstats' own API per Studio change past 30 seconds while a half stays refused, and only for the visit. It reads today's figures for both halves; correct, if not minimal.
- `content-list.ts:391-393` early return when Studio redrew its header during the retry keeps the old `at`, so the next pass retries at once — the same early return already held before the change; the cost is one more request in a redraw race.
- `content-list.ts:381-406` a held answer outlives a retry that answers signed-out — the issue asks that a failed retry keep the figures already showing, and the `find the creator signed out` case pins it.
- `apps/api/src/activity-days.ts:30-36` drops the activity-day write's error when the handler also rejects past Hono — the base never awaited the write on that path either; the original rejection still surfaces, which is the error that matters.
- Merging stale halves across a filter or page change — the held reads are used only when `answered.key` (channel and ids) matches and `answeredHere` holds, so no other query's figures can be merged.
- `apps/web/src/average-viewed.ts:8` and `card-change.ts:417` cut binary noise with `toFixed(6)` and `toFixed(9)` — moves only a value within 1e-9 of a half tenth; checked by Finder B in node for 0.05, -0.05, 0.15, 1.15, 2.35, 10.15 and -0.0499…, signs and "No change" intact.
- `apps/web/src/app.css:86-88` `.app .notice` repeats the visual system's margin — the selector matches only `SignedOut.tsx:22`, and the repeat is what lets it beat `.app p`.
- `scripts/benchmark-first-data.test.mjs:19` asserts the refusal's stderr wording — the script exits 1 on the refusal and on a later failure alike, so the text is how the test sees which branch ran, the exception `tests-state-a-rule` keeps.
- `packages/thumbnail-preview/test/assign-files.test.ts:230` and `apps/web/src/landing.test.ts:37` include message text — each test is red at base on its behavioural part (the plan, the fallback), the text shows the branch, and each follows its file's convention.
- `apps/web/src/youtube-player.test.ts:206-208` call-shaped assertions — the fake is YouTube's player, a third-party boundary with no state to read, so the call is the effect.

## Minor / nits

- `apps/api/src/activity-days.test.ts:246` waits on `setTimeout(resolve, 5)` inside the fake database, against rule 4 of `.claude/rules/testing.md`. Deterministic in both directions and mirrors the neighbouring tests at lines 284 and 298; a hand-resolved promise would do the same without a clock.
- `apps/extension/src/surfaces/content-list.test.ts:552, 590, 612` check figures with `studioRows().forEach(...)`, which asserts nothing if no row rendered. Each test also asserts the read count, so none is vacuous today; a length check before the loop would close it.
- No test pins that a file dropped on a loading slot itself still replaces it, which the commit f9bd9e39 claims. It holds today because `slotOrder` puts the target first.
- No test drives the `answeredHere` half of `content-list.ts:369` (same ids, new navigation, failing read).
- No test drives the composition path of the layout name field (`isComposing` skip and `onCompositionEnd` cut).
- `apps/site/test/screenshot/browser-walk.ts:10310` is a comment line past the block's 100-column wrap.

## Test quality

Tests added or changed: 30 cases across 25 files (plus three `// Limits:` header edits and two renames with unchanged bodies) · red at `128748e1` on a real assertion: 28 · green at base: 2, both companion guards to keep (`apps/api/src/saved-layouts.test.ts:313`, "a rename under the id in capitals … is saved", added by c2a0c642 to guard its new id comparison; `apps/extension/test/screenshot/tested-selector.test.ts:10`, `input::placeholder`, added by 98cde52f to guard that the new lookahead still strips `::placeholder`) · removal tests: 0 · tautology shapes found: 0 that fail a rule (the call-shaped, copy and stderr shapes are dismissed above). `apps/api/test/answer-types.ts`: with each named offence removed, each fixture now fails with exactly one unused `@ts-expect-error`, so each breaks only the rule its comment names.

## Before opening the PR

- **CI readiness:** lint, type check, build, `pnpm test`, `pnpm test:tooling` and `pnpm test:evals` all pass locally at `7c3267dc`. `pnpm test:browser` was not run here.
- **Commit hygiene:** clean tree; commit this doc as `stillstats#803 pre-PR review 1`.
- **Likely reviewer asks:** why the channel summary's impressions sum kept its 32-bit cast (finding 1); a browser walk run for the three margins and the focus-mode highlight.

## Verdict

Ready to open a PR with follow-ups. Nothing is MEDIUM or higher, so nothing blocks. Finding 1 is a one-line change with a seam 1 test and finishes item 7 on every surface, so it is worth folding in before the PR rather than filing; finding 2 is a two-comment batch.
