# Pre-PR review: stillstats#218 The video list rebuilds every upload on each request

**Branch:** `stillstats-218-list-rebuild` vs `origin/main` (merge-base `d226a61e`, "Merge pull request #224 from nick-vogel/stillstats-222-cap-test-workers")
**Reviewed at:** HEAD `29af5b1d` (stillstats#218 Review: say where a relative walk file lands, keep the bare command for a local API, and list the walk among the wrapped scripts), pushed, 0 files with uncommitted changes, 0 untracked files at the start; vs `$BASE` 15 files, +219 / −62, 12 commits. The ticket's pull request, #226, is already open on this head with every check green; this is a per-ticket lane, so the PR targets `main`.
**Reviewed against:** stillstats#218 and its three comments; creator-analytics#1037 (the parent epic, story 29: no timing test in CI); PR #226's body; the global rules in `~/.claude/rules/`; the repo rules in `.claude/rules/` (`public-repository`, `youtube-test-limits`, `row-level-security-tests`, the last covering nothing here); `~/.claude/docs/worktrees.md`, "The per-ticket flow (trial)". No prior review doc for this branch (`--fresh`), and no plan or spec doc names it.
**Date:** 2026-12-04
**Reviewer:** 2 code-review agents + 2 execution agents + verify pass

## What was verified and how

| Check                                                                                                    | Method                                                                                                                                                                                                                               | Result                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                                                                                              | live worktree                                                                                                                                                                                                                        | exit 0 (44 warnings repo-wide, none in the 12 changed code files: `biome check` on them is clean)                                                                                              |
| `pnpm typecheck`                                                                                         | live worktree                                                                                                                                                                                                                        | exit 0                                                                                                                                                                                         |
| `pnpm check:private --range origin/main..HEAD`, the tree, and PR #226's title and body through `--stdin` | live worktree                                                                                                                                                                                                                        | exit 0, all three                                                                                                                                                                              |
| Authors and committers                                                                                   | `git log --format='%ae %ce' d226a61e..HEAD`                                                                                                                                                                                          | all 12 commits carry a GitHub noreply address on both                                                                                                                                          |
| Em-dashes and home paths in added lines and commit messages                                              | `git diff d226a61e` and `git log`, grepped                                                                                                                                                                                           | none                                                                                                                                                                                           |
| CI on PR #226 at `29af5b1d`                                                                              | `gh pr view 226`                                                                                                                                                                                                                     | 4 test shards, lint and type check, CodeQL, image build: all success                                                                                                                           |
| Base oracle: the 3 new or changed suite tests at `d226a61e`                                              | scratch worktree at base, HEAD's three test files copied in, `pnpm exec vitest run apps/api/src/cold-cache-walk.test.ts scripts/lib/with-env.test.mjs scripts/lib/local-env.test.mjs`                                                | 3 failed, 80 passed. All three red on an assertion or on the error the code under test throws, none on an import                                                                               |
| Suites at HEAD                                                                                           | scratch worktree at HEAD: `cold-cache-walk.test.ts`, `scripts/lib`, `packages/api-types` (217 passed); `video-list.test.ts`, `channel-summary.test.ts` (184 passed); nine more API suites that reach the list route (211 passed)     | all green                                                                                                                                                                                      |
| The timing repro, `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts`                   | copied into `apps/api/src/` in the scratch worktree                                                                                                                                                                                  | base: red, `expected 136.4 to be less than 100` (last28) and `expected 279.4 to be less than 100` (first28). HEAD: green, three runs of three; warm medians 20 ms (last28) and 50 ms (first28) |
| The same repro for a creator with revenue consent, every upload earning                                  | variant in the scratch worktree, three runs, revenue asserted as served                                                                                                                                                              | green: last28 16 to 18 ms, first28 56 to 60 ms                                                                                                                                                 |
| The same repro in first365 with a year of rows an upload                                                 | variant in the scratch worktree; preserved as `docs/reviews/stillstats-218/repro/video-list-speed-first365.test.ts`                                                                                                                  | **red at HEAD**: 242 ms without revenue consent, 384 and 405 ms with it (finding 1)                                                                                                            |
| `pacificDayOf`, base against HEAD                                                                        | differential script over both versions of `packages/api-types/src/days.ts`: every hour and the millisecond before it from 2025 through 2027, as a `Date` and as text, plus invalid and date-only input, under four system time zones | 78,863 comparisons, 0 mismatches; invalid input throws the same error in both; the eight other exports, 29,600 comparisons, 0 mismatches                                                       |
| The list's answers, base against HEAD                                                                    | line-by-line read of `video-list.ts`, plus `video-list.test.ts` (unchanged by the branch) green at HEAD                                                                                                                              | no answer changes on input the gateway can produce (see Dismissed)                                                                                                                             |
| The `INIT_CWD` claim (a relative `--out` lands in the repository root)                                   | throwaway pnpm 10.13.1 workspace mirroring root script, wrapper and package script, run from the root, a subfolder, and with `-w`                                                                                                    | true in every case: the inner pnpm sets `INIT_CWD` to the wrapper's working directory                                                                                                          |
| The staging-only token gate                                                                              | `new URL` over ports, case, userinfo, trailing dot, suffix hosts; the real `walkSettingsOf` on five targets                                                                                                                          | fails closed on every near miss; the walk's fetch is `redirect: 'manual'` at base and at HEAD                                                                                                  |
| A looser gate against the new test                                                                       | `node docs/reviews/stillstats-218/repro/staging-gate-mutant.ts`                                                                                                                                                                      | exit 1: the mutant passes both targets the test names and sends the token to another host (finding 3)                                                                                          |
| The in-flight branch test in `AGENTS.md`                                                                 | `git branch -a --list` with the documented pattern and with the epic branches' real names                                                                                                                                            | the documented pattern finds no branch of either open epic that has one (finding 2)                                                                                                            |
| Full `pnpm test`                                                                                         | not run locally: CI ran it on this head (4 shards green), and the suites the diff reaches ran above                                                                                                                                  | not run                                                                                                                                                                                        |
| `pnpm cold-cache-walk` against staging, and the `sops exec-env` hop                                      | not run: a review decrypts nothing and sends nothing to staging                                                                                                                                                                      | not run (Needs Further Investigation A)                                                                                                                                                        |
| The first365 year-of-rows fixture at base                                                                | not run: the finding is the number at HEAD                                                                                                                                                                                           | not run                                                                                                                                                                                        |

Local runs were on Node 26.3.0, while `package.json` asks for `>=24.22.1 <25`, and on a Mac under load from other sessions (load average 8 to 20 on 14 cores). The no-consent control still matched the PR's figures (first28 39 to 50 ms against the PR's 42 ms), so the load moved the numbers little.

