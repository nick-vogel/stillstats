# Pre-PR review: stillstats#559 Draw the home feed at 376 x 211 and the Shorts tab at 208 x 311

**Branch:** `stillstats-559-thumbnail-tile-sizes-lane` vs `origin/main` (merge-base `9df971d9`, "Merge pull request #610 from nick-vogel/stillstats-608-short-screen-sheet")
**Reviewed at:** HEAD `1f56bb9e` (Merge remote-tracking branch 'origin/main' into stillstats-559-thumbnail-tile-sizes) + 0 files with uncommitted changes, 9 files total, +242 / −56
**Reviewed against:** issue `nick-vogel/stillstats#559` and Nick's 2026-12-17 decision comment (read via `gh`), `AGENTS.md`, `CONTEXT.md`, the global rules in `~/.claude/rules/` and `~/.claude/docs/review/rules/`, and the repo rules in `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`). Fresh whole-branch review (`--fresh`).
**Date:** 2026-12-21
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                          | Method                                                                                                                                                                                                                                                                                                                 | Result                                                                                                                                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck                                      | `pnpm --filter @creator-analytics/thumbnail-preview typecheck && pnpm --filter @creator-analytics/site typecheck`                                                                                                                                                                                                      | green                                                                                                                                                                         |
| Lint (repo and changed files)                  | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and `pnpm exec biome check` on the 5 changed code/HTML files                                                                                                                                                                                                | green (0 errors; 0 diagnostics on all 5 changed code/HTML files; 81 pre-existing warnings elsewhere in repo)                                                                  |
| Site production build                          | `pnpm --filter @creator-analytics/site build`                                                                                                                                                                                                                                                                          | green (built in 174ms, including `dist/tools/thumbnail-preview.html`)                                                                                                         |
| Affected package & site tests                  | `pnpm exec vitest run packages/thumbnail-preview/ apps/site/`                                                                                                                                                                                                                                                          | green: 20 files, 332 passed (including `thumbnail-sizes.test.ts` 29/29, `badge-placement.test.ts` 7/7, and `site.test.ts` 66/66 including `ALLOWED_COPY_NUMBERS` prose check) |
| Public-repository privacy check                | `pnpm check:private --range origin/main..HEAD` (with `~/.config/stillstats/private-terms.txt` present)                                                                                                                                                                                                                 | green (exit 0)                                                                                                                                                                |
| Differential scope-leak check (Phase 5 step 6) | Extracted `$BASE` (`9df971d9`) `thumbnail-sizes.ts` and `badge-placement.ts` via `git show` into a `mktemp -d` folder and compared all 7 unchanged tiles (`500`, `220`, `160`, `72` landscape; `186`, `148`, `72` Shorts), `durationBadgeBox`, `newBadgeBox`, and all 8 shared constants against HEAD                  | byte-for-byte identical on every unchanged tile, badge box, and constant; `ALLOWED_COPY_NUMBERS` delta is exactly `−{214, 321}, +{208, 211, 311, 376}`                        |
| Base-code test oracle (Phase 4.5)              | Extracted `$BASE` (`9df971d9`) `thumbnail-sizes.ts`, `badge-placement.ts`, and type dependencies via `git show` into a `mktemp -d` folder and ran HEAD's `thumbnail-sizes.test.ts` and `badge-placement.test.ts` with `vitest` against them (no `git worktree add`)                                                    | all 11 new/modified test cases went red with real assertion failures at `$BASE`; all 24 untouched tests stayed green                                                          |
| Finding 1 proof (split GFM table)              | Executed Node script scanning `docs/research/youtube-measured-sizes.md` between `## Landscape` and `## Shorts` for pipe rows appearing after the table breaks                                                                                                                                                          | red at HEAD: 2 orphaned pipe rows (`Search results` and `Watch page, suggested`) sit after the blank line and supersession paragraph                                          |
| Full browser walk (`pnpm test:browser`)        | Not run: spawns full web+site builds and headless Chrome across all app routes; static check of `apps/site/test/screenshot/browser-walk.ts` confirmed all thumbnail-tool loops read `LANDSCAPE_TILES` / `SHORTS_TILES` dynamically and `208 x 311` (`aspect-ratio: 2/3` → `312px`) satisfies the `<= 1px` height check | not run                                                                                                                                                                       |

