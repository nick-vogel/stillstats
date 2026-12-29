# Stillstats #760 signed-in pages and home Shorts shelf, fresh review

**Branch:** `stillstats-760-signed-in-pages` vs the original `origin/main` merge base `2a9a682d113d9ccafdad8dc16db261a0cce55f98` (Merge pull request #884 from nick-vogel/stillstats-881-cache-windows)  
**Reviewed at:** `b8179fa65843d762b3f3f54e006f5a5047b3ee7b` (stillstats#761 stillstats#762 show the engaged views pill on my videos on the subscriptions feed and history, and on my Shorts in the home feed's Shorts shelf, behind the flag). At intake the 10 files had +217 / -54 lines, with no uncommitted or untracked files.  
**Reviewed against:** Stillstats #760, #761 and #762 including the scope comments, CONTEXT.md, ADRs 0008 and 0016, the repository rules and the review rubric.  
**Date:** 2026-12-29  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

**Post-merge check.** During the pause, #904 merged and the checkout moved to detached HEAD `afb1cc357588513daf8fa9f476debaf354737f6b` (Merge pull request #911 from nick-vogel/stillstats-760-staging-flags). The original diff remains the scope. This report cannot serve as a pre-merge gate. Reviews 1 and 2 cover the same feature. Reviews 3 and 4 cover a separate flag change.

## What was verified and how

| Check             | Method                                                                                                                                                                                                      | Result                                                                                                                                                          |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Original feed     | Extracted the original extension source with `git show` into a temporary folder. Used the unchanged YouTube fixtures and installed dependencies, with database setup disabled.                              | 144/144 feed tests passed.                                                                                                                                      |
| Test quality      | Substituted only the two production feed modules from the merge base. Read the changed cases and inspected each failure category.                                                                           | 99 passed, all 45 new cases failed. See Test quality.                                                                                                           |
| Merged extension  | `pnpm test apps/extension`, `pnpm --filter @creator-analytics/extension typecheck` and Biome on the four touched TypeScript files                                                                           | 1,201 tests in 38 files passed. Typecheck and lint on those files passed. The local Node v26.3.0 is outside the requested >=24.22.1 and <25 range.              |
| Privacy and scope | `pnpm check:private --range 2a9a682d..b8179fa6`, saved DOM text, links, image addresses, labels and active elements, uploads request path and flag defaults                                                 | Check passed. The three saves contain sample links and figures. Matching stays local. No permission, Google request path or production flag change in the diff. |
| Timing            | Ran both existing repro files against the original source and again on the merged checkout. Repeated the first with the real background flag cache and the second with a 750 ms detour in temporary copies. | Three assertions failed on both revisions. The narrower probes reproduced both mechanisms.                                                                      |
| Whitespace        | `git diff --check 2a9a682d b8179fa6`                                                                                                                                                                        | Four whitespace-only lines in the history fixture.                                                                                                              |
| Limits            | No full base checkout, monorepo integration run or signed-in browser walk                                                                                                                                   | Review used local objects and extension tests only. The saved DOM cannot show layout or establish how often the navigation sequence occurs live.                |

**Overall:** The new placements work for matching uploads on all three saves. Cold starts with the flag off, failed or pending preserve existing behavior. Two earlier timing problems now reach these pages. Both remain reproducible after merge.

## Approach decisions

- Keep the existing feed tile types and local upload matching. Keep Shorts on subscriptions and history outside this change.
- Follow review 2's refresh and visibility approach. Preserve the later Studio observer changes when extending visibility detection.

## Confirmed Issues

### 1. Home Shorts can appear briefly after the flag answer expires (LOW)

- **Location:** `apps/extension/src/surfaces/feed.ts:119,228-239,263-292`.
- **Attribution:** Pre-existing, exposed. The base at lines 109, 119 and 216 already skipped refresh during a pending read on mixed search results. The range search `git log -S'home-feed-shorts' 2a9a682d..b8179fa6` identifies the one change extending this behavior to home.
- **Real-world trigger:** The creator opens home just before the tab's 30-second answer expires. The background's hour-old answer also expires. YouTube changes the page while uploads are pending and the next flag answer is off.

**Evidence**

```ts
if (name && isUnreleased(tilesOf[name])) released.ask(passAgain)
```

**Failure mode.** Only a page with every tile gated asks again during the sweep. The held read finished with one flag ask instead of two. Two Short pills appeared and the run sent two shown events including the previous page's, where only one was expected.

**Recommended fix.** During the sweep on home and search, refresh when a gated tile has a usable video link, view count and placement target. Share the matching rule with placement.

**Remediation brief**

- **Design intent:** Sweeps run during pending reads. An expired answer may keep existing pills on the same visit while refreshing. It must not admit new Shorts.
- **Full surface:** `apps/extension/src/surfaces/feed.ts:119,127-130,228-239,273-292` and both shelf groups in `apps/extension/src/surfaces/feed.test.ts:466,802`.
- **Must preserve:** Ordinary videos never wait. Pages without a matchable shelf ask nothing. Keep the existing early refresh on fully gated pages and the check after the read. Failed refreshes remove gated pills through the existing callback. A pending answer must leave ordinary videos usable.
- **Do not touch:** The route list, background cache duration and local ownership rule. See Reviewed and Dismissed.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-760/repro/vitest.config.ts docs/reviews/stillstats-760/repro/home-shorts-sweep-refresh.test.ts`. Require two asks before release, zero new Shorts and one total shown event.

### 2. A quick return can leave history pills from a previous visit (LOW)

- **Location:** `apps/extension/src/surfaces/page-watcher.ts:626` at intake, now lines 633-638, and `apps/extension/src/surfaces/feed.ts:228-248`.
- **Attribution:** Pre-existing, exposed. The base observer watched only href changes and child nodes. The base feed cleared an advance visit on a later pass at lines 213 and 229. Neither mechanism changed in the range. `git log -S'subscriptionsFeedIn' 2a9a682d..b8179fa6` identifies the added routes.
- **Real-world trigger:** After subscriptions settles, history opens briefly and the creator returns before the move is reported. Only page visibility changes on return. A later move to history coincides with a flag refresh.

**Evidence**

```ts
if (drawnAhead?.url !== url) drawnAhead = undefined
```

**Failure mode.** No pass sees the return. A later history visit reuses the earlier visit's number and URL. Two stale pills remained during refresh. In a separate run with the container absent, one false missing event fired. Both failures persisted with a 750 ms detour. The live frequency of this sequence is unknown.

**Recommended fix.** Schedule the existing throttled pass when a cached page changes its hidden state. Limit the extra work to changes affecting page visibility.

**Remediation brief**

- **Design intent:** A pass ahead of the navigation report can supply the result for that visit. A return to the original page must invalidate the detour before another visit can inherit it.
- **Full surface:** `apps/extension/src/surfaces/page-watcher.ts:544-560,633-638` on the merged checkout, `apps/extension/src/surfaces/feed.ts:228-248`, `apps/extension/src/surfaces/feed.test.ts:1066-1116` and `apps/extension/src/surfaces/page-watcher.test.ts:1236-1242`.
- **Must preserve:** Keep child, link, selected-state and opt-in text observation, throttling, teardown and genuine ahead reports. A return with no observable mutation still depends on a navigation report. Do not infer a return from elapsed time.
- **Do not touch:** The cache lifetime and supported routes. Keep the valid advance placement covered at `feed.test.ts:1086`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-760/repro/vitest.config.ts docs/reviews/stillstats-760/repro/detour-after-settle.test.ts`. Require no old hosts and no missing event while the answer is pending.

### 3. Comment hygiene (LOW, aggregated)

Introduced by extending the saved pages and shared tests. The base descriptions covered the original eight signed-in pages and two page types.

- `apps/extension/test/fixtures/youtube/README.md:27,36` should distinguish the first eight signed-in saves and include the new sample handle format `@sample_channel_1`.
- `apps/extension/src/surfaces/feed.test.ts:972` should describe another URL of the same page type. The helper now runs for subscriptions and history too.

## Needs Further Investigation

Check signed-in Chrome and Firefox before the production flag changes. Verify clipping and wrapping on all three pages and whether any alternate subscriptions layout uses a different container. The saved grid alone cannot answer that question.

## Reviewed and Dismissed

- Exact route matching excludes the subscriptions Shorts subpage. The issue limits shelf coverage to home and search.
- The upload map decides ownership in the browser. A missing channel link on a Short does not require a new request.
- The modified off-route controls pass at the base because those pages were already excluded. Their positive counterparts fail there.

## Minor / nits

The history save has trailing spaces on lines 3, 5, 7 and 9. Two sample view-count spans show sample channel text despite their count labels. The selectors use structure and neither text value determines ownership or the figure.

## Test quality

The new cases comprise five home shelf tests, nineteen each for subscriptions and history, and two Short exclusions. Of the 45 failures against the old modules, 41 failed expectations and four hit the held-refresh helper's explicit error because the old routes never asked for the flag. No import failures, self-computed expectations or removal-only tests. The new cases observe rendered hosts, navigation, reads and events.

## Before opening the PR

The PR has merged. The two red regression files remain separate from the passing extension suite. No source changes, new tickets or release actions are part of this review.

## Verdict

No new blocker found. Zero critical, high or medium findings. Three low follow-ups, including the two timing issues from review 2. This retrospective result grants no merge or production approval.
