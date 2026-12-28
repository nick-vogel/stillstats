# Pre-PR review: stillstats#831 A warm video list's in-process time on long windows

**Branch:** `stillstats-831-warm-video-list-in-process` vs `origin/main` (merge-base `b35c322f`, "Merge pull request #820 from nick-vogel/stillstats-799-site-walk-lines")
**Reviewed at:** HEAD `f1d51e44` ("stillstats#831 A history's partial days cost what the history holds, not the window's length") + 0 files with uncommitted changes, 0 untracked files, 2 files total, +18 / −2
**Reviewed against:** issue `nick-vogel/stillstats#831` (read via `gh`); issue `nick-vogel/stillstats#218` and its review `docs/reviews/stillstats-218/pre-pr-review-1.md` (the nearest precedent, same route and budget); `nick-vogel/creator-analytics#1037` story 29 and its Implementation Decisions ("No timing assertion runs in CI"); `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts`; `AGENTS.md`; the global rules in `~/.claude/rules/` and `~/.claude/docs/review/rules/`; the repo rules in `.claude/rules/` (`public-repository.md`, `testing.md`). No plan or spec doc names this issue. Fresh whole-branch review (`--fresh`), no prior review doc for this branch.
**Date:** 2026-12-28
**Reviewer:** 1 code-review agent + verify pass

## What was verified and how

| Check                                                                                   | Method                                                                                                                                                                                                                               | Result                                                                                                                                                                               |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public-repository privacy check                                                         | `pnpm check:private` and `pnpm check:private --range b35c322f..HEAD`, with the maintainer's list                                                                                                                                     | green (exit 0 for both)                                                                                                                                                              |
| Lint                                                                                    | `pnpm exec biome check apps/api/src/video-history.ts apps/api/src/video-history.test.ts`                                                                                                                                             | green, no fixes                                                                                                                                                                      |
| Typecheck                                                                               | `pnpm --filter ./apps/api typecheck`                                                                                                                                                                                                 | green (exit 0)                                                                                                                                                                       |
| Suites that reach `heldCountOf`                                                         | `pnpm exec vitest run apps/api/src/video-history.test.ts apps/api/src/video-list.test.ts apps/api/src/video-detail.test.ts apps/api/src/upgrade-preview.test.ts apps/api/src/sponsor-report.test.ts` (real Postgres globalSetup)     | green: 5 files, 308 tests. Includes the DB-backed "seam 1" history describes in `video-history.test.ts:392+`, which read `held` from `reach_history_days` through `readVideoHistory` |
| Base-checkout oracle (Phase 4.5)                                                        | Scratch `git worktree add` at `b35c322f` under the scratchpad, branch's `video-history.test.ts` copied in, `pnpm exec vitest run apps/api/src/video-history.test.ts`                                                                 | the new test is red at base: `expected 3098.038625 to be less than 500` (`video-history.test.ts:173`); the other 40 pass. Worktree removed                                           |
| Old vs new equivalence and cost                                                         | Node harness with verbatim copies of base and HEAD `heldCountOf`, `historyPartialOf`, `addDays`, `daysFrom` (scratchpad `bench.mjs`, written by the finder agent and re-run by the orchestrator) over 7 upload/history/window shapes | outputs identical in every shape. Timings in finding 3                                                                                                                               |
| `isDayText` rejects non-canonical days                                                  | read `packages/api-types/src/days.ts:19-23`                                                                                                                                                                                          | round-trips through `toISOString`, so `2026-02-30` is refused                                                                                                                        |
| Full `pnpm test`, `pnpm test:tooling`, `pnpm test:browser`                              | not run: the surface is two files in `apps/api/src/`, and every suite that imports them was run above                                                                                                                                | not run                                                                                                                                                                              |
| Production figures in the commit message (warm `/app/` on ~350-day custom ranges, n 24) | not run: needs production telemetry (`pnpm perf:pull` and the web analytics), which this review did not read                                                                                                                         | not verified                                                                                                                                                                         |

**Overall:** The change is correct: it counts the same days as before for every input a real writer produces, and it removes the cost that grew with the window's length (lifetime on 400 uploads and 120 history days: 990 ms of counting before, under 1 ms after). Two things should be settled before the PR opens. The new speed test puts a wall-clock assertion in the default suite, which the recorded "no timing assertion in CI" decision rules out and which #218 handled with a repro outside the suite. And the issue's acceptance asks for a reproducible seeded-channel measurement and a byte-for-byte answer check, neither of which the branch carries. One LOW cost-growth finding is follow-up material.