**Overall:** the tile-size update, badge placement, site copy, and tests implement issue #559 and Nick's 2026-12-17 decision accurately, with zero scope leak into unchanged tiles and every new/modified test proved red against `$BASE`. Lint, typecheck, site build, private-terms check, and all 332 affected tests are green. One branch-introduced **MEDIUM** defect blocks the PR: commit `43e61e86` inserted the `Superseded in part, 2026-12-17:` paragraph inside the `Landscape (16:9)` table in `docs/research/youtube-measured-sizes.md`, splitting the table so `Search results` and `Watch page, suggested` render as raw inline pipe text inside the paragraph. Fix that table (and optionally clear the 4 stale tracing-test comments in the LOW Comment hygiene batch) before opening the PR. Zero CRITICAL or HIGH defects were found.

## Confirmed Issues

### 1. Landscape measurement table is split in half by the 2026-12-17 supersession paragraph, leaving two rows as raw inline pipe text — MEDIUM

- **Location:** `docs/research/youtube-measured-sizes.md:68-77`
- **Attribution:** introduced in `43e61e86` (`stillstats#559 code review 1: Scope each re-measured figure and mark what it supersedes`). `git show 9df971d9:docs/research/youtube-measured-sizes.md | sed -n '41,45p'` shows all three rows formed one contiguous GFM table at base `9df971d9`, and `git log --oneline --reverse -S'Superseded in part, 2026-12-17' 9df971d9..HEAD` names only `43e61e86`.
- **Real-world trigger:** any reader viewing `docs/research/youtube-measured-sizes.md` on GitHub or in a Markdown preview (this is a public repository and the primary measurement record backing `packages/thumbnail-preview/src/thumbnail-sizes.ts`). The blank line at line 71 terminates the `Landscape (16:9)` table after row 1 (`Grid card`), and lines 76–77 have no delimiter row and no preceding blank line, so GFM merges both remaining rows into the end of the `Superseded in part, 2026-12-17:` paragraph as unformatted pipe-separated text with no `@1280` / `@1440` / `@375` column headers. The paragraph itself cites the `@1440` suggested-rail change (`269 x 151`, not `248 x 139`), which refers to row 3 (`Watch page, suggested`), confirming it belongs immediately below the full table as in the Shorts section (lines 84–91).

**Evidence**

```markdown
| Surface                                | @1280         | @1440         | @375         |
| -------------------------------------- | ------------- | ------------- | ------------ |
| Grid card (home feed / channel videos) | **347 x 195** | **347 x 195** | **160 x 90** |

**Superseded in part, 2026-12-17:** 347 x 195 holds for the channel Videos tab only. Signed in, the
home feed is 376 x 211 at 1280 and 373 x 210 at 1440, and the suggested rail is 269 x 151 at 1440,
not 248 x 139 (the amendment at the top of this file). The 160 x 90 phone figure is still the
logged-out proxy off the channel Videos tab, and was not re-measured.
| Search results | **500 x 281** | **500 x 281** | **375 x 210** |
| Watch page, suggested | ~~194 x 109~~ **220 x 124** | ~~208 x 117~~ 248 x 139 | 375 x 224 |
```

**Failure mode** — rendering `docs/research/youtube-measured-sizes.md` with any GFM parser closes the Landscape table after `Grid card`, then appends `| Search results | **500 x 281** | **500 x 281** | **375 x 210** |` and `| Watch page, suggested | ~~194 x 109~~ **220 x 124** | ~~208 x 117~~ 248 x 139 | 375 x 224 |` directly onto the end of the `Superseded in part` paragraph as raw pipe text. Executed proof (`node -e ...` below) exits 1 at HEAD and lists both orphaned pipe rows.

**Recommended fix**

