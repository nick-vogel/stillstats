# stillstats#284 pre-PR review 1 (Gemini)

Review of `stillstats-284-remove-card-comparison-flag` at `a709cc568d0bc8111c4fb5166b8ec53cb5d18d62` against `origin/main` (`f0d0731ae8a0bdc709103b3b9b7a9ab5ccbc624c`) in `~/.t3/worktrees/creator-analytics/t3-97f95eb8-3a2a54a90507843c` (issue `nick-vogel/stillstats#284`, parent epic `#245`, PR `nick-vogel/stillstats#557`).

No CRITICAL, HIGH, or MEDIUM findings on either axis. All findings below are LOW.

## Standards

### Checks

- **`~/.claude/bin/red-check origin/main`:** Exited `1` (`240 of 354 new tests are green on origin/main`; `1 of 23 test files did not run`), **no hard violation of `tests-can-go-red.md`**. Commit `a709cc56` adds zero new tests; every reported item is either an earlier fix's test whose title was edited to drop the removed flag (`apps/web/src/card-change.test.ts`, `apps/web/src/chart-toggles.test.ts`, `apps/web/src/earlier-line.test.ts` — exempted by `tests-can-go-red.md`) or outside `origin/main...HEAD` because `red-check` diffs two-dot against `origin/main` ahead of merge-base `7ee811cd` (`apps/web/src/route.test.ts` and `docs/reviews/creator-analytics-1037/repro/repro-scrub-unlisted-keys.test.ts`).
- **`pnpm check:private --range origin/main..HEAD`:** Exited `0` with no findings.
- **Dropped-test & fallback-path check (`tests-state-a-rule.md`, `test-every-fallback-path.md`):** Every removed test or table row held only the removed `release_card_comparison: false` path. No rule or fallback-path test outside the flag-off path was dropped.

### Hard Violations (Documented Standards)

1. **LOW** — Stale doc comment in touched file still cites "the API's card flags"
   - **Standard:** `comments-must-be-load-bearing.md` (update or delete load-bearing comments in the same commit that changes the code they describe), `whole-surface-of-a-change.md`, `leave-the-code-better.md`.
   - **Evidence:** [stub-api.ts:415-419](apps/site/test/screenshot/stub-api.ts:415-419) (alongside the edit at [stub-api.ts:1374-1378](apps/site/test/screenshot/stub-api.ts:1374-1378)).
   - **Quoted hunk:**

     ```ts
     /**
      * The summary's answer, with its earlier range (`earlierOf`) when `compare`, the API's card flags
      * on with the stored `compareToEarlierRange` on, on any window but lifetime, and its every day
      * with `compareCharts`, the API's chart flags on too (stillstats#281).
      */
     ```

2. **LOW** — Stale `// Limits:` comments in touched test file still say "with the flags on in staging"
   - **Standard:** `comments-must-be-load-bearing.md`, `leave-the-code-better.md`.
   - **Evidence:** [card-change.test.ts:6-7](apps/web/src/card-change.test.ts:6-7) and [card-change.test.ts:705-708](apps/web/src/card-change.test.ts:705-708) (no flag gates the card change line once `release_summary_rhythm` and `release_card_comparison` are both removed).
   - **Quoted hunks:**

     ```ts
     // with no colour or emphasis, where it sits, or that it holds one line: the browser walk and Nick's
     // check of the summary at 1440x900 and 375px with the flags on in staging cover those.
     ```

     ```ts
     // the browser walk measures those in Chrome, and Nick's check of the summary at 1440x900 and 375px
     // with the flags on in staging covers what the sample channel's figures do not.
     ```

