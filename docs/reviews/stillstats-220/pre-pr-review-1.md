# Pre-PR review: stillstats#220 Fail the build when the web app's initial JavaScript passes its budget

**Branch:** `stillstats-220-bundle-guard` vs `origin/main` (merge-base `c35883eb`, "Merge pull request #225 from nick-vogel/stillstats-217-cold-uploads-read")
**Reviewed at:** HEAD `b1619863` (stillstats#220 CodeQL: the page reader misses upper-case tags), pushed, 0 files with uncommitted changes, 0 untracked files at the start; vs `$BASE` 3 files, +184 / −8, 5 commits. The ticket's pull request, #236, is already open on this head with every check green; this is a per-ticket lane, so the PR targets `main`.
**Reviewed against:** stillstats#220; stillstats#235 (the follow-up the commits defer to); `docs/performance/baseline.md` (suspect 7, cause 4); PR #236's body; the five commit messages; the global rules in `~/.claude/rules/`; the repo rules in `.claude/rules/` (`public-repository`; `youtube-test-limits` and `row-level-security-tests` cover nothing here). No prior review doc for this branch (`--fresh`), and no plan or spec doc names it.
**Date:** 2026-12-04
**Reviewer:** 1 code-review agent + 1 execution agent + verify pass

## What was verified and how

| Check                                                                                                    | Method                                                                                                                                                                                                                   | Result                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @creator-analytics/web typecheck`                                                         | live worktree                                                                                                                                                                                                            | exit 0                                                                                                                                                                                  |
| `biome check` on the three changed files                                                                 | live worktree                                                                                                                                                                                                            | clean                                                                                                                                                                                   |
| `pnpm check:private --range origin/main..HEAD`, the tree, and PR #236's title and body through `--stdin` | live worktree                                                                                                                                                                                                            | exit 0, all three                                                                                                                                                                       |
| Authors and committers                                                                                   | `git log --format='%ae %ce' c35883eb..HEAD`                                                                                                                                                                              | all 5 commits carry a GitHub noreply address on both                                                                                                                                    |
| Em-dashes and home paths in added lines and commit messages                                              | `git diff c35883eb` and `git log`, grepped                                                                                                                                                                               | none                                                                                                                                                                                    |
| CI on PR #236 at `b1619863`                                                                              | `gh pr checks 236`                                                                                                                                                                                                       | 4 test shards, production flag values, lint and type check, CodeQL, image build: all pass                                                                                               |
| The guard at HEAD                                                                                        | scratch worktree at `b1619863`, `initial-javascript.test.ts` alone, the root config minus its Postgres `globalSetup`                                                                                                     | 8 of 8 green; six files, 679,749 bytes, 67,788 under the budget; 1 to 2 s a run                                                                                                         |
| Acceptance criterion 1: a 70 KB import in the entry                                                      | 70,000 fixed-seed base36 bytes imported and used in `main.tsx` (`repro/seventy-kb.mjs`, `repro/seventy-kb-plant.patch`)                                                                                                  | red: "749,773 bytes, 2,236 over its budget of 747,537", six files named, largest first                                                                                                  |
| Where the line sits                                                                                      | the same plant at 60,000, 67,764 and 67,765 bytes                                                                                                                                                                        | green at 739,773; green at 747,537 exactly; red at 747,538, "1 over"                                                                                                                    |
| Base oracle                                                                                              | `git diff --name-only c35883eb b1619863` lists only the three test files, so HEAD with `initial-javascript.ts` replaced by a stub (reader returns `[]`, message returns `undefined`) is the base plus the branch's tests | 7 red, 1 green: "is within it at the budget and under it" (kept, see Test quality)                                                                                                      |
| Seven mutations of `initial-javascript.ts`                                                               | `<` for `<=`; no dedupe; preloads ignored; case flags removed; ascending sort; no `padStart`; total printed for the excess                                                                                               | every one turns at least one test red                                                                                                                                                   |
| The build without the `NODE_ENV` stub                                                                    | the stub line deleted, run twice                                                                                                                                                                                         | red both times at 950,692 bytes. The comment and PR body say 947,017 (finding 3)                                                                                                        |
| `RELEASE_CONTENT_ROOT` exported to the fixture notes                                                     | unmodified test                                                                                                                                                                                                          | green at 674,478 bytes, 5,271 lighter (finding 2)                                                                                                                                       |
| `VITE_GLITCHTIP_DSN` and `VITE_OPENPANEL_CLIENT_ID` exported                                             | unmodified test                                                                                                                                                                                                          | +27 bytes and 0 bytes: neither moves the guard                                                                                                                                          |
| `build.modulePreload: false`                                                                             | `repro/modulepreload-off.patch`, unmodified test                                                                                                                                                                         | green while it weighs 2 files, 433,210 bytes; with the 70,000-byte plant too, still green at 503,234 while the entry and its static imports total 748,070 (finding 1)                   |
| Repeatability                                                                                            | three unmodified runs                                                                                                                                                                                                    | 679,749 each time, every file byte-identical                                                                                                                                            |
| Two builds of `apps/web` at once                                                                         | read of the six plugins and Vite 8.4.1's config loader                                                                                                                                                                   | no shared write path: unique names under `node_modules/.vite-temp`, the theme plugin's nested build has `write: false`, separate `mkdtemp` out folders                                  |
| Each recommended diff                                                                                    | applied alone in the scratch worktree                                                                                                                                                                                    | finding 1's: 8 green, `tsc` and `biome` clean, red under `modulepreload-off.patch`, red against the stub. Finding 2's: 8 green, red at 749,773 with the plant and the variable exported |
| `apps/web/test/web.test.ts` at HEAD                                                                      | not run locally: it needs the API and Postgres, and a review starts no infrastructure. CI ran it on this head                                                                                                            | not run                                                                                                                                                                                 |
| Full `pnpm test`                                                                                         | not run locally, for the same reason; 4 shards green on this head                                                                                                                                                        | not run                                                                                                                                                                                 |

Local runs were on Node 26.3.0, while `package.json` asks for `>=24.22.1 <25`; CI runs 24. The with-stub total matched the branch's own figure to the byte.

**Overall:** The guard does what the ticket asks. It passes on this head, goes red one byte over the budget, names every file with its size, and a 70 KB import in the entry trips it. No finding is above LOW and nothing needs to change before the merge. The two code findings are blind spots that need a config or shell nobody has today; the third is one measurement in a comment that did not reproduce.

## Approach decisions

- One reader for the scripts a page names: `initialScriptsIn`, shared by the guard and `web.test.ts`'s `servedScripts` (`0301c479`, stillstats#220 code review 1: one page reader, a sourced measurement, a named type). Both findings keep it.
- The guard has its own build, and the duplicated build setup goes to stillstats#235 (`ba473d5f`, stillstats#220 Fail the build when the web app's initial JavaScript passes its budget). Fixes here stay inside `initial-javascript.test.ts`'s `beforeAll` and leave `web.test.ts`'s build alone.
- Added this round: the guard keeps weighing what the page names, the ticket's wording, and asserts that this set covers the entry's static imports as `build()` returns them (finding 1). It does not weigh the returned chunks in place of the page: the theme script is an emitted asset the page loads by `<script src>`, and no chunk imports it.
- Added this round: a variable the build reads is pinned with `vi.stubEnv` beside the others, as `web.test.ts:207` and `apps/site/test/site.test.ts:116` pin `RELEASE_CONTENT_ROOT` (finding 2).

## Confirmed Issues

### 1. The guard weighs only the scripts the page names, so it passes over budget once the page stops naming the entry's static imports — LOW

- **Location:** `apps/web/test/initial-javascript.test.ts:40-49`
- **Attribution:** introduced. The file is new (`git show c35883eb:apps/web/test/initial-javascript.test.ts` fails), and `git log -S'index-[^/]+' c35883eb..HEAD` names `ba473d5f`.
- **Real-world trigger:** a later change sets `build.modulePreload` in `apps/web/vite.config.ts` (to `false`, or with a `resolveDependencies` filter), or a Vite major writes its preload links in a form the reader does not match. Neither exists today, and what the page names at HEAD is exactly the entry's static imports. LOW, capped for no user path. Upgrade to MEDIUM if the config ever sets it: `grep -n modulePreload apps/web/vite.config.ts` (no match on 2026-12-04).

**Evidence** — the only check on what the reader found is that the entry is in it:

```ts
    expect(scripts.some((url) => /\/index-[^/]+\.js$/.test(url))).toBe(true)
    expect(initialJavaScriptOverBudget(files, initialJavaScriptBudget)).toBeUndefined()
```

**Failure mode** — a browser fetches every static import of the entry before the first render, whether or not the page preloads it. With `modulePreload: false` the page names two scripts (the theme script and the entry), the test weighs 433,210 bytes and all 8 tests pass, while the entry and its static imports are six files and 678,046 bytes. With a 70,000-byte import added to the entry as well, the test is still green at 503,234 bytes and the startup set is 748,070, 533 over the budget. The reader's unit tests do catch a reader that ignores preloads (the "preloads ignored" mutation turns two red), so the hole is the built page, not the reader.

**Recommended fix** — applied alone in a scratch checkout: 8 green, `tsc` and `biome` clean, red under the repro patch, red against the stub reader.

```diff
 let webRoot = ''
+let startupChunks: string[] = []
 
 beforeAll(async () => {
@@
   vi.stubEnv('NODE_ENV', 'production')
-  await build({
+  const built = await build({
     root: fileURLToPath(new URL('..', import.meta.url)),
     logLevel: 'silent',
     build: { outDir: webRoot, emptyOutDir: true },
   })
   vi.unstubAllEnvs()
+  const chunks = [built]
+    .flat()
+    .flatMap((each) => ('output' in each ? each.output : []))
+    .filter((file) => file.type === 'chunk')
+  const reached = new Set<string>()
+  const reach = (fileName: string) => {
+    if (reached.has(fileName)) return
+    reached.add(fileName)
+    const chunk = chunks.find((each) => each.fileName === fileName)
+    for (const imported of chunk?.imports ?? []) reach(imported)
+  }
+  for (const chunk of chunks) if (chunk.isEntry) reach(chunk.fileName)
+  startupChunks = [...reached].map((fileName) => `/app/${fileName}`)
 })
@@
-    expect(scripts.some((url) => /\/index-[^/]+\.js$/.test(url))).toBe(true)
+    expect(startupChunks.length).toBeGreaterThan(0)
+    expect(scripts).toEqual(expect.arrayContaining(startupChunks))
     expect(initialJavaScriptOverBudget(files, initialJavaScriptBudget)).toBeUndefined()
```

**Remediation brief**

- **Design intent:** the test builds `apps/web` at `NODE_ENV=production` with the released notes, reads the built `index.html` through `initialScriptsIn`, takes each named file's size on disk under the out folder (the URL minus `/app/`), and hands the list to `initialJavaScriptOverBudget`. The invariant: the weighed set is everything the browser fetches before the first render without a dynamic import, which is the scripts the page loads by `src` plus the entry chunk and every chunk it imports statically, directly or through another chunk. Vite names those chunks in `modulepreload` links today, and nothing checks that it does. `build()` returns the written chunks, each with `isEntry` and `imports` (the file names it imports statically).
- **Full surface:** `apps/web/test/initial-javascript.test.ts:19` (the module state), `:21-36` (`beforeAll`), `:48` (the assertion). Nothing else: `initial-javascript.ts` does not change, and `web.test.ts:130-135` reads a served page with no build output at hand.
- **Must preserve:** the test stays red when the reader finds nothing (the removed `index-` line did that; the entry is in `startupChunks`, and the stub-reader run stayed red). The weighed set stays the scripts the page names, so the theme script still counts. `vi.unstubAllEnvs()` still runs straight after the build. The budget assertion at `:49`, the six files and 679,749 bytes at HEAD, and the eight test names are unchanged.
- **The fix's own failure:** when `build()` returns nothing with an `output` (a watcher) or no entry chunk, `startupChunks` is empty and the length assertion fails, so the guard cannot pass on an empty set.
- **Do not touch:** the patterns in `initialScriptsIn` (Minor / nits, last bullet), the at-budget test (Dismissed, first bullet), the comment at `web.test.ts:2490-2494` (Dismissed, stillstats#235).
- **Proof:** from the repository root, with Docker running for the suite's Postgres setup:
  `git apply docs/reviews/stillstats-220/repro/modulepreload-off.patch && pnpm vitest run apps/web/test/initial-javascript.test.ts; git apply -R docs/reviews/stillstats-220/repro/modulepreload-off.patch`
  Today: 8 passed, which is the defect. After the fix: "stays within its budget" fails with `expected [ …(2) ] to deeply equal ArrayContaining{…}`. Then `pnpm vitest run apps/web/test/initial-javascript.test.ts` with no patch applied: 8 passed.

### 2. An exported `RELEASE_CONTENT_ROOT` changes what the guard weighs — LOW

- **Location:** `apps/web/test/initial-javascript.test.ts:21-35` (no stub for it), read at `apps/web/vite.config.ts:17`
- **Attribution:** introduced. The `beforeAll` arrived with the file in `ba473d5f`.
- **Real-world trigger:** `pnpm test` in a shell that has `RELEASE_CONTENT_ROOT` exported. Nothing exports it for the suite today: `git grep -n RELEASE_CONTENT_ROOT -- .github scripts` finds nothing, the Dockerfile does not set it, and every test that needs it stubs it or passes it to a child process. LOW, capped for no user path. Upgrade to MEDIUM if CI or the env wrapper ever exports it, with the same `git grep`.

**Evidence** — the build stubs two variables and reads a third from the ambient environment:

```ts
  vi.stubEnv('VITE_OPENPANEL_API_URL', 'https://openpanel.invalid')
  ...
  vi.stubEnv('NODE_ENV', 'production')
  await build({
```

```ts
    buildHighlights(process.env.RELEASE_CONTENT_ROOT || packageContentRoot),
```

**Failure mode** — the file's Limits comment says the test "builds with the released notes, as the API image does". With the variable pointing at `apps/web/test/fixtures/` the build is 674,478 bytes, 5,271 lighter, and a 70,000-byte import in the entry passes at 744,502 bytes where the same plant is red at 749,773 without the variable. The first commit's message records the same 744,502 as the reason the guard does not reuse `web.test.ts`'s build.

**Recommended fix** — applied alone in a scratch checkout: 8 green, and red at 749,773 with the plant and the variable exported. The config reads the variable with `||`, so an empty value falls back to the package's notes.

```diff
   vi.stubEnv('VITE_OPENPANEL_API_URL', 'https://openpanel.invalid')
+  vi.stubEnv('RELEASE_CONTENT_ROOT', '')
```

**Remediation brief**

- **Design intent:** the guard weighs the build production serves, so every input that moves the weight is set inside the test: the mode through `NODE_ENV`, the OpenPanel URL the image always carries, and the notes. The released notes ship in the initial JavaScript (`apps/web/src/App.tsx:1` imports `virtual:highlights`), which is why the notes' root moves the total.
- **Full surface:** `apps/web/test/initial-javascript.test.ts:24`, one added line after it. `VITE_GLITCHTIP_DSN` and `VITE_OPENPANEL_CLIENT_ID` were measured at +27 and 0 bytes and stay unpinned.
- **Must preserve:** `vi.unstubAllEnvs()` at `:35` restores this stub with the others. The total at HEAD with nothing exported stays 679,749.
- **Do not touch:** `web.test.ts:207`, which pins the same variable to the fixtures on purpose.
- **Proof:** from the repository root, with Docker running:
  `node docs/reviews/stillstats-220/repro/seventy-kb.mjs 70000 apps/web/src/seventy-kb.ts && git apply docs/reviews/stillstats-220/repro/seventy-kb-plant.patch && RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" pnpm vitest run apps/web/test/initial-javascript.test.ts; git apply -R docs/reviews/stillstats-220/repro/seventy-kb-plant.patch; rm apps/web/src/seventy-kb.ts`
  Today: 8 passed, which is the defect. After the fix: "stays within its budget" fails with "749,773 bytes, 2,236 over its budget of 747,537". `git status --porcelain` afterwards shows only the fix.

### 3. Comment hygiene — LOW (aggregated)

- `apps/web/test/initial-javascript.test.ts:27-28` — "947,017 bytes without the stub and 679,749 with it" → the without-stub figure did not reproduce: two runs at `b1619863`, whose web app source is the base's, gave 950,692 (index 662,937, react-vendor 41,273, ui-vendor 162,155, shared 83,077, plus the runtime and theme script). The with-stub figure matched to the byte. Measure again and write the figure that run gives. PR #236's body carries 947,017 in two places, and stillstats#235's "about 267 KB more" is the same subtraction (270,943 on these runs).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- "is within it at the budget and under it" passes against the stub — the stub returns `undefined`, which is this test's passing value. It is the only test that goes red when `<=` becomes `<`, and `0301c479` records the same red. It stays.
- The 70 KB margin is thin (red by 2,236 bytes; a 67,764-byte import passes) — that is the ticket's budget, production plus 10%, working as written.
- Two builds of `apps/web` running at once in two workers — no shared write path found, CI's shards are green on this head, and three repeated builds were byte-identical.
- The `NODE_ENV` stub and its claim about Vite — Vite 8.4.1's `resolveConfig` keeps a `NODE_ENV` already set, and the build without the stub is red at 950,692.
- `VITE_GLITCHTIP_DSN` is not pinned — it adds 27 bytes, and the Limits comment says the test builds without it.
- `servedScripts` in `web.test.ts` — read line by line against the old one: it now dedupes, reads any case, and requires one initial script where it required one `<script src>`, which `0301c479`'s message declares. Its one caller, `web.test.ts:2499`, scans the joined text only.
- The stale "today the build emits one script" at `web.test.ts:2493` — pre-existing, untouched, and stillstats#235 quotes it. It is fixed there.
- The duplicated build setup, and `web.test.ts`'s development build — stillstats#235, by the first commit's own message.
- The budget's arithmetic and source — 679,579 × 1.1 = 747,536.9, and `docs/performance/baseline.md:184` and `:195` say what the comment cites.
- A URL outside `/app/` or missing on disk — `stat` rejects, so the test fails rather than weighing zero.
- `initialJavaScriptOverBudget` — at the budget it is `undefined`, one over it is the message, empty input is `undefined`, and it sorts a copy.

## Minor / nits

- `vi.unstubAllEnvs()` at `initial-javascript.test.ts:35` runs only when the build succeeds. `apps/site/test/site.test.ts:115-123` restores in a `finally`; `web.test.ts:209-214` has the same shape as this file.
- The test never removes its temporary build. This Mac held 18 `web-initial-javascript-*` folders, 27.7 MB, before the review ran. `apps/extension/test/manifest.test.ts:58-59` removes its out folder; `web.test.ts:203` does not. `afterAll(() => rm(webRoot, { recursive: true, force: true }))` was run with the two fixes above and left no folder.
- The Limits comment does not say the released notes are part of the weight and grow with each release, so the guard will one day go red on a release note alone. PR #236's body says it; the file does not.
- The two message tests assert the whole message, and "right-aligned" is layout no rule in stillstats#220 names. Each is still the only test that catches one mutation (`padStart` removed).
- "…in page order" pins an order nothing reads: the message sorts by size, and `servedScripts` joins the texts.
- `initialScriptsIn` also matches `data-src="…"` and a tag inside an HTML comment, and misses a single-quoted attribute or a `rel` with two tokens. None of these is in a page Vite 8.4 writes with this config, and finding 1's fix turns an under-read of the built page red.

## Test quality

Tests added: 8, all in `initial-javascript.test.ts`; `web.test.ts` changes a helper and no test. Green against the base plus a stub: 1, the at-budget test, kept as the only guard on the boundary. Tautology shapes found: 0. Removal tests: 0. Seven mutations of the module, seven caught. The real-build test is the only one that reads the build, and finding 1 is its one blind spot.

## Before opening the PR

- **CI readiness:** green on PR #236 at this head. `typecheck` and `biome` clean locally.
- **Commit hygiene:** the tree is clean. This doc and `docs/reviews/stillstats-220/repro/` are the only new files.
- **Likely reviewer asks:** PR #236's body still shows "1 failed | 6 passed (7)" and "all 7 new tests"; `b1619863` added the eighth. It also carries the 947,017 figure from finding 3.

## Verdict

Ready to merge as it stands. Both acceptance criteria hold: the guard passes on this head and fails on a 70 KB import in the entry, and the budget is one constant with its baseline cited. Findings 1 to 3 are LOW and none gates the merge; they can land here or as a follow-up under creator-analytics#1037.

## Remediation, 2026-12-04

| Finding | Commit   | Proof    | Comments added | Verify verdict                                      |
| ------- | -------- | -------- | -------------- | --------------------------------------------------- |
| 1 (LOW) | deferred | none run | 0              | deferred: LOW tail, not asked for (eng-pipeline#34) |
| 2 (LOW) | deferred | none run | 0              | deferred: LOW tail, not asked for (eng-pipeline#34) |
| 3 (LOW) | deferred | none run | 0              | deferred: LOW tail, not asked for (eng-pipeline#34) |

No finding was at MEDIUM or above, so this round changed no code.