```diff
--- a/docs/research/youtube-measured-sizes.md
+++ b/docs/research/youtube-measured-sizes.md
@@ -65,17 +65,17 @@ the identical box at both desktop widths.
 
 ## Landscape (16:9). Every surface measured ratio 1.778 to 1.786.
 
-| Surface                                | @1280         | @1440         | @375         |
-| -------------------------------------- | ------------- | ------------- | ------------ |
-| Grid card (home feed / channel videos) | **347 x 195** | **347 x 195** | **160 x 90** |
+| Surface                                | @1280                       | @1440                   | @375          |
+| -------------------------------------- | --------------------------- | ----------------------- | ------------- |
+| Grid card (home feed / channel videos) | **347 x 195**               | **347 x 195**           | **160 x 90**  |
+| Search results                         | **500 x 281**               | **500 x 281**           | **375 x 210** |
+| Watch page, suggested                  | ~~194 x 109~~ **220 x 124** | ~~208 x 117~~ 248 x 139 | 375 x 224     |
 
 **Superseded in part, 2026-12-17:** 347 x 195 holds for the channel Videos tab only. Signed in, the
 home feed is 376 x 211 at 1280 and 373 x 210 at 1440, and the suggested rail is 269 x 151 at 1440,
 not 248 x 139 (the amendment at the top of this file). The 160 x 90 phone figure is still the
 logged-out proxy off the channel Videos tab, and was not re-measured.
-| Search results | **500 x 281** | **500 x 281** | **375 x 210** |
-| Watch page, suggested | ~~194 x 109~~ **220 x 124** | ~~208 x 117~~ 248 x 139 | 375 x 224 |
 
 The grid card does not change between 1280 and 1440: YouTube's grid adds a column rather than
 growing the card. The watch-page suggested rail DOES grow with the viewport.
```

**Remediation brief**

- **Design intent:** `docs/research/youtube-measured-sizes.md` preserves the original 2026-08-10 measurement tables as historical records and places a `**Superseded in part, 2026-12-17:**` callout immediately below each affected table, pointing to the dated amendment block at lines 24–49.
- **Full surface:** `docs/research/youtube-measured-sizes.md:68-77` only. All other tables in `docs/research/youtube-measured-sizes.md` (lines 28–34, 84–91, 100–107), `docs/research/youtube-duration-badge.md`, `docs/research/youtube-title-typography.md`, and `docs/research/youtube-new-badge.md` are intact.
- **Must preserve:** all three historical 2026-08-10 Landscape rows (`Grid card`, `Search results`, `Watch page, suggested`) with their exact figures and strikethroughs, the full wording of the `**Superseded in part, 2026-12-17:**` paragraph, and a green `pnpm check:private --range origin/main..HEAD`.
- **Do not touch:** the Shorts table and its callout at `docs/research/youtube-measured-sizes.md:84-91`, which already follow the table-then-callout structure, and the top amendment block at lines 24–49.
- **Proof:** run from the repo root:

  ```sh
  node -e 'const fs=require("node:fs"),md=fs.readFileSync("docs/research/youtube-measured-sizes.md","utf8"),s=md.slice(md.indexOf("## Landscape"),md.indexOf("## Shorts")).split("\n"),t=s.findIndex(l=>l.startsWith("| Surface")),b=s.findIndex((l,i)=>i>t&&!l.startsWith("|")),r=s.slice(b).filter(l=>l.startsWith("|"));if(r.length){console.error(r);process.exit(1)}'
  ```

  Exits 1 at HEAD (printing the two split rows) and must exit 0 after the fix.

### 2. Comment hygiene — LOW (aggregated)

Attribution: pre-existing, exposed on an edited sentence (`thumbnail-sizes.ts:22-24`, where `56de2abe` updated `all nine tiles` to `all ten tiles` while leaving the deleted `title-typography-tracing.test.ts` claim beside it) and pre-existing, untouched (`thumbnail-sizes.ts:205,215` and `thumbnail-sizes.test.ts:162`, left after `b930b7ff` `stillstats#421 Test suite trim (phase 1)` deleted all three `*-tracing.test.ts` files per `.claude/rules/testing.md` rule 2, walked past per `comments-must-be-load-bearing` and `leave-the-code-better`):