## Approach decisions

- **Speed bounds live in a repro, not the suite.** creator-analytics#1037 story 29 and its Implementation Decisions ("No timing assertion runs in CI: a timing test is slow and noisy, and the production numbers hold the budget"), applied to this route by `docs/reviews/stillstats-218/pre-pr-review-1.md` ("The timing test should run in CI" dismissed). Precedent: `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts` and `docs/reviews/stillstats-218/repro/video-list-speed-first365.test.ts`, each with a header naming its red commit, its run command and its `// Limits:`. #831's "a test that fails on today's code" is met by such a repro. Overturning this (a timing test in CI) is Nick's call, not the remediator's.
- **Day text is compared as strings.** The module already orders `YYYY-MM-DD` text with `<`/`>` (`readVideoHistory`'s span, `videoRangeOf`, the base loop's own bound), so the new `heldCountOf` follows the module's convention. No parse step is wanted.

## Confirmed Issues

### 1. The new speed test asserts wall-clock time in the default suite, against the recorded "no timing assertion in CI" decision — MEDIUM

- **Location:** `apps/api/src/video-history.test.ts:160-174`
- **Attribution:** introduced in `f1d51e44`. `git grep -n "performance.now()" -- 'apps/**/*.test.ts'` at HEAD finds it beside one other, `apps/api/src/upgrade-preview.test.ts:404`, a deadline test from `4b11d677` ("Stillstats, the first public commit") that bounds how long the route waits on a stalled Stripe, not how fast code runs.
- **Real-world trigger:** every CI run of `pnpm test`. No user path, so this rates as a standards finding: it departs from an approach recorded for this problem (`nearest-in-repo-precedent`) while the code that approach was recorded against, this route, is unchanged.

**Evidence**

```ts
test("counted days of any length cost what the history's days cost", () => {
  const history = new Set(daysFrom('2026-10-02', 3))
  const started = performance.now()
  const partial = historyPartialOf(
    { startDate: '1000-01-01', endDate: '9999-12-30' }, '2026-10-04', history,
  )
  expect(partial).toEqual({ days: 3, of: 3_287_181 })
  expect(performance.now() - started).toBeLessThan(500)
})
```

**Failure mode** — The test is honest: red at `b35c322f` (3,098 ms against 500) and green at HEAD (0.004 ms), with a 100x margin, so it is unlikely to flake. The defect is where it lives. The project chose, in creator-analytics#1037, that timing bounds stay out of CI, and #218's review held this route to it, keeping its 100 ms bound in `docs/reviews/creator-analytics-1037/repro/`. Landing this test makes the suite hold two answers to one question, and the next speed fix will copy whichever it finds first. Its `toEqual` assertion adds nothing: the three existing arithmetic tests (`:119`, `:133`, `:149`) and the newest-average tests (`:177+`) already pin the count, including held days on both sides of a counted range (finding the lower bound at `:133`, the upper bound in the newest-average windows that end before the history's newest day).

**Recommended fix** — Delete the test and its comment from `apps/api/src/video-history.test.ts` (lines 160-174). Its proof moves into finding 2's repro, which holds the speed bound on a seeded channel, kept out of the suite. When finding 2 is not worked, move this test as is to `docs/reviews/stillstats-831/repro/history-partial-speed.test.ts` instead, with a header in the shape of `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts:1-12`: why it is kept out of the suite, the copy-in run command, "Red on `b35c322f` (3,098 ms against 500)", and a `// Limits:` line saying it times one call of the arithmetic, not a list answer. Note the range ends on `9999-12-30` on purpose: on `9999-12-31` the base loop never ends, since `addDays` then returns `+010000-01-01`, which sorts before it.

**Remediation brief**

