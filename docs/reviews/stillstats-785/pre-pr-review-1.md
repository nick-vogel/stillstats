# Pre-PR review: stillstats#785 Balance CI shards by duration (adversarial)

**Branch:** `stillstats-785-balance-shards` vs `origin/main` (merge-base `6395b5204643e4522a23188eba19bf5d6c427372`, "Merge pull request #784 from nick-vogel/stillstats-671-settings-truth")
**Reviewed at:** HEAD `d524039155463e20cff7a28dd9e55e468e6dd71e` (Merge branch 'stillstats-785-postgres-beside-setup' into stillstats-785-balance-shards) + 0 files with uncommitted changes, 44 files total, +18056 / −17026
**Reviewed against:** [stillstats#785](https://github.com/nick-vogel/stillstats/issues/785), AGENTS.md, the testing and public repository rules, the global review rules and ADRs 0002 and 0010
**Date:** 2026-12-27
**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                  | Method                                                                                                                                                                        | Result                                                                                                                                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout               | Checked origin, loaded instructions, commit objects, diff, callers and status.                                                                                                | Clean start in Stillstats. Reviewed the whole stack against main.                                                                                                                                                           |
| App and package suite  | Ran `pnpm test` with the repository's Postgres harness.                                                                                                                       | All 353 files passed. 8,895 passes and two expected failures. Node 24.16.0 emitted an engine warning because the repository requires at least 24.22.1 within Node 24.                                                       |
| Tooling                | Ran `pnpm lint`, `pnpm typecheck`, `pnpm test:tooling` and `pnpm test:evals` on Node 24.22.1.                                                                                 | Passed with lint warnings. 300 tooling and 133 eval tests passed.                                                                                                                                                           |
| 1. Default matrix      | Compared the sorted union of ten separate Vitest file lists with unsharded discovery and checked each partition against reversed input.                                       | Held. 353 files exactly once.                                                                                                                                                                                               |
| 2. Production matrix   | Repeated with the workflow's three directory filters across eight shards.                                                                                                     | Held. 221 files exactly once.                                                                                                                                                                                               |
| 3. Test split          | Compared sorted runtime test names with multiplicity from a temporary copy of the two base suites and the 14 current files using `--no-static-parse`.                         | Held. Same 1,121 cases, including 57 in each event file.                                                                                                                                                                    |
| 4. Static discovery    | Ran default `vitest list` for card changes on both revisions and across HEAD.                                                                                                 | Broke. Four empty suites, finding 1.                                                                                                                                                                                        |
| 5. Required checks     | Compared both names with base and executed the aggregate shell for all 64 success, failure, skipped and cancelled triples.                                                    | Held. Only three successes together passed.                                                                                                                                                                                 |
| 6. Database timing     | Parsed the three shared start and wait steps. Ran the shell with a Docker stand-in, shortened sleeps, two failed pulls, late success, failed launch and failed log retrieval. | Held. Waited until readiness or failed after 120 misses. This exercised the shell, not a hosted runner.                                                                                                                     |
| 7. Flag routing        | Ran the production step with the checked-in file and an all-off copy.                                                                                                         | Held. The former exported matching JSON and enabled the rerun. The latter did neither.                                                                                                                                      |
| 8. Shuffle             | Ran the API type tests serially in shard 1 of 2 with two seeds, cache disabled and only database setup removed. Compared the base and branch configurations.                  | Broke. The seed no longer changed file order, finding 2.                                                                                                                                                                    |
| 9. Bad weights         | Reversed 358 paths including Unicode and inherited object names with invalid, zero and extreme weights. Tested empty input and 1, 2, 8, 10 and 400 shards.                    | Held. Identical partition in either order with no omissions or duplicates.                                                                                                                                                  |
| 10. Refresh failure    | Ran a scratch copy of the updater with no arguments, no times, and a failed second log fetch after a good first fetch.                                                        | Held. Each exited nonzero and left the old table byte-identical.                                                                                                                                                            |
| 11. Refresh arithmetic | Fed synthetic regular and production log lines for two and three runs through the updater.                                                                                    | Broke. The even median and cutoff both changed the written weights, finding 3.                                                                                                                                              |
| 12. Hosted timing      | Checked PRs #786, #787, #788 and #790 and the aggregate log for [run 52154844252](https://github.com/nick-vogel/stillstats/actions/runs/52154844252).                         | Not run to completion. All three inputs were cancelled and the aggregate failed. The replacement [run 52154845128](https://github.com/nick-vogel/stillstats/actions/runs/52154845128) still had pending jobs at inspection. |

**Overall:** Both matrices cover all their files and the split preserved the runtime test inventory. Three developer tooling problems remain. The timing target needs a completed green run on this head.

## Confirmed Issues

### 1. Listing tests fails on the four new card event files (LOW)

- **Location:** `apps/web/src/card-change-kit.ts:127,405` and the four `card-change-runs-*.test.ts` entry points at line 13.
- **Attribution:** Introduced. The base `apps/web/src/card-change.test.ts:1347,1612,1619` declared its suite and both parameterized tests locally. Searching the range for `describeRuns(` identifies `cb517ccc` (stillstats#785 split the two slowest test files and run the suite in eight shards).
- **Real-world trigger:** A contributor lists the available tests before selecting a case. CI executes these files successfully through runtime collection.

**Evidence**

Each entry point calls a helper, for example `describeRuns('switch', false)`. The actual `test.for` lives in another module.

**Failure mode**

The [Vitest CLI](https://vitest.dev/guide/cli#vitest-list) in the checkout (5.1.2) uses static discovery by default. The base card suite listed successfully. At HEAD both the filtered and repository-wide commands exit 1 with “No test suite found in file” for exactly those four files.

**Recommended fix**

Put a visible `describe` and `test.for` in each entry point. Export the event inputs, setup and playback from the kit so the four files differ only in their first event and saved state.

**Remediation brief**

- **Design intent:** One worker handles each file. The four disjoint sets should remain independently runnable, with the same cases discoverable during development.
- **Full surface:** `apps/web/src/card-change-kit.ts:127-412` and lines 8-13 of `apps/web/src/card-change-runs-switch-saved-off.test.ts`, `apps/web/src/card-change-runs-switch-saved-on.test.ts`, `apps/web/src/card-change-runs-window-saved-off.test.ts` and `apps/web/src/card-change-runs-window-saved-on.test.ts`. These are all callers.
- **Must preserve:** Keep the analytics mock, per-file revenue warmup, unmount and storage cleanup, both saved states, each first event, all lengths through three, exact runtime names, failure and recovery assertions. Keep the 78 other cases in `card-change.test.ts`. Check all 306 with `pnpm test apps/web/src/card-change`.
- **Do not touch:** Leave the app kit and the matrix split alone (attacks 1-3). Do not suppress empty-suite errors.
- **Proof:** `bash docs/reviews/stillstats-785/repro/list.sh` fails on HEAD and must list a test in every file after remediation.

### 2. A sharded run ignores a requested file shuffle (LOW)

- **Location:** `scripts/lib/shard-by-duration.mjs:45-65` and `vitest.config.ts:24`.
- **Attribution:** Introduced. The base configuration went straight from hook timeout to worker settings. Searching for `sequence: { sequencer` identifies `cfa84685` (stillstats#785 balance the shards by each test file's time). Searching for `sequencerFor(process.argv)` identifies `14758e21` (stillstats#785 keep the shard split exact with a bad time, and let the shuffle flag work).
- **Real-world trigger:** A contributor varies the seed to investigate order dependence in a single shard. The ordinary CI commands do not request a shuffle.

**Evidence**

`DurationSequencer extends BaseSequencer` implements only `shard`. The selector always chooses it when it sees `--shard`.

**Failure mode**

The [file shuffle option](https://vitest.dev/config/sequence#sequence-shuffle) selected a seeded file order with the base configuration. Seeds 1 and 2 started with sponsor report and year report metrics respectively. HEAD ran the same five files in the same order for seeds 1, 2 and 1, always starting with year report. This measures actual serial execution, independent of file listing order.

**Recommended fix**

Keep the duration partition independent of the seed. Select a seeded sort within that partition when file shuffle is enabled, using a stable initial ordering by project, path and pool. Delegate ordinary sorting to the base implementation. Distinguish file shuffle from test-only shuffle before Vitest normalizes the options.

**Remediation brief**

- **Design intent:** All runners must agree about membership even if their seeds differ. Only the execution order within a selected group should change.
- **Full surface:** `vitest.config.ts:24`, `scripts/lib/shard-by-duration.mjs:46-65`, and `scripts/lib/shard-by-duration.test.mjs:46-72`. Cover the combined flags, both shard spellings, explicit false and test-only shuffle.
- **Must preserve:** Retain unsharded Vitest defaults, per-project specifications, reproducible order for a repeated seed, the ordinary cached sort and the assignments used at `.github/workflows/ci.yml:100,156`. A sort failure must fail the run.
- **Do not touch:** Leave weight validation and path selection alone (attacks 1, 2 and 9).
- **Proof:** `bash docs/reviews/stillstats-785/repro/shuffle.sh` fails on HEAD. It uses `repro/shuffle.config.mts` to omit database setup and requires identical membership, different orders for the two seeds and a reproducible first order.

### 3. Refreshing durations selects the upper middle time and rounds before the cutoff (LOW)

- **Location:** `scripts/update-test-durations.mjs:41-44`.
- **Attribution:** Introduced. The base has no updater. Searching for `const median = (values)` identifies `cfa84685` (stillstats#785 balance the shards by each test file's time).
- **Real-world trigger:** A maintainer refreshes the table from two green runs, or a file takes just under two seconds. Only the scheduling estimate changes.

**Evidence**

```js
const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
const slow = [...times]
  .map(([path, seconds]) => [path, Math.round(median(seconds))])
  .filter(([, seconds]) => seconds >= 2)
```

**Failure mode**

For samples of 2 and 10 seconds the updater stores 10 instead of the midpoint of 6. It also writes a file measured at 1,999 ms as 2 seconds despite the under-two-second exclusion at line 4. A third sample of 4 seconds gives the correct odd median. Production reruns were excluded correctly.

**Recommended fix**

Sort numerically, average the two central values for even counts, filter on the unrounded median and then round retained entries to whole seconds.

**Remediation brief**

- **Design intent:** The checked-in table is an estimate derived from regular CI runs. Both matrices read it. A missing weight falls back to a short file.
- **Full surface:** The writer at `scripts/update-test-durations.mjs:41-49` owns both decisions. Check the contract at lines 1-5, reader at `scripts/lib/shard-by-duration.mjs:13-30,50` and refresh instructions at `docs/deploy.md:9`. No reader or schema change is needed.
- **Must preserve:** Single and odd counts, the exact two-second boundary, production exclusion, ANSI handling, sorted keys, final newline and the existing failure behavior. A failed log fetch must still exit before replacing the table.
- **Do not touch:** Keep the committed measurements until an actual refresh. Leave shard allocation alone (attacks 9 and 10).
- **Proof:** `bash docs/reviews/stillstats-785/repro/durations.sh` runs the writer in a temporary tree with sample logs. It fails on 10 versus 6 and also checks exclusion below two seconds.

## Reviewed and Dismissed

- held: 1. The ten regular partitions exactly matched unsharded discovery.
- held: 2. All 221 files selected by the production filters appeared once.
- held: 3. Runtime discovery matched all 1,121 base names with multiplicity.
- held: 5. Both required names survived and all 63 non-success combinations failed.
- held: 6. A late database became ready and a failed launch stayed red even when log retrieval failed.
- held: 7. Both production flag branches produced the expected step outputs.
- held: 9. Malformed or missing weights and reversed discovery preserved coverage.
- held: 10. Failed or empty input did not overwrite saved timings.
- not run: 12. The cancelled hosted run cannot establish the target of at most 170 seconds against the issue's 340-second median over 212 green runs. Local timing cannot substitute for that measurement.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 3 LOW. All three are follow-ups. No adversarial merge blocker. The required green checks and real CI timing evidence remain separate gates.