- `packages/thumbnail-preview/src/thumbnail-sizes.ts:22-24` — ``all ten tiles carry a populated `TitleSpec`, and `title-typography-tracing.test.ts` parses that file and fails if any `measured` field stops matching its row.`` → ``all ten tiles carry a populated `TitleSpec`, and `test/thumbnail-sizes.test.ts` pins the Shorts and re-measured desktop grid title records by value.``
- `packages/thumbnail-preview/src/thumbnail-sizes.ts:204-205` — ``a tile gets this field only when `youtube-new-badge.md` names its exact box, and `new-badge-tracing.test.ts` fails a tile that carries one without a row.`` → ``a tile gets this field only when `youtube-new-badge.md` names its exact box, and `test/badge-placement.test.ts` pins that only the 220 suggested tile carries it.``
- `packages/thumbnail-preview/src/thumbnail-sizes.ts:215` — ``Source: `docs/research/youtube-new-badge.md`, measured 2026-09-19.`` → ``Source: `docs/research/youtube-new-badge.md`, measured 2026-09-19, with the signed-in home feed negative from its 2026-12-17 amendment.``
- `packages/thumbnail-preview/test/thumbnail-sizes.test.ts:162-166` — `` `title-typography-tracing.test.ts` ties each `measured` value to a row in the measurement file, which is the right chain for a measured value and no chain at all for the two `extrapolated` tiles: it pins their font size and nothing else.`` → ``No markdown-parsing tracing test remains after `stillstats#421`, so this suite pins every Shorts title record — both `measured` and `extrapolated` — directly by value.``

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Issue #559 AC 3's mention of "the tracing tests read the new rows"** — `title-typography-tracing.test.ts`, `duration-badge-tracing.test.ts`, and `new-badge-tracing.test.ts` were deliberately deleted on 2026-12-15 in `b930b7ff` (`stillstats#421 Test suite trim (phase 1)`) under `.claude/rules/testing.md` rule 2 (do not parse or test research markdown prose); do not revive them. Value-level coverage for the new 376, 347, and 208 tiles lives in `packages/thumbnail-preview/test/thumbnail-sizes.test.ts` and `badge-placement.test.ts`.
- **Title placement count comment in `packages/thumbnail-preview/src/title-fields.tsx:55-56` ("five of the tool's eight measured tiles put it beside or on the thumbnail")** — verified across all 10 tiles: 8 are `provenance: 'measured'` (`500`, `376`, `347`, `220`, `160`, `208`, `186`, `148`), 5 of those 8 use `beside` (`500`, `220`, `160`) or `overlay` (`186`, `148`), and 3 use `below` (`376`, `347`, `208`). Exact.
- **Shorts `208 x 311` `aspect-ratio: 2/3` height rounding in `packages/thumbnail-preview/src/rails.tsx` and `apps/site/test/screenshot/browser-walk.ts:1711`** — `208 / (2/3) = 312.0` exact, `|312 - 311| = 1`, which satisfies both `thumbnail-sizes.test.ts:37` (`<= 1`) and `browser-walk.ts:1711` (`> 1` fails), matching the existing `186 x 278` tile (`279` vs `278`) with integer device pixels at both `1.5x` (`468`) and `2x` (`624`).
- **React `key={size.width}` uniqueness in `packages/thumbnail-preview/src/rails.tsx:370`** — `LANDSCAPE_TILES` (`[500, 376, 347, 220, 160, 72]`) and `SHORTS_TILES` (`[208, 186, 148, 72]`) remain strictly unique within each mode.
- **376 x 211 duration badge coordinates (`{ topPx: 183.5, rightPx: 8 }`)** — `376 / (16/9) = 211.5`; `211.5 - 8 - 20 = 183.5`; `placement: 'below'` leaves `rightPx: 8` unchanged with or without a title.
- **`assert.equal(tile.newBadge, undefined)` in `packages/thumbnail-preview/test/thumbnail-sizes.test.ts:277`** — not a removal test under `tests-can-go-red`: neither 376 nor 347 carried `newBadge` at `$BASE`, and the test asserts 11 positive fields alongside the 2026-12-17 measured negative.
- **172px shipped column vs 171.59px in issue #559 AC 1** — AC 1 allows "(or the re-measured value)", and `docs/research/youtube-title-typography.md:142-143` documents the consistent rule (`tile width - measured indent`: `376 - 44 = 332`, `347 - 0 = 347`, `208 - 36 = 172`) so a column never exceeds its rounded tile.
- **Unchanged tiles, badges, and scaled references** — differential execution against `$BASE` (`9df971d9`) proved byte-for-byte identity across all 7 unchanged tiles, both badge functions, and all 8 shared constants.

