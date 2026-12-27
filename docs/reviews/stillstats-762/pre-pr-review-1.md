# Pre-PR review of stillstats#762, Shorts shelves

**Branch:** `stillstats-762-shorts-shelves` vs `origin/main` (merge-base `2b0db372`, Merge pull request #754 from nick-vogel/stillstats-722-date-range-bar)  
**Reviewed at:** HEAD `605f98fafca64e42cdefb3ff1f1c40d2f34255cf` (Merge remote-tracking branch 'origin/main' into stillstats-762-shorts-shelves), 0 uncommitted files, 0 untracked files, 24 files total, +801 / −88  
**Reviewed against:** [stillstats#762](https://github.com/nick-vogel/stillstats/issues/762), [epic #760](https://github.com/nick-vogel/stillstats/issues/760), CONTEXT.md, ADRs 0003, 0004, 0008, 0016 and 0025, AGENTS.md and the review and repository rules. Fresh review. No earlier ticket review or separate plan found.  
**Date:** 2026-12-26  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check             | Method                                                                                                                                                                                                                 | Result                                                                                                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope             | Checked origin and instructions, local merged refs, diff from the merge base through the working tree, status and commit messages. Read both issues and checked the epic's children.                                   | Both issues require home and search. The other child covers four different pages.                                                                                                      |
| Toolchain         | Installed workspace dependencies, targeted typechecks and the extension suite including its build tests. Repeated the affected suites and typechecks on Node v24.22.1 after the initial local v24.16.0 engine warning. | Extension and api-types typechecks passed. No missing workspace output.                                                                                                                |
| Tests             | Ran Vitest for apps/extension, packages/api-types and apps/api/src/flags.test.ts with a temporary config retaining the two-worker limit and WXT inlining, omitting database global setup.                              | 1,389 passed across 47 files on v24.22.1. No infrastructure started. Full database suite, live Chrome and Firefox checks, and persistence through a real browser restart were not run. |
| Static checks     | `pnpm lint`, Biome on all 21 changed TS and JSON files, `pnpm flags check`, `git diff --check origin/main`                                                                                                             | Passed. Repository lint reported 101 warnings and 3 informational diagnostics. Changed files passed cleanly. Both flag files have all three values and the new flag is off in both.    |
| Public repository | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD` with the local list, plus fixture comparison                                                                                                   | Both scans passed. The separate comparison found three added lines copying creator IDs (3).                                                                                            |
| Feed routing      | Counted inner tiles, wrappers and links in the saves. Ran the real feed watcher with a saved search shelf inserted in the saved home grid.                                                                             | Search has 15 inner tiles and 15 wrappers. Two owned Shorts occur once each inside the wrappers. Home has no saved shelf. The routing check failed (1).                                |
| Release change    | Advanced the test clock two hours, then navigated with the same watcher and the real background flag cache. Also observed an idle tab through the next mutation.                                                       | One stale pill and one extra shown event on the new page (2).                                                                                                                          |
| Test audit        | Substituted individual base modules using git show and temporary transforms. Used inert return values for the missing flag reader and cache. Read all changed tests for removal, self-fulfilling and copy assertions.  | Six of 38 new cases passed against the old feed (4). The other 32 failed assertions, as did the changed registry expectation. No full base checkout under this review route.           |
| Isolation         | Compared the extracted store with the old install hold and traced message dispatch, permission checks, public page reads and the flag registry.                                                                        | No change to install storage names or transaction handling, required permissions or the shared calculation of figures. No shared pure computation changed.                             |

**Overall:** The saved search page shows the right two Shorts and reuses the page's uploads. The home route omits shelves, and an expired release decision can draw and report a pill on a new page. Resolve all four findings before opening the PR.

## Approach decisions

- Reuse the feed's table of tile kinds for home, with a saved home shelf to establish the markup. Keep matching in the browser through the existing public page reads.
- Separate a pending refresh from permission to draw a new pill. Keep the background's shared cache and the watcher's existing pass scheduling.
- Use the fixture helpers for ownership examples, and pair negative checks with positive evidence that the flag path ran.

## Confirmed Issues

### 1. The home feed never considers a Shorts shelf — MEDIUM

- **Location:** `apps/extension/src/surfaces/feed.ts:79-101`
- **Attribution:** Introduced scope gap. The base mapped home to `lockups(homeFeedIn)`. The first addition of `shelfShorts` in `git log -S'shelfShorts' 2b0db372..HEAD` is `7c38fa34` (stillstats#762 show the engaged views pill on my Shorts in the Shorts shelves of search, behind the flag). It registers the new kind only for search.
- **Real-world trigger:** A creator with YouTube access opens home with the release enabled and their own Short in a shelf.

**Evidence**

```ts
// No Shorts shelf: the save of the home feed holds none, so its markup there is not known.
'/': { container: homeFeedIn, kinds: [lockups] },
```

**Failure mode**  
The home kind looks for ordinary lockups with watch links. The separate Shorts surface handles a channel tab and player only. In the routing repro, the creator's regular tiles retained their pills and the other Short stayed bare, but the owned Short had zero pills instead of one. The transplanted shelf proves the routing gap. It cannot establish the live home markup.

**Recommended fix**  
Obtain a sanitized home save containing a shelf. Register the shelf kind alongside home lockups if the markup matches, otherwise give it the selectors the save demonstrates. If home is being deferred, get the ticket and epic scope changed explicitly before treating search alone as complete.

**Remediation brief**

- **Design intent:** Both pages match the connected channels' uploads locally. A single release flag controls the new places. Ordinary results should render without waiting for it.
- **Full surface:** `apps/extension/src/surfaces/feed.ts:65-81,124-128,162-188`, `apps/extension/src/selectors/feed.ts:10-14`, `apps/extension/src/selectors/shorts.ts:7-25`, `apps/extension/src/surfaces/feed.test.ts:348,473,606-623`, `apps/extension/test/fixtures/youtube/home-feed.html:1` and its README, `README.md:194,210`, `CONTEXT.md:309`. Update the no-shelf control if the save changes.
- **Must preserve:** Feed tests for the disabled flag, no other channel's pills, one uploads read per held channel, no page IDs sent, sidebar layout, repointed tiles and the home feed without a shelf. Cover the enabled and disabled states on actual saved home markup.
- **Do not touch:** The player or channel tab ownership checks and the inner-tile rule (dismissal A).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/shelves.config.mjs -t 'review home'` fails with 0 instead of 1. If home uses different markup, replace the transplant with that saved home shelf and demonstrate red then green on it.

### 2. An expired on value draws a new pill after the flag turns off — MEDIUM

- **Location:** `apps/extension/src/surfaces/more-page-pills.ts:19-36`, `apps/extension/src/surfaces/feed.ts:178-210`
- **Attribution:** Introduced. The base has no tab flag reader. `git log -S'const stands = answeredAt' 2b0db372..HEAD` identifies `7c38fa34` (search shelves, above). The one-hour deployment claim first appears in `6e28dd74` (stillstats#762 let the extension's background read the release flag, at most once an hour and with no cookie), found with `git log -S'up to an hour after' 2b0db372..HEAD`.
- **Real-world trigger:** A creator leaves a search tab open across a rollback and starts another search in the same tab after the cache expires. Only their Short matches on the new page.

**Evidence**

```ts
const stands = answeredAt !== undefined && Date.now() - answeredAt < signedInReadKeptMs
if (!asking && !stands) {
  asking = true
```

The function still returns `on` at line 36. The feed captures the eligible tiles before awaiting uploads.

**Failure mode**  
The cache read returned true on the first page and false on the second. The first pass on the second page still drew one pill and raised the total shown events from one to two. The next pass removed the pill. The event had already gone out. Separately, after two quiet hours there was still only one flag ask and one visible pill. A mutation triggered the second ask and removed it. A cache lifetime gives no deadline for an idle tab to refresh.

**Recommended fix**  
Withhold new shelf placements while an expired decision refreshes. Schedule the current pass again when the refresh enables placement, including true after true. Keep already valid, unchanged pills steady during routine refreshes, remove them on off or failure, and never carry them across a navigation or repointed tile. Clarify the on-demand timing in the deployment instructions.

**Remediation brief**

- **Design intent:** The background shares a successful answer for one hour. A tab checks again on an eligible pass after 30 seconds. Normal results render independently. Only a current, eligible placement may contribute to the navigation's shown event.
- **Full surface:** `apps/extension/src/surfaces/more-page-pills.ts:5-36`, `feed.ts:159-210` and `feed.test.ts:520-604` in that folder. Check the event boundary in `page-watcher.ts:405-422` and pass scheduling at 542-556 and 624-629. Correct `apps/extension/src/kept-flag.ts:5-10,50-70`, `README.md:210` and `docs/deploy.md:58` where they promise bounded propagation or request frequency. Failures can retry after 30 seconds.
- **Must preserve:** The never-answered initial request cannot block normal results. A rejected refresh must fail closed. Test a delayed off, a rejected refresh, a still-on refresh with no subsequent page mutation, navigation while waiting, and a stop. Keep the single uploads read and event per navigation in feed.test.ts, and the cache and concurrent ask tests in kept-flag.test.ts.
- **Do not touch:** The event reporter counts what was really drawn. Prevent the stale placement at the source. Keep the cookie-free request and shared cache (dismissal B).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/shelves.config.mjs -t 'review expired' --silent=false` must give zero first-pass pills and one event total. Run the same command with `-t 'review idle'` to observe when a quiet tab refreshes.

### 3. New test literals copy the creator's Short IDs into public code — MEDIUM

- **Location:** `apps/extension/src/surfaces/feed.test.ts:83-84,513,515`
- **Attribution:** Pre-existing, exposed. A base search finds the two values only in the saved search and channel Shorts HTML. `git log -S'const shelfMine' 2b0db372..HEAD` locates the new source literals in `7c38fa34` (search shelves, above).
- **Real-world trigger:** Publishing the branch carries the IDs in the test source and associates both with the creator. The public-repository rule covers test code and commit history.

**Evidence**  
The new declaration describes them as “The creator's Shorts in the search save's Shorts shelves, both on the saved Shorts tab.” The fixture README documents the signed-in saves and removals. The comparison found two shared IDs copied across three added lines. The values are deliberately omitted here.

**Failure mode**  
These copies will remain in test source even if the original fixtures are sanitized later. The private-term scan passed and does not detect this overlap.

**Recommended fix**  
Derive the two expected IDs independently from the intersection of the saved search and channel Shorts links, as the nearby test reads the saved channel's IDs. Reuse a selected member for the single-match case. Keep the expected count explicit.

**Remediation brief**

- **Design intent:** The saved pages supply markup. The fake background supplies ownership. Tests can verify both without another literal copy of creator data.
- **Full surface:** `apps/extension/src/surfaces/feed.test.ts:83-84,414-427,490-517,632`, `apps/extension/src/surfaces/saved-pages.ts:61-69`, `apps/extension/test/fixtures/youtube/README.md:3-22`. Follow `public-repository` for any new save. The existing commit also contains the literals. Coordinate publication handling with the merge owner, without rewriting the shared branch.
- **Must preserve:** Two distinct owned Shorts in search order, one pill per inner tile and the single-match case, with expectations independent of the production selector. Keep the foreign tiles in the fixture.
- **Do not touch:** The matching implementation (dismissal A). No broad fixture rewrite is needed to remove these copies.
- **Proof:** `node docs/reviews/stillstats-762/repro/fixture-ids.mjs` reported 2 shared IDs and 3 added lines. Require 0 added lines with IDs and both search tests green. This checks the resulting diff only.

### 4. Six shelf cases pass when the entire shelf implementation is absent — MEDIUM

- **Location:** `apps/extension/src/surfaces/feed.test.ts:520-548,569-584,606-623`
- **Attribution:** Introduced. The base feed had no flag branch. Searches with `git log -S` for the four test names all identify `7c38fa34` (search shelves, above). There is no earlier fix whose regression proof they preserve.
- **Real-world trigger:** A change skips asking for the flag. The failure, pending, stop and no-shelf cases remain green without exercising their stated branches. This is a test coverage finding under tests-can-go-red.

**Evidence**

```ts
let release: (on: boolean) => void = () => {}
```

**Failure mode**  
The stop test can call an empty function. The off, rejected and pending cases compare two ordinary pages without establishing that an ask ran. Neither the Shorts-only case nor the no-shelf case needs any release logic to pass. Swapping just the old feed into the current suite produced six passes for these six cases.

**Recommended fix**  
Add positive controls to the existing behavior assertions. Check that an eligible shelf actually requested the flag, require a captured resolver before stopping, and put a real shelf back into the no-shelf case to show the first ask and the creator's pill.

**Remediation brief**

- **Design intent:** Protect the unchanged experience when release is off or unavailable and prove the background interaction that distinguishes those cases. Keep the DOM, event and read assertions.
- **Full surface:** `apps/extension/src/surfaces/feed.test.ts:224-249,476,520-548,569-584,606-623`. The recorded request list in `apps/extension/src/surfaces/testing.ts:333-353` already supplies the observations.
- **Must preserve:** Off, rejection, permanently pending, stopped script, no eligible tiles, and no uploads on disabled Shorts-only results. Keep the tests independent of timing on the wall clock.
- **Do not touch:** The real flag reader or the per-test privacy checks. These are behavior tests worth strengthening, not removal tests.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/base-feed.config.mjs -t 'when the flag |with the flag off, results|a flag answered on after|the flag is asked only where'` passed all six. Each should fail an assertion with the old feed and pass with the current implementation. Run the current suite with `pnpm test apps/extension/src/surfaces/feed.test.ts` in the usual test environment.

## Needs Further Investigation

The home save contains no Shorts links. A signed-in home capture with a shelf is needed to verify the markup, and a live Chrome and Firefox check is needed for placement and clipping. The routing defect in finding 1 is independent of the exact live markup.

## Reviewed and Dismissed

- **A. Search appears to skip half the tiles.** Each outer wrapper holds an inner tile. The 30 matched elements are 15 tiles, and the four matching elements represent two owned Shorts. The inner selector prevents duplicate pills.
- **B. Extra exposure or duplicate reads on mixed search results.** The manifest change is a comment. The flag uses public settings without a cookie or page ID, checks both grants for YouTube, and shares the background read. Mixed results reused the navigation's uploads and sent no tile IDs.
- **C. Install hold migration.** The extraction leaves the database, store, key, version and transaction behavior unchanged. The flag uses a separate database.

## Minor / nits

None.

## Test quality

38 new parameterized cases counted individually. Six passed against the base feed, covered by finding 4. No removal-only tests, mocked units, self-derived expected results or unread snapshots found. The registry test changed an existing expectation. The card change supplies a new dependency to existing tests.

## Before opening the PR

- **CI readiness:** Targeted checks passed. Run the full project gate after remediation. The saved probes deliberately reproduce failures outside the normal test suite.
- **Commit hygiene:** Review artifacts only. Keep creator data out of new code, fixtures and the changes published to main.
- **Likely reviewer asks:** A saved home shelf with both ownership outcomes and evidence that a rollback cannot produce a new shown event.

## Verdict

Not ready to open a PR. Four MEDIUM findings block it. Zero CRITICAL, HIGH or LOW findings. No follow-up-only findings.

## Remediation — 2026-12-26

| Finding    | Commit                                                                               | Proof                                                                                                                                                     | Comments added                                                           | Verify verdict                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| 1 (MEDIUM) | none                                                                                 | none                                                                                                                                                      | 0                                                                        | deferred by a scope decision: this pull request covers search alone, and #762 stays open for the home feed's shelf |
| 2 (MEDIUM) | `c425d5ad` An expired on answer drew a new Shorts pill after the flag was turned off | red→green: five new tests in `feed.test.ts`, and `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/shelves.config.mjs -t 'review expired'` | the doc comments of the changed exports, and one constraint in `feed.ts` | fixed, proved by execution                                                                                         |
| 3 (MEDIUM) | `57874a14` New tests copied two Short IDs that the saved pages already hold          | `node docs/reviews/stillstats-762/repro/fixture-ids.mjs`: 3 added lines before, 0 after                                                                   | 0                                                                        | fixed, proved by execution                                                                                         |
| 4 (MEDIUM) | `461221b8` Six Shorts shelf tests passed with no shelf code at all                   | with the base feed (`base-feed.config.mjs -t 'Shorts shelves of search'`) six cases passed before and none passes now                                     | 0                                                                        | fixed, proved by execution                                                                                         |

### Remediation scope

- **Finding 1 waits for a save that only Nick can make.** The home feed's Shorts shelf shows to a signed-in creator, no save of one exists, and the epic's brief says not to make up its markup. The scope was split before this review: #762 ships search first, the ticket stays open for the home feed, and the pull request names the home feed as left out. Showing the pill there is new work on that save, and today's home feed is unchanged.
- **Finding 3's two IDs stay in the branch's earlier commits.** The branch is never force pushed, and both IDs are already public on `main` in the two saved pages.

## Approach decisions after the remediation

- An answer that is on and being asked for again is its own state, `refreshing`, in `more-page-pills.ts`: it draws no new pill, and only a pill this navigation drew for the same video stands.
- No timer asks for the flag. A tab asks as it draws a page, so the deployment instructions name that in place of a deadline.