3. **LOW** — Walked-past dead `flags` tuple element (always `{}`) on directly edited lines
   - **Standard:** `leave-the-code-better.md` (refactor on a line the change already touches belongs in the same commit); also baseline smell (judgement call): possible **Speculative Generality**.
   - **Evidence:** [browser-walk.ts:12372-12384](apps/site/test/screenshot/browser-walk.ts:12372-12384).
   - **Quoted hunk:**

     ```diff
          for (const [screen, path, flags] of [
            ['the channel screen', '/app/', {}],
            [
     -        'the channel screen with the card comparison on',
     -        '/app/',
     -        { release_card_comparison: true },
     -      ],
     -      [
     -        'a custom range on the channel screen with the card comparison on',
     +        'a custom range on the channel screen',
              `/app/?window=custom&from=2026-10-07&to=${lastProcessedDay}`,
     -        { release_card_comparison: true },
     +        {},
            ],
            ["a video's detail screen", `/app/videos/${encodeURIComponent(newestVideo.id)}`, {}],
          ] as const) {
     ```

### Judgement Calls (Baseline Smells)

4. **LOW** — Possible **Middle Man**: `startSummaryApi(web, flags = {})`
   - **Smell:** Baseline **Middle Man** (delegates directly to `startApi(web, { clientSettings: productionWithFlags(flags) })`, whereas `startApi(web)` is already called directly throughout the same file when no flags are overridden).
   - **Evidence:** [channel-summary.test.ts:163-166](apps/api/src/channel-summary.test.ts:163-166).
   - **Quoted hunk:**

     ```diff
     +/** The API with the suite's flags, and `flags` as given. */
     +function startSummaryApi(web: WebDatabase, flags: Record<string, boolean> = {}) {
        return startApi(web, { clientSettings: productionWithFlags(flags) })
      }
     ```

---

## Spec

### (a) Missing or partial requirements

1. **LOW** — Stale reference to the removed card flag in the stub API JSDoc
   - **Spec:** _"Remove `release_card_comparison` once it is on in production: its registry entry, its values in the staging and production files, every read of it in the API and the web app, and the code path for the flag off."_ / _"No flag-off path is left."_
   - **Evidence:** [stub-api.ts:416-417](apps/site/test/screenshot/stub-api.ts:416-417).
   - **Detail:** `summaryOf`'s JSDoc still says `when \`compare\`, the API's card flags on with the stored \`compareToEarlierRange\` on`, although the runtime gate and its comment at [stub-api.ts:1375-1376](apps/site/test/screenshot/stub-api.ts:1375-1376) removed `release_card_comparison`.

2. **LOW** — Stale references to the removed card comparison flag in browser walk comments / error prefix
   - **Spec:** _"Remove `release_card_comparison` once it is on in production: its registry entry, its values in the staging and production files, every read of it in the API and the web app, and the code path for the flag off."_ / _"No flag-off path is left."_
   - **Evidence:** [browser-walk.ts:9435-9437](apps/site/test/screenshot/browser-walk.ts:9435-9437) and [browser-walk.ts:11169](apps/site/test/screenshot/browser-walk.ts:11169).
   - **Detail:** Lines 9435–9437 still list `"the card comparison"` among the flags `"which the stub serves for this step alone"` after removing `release_card_comparison` from `changeToggleFlags` at [browser-walk.ts:9218](apps/site/test/screenshot/browser-walk.ts:9218); line 11169 still formats `where` as `` `With the comparison and the grouping on at ${width}...` `` after removing `"the card comparison and"` from the comment at line 11155 and `release_card_comparison: true` at line 11210.

### (b) Scope creep

None.

### (c) Wrong implementation

None. The flag-off path is fully removed in API, web app, stub API, and types; flag-on behaviour is unchanged; no test holding a rule other than the flag-off path was dropped.

### (d) Flag gating / Release Strategy compliance

None. `release_card_comparison` is removed as `#284` specifies (zero matches outside the `#259`-exempt `docs/reviews` and `evals/tasks` paths), and `release_chart_grouping`, `release_chart_toggles`, and `release_date_range_picker` are untouched in [flags.ts](packages/api-types/src/flags.ts), [staging.json](apps/api/flags/staging.json), [production.json](apps/api/flags/production.json), and all runtime/test reads.

### (e) Flag registry / naming / default / epic reference

None (the diff adds no flags; `pnpm flags check` passes).

---

**Summary:** Standards: 4 findings (3 LOW documented-standard, 1 LOW judgement call; worst: LOW stale comments / dead `{}` tuple parameter); Spec: 2 findings (2 LOW; worst: LOW stale flag-era comments in stub API and browser walk).