## Minor / nits

- `docs/research/youtube-new-badge.md:105` — the `@1440` watch-suggested row (`248x139 | 4px | 4px`) has no inline pointer to the 2026-12-17 amendment at lines 193–203 (which records `269 x 151` at `8px and 8px`); the tool draws only the unchanged `@1280` `220 x 124` tile.
- `packages/thumbnail-preview/src/youtube.css:5,72` (untouched by this branch) — retains stale comments citing `new-badge-tracing.test.ts` (pre-existing from `b930b7ff`).
- `packages/thumbnail-preview/test/thumbnail-sizes.test.ts` — the untouched `500`, `220`, and `160` landscape `TitleSpec` records have no unit assertions since `b930b7ff` deleted `title-typography-tracing.test.ts` (pre-existing).

## Test quality

tests added: 2 (plus 9 modified) · green against `$BASE` (assert nothing new): 0 · tautology shapes found: 0 · removal tests found: 0.

Running HEAD's `packages/thumbnail-preview/test/thumbnail-sizes.test.ts` and `packages/thumbnail-preview/test/badge-placement.test.ts` against `$BASE` (`9df971d9`) modules in an isolated temporary directory produced 11 assertion failures — every single added and modified test case went red, including the new `if (!expected)` guard in `thumbnail-sizes.test.ts:227-232` (which prevented a collection crash on `214` and failed as an explicit assertion) and the strengthened `badge-placement.test.ts:40-43` (which now asserts literal boxes rather than comparing two calls to the same function). Static review confirmed zero self-fulfilling expectations, zero mocks of the unit under test, and zero removal tests.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm --filter @creator-analytics/thumbnail-preview typecheck`, `pnpm --filter @creator-analytics/site typecheck`, `pnpm --filter @creator-analytics/site build`, `pnpm check:private --range origin/main..HEAD`, and `pnpm exec vitest run packages/thumbnail-preview/ apps/site/` (20 files, 332 tests) are all green.
- **Commit hygiene:** working tree is clean aside from this untracked review doc; keep `docs/reviews/stillstats-559/pre-pr-review-1.md` or commit it separately with subject `stillstats#559 pre-PR review 1`.
- **Likely reviewer asks:** confirm `pnpm test:browser` passes locally on the updated landscape/Shorts rails before merge (standard pre-PR walk, not run in this review).

## Verdict

**Not ready** — fix **Finding 1 (MEDIUM)** to rejoin the split `Landscape (16:9)` table in `docs/research/youtube-measured-sizes.md:68-77` before opening the PR. **Finding 2 (LOW, Comment hygiene)** can be folded into the same polish pass or deferred as a follow-up. No CRITICAL or HIGH defects were found.

## Remediation — 2026-12-21

| Finding    | Commit                                           | Proof                                                                                                                                                      | Comments added | Verify verdict      |
| ---------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| 1 (MEDIUM) | `47847193` Rejoin the split landscape size table | red→green: the brief's `node -e` Landscape-section check, exit 1 on `a118a71d` listing the `Search results` and `Watch page, suggested` rows, exit 0 after | 0              | proved by execution |

Preserve checks: the three `Landscape (16:9)` rows match `9df971d9` cell for cell once column padding is collapsed, the `Superseded in part, 2026-12-17` paragraph wording is unchanged and now sits directly below the table, and the Shorts table and top amendment block are untouched. `pnpm lint`, the full `pnpm test` suite (304 files, 7908 passed, 1 expected fail) and `pnpm check:private --range origin/main..HEAD` (with the private list) are green. No agent verify: a MEDIUM, prose-only fix proved by execution, outside a shared computation core. Finding 2 (LOW, Comment hygiene) deferred per the brief's MEDIUM-and-above scope.

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Supersession callouts in `docs/research/youtube-measured-sizes.md`: each historical table stays whole and its `**Superseded in part, <date>:**` paragraph follows the table after a blank line, mirroring the Shorts section's table-then-callout layout.