- **Design intent:** The suite holds behaviour; speed bounds live in per-ticket repros under `docs/reviews/<ticket>/repro/`, copied into `apps/api/src/` to run, because creator-analytics#1037 keeps the commit stage fast and free of noisy failures and lets production numbers hold the budget.
- **Full surface:** `apps/api/src/video-history.test.ts:160-174` (the test and its two comment lines). Nothing else in the suite times code.
- **Must preserve:** every other test in `apps/api/src/video-history.test.ts`, in particular `:119`, `:133`, `:149` (the partial-days arithmetic) and `:177-290` (the newest average, whose windows end before the history's newest day and so exercise the new `day <= range.endDate` filter). `apps/api/src/upgrade-preview.test.ts:404-410` stays: it is a deadline test.
- **Do not touch:** `apps/api/src/video-history.ts:84-90`, the fix itself (see Reviewed and Dismissed, string comparison).
- **Proof:** `git grep -n "performance.now()" -- 'apps/**/*.test.ts'` lists only `apps/api/src/upgrade-preview.test.ts` after the fix. `pnpm exec vitest run apps/api/src/video-history.test.ts` stays green with 40 tests.

### 2. The issue's reproducible seeded-channel measurement and byte-for-byte answer check are not in the branch — MEDIUM

- **Location:** branch-wide: `git show --stat f1d51e44` touches only `apps/api/src/video-history.ts` and `apps/api/src/video-history.test.ts`; no `docs/reviews/stillstats-831/` existed before this review.
- **Attribution:** introduced (an acceptance gap of this branch). #831's first and third checkboxes: "The cause is found and named, with a measurement that reproduces the slow case locally (a seeded channel of the size and shape that triggers it)" and "Existing list answers (rows, order, totals, page count) stay byte for byte the same for the seeded channel and the existing fixtures."
- **Real-world trigger:** the PR closes #831 and its reviewer, or the next speed ticket, cannot rerun the commit message's "a seeded channel of 400 uploads and 120 history days took about 150 ms warm on last28, 560 ms on last365 and 2,000 ms on lifetime ... now 40 to 100 ms". No user path: rated MEDIUM because it is the issue's own acceptance, so the PR cannot honestly close it without it.

**Evidence** — The commit message states the seeded-channel figures; no seeder, repro or harness producing them is committed (`git ls-files docs/reviews | grep 831` is empty). The existing fixtures half of criterion 3 is met: `video-history.test.ts`'s DB-backed seam-1 describes and `video-list.test.ts` pass unchanged. The function-level equivalence is also shown by this review's harness (identical outputs over 7 shapes). The seeded-channel half has no evidence.

**Failure mode** — The measurement the cause rests on lives only in prose. A later change to the list's history path has nothing to rerun, and the PR's claim of an unchanged answer for the triggering channel is unverified.

**Recommended fix** — Add `docs/reviews/stillstats-831/repro/video-list-history-speed.test.ts`, mirroring `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts` (fake Google uploads, `startApi`, `signIn`/`connect`, one cold read then five warm, median of the `Server-Timing` total via `timingOfServerTiming` from `apps/api/src/cold-cache-walk.ts`) and seeding the history as the seam-1 describes in `apps/api/src/video-history.test.ts:392+` do (`subscribeOwner`, rows written straight into `reachHistoryDays` and `reachHistory`). Shape: 400 uploads, 120 history days, a paid owner. Windows: `last28`, `last365`, `lifetime`, and a custom range of about 350 days. Bound: 100 ms median warm in process, #218's figure. Header: kept out of the suite (creator-analytics#1037 story 29), the copy-in run command, the red figures on `b35c322f` and the green ones at the fix, and `// Limits:` (fake Google on the test machine, not the production box's CPU; no channel larger than the seed). For criterion 3, have the repro write each window's JSON answer body to the folder named by an env var such as `REPRO_ANSWERS_DIR` when it is set, run it once in a scratch worktree at `b35c322f` and once at the fix, and record in the PR body that `diff -r` of the two folders is empty.

**Remediation brief**

- **Design intent:** A speed ticket's proof is a repro a reviewer reruns, red on the base and green on the fix, outside CI. #831 asks that the triggering channel's answers stay byte for byte, so the same repro that times the list also captures its answers for a before/after diff.
- **Full surface:** new file `docs/reviews/stillstats-831/repro/video-list-history-speed.test.ts`; the PR body (figures, `diff -r` result). No production code changes.
- **Must preserve:** `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts` and `docs/reviews/stillstats-218/repro/*` unchanged. Emails the repro signs in with must be unique across test files (see the comment at `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts:20-21`: two files signing in the same emails deadlock on the unique email index).
- **Do not touch:** `apps/api/src/video-list.ts` and the #218 no-rebuild path (#831: "stay as they are unless the cause is in them").
- **Proof:** `cp docs/reviews/stillstats-831/repro/video-list-history-speed.test.ts apps/api/src/ && pnpm exec vitest run apps/api/src/video-list-history-speed.test.ts; rm apps/api/src/video-list-history-speed.test.ts` is green at HEAD (Docker running), and red in a scratch worktree at `b35c322f` on at least `last365` and `lifetime`.

### 3. Counting now costs the whole history per call, so short windows after publish get slower once the history is much longer than the window — LOW

- **Location:** `apps/api/src/video-history.ts:84-90`, reached three times per upload: twice in `historyPartialOf` (`:104`, `:110`) and once in `qualifiesForNewestAverage` (`:141`)
- **Attribution:** introduced in `f1d51e44`. The base loop cost the range's days (`git show b35c322f:apps/api/src/video-history.ts | sed -n 84,90p`); the new one costs `held.size`.
- **Real-world trigger:** a paid channel with years of stored history opening the video list in a window after publish (`first7`). For those windows `readVideoHistory` loads every held day from the oldest upload's publish day to the newest window's end (`video-history.ts:221-236`, windows built at `video-list.ts:551-556`), so `held` is the whole history. History starts at most 30 days before the reporting job (`apps/api/src/upgrade-preview.ts:29`, `historicalReportsDays`) and grows a day a day, so no channel is near the crossover today. **LOW, capped:** a performance cost of a few milliseconds that only appears with about two years of history. Upgrade to MEDIUM if any channel holds more than about 800 history days, check via a read-only `select channel_id, count(*) from reach_history_days group by 1 order by 2 desc limit 5` on production (Nick runs it).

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

**Failure mode** — Measured with the scratchpad harness (verbatim base and HEAD functions, `historyPartialOf` plus one `heldCountOf` per upload, mean of 3 runs after warm-up, one machine, outputs identical in every row):

| Shape                               | Base      | HEAD                                |
| ----------------------------------- | --------- | ----------------------------------- |
| lifetime, 400 uploads, 120 held     | 990 ms    | 0.8 ms                              |
| last7, 400 uploads, 120 held        | 4.9 ms    | 1.0 ms                              |
| last7, 400 uploads, 1,100 held      | 5.0 ms    | 7.8 ms                              |
| last7, 5,000 uploads, 1,100 held    | 62 ms     | 104 ms                              |
| last28, 5,000 uploads, 1,100 held   | 263 ms    | 105 ms                              |
| last7, 5,000 uploads, 3,000 held    | 61 ms     | 249 ms (520 ms on the finder's run) |
| lifetime, 5,000 uploads, 1,100 held | 11,012 ms | 76 ms                               |

The windows here are calendar-shaped stand-ins for a 7- or 28-day range per upload; the list's `first7`/`first28` ranges have the same length. On every realistic shape today HEAD is faster. The cost is O(uploads × history) on every window, which only grows.

**Recommended fix** — Follow-up ticket, not a PR gate. Count by bisecting a sorted copy of the held days, built once per held set, so each call costs O(log history):

```ts
const sortedHeldOf = new WeakMap<ReadonlySet<string>, string[]>()

function heldCountOf(range: DateRange, held: ReadonlySet<string>): number {
  if (range.endDate < range.startDate) return 0
  let days = sortedHeldOf.get(held)
  if (!days) {
    days = [...held].toSorted()
    sortedHeldOf.set(held, days)
  }
  return firstAfter(days, range.endDate) - firstAtOrAfter(days, range.startDate)
}
```

with `firstAtOrAfter`/`firstAfter` as plain lower/upper-bound binary searches over the string array.

**Remediation brief**

- **Design intent:** `held` is built once per request (`readVideoHistory`) or once per comparison (`upgrade-preview.ts` `daysBetween`) and read per upload, so per-call work should not scale with the history. Counts must equal today's for canonical `YYYY-MM-DD` input.
- **Full surface:** `apps/api/src/video-history.ts:84-90` only; callers unchanged (`:104`, `:110`, `:141`; `apps/api/src/upgrade-preview.ts:79`, `:88` through `qualifiesForNewestAverage`).
- **Must preserve:** a backwards range counts 0 (the guard line); the count for any canonical range equals the base loop's; `apps/api/src/video-history.test.ts` and `apps/api/src/upgrade-preview.test.ts` green. The WeakMap cache assumes a held set is never mutated after its first read: `readVideoHistory` and `daysBetween` both build fresh sets, and a test that reuses and then mutates one would read stale counts, so the remediator greps `apps/api/src/*.test.ts` for `.add(` on a set passed as `held` first. `upgrade-preview.ts:87` builds a fresh `heldThen` per upload, so there the cache sorts once per upload (O(h log h) against today's O(h)), small since that history starts at most 60 days before the first download; name that in the commit.
- **Do not touch:** `apps/api/src/sponsor-report.ts:74-82` (`historyDaysOf`), see Minor.
- **Proof:** rerun the harness shapes above (copy the base and fixed functions into a node script) and show `last7, 5,000 uploads, 3,000 held` at or under base with identical outputs.

### 4. The commit message's measured figures name no statistic or run count — LOW

- **Location:** commit `f1d51e44` message, paragraphs 1 and 2
- **Attribution:** introduced in `f1d51e44`.
- **Real-world trigger:** the message becomes part of the public history and the PR reads from it. `measured-claims`: each figure is scoped to its set and says what it is.

**Evidence** — "took about 150 ms warm on last28, 560 ms on last365 and 2,000 ms on lifetime ... now ... 40 to 100 ms on every window" (no statistic, no number of runs). "Production's warm /app/ answers on custom ranges of about 350 days took about 1 s (n 24 since 2026-12-05)" (an n, but no statistic: median, p75 or mean of 24). The inferred tie to the 850 ms requests is correctly marked as inferred.

**Failure mode** — A reader cannot tell whether "about 1 s" is a p75 of 24 or a median, and so cannot compare it with the issue's figures (1,143 ms at p75, n 72). Not verified against production here.

**Recommended fix** — In the PR body, give each figure its statistic: the local ones as "median of 5 warm answers" from finding 2's repro, the production one as "p75 (n 24)" or "median (n 24)" per the read it came from. The branch is not pushed (`git ls-remote origin stillstats-831-warm-video-list-in-process` is empty), so the commit message may also be reworded before the first push, without a force push; that is optional.

**Remediation brief**

- **Design intent:** every measured number names its set, its statistic and its n.
- **Full surface:** the PR body; optionally the `f1d51e44` message before the first push.
- **Must preserve:** the "inferred" wording on the tie to the 850 ms requests.
- **Do not touch:** code.
- **Proof:** read the PR body: every figure carries a statistic, and each percentile its n.

### 5. Comment hygiene — LOW (aggregated)

Pre-existing, untouched (both since `4b11d677`, "Stillstats, the first public commit"), in the module this branch edits, so `leave-the-code-better` puts them on this path:

- `apps/api/src/video-history.ts:281-282` — two `/**` openers above `videoRangeOf` → delete line 281.
- `apps/api/src/video-history.ts:292` — `countedDaysOf`'s doc starts mid-sentence ("day, or in a calendar window or lifetime the range's days ...") → "The days a video's history counts: in a window after publish, its whole window from its publish day, or none before it has one; or in a calendar window or lifetime the range's days from the later of its first day and the publish day, as the video screen counts them."

## Needs Further Investigation

### A. Whether this cost is what made production's 289 slow warm list requests slow — a post-release read of the request timings

The commit ties it by inference, and says so: the request timings carry no window. The issue notes every slow request made "the default window's reads", which are named by kind and so would also cover a custom range. Confirm after release: `pnpm perf:pull --from <release day> --to <release day + 7>` shows the 750 to 1,034 ms in-process cluster of warm `GET /api/channels/:channelId/videos` gone. If it persists, the cause is elsewhere and #831 stays open. Not a PR gate.

## Reviewed and Dismissed

- **String comparison miscounts non-canonical days** (`video-history.ts:86-87`). `held` comes from the Postgres `date` column (`reach_history_days.day`), which reads back as `YYYY-MM-DD` text, shown by the base `held.has(addDays(...))` matching and by the DB-backed seam-1 tests passing on both versions, or from `addDays` in `upgrade-preview.ts`. Range bounds come from `isDayText`-checked custom ranges (round-trip, so `2026-02-30` is refused), `addDays`, and publish days. A divergence needs `2026-02-30`-style text, which only a manufactured input produces. The module already compares day text as strings.
- **Backwards ranges.** Both versions count 0; `dayCountOf` is unchanged.
- **Duplicates.** `held` is a `Set`.
- **The newest-average path changed behaviour.** Same counts; the newest-average tests at `video-history.test.ts:177+` pass, and they fail without the `<= endDate` half of the filter.
- **The test's expected `of: 3_287_181` comes from the code under test.** It was checked independently (Python `(date(9999,12,30) - date(1000,1,1)).days + 1`). Finding 1 is about where the test lives, not its oracle.
- **The new test flakes.** 0.004 ms against 500 ms. Not flaky; see finding 1 for the actual objection.
- **Half-fix: `sponsor-report.ts:74-82` keeps the day-by-day walk.** It runs once per sponsor-report window of one video, not per upload on the list, so its cost is bounded by the window. Not on #831's path.
- **`upgrade-preview.ts` got slower.** Its `held` starts at most 60 days before the first download, and `heldThen` is already built day by day per upload, so the new O(held) count changes nothing asymptotically.
- **Request timings gain an id, or ADR 0025 / the #218 no-rebuild path changed.** Untouched by the diff.

## Minor / nits

- `apps/api/src/sponsor-report.ts:74-82` (`historyDaysOf`) duplicates `heldCountOf` plus `dayCountOf`. It is outside this branch's path, so it belongs in an issue if wanted, not this PR.

## Test quality

Tests added: 1 (`video-history.test.ts:162`). Green against `b35c322f`: 0 (red at base, 3,098 ms against 500). Tautology shapes found: 0. Removal tests: 0. The one test is a wall-clock bound in the default suite, which finding 1 moves out.

## Before opening the PR

- **CI readiness:** typecheck, lint, privacy check (tree and range) and the five suites that reach the change are green. Run the full `pnpm test` before the push, per `docs/merge-rules.md`.
- **Commit hygiene:** the tree is clean apart from this review doc. Findings 1 and 2 add or move files only under `docs/reviews/stillstats-831/` and the test file.
- **Likely reviewer asks:** the seeded-channel repro and its before/after figures (finding 2); whether the 850 ms cluster is gone after release (A); the cross-family review and adversarial pass #831 requires.

## Verdict

**Ready with fixes, not as is.** The code change is correct and can stay as written. Before the PR opens: finding 1 (move the timing test out of the suite, per the recorded decision) and finding 2 (the seeded-channel repro and the byte-for-byte answer diff #831 asks for). Finding 4 is settled in the PR body. Finding 3 is a follow-up ticket, unless the production query in its cap shows a channel past about 800 history days. Finding 5 is one batch commit.

## Remediation — 2026-12-28

| Finding       | Commit                                                          | Proof                                                                                                                                                                                                                                                                                                                                                                    | Comments added                                                                                                                                          | Verify verdict                   |
| ------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 1 (MEDIUM)    | `624931ea` the speed test timed code in the default suite       | removal, proved by command: `git grep -n "performance.now()" -- 'apps/**/*.test.ts'` lists only `upgrade-preview.test.ts` (and a comment in `request-timing.test.ts:274`); `pnpm exec vitest run apps/api/src/video-history.test.ts` 40 passed                                                                                                                           | 0                                                                                                                                                       | proved by execution              |
| 2 (MEDIUM)    | `2650cd96` the seeded-channel measurement was not in the branch | red→green: the copy-in command in the repro's header. Red with `b35c322f`'s `video-history.ts` swapped in (last365, lifetime and custom 128 to 249 ms medians over 3 runs; last28 passes), green at `f1d51e44` on 2 of 3 alternated runs and on a 4th; the 3rd read 124 ms on last365 once. `diff -r` of the answer folders written at both: empty over all four windows | 26, all the repro's header and the copied unique-email constraint, in the shape of `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts` | proved by execution              |
| 3, 4, 5 (LOW) | — deferred                                                      | —                                                                                                                                                                                                                                                                                                                                                                        | —                                                                                                                                                       | not worked this round (LOW tail) |

Suites after the round: `pnpm test` 361 files, 8421 passed, 2 expected fail; `pnpm typecheck` green; `node lint/test-limits.mjs` green. `biome check .` fails on 21 diagnostics in files this round did not touch (`useMathMinMax` in `apps/api/src/upgrade-preview.ts` and others, older repros, and this doc's table formatting), under the lockfile's Biome 2.6.10; both changed files pass `biome check` on their own.

The repro's bound is load-sensitive: at a load average near 100 the fix read 113 to 157 ms on every window. Rerun it on a quiet machine.

### Known regressions, deferred

None.

### Rework briefs

None.

### Approach decisions (remediation 1)

- **A speed repro also captures the answers for the byte-for-byte check.** With `REPRO_ANSWERS_DIR` set it writes each window's last answer body, the channel's UUID replaced with `CHANNEL`, so two runs on different commits diff clean. The base run swaps the base's `apps/api/src/video-history.ts` into the worktree rather than checking out a scratch worktree, which holds only while the branch changes no other production file (`git diff --stat b35c322f HEAD -- apps packages`).