**Overall:** The speed fix is correct: no list answer changes, the date function is byte-identical over three years of input, and the ticket's bound holds in the 28-day windows with and without revenue. The bound does not hold in first365 once uploads carry a year of daily rows, and the PR's 51 ms figure for that window comes from uploads with 28 days of rows, so the evidence needs correcting and the remaining cost needs its own ticket. `AGENTS.md` now switches on a branch test that cannot see the epics still on the old flow. No code needs to change before the merge; findings 1 and 2 are small text edits.

## Approach decisions

- The 100 ms bound is a repro outside the suite, never a CI assertion (creator-analytics#1037 story 29; `fd8cbbe6`, stillstats#218 Review: keep the timing test out of CI, as a repro). It is held to the whole `Server-Timing` total, database time included, since the reads run concurrently. This review's repro follows both.
- The walk sends staging's Access token to one exact origin, compared whole (`url.origin === stagingOrigin`; `5a760e61`, stillstats#218 Review: the walk sends the Access token to staging only). Finding 3 adds test cases only and keeps that mechanism.
- Added this round: the cost that remains in long windows after publish (finding 1) is a different cause from the one this ticket profiled, so it goes to a split ticket under creator-analytics#1037 rather than into this PR.

## Confirmed Issues

### 1. The 100 ms bound is shown for 28 days of rows only, and first365 over a year of rows still takes 242 to 405 ms warm — MEDIUM

- **Location:** `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts:1-9` (the claim and its limits), PR #226's "Profile, before and after" table (the first365 row), `apps/api/src/video-list.ts:146-190` (`daysAfterPublish`, where the remaining time is spent reading and adding up rows)
- **Attribution:** the remaining cost is pre-existing, untouched: the branch's diff touches no read and no cache code (`git diff --name-status d226a61e` lists none under `packages/youtube-gateway` or `packages/database`). The claim is introduced: the repro arrived in `d8018e9f` (stillstats#218 Test: a warm list of 1,000 uploads answers in under 100 ms in process) and took its present shape in `fd8cbbe6`, and the table is in PR #226's body.
- **Real-world trigger:** a creator with a large back catalogue picks "First 365 days" on the video list. The PR's own staging walk at `d226a61e` has first365 as the second slowest warm read (1,731 ms total, 1,607 ms in process). MEDIUM: a slow answer, never a wrong one, and the ticket's acceptance criterion does not name a window.

**Evidence** — the repro's fixture gives every upload 28 days of rows, whatever window is asked:

```ts
    days: Array.from({ length: 28 }, (_, i) => ({
      day: new Date(publishedAt + i * dayMs).toISOString().slice(0, 10),
```

**Failure mode** — with `length: 365` and `window=first365`, on 1,000 uploads, warm, at HEAD (2026-12-04, dev Mac under load):

| Fixture                | Warm totals, sorted (ms)          | Median | Reads' database time |
| ---------------------- | --------------------------------- | -----: | -------------------: |
| no revenue consent     | 238.2, 238.5, 242.1, 242.9, 251.9 |    242 |                  147 |
| revenue consent, run 1 | 375.7, 377.2, 384.2, 386.3, 402.9 |    384 |                  264 |
| revenue consent, run 2 | 385.1, 393.1, 404.6, 407.1, 425.7 |    405 |                  287 |

Every read was a cache hit with no Google time: 11 `videoDailyRows` reads, and 11 `videoDailyRevenueRows` reads with consent. Against the repro's own bound (the whole total under 100 ms) that is 2.4 to 4 times over. By the ticket's narrower wording (total less Google and database) it is about 95 ms without revenue and about 120 ms with it, which the repro's own comment says understates the time in process. The PR table's "first365, 51 ms after both" is consistent with the 28-day fixture, where first365 reads the same 28 rows a video as first28 (an inference: the PR's harness is not in the branch).

**Recommended fix** — correct the evidence in this PR, and file the remaining cost as its own ticket:

1. In the repro's header, replace the Limits paragraph with: "Limits: it reads from the fake Google server on the test machine, so it cannot show the time a real channel's list spends on the production or staging box, whose CPU differs, or Google's own time. Its uploads hold 28 days of rows and its creator gave no revenue consent, so it bounds no window that reads more: first365 over a year of rows measured 242 ms warm, and 384 to 405 ms with revenue consent (`docs/reviews/stillstats-218/repro/video-list-speed-first365.test.ts`, 2026-12-04). The total is the `Server-Timing` total, which ends before the answer is compressed. The staging cold-cache walk (`pnpm cold-cache-walk`) before and after the release measures a real channel, and `answer_shown` on production a week after it."
2. In PR #226's table, label the first365 row "first365, 28 days of rows an upload", and add a row "first365, a year of rows an upload" with 242 ms after both (384 to 405 ms with revenue consent), before not measured.
3. File a ticket under creator-analytics#1037 for a warm list in a long window after publish, citing these numbers and the after walk's first365 figure once it runs.

**Remediation brief**

- **Design intent:** in a window after publish the list reads every published video's daily rows over its own window (`daysAfterPublish`), in batched `videoDailyRows` reads that the read cache answers when warm, then keeps each video's own days and adds them up; with revenue consent it does the same for `videoDailyRevenueRows`. The request's total is the `Server-Timing` total, which counts database time and stops before compression (`apps/api/src/app.ts:222` registers `compress()` outside `requestTiming` at `:227`; read, not executed). The epic allows no timing assertion in CI, so a bound lives in a repro and states what it does not cover (`youtube-test-limits`, `tests-state-a-rule`).
- **Full surface:** `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts:6-9` (the Limits paragraph); PR #226's body, the "Profile, before and after" table and the sentence "The ticket's bound ... green on this branch"; a new ticket in `nick-vogel/stillstats`. The remediator edits the repro header only; the PR body and the ticket belong to the lane's session.
- **Must preserve:** the repro's two cases and its bound, unchanged, and its place outside the suite (the include in `vitest.config.ts` is `{apps,packages}/*/{src,test}/**/*.test.ts`). `apps/api/src/video-list.test.ts` stays untouched: this finding changes no code.
- **Do not touch:** `daysAfterPublish` and the read cache in this PR (Approach decisions). The 28-day windows with revenue consent, which hold the bound (Dismissed).
- **Proof:** `cp docs/reviews/stillstats-218/repro/video-list-speed-first365.test.ts apps/api/src/ && pnpm exec vitest run apps/api/src/video-list-speed-first365.test.ts; rm apps/api/src/video-list-speed-first365.test.ts` (Docker running). It fails now with `expected 242.1 to be less than 100` or near it, and it stays red after this finding's fix, which records the limit rather than removing it. It turns green only when the split ticket lands. The preserved file differs from the one that was run in the creator's identity and one removed log line.
- **Escalation:** the remaining time is the reads' database time and the sums over 365,000 rows, a different cause from the date format this ticket profiled. Recommend the split ticket rather than a second mechanism in this PR.

### 2. The branch test that says whether an epic is in flight cannot see an epic numbered in the private archive — MEDIUM

- **Location:** `AGENTS.md:9`
- **Attribution:** pre-existing, exposed. `git show d226a61e:AGENTS.md` holds the same pattern, but there "First per-ticket epic: none yet" meant every epic ran the epic-branch flow whatever the test said. `7c0651f8` (stillstats#218 Name creator-analytics#1037 the first per-ticket epic) and `eef2ee07` (stillstats#218 Review: date the move to the per-ticket flow, and say #1037's tickets leave its epic branch) name the first epic, so "From then on, every epic without an epic branch runs the per-ticket flow" now applies, and the test decides the flow.
- **Real-world trigger:** creator-analytics#6 (Compliance audit application) is open, with eight tickets closed, one open, and its epic branch `creator-analytics-6-compliance-audit` checked out in a worktree. The session that takes its last ticket reads `AGENTS.md`, runs the documented command with 6, sees nothing, and branches the ticket from `main` with its own pull request, away from the epic branch that holds the other eight. MEDIUM: a lane cut from the wrong base, caught at review, no creator affected.

**Evidence**

```
An epic is in flight when its epic branch exists, which `git branch -a --list '*stillstats-<epic number>-*'` shows.
```

**Failure mode** — executed in this checkout:

```
git branch -a --list '*stillstats-6-*'              -> 0 lines
git branch -a --list '*creator-analytics-6-*'       -> 2 lines
git branch -a --list '*stillstats-1037-*'           -> 0 lines
git branch -a --list '*creator-analytics-1037-*'    -> 2 lines
```

An epic filed before 2026-11-27 keeps its issue in `nick-vogel/creator-analytics`, and its branch keeps that name.

**Recommended fix**

```diff
-An epic is in flight when its epic branch exists, which `git branch -a --list '*stillstats-<epic number>-*'` shows.
+An epic is in flight when its epic branch exists. The branch is named for the tracker that numbers the epic, so `git branch -a --list '*<tracker>-<epic number>-*'` shows it, with `creator-analytics` for an epic filed in the private archive and `stillstats` for one filed here.
```

**Remediation brief**

- **Design intent:** the paragraph sorts every epic into one of two flows. #1037 and any epic with no epic branch run the per-ticket flow; an epic whose epic branch exists keeps landing tickets on that branch. The branch test is the only thing that tells the two apart, so it has to find a branch under either tracker's name, and under one name at a time, since the two trackers' numbers overlap.
- **Full surface:** `AGENTS.md:9`, that one sentence. `CLAUDE.md` only imports `AGENTS.md`. `~/.claude/docs/worktrees.md` names no pattern.
- **Must preserve:** the rest of the paragraph, the exemption of creator-analytics#1037 on the same line, and line 11's "every epic without an epic branch runs the per-ticket flow".
- **Do not touch:** the 2026-12-04 date and the "(Nick)" attribution on line 7.
- **Proof:** `git branch -a --list '*creator-analytics-6-*'` prints two branches while `git branch -a --list '*stillstats-6-*'` prints none; after the fix the documented command, read with `creator-analytics`, is the first of those.

### 3. The staging-only test would pass a gate that sends the Access token to another host — LOW

- **Location:** `apps/api/src/cold-cache-walk.test.ts:464-475`
- **Attribution:** introduced in `5a760e61` (stillstats#218 Review: the walk sends the Access token to staging only), which added the gate and this test.
- **Real-world trigger:** none today, since the shipped gate compares the whole origin and fails closed on every near miss tried. LOW, capped: it matters only if a later change loosens the gate, for example to admit a second staging host, and Nick then names a target that is not staging.

**Evidence**

```ts
    for (const target of ['http://localhost:3000', 'https://example.com']) {
```

**Failure mode** — with the gate rewritten to `url.host.startsWith('staging.stillstats.com')`, both targets the test names still get the cookie alone, so the test stays green, while `https://staging.stillstats.com.evil.example` receives the token. Executed: `node docs/reviews/stillstats-218/repro/staging-gate-mutant.ts` prints `cookie` for both named targets, `token` for the third, and exits 1.

**Recommended fix**

```diff
-    for (const target of ['http://localhost:3000', 'https://example.com']) {
+    for (const target of [
+      'http://localhost:3000',
+      'https://example.com',
+      'https://stillstats.com',
+      'https://staging.stillstats.com.evil.example',
+      'https://staging.stillstats.com:8443',
+    ]) {
```

**Remediation brief**

- **Design intent:** `pnpm cold-cache-walk` sets the token from the local env whatever `--target` names, so `walkSettingsOf` puts `access` in the credentials only for the one origin behind staging's Access application, compared whole. The cookie goes to any https target or to http on this machine.
- **Full surface:** `apps/api/src/cold-cache-walk.test.ts:465` only. The gate at `apps/api/src/cold-cache-walk.ts:428` is right and stays.
- **Must preserve:** the test's name and its one rule; the positive half, which the first test in `the CLI's settings` already holds (staging with the token yields `access`); the refusal cases below it.
- **Do not touch:** `stagingOrigin` and the gate expression.
- **Proof:** `node docs/reviews/stillstats-218/repro/staging-gate-mutant.ts` exits 1 now and 0 after, naming the targets that catch the looser gate. Then `pnpm exec vitest run apps/api/src/cold-cache-walk.test.ts` stays green on the real gate (the real `walkSettingsOf` returned the cookie alone for the `.evil.example` and `:8443` targets when run for this review).

### 4. The list still works out every upload's history window twice a request, the second time before it knows a history exists — LOW

- **Location:** `apps/api/src/video-list.ts:458-461` and `:569-574`
- **Attribution:** pre-existing, untouched in behaviour: base built `countedByVideo` from `uploads` at the same place. `dd654437` (stillstats#218 Read each upload's publish day once a list request) rewrote both sites to read the new map and left the duplication, which `leave-the-code-better` counts as a walked-past refactor on a touched line.
- **Real-world trigger:** every list request, most wastefully for a free channel, where `historyPartOf` builds the map and returns on the next line. Not measured, and small beside the 20 to 50 ms totals. LOW.

**Evidence**

```ts
  const countedByVideo = new Map(
    [...publishDays].map(([videoId, publishDay]) => [videoId, countedDaysOf(span, publishDay)]),
  )
  if (!history) return { rows, answer: {} }
```

`listVideos` has already built `historyWindows` from the same `countedDaysOf(span, publishDay)` for every upload, keeping the ones that are not null, so `historyWindows.get(id) ?? null` equals `countedByVideo.get(id) ?? null` for every id.

**Recommended fix** — not executed for this review:

```diff
 function historyPartOf(
   publishDays: PublishDays,
+  historyWindows: ReadonlyMap<string, DateRange>,
   rows: VideoRow[],
@@
-  const countedByVideo = new Map(
-    [...publishDays].map(([videoId, publishDay]) => [videoId, countedDaysOf(span, publishDay)]),
-  )
   if (!history) return { rows, answer: {} }
@@
-      ...videoReachOf(history, video.id, countedByVideo.get(video.id) ?? null, trafficSource),
+      ...videoReachOf(history, video.id, historyWindows.get(video.id) ?? null, trafficSource),
@@
-  const historyPart = historyPartOf(publishDays, rows, span, formatFilter, trafficSource, history)
+  const historyPart = historyPartOf(
+    publishDays,
+    historyWindows,
+    rows,
+    span,
+    formatFilter,
+    trafficSource,
+    history,
+  )
```

**Remediation brief**

- **Design intent:** a video's counted days (`countedDaysOf`) are the days of the span its history is read over. `listVideos` works them out once to start the history read in the background, and `historyPartOf` needs the same range per row to add up reach (`videoReachOf`, whose third argument is `DateRange | null`).
- **Full surface:** `apps/api/src/video-list.ts:447-461`, `:478`, `:704`. `historyPartOf` has one caller.
- **Must preserve:** `publishDays` stays a parameter, since `newestHistoryAverageOf` reads it at `:467`; `span` stays, since `'afterPublish' in span` picks the average; a video with no counted days still passes `null`. `apps/api/src/video-list.test.ts` and `apps/api/src/video-history.test.ts` pin the rows.
- **Do not touch:** `publishDaysThrough` and its three calls (Minor).
- **Proof:** `pnpm exec vitest run apps/api/src/video-list.test.ts apps/api/src/video-history.test.ts` green before and after; `git grep -n countedByVideo apps/api/src/video-list.ts` prints two lines now and none after.

### 5. Comment hygiene — LOW (aggregated)

- `scripts/lib/with-env.mjs:92-93` — "all but the walk, which only runs here." → "all but the walk, which CI and the images never run." (`cold-cache-walk-cli.ts:18-20` tells the reader to run it bare against a local API.)
- `scripts/lib/with-env.mjs:117-118` — "the migration reads no env file, so a stray extension file never stops `pnpm migrate`." → "the migration and the walk read no env file, so a stray extension file stops neither."
- `scripts/lib/local-env.mjs:12-13` — "(the migration and the extension's staging build)" → "(the migration, the extension's staging build and the staging walk)". Outside the diff, the same list the branch updated in five other places.
- `apps/api/src/cold-cache-walk-cli.ts:4-5` — "It holds no database credential and stores no credential" → "It reads no database credential and stores no credential". Through the root script the wrapper hands every `.env.example` name to the profile's command (`scripts/with-env.mjs:54-69`), so the walk's environment holds `MIGRATION_DATABASE_URL`, which the walk never reads.
- `apps/api/src/cold-cache-walk.ts:344` — "the root script sets staging's Access token from the secrets repo" → "run from the repository root, where the root script sets staging's Access token from the local env (the secrets repo, or the root .env)". The README already says both sources.
- `apps/api/src/cold-cache-walk.ts:348-349` — "always sets the token from the secrets repo" → "sets the token from the local env".

## Needs Further Investigation

### A. Whether the walk's Enter prompt and Ctrl-C pass through `sops exec-env` — one real run confirms it

The wrapper's own two hops inherit stdio and forward SIGINT and SIGTERM (`scripts/lib/run-child.mjs`), and a mirror of the chain without `sops` delivered a piped line to a prompt and left no process after an interrupt. The `sops exec-env` hop was not run. PR #226 says the before walk ran through `pnpm cold-cache-walk` with the cache not cleared, which does not say whether the prompt was answered through the chain. Confirm on the after walk: press Enter at the clear prompt, and on another run press Ctrl-C there and check that no `node` or `pnpm` process is left.

## Reviewed and Dismissed

- **A list answer changes.** `uploads` is one `const` from the uploads read, never filtered or reordered before its uses. A repeated video id would resolve differently now (the map is last-wins before the filter, where base filtered first), but the uploads read keeps one item an id (`packages/youtube-gateway/src/reads/uploads.ts:164`). `video-list.test.ts`, unchanged, is green.
- **`pacificDayOf` changes a day, or reads its format before it is built.** 78,863 comparisons, 0 mismatches. `days.ts` calls nothing at module load, and no import cycle reaches it.
- **The bound fails for a creator with revenue consent.** In the repro's two windows it holds: 16 to 18 ms and 56 to 60 ms. Only the year of rows breaks it (finding 1).
- **The timing test should run in CI.** creator-analytics#1037 story 29 says no timing test in CI.
- **The repro belongs in `docs/reviews/stillstats-218/repro/`.** `fd8cbbe6` put it beside the epic's other repros on purpose. This review's own repros are in this ticket's folder.
- **`pnpm cold-cache-walk` needs `MIGRATION_DATABASE_URL`, which the walk never reads.** Every profile checks every `.env.example` name by design; an empty value counts as arrived. Only the header's wording is off (finding 5).
- **A relative `--out` lands somewhere else.** Settled by experiment: the repository root, from any folder, through the root script.
- **The token reaches another origin.** Every near miss fails closed, and the fetch does not follow redirects.
- **The `(stillstats#218)` notes in two comments are history notes.** `comments-must-be-load-bearing` asks a comment to name its issue.
- **`publishDays.get(upload.videoId) ?? null` is a dead fallback.** The type needs it: `Map.get` returns `undefined`.
- **`video-detail.ts`, `channel-summary.ts` and `upgrade-preview.ts` still read each publish day in a loop.** The PR says so, and the format fix already cut each read from about 35 µs to under 2 µs (a finder's measurement, this Mac).
- **`.env.example:4`, "the values the wrapped commands read, and no other".** The walk's cookie comes from the shell by design, and the CLI header says no env file holds one.
- **The new `with-env` and `local-env` tests restate the code.** Both are red at base and mirror the other two profiles' tests.

## Minor / nits

- `AGENTS.md:7` says the per-ticket flow covers #1037 and "every epic that starts after that day", while line 11 gives it to every epic without an epic branch. An epic that starts on 2026-12-04 itself is only covered by line 11.
- `packages/api-types/src/days.ts:74`: the format is declared below the function that reads it, while the file's other constant, `dayMs`, is at the top. It is also built whenever the package is imported, the extension's popup included; whether the bundlers drop it where unused was not checked.
- `publishDaysThrough` runs up to three times in one request for a window after publish (`video-list.ts:155` twice, `:289`), and `publishDays` beside `publishedDays` is easy to misread.
- `refusalOf` (`cold-cache-walk.ts:234-246`) still says to set the two token names when the gate held the token back from a near-miss target such as a trailing dot or another port.
- `pnpm cold-cache-walk` typed inside `apps/api` runs the package's bare script, with no wrapper and no token. The CLI header says "From the repository root"; the usage line does not (finding 5 adds it).
- The repro sorts `Number.NaN` for a missing `Server-Timing` header, so one missing header among five could leave a real number in the middle. The middleware always sets it.
- The repro's last28 case serves rows of zeros: the fake answers a calendar range only from a `rangeMetrics` entry, and the fixture has none. With one, last28 measured 16 to 18 ms.

## Test quality

Tests added: 2 (`cold-cache-walk.test.ts`, `with-env.test.mjs`), changed: 1 (`local-env.test.mjs`), plus 1 repro outside the suite. Green against `$BASE`: 0. Removal tests: 0. Tautology shapes: 0. Each of the three is red at base on a real assertion or on the profile lookup's own error. The staging-only test needs near-miss targets to hold its rule against a looser gate (finding 3). The repro is red at base and green at HEAD, states its limits and its human step, and needs the two limits finding 1 adds.

## Before opening the PR

- **CI readiness:** PR #226 is open and green on `29af5b1d`. Lint, typecheck and `check:private` pass locally.
- **Commit hygiene:** this doc and the two files under `docs/reviews/stillstats-218/repro/` are untracked; commit them as `stillstats#218 pre-PR review 1`. `biome check` passes on the folder. Nothing else is uncommitted.
- **Likely reviewer asks:** the after walk on staging, first365 above all; the corrected first365 row in the PR table; the number of the split ticket.

## Verdict

Ready with follow-ups. The code can merge as it is. Before the merge, land two text edits in this PR: the repro's limits and the PR table's first365 row (finding 1, with its split ticket filed), and the branch test in `AGENTS.md` (finding 2), since this PR is what switches that test on. Findings 3 to 5 are LOW and can ride in this PR or follow it.

## Remediation, 2026-12-04

| Finding    | Commit                                                                                                                 | Proof                                                                                                                                                                                                                                                             | Comments added | Verify verdict                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------ |
| 1 (MEDIUM) | `f58e930c` stillstats#218 pre-PR review 1 finding 1: the speed repro bounds 28 days of rows only, and says so          | stays red by design: `video-list-speed-first365.test.ts` gave `expected 243.1 to be less than 100` on this branch; the repro header now states that limit. PR #226's table corrected, and the remaining cost filed as stillstats#227 under creator-analytics#1037 | 0              | fixed                                      |
| 2 (MEDIUM) | `163e1160` stillstats#218 pre-PR review 1 finding 2: the in-flight branch test names the tracker that numbers the epic | executed: `git branch -a --list '*creator-analytics-6-*'` prints 2 lines and `'*stillstats-6-*'` prints 0; the documented command now reads with the epic's tracker                                                                                               | 0              | fixed                                      |
| 3 (LOW)    | skipped                                                                                                                |                                                                                                                                                                                                                                                                   |                | deferred: LOW, by design (eng-pipeline#34) |
| 4 (LOW)    | skipped                                                                                                                |                                                                                                                                                                                                                                                                   |                | deferred: LOW, by design (eng-pipeline#34) |
| 5 (LOW)    | skipped                                                                                                                |                                                                                                                                                                                                                                                                   |                | deferred: LOW, by design (eng-pipeline#34) |

Both fixes are prose, proved by execution or by reading the code they describe, so no verify agent ran.

### Known regressions, deferred

None.

### Rework briefs

None.
