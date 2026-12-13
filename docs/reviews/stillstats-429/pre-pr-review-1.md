# Pre-PR review: stillstats#429 test-limits gaps (adversarial)

**Branch:** `stillstats-429-test-limits-gaps` vs `origin/main` (merge-base `86a2294c` Merge pull request #435 from nick-vogel/stillstats-425-fixture-privacy-grader-home-path)
**Reviewed at:** HEAD `da50f3c4` (Merge remote-tracking branch 'origin/main' into stillstats-429-test-limits-gaps; implementation commit `2176ffe4` stillstats#429 test-limits misses split path.join fixture loads, rejects block-comment Vitest directives, and checks nothing from a subdirectory), clean working tree, 9 files total, +269 / −14
**Reviewed against:** `nick-vogel/stillstats#429`, `AGENTS.md`, `.claude/rules/youtube-test-limits.md`, `.claude/rules/public-repository.md`
**Date:** 2026-12-13
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                                                                                                                | Method                                                                                                                       | Result                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Public repository private-terms check                                                                                                                                                                                                                                                | `pnpm check:private --range 86a2294c..HEAD`                                                                                  | passed                                                                                                                               |
| Repo lint (Biome + `lint/test-limits.mjs`)                                                                                                                                                                                                                                           | `pnpm lint`                                                                                                                  | passed                                                                                                                               |
| Lint rules unit suite                                                                                                                                                                                                                                                                | `pnpm exec vitest run lint/lint-fixtures.test.mjs`                                                                           | passed (1 file, 65 tests)                                                                                                            |
| Ticket `#429` bypass repro                                                                                                                                                                                                                                                           | `node docs/reviews/stillstats-251/repro/r2-05-test-limits-bypasses-and-fp.mjs`                                               | passed                                                                                                                               |
| Attack 1: Split `path.join` / `path.resolve` segments where the second segment opens with `./` or `/`                                                                                                                                                                                | `node docs/reviews/stillstats-429/repro/01-leading-slash-or-dot-segment.mjs` + `existsSync` on real repo fixtures            | broke (Finding 1, LOW)                                                                                                               |
| Attack 2: Split template-literal segments containing inner single or double quotes inside `${...}`                                                                                                                                                                                   | `node docs/reviews/stillstats-429/repro/02-template-inner-quotes-segment.mjs` + `existsSync` on real repo fixtures           | broke (Finding 2, LOW)                                                                                                               |
| Attack 3: Base `fixturesDir` constant, nested `new URL('youtube/watch.html', new URL('../../test/fixtures/', ...))`, and intermediate `'.'` segment                                                                                                                                  | `node docs/reviews/stillstats-429/repro/03-variable-and-nested-url-fixtures.mjs` + `existsSync` on real repo fixtures        | broke (Finding 3, LOW)                                                                                                               |
| Attack 4: Two Vitest directives on one line (`/* @vitest-... */ /* @vitest-... */` and `/* @vitest-... */ // @vitest-...`) and multi-star docblocks (`/*** ... */`, `***/`)                                                                                                          | `node docs/reviews/stillstats-429/repro/04-multi-block-and-multistar-directives.mjs` + Vitest 5.1.2 scratch run (3/3 passed) | broke (Finding 4, LOW)                                                                                                               |
| Attack 5: `opensWithLimits` valid directive variants (single-line `/** */`, multi-directive docblock, blank `*` line, mixed line+block, CRLF, indentation, `**/`) and rejection boundaries (empty `/* */`/`/** */`, directive+prose, trailing prose, missing header, unclosed block) | Scratch Node harness executing `lint/test-limits.mjs` across 12 cases                                                        | held (12/12 expected)                                                                                                                |
| Attack 6: `savedPageSegments` formatting, mixed quotes, trailing slashes, inline comments, simple template literals, transitive relative helper imports, regex literals, and false-positive resistance (`my-fixtures`, `youtube-help`, `studio-v2`, `highlights`, comment-only)      | Scratch Node harness executing `lint/test-limits.mjs` across 12 cases                                                        | held (12/12 expected)                                                                                                                |
| Attack 7: Subdirectory execution across the live git worktree (`.`, `apps/api`, `apps/extension/src/surfaces`, `lint`) and a scratch linked git worktree                                                                                                                             | Direct `node lint/test-limits.mjs` runs from 4 live worktree folders + scratch `git worktree add` harness                    | held (all 5 expected)                                                                                                                |
| Attack 8: Failure paths (non-git directory, inside `.git`, missing `git` binary with `PATH=""`, deleted-but-staged test file, broken symlink test file)                                                                                                                              | Scratch Node harness against `lint/test-limits.mjs`                                                                          | held (fail-closed exit 1 on git errors; clean skip on deleted file and broken symlink)                                               |
| Attack 9: Red-before-green verification of `r2-05-test-limits-bypasses-and-fp.mjs` and all 9 new `lint/lint-fixtures.test.mjs` cases against `$BASE` (`86a2294c`), plus unused-fixture audit                                                                                         | Scratch run against `git show 86a2294c:lint/test-limits.mjs` + fixture scan across `lint/fixtures/test-limits/`              | held (all 7 behavior tests + `r2-05` red at `$BASE` and green at `HEAD`; 2 negative-guard tests green on both; 0/32 unused fixtures) |
| Attack 10: Checkout top-level directory name ending with a trailing space (`process.chdir(top.stdout.trim())`)                                                                                                                                                                       | `node docs/reviews/stillstats-429/repro/05-trailing-space-checkout-path.mjs`                                                 | broke (Finding 5, LOW)                                                                                                               |
| Attack 11: Concurrency/re-entrancy, `checkLimits` temp-dir isolation, caller contract (`package.json:11`), and `opensWithLimits` termination / linear-time regex safety                                                                                                              | Code read (`lint/test-limits.mjs:46-67,108-134`, `lint/lint-fixtures.test.mjs:248-266`, `git grep test-limits`)              | cleared                                                                                                                              |

**Overall:** Every promise in `stillstats#429` holds: split `path.join` segments (`'fixtures', 'youtube'` and `'fixtures', 'studio/...'`), single-line and multi-line block-comment `@vitest-` directives, and subdirectory invocations inside both normal checkouts and linked git worktrees all work as specified, with all 7 behavior fixture tests and `r2-05-test-limits-bypasses-and-fp.mjs` confirmed red at `$BASE` (`86a2294c`) and green at `HEAD` (`da50f3c4`). Five **LOW** breaks were proved by execution (four pre-existing edge gaps left open by the new `savedPageSegments` and `opensWithLimits` matchers, plus one branch-introduced `top.stdout.trim()` crash on checkout directory names ending in a space); none is a merge blocker.

## Confirmed Issues

### 1. `savedPageSegments` misses split `path.join` / `path.resolve` loads whose second segment opens with `./` or `/` — LOW

- **Location:** `lint/test-limits.mjs:32-33`
- **Attribution:** Pre-existing, untouched — `git show 86a2294c:lint/test-limits.mjs` (line 27) had only `const savedPage = /fixtures\/(?:studio|youtube)\b/`, so every split-segment `path.join` / `path.resolve` call bypassed the check. Commit `2176ffe4` introduced `savedPageSegments` (`lint/test-limits.mjs:32-33`) to catch split segments but required `(?:studio|youtube)` immediately after the opening quote, leaving leading `./` and `/` segments uncovered.
- **Real-world trigger:** A contributor or agent writes a test under `apps/extension/` loading a saved fixture via `join(import.meta.dirname, '../../test/fixtures', './youtube/watch.html')`, `resolve(import.meta.dirname, '../../test/fixtures', './youtube', 'watch.html')`, or `join(import.meta.dirname, '../../test/fixtures', '/youtube/watch.html')` without a `// Limits:` header. LOW, capped: zero existing tests in `apps/` or `packages/` split `fixtures` across arguments (``git grep -n -E 'fixtures['"'"'"`]\s*,' -- apps/ packages/`` returns no matches), and `.claude/rules/youtube-test-limits.md` plus review remain the backstop; upgrade to MEDIUM if tests begin loading saved fixtures with leading `./` or `/` path segments (check via ``git grep -n -E 'fixtures['"'"'"`]\s*,\s*['"'"'"`]\.?/' -- apps/ packages/``).

**Evidence** — `lint/test-limits.mjs:30-33`:

```js
// The same path in split segments, as path.join takes it: a string that ends in a `fixtures` folder,
// then one that is or opens with `studio` or `youtube`.
const savedPageSegments =
  /(['"`])(?:[^'"`\n]*\/)?fixtures\/?\1\s*,\s*(['"`])(?:studio|youtube)(?:\/[^'"`\n]*)?\2/
```

**Failure mode** — In Node, `join(surfacesDir, '../../test/fixtures', './youtube/watch.html')`, `join(surfacesDir, '../../test/fixtures', './studio', 'dashboard.html')`, `join(surfacesDir, '../../test/fixtures', '/youtube/watch.html')`, and `resolve(surfacesDir, '../../test/fixtures', './youtube', 'watch.html')` all resolve to existing saved pages under `apps/extension/test/fixtures/`, yet `lint/test-limits.mjs` exits 0 with no diagnostic (`node docs/reviews/stillstats-429/repro/01-leading-slash-or-dot-segment.mjs` exits 1, reporting all 4 cases bypassed).

**Recommended fix** — Allow an optional `./` or `/` prefix on the second segment (if applying together with Finding 2 and Finding 3, include `(?:\.?\/)?` directly inside `savedSubdirSegment`):

```diff
 const savedPageSegments =
-  /(['"`])(?:[^'"`\n]*\/)?fixtures\/?\1\s*,\s*(['"`])(?:studio|youtube)(?:\/[^'"`\n]*)?\2/
+  /(['"`])(?:[^'"`\n]*\/)?fixtures\/?\1\s*,\s*(['"`])(?:\.?\/)?(?:studio|youtube)(?:\/[^'"`\n]*)?\2/
```

**Remediation brief**

- **Design intent:** `savedPageSegments` mirrors `savedPage` for multi-argument `path.join` / `path.resolve` calls. In Node, `path.join('fixtures', './youtube/watch.html')`, `path.resolve('fixtures', './youtube', 'watch.html')`, and `path.join('fixtures', '/youtube/watch.html')` normalize to `fixtures/youtube/watch.html`, while `'../youtube'` traverses out of `fixtures` and must remain unmatched. Allowing `(?:\.?\/)?` catches leading `./` and `/` without matching `../youtube` or unrelated suffixes such as `'./youtube-help'`.
- **Full surface:** `lint/test-limits.mjs:32-33` and `lint/lint-fixtures.test.mjs:339-355` (add failing fixtures for `'../../test/fixtures', './youtube/watch.html'` and `'../../test/fixtures', '/studio/dashboard.html'`, plus a passing guard for `'../youtube/watch.html'`).
- **Must preserve:** All 65 tests in `lint/lint-fixtures.test.mjs` (especially `other-fixture-segments.ts`, `saved-page-segments.ts`, and `saved-studio-segments.ts`), `node docs/reviews/stillstats-251/repro/r2-05-test-limits-bypasses-and-fp.mjs`, and `pnpm lint` passing across the repo with zero false positives.
- **Do not touch:** `stripComments` (`lint/test-limits.mjs:34-35,83-87`) and inline type-only import handling (`lint/test-limits.mjs:38-39`).
- **Proof:** `node docs/reviews/stillstats-429/repro/01-leading-slash-or-dot-segment.mjs` (exits 1 now; must exit 0 after fix).

### 2. `savedPageSegments` misses split template-literal segments whose `${...}` interpolation contains quotes — LOW

- **Location:** `lint/test-limits.mjs:32-33`
- **Attribution:** Pre-existing, untouched — `git show 86a2294c:lint/test-limits.mjs` (line 27) had no split-segment matching at all. Commit `2176ffe4` introduced `savedPageSegments` with ``[^'"`\n]*`` inside both string captures, rejecting `'` and `"` even when the outer delimiter is a backtick template literal.
- **Real-world trigger:** A test or helper under `apps/extension/` loads a parameterized saved page via split template-literal segments with a quoted default or fallback expression, such as ``join(import.meta.dirname, '../../test/fixtures', `youtube/${name ?? 'watch'}.html`)`` or ``join(import.meta.dirname, `${base || '../../test'}/fixtures`, 'youtube', 'watch.html')``, without a `// Limits:` header. LOW, capped: zero existing tests in `apps/` or `packages/` use split template segments with inner quotes (``git grep -n -E 'fixtures['"'"'"`]\s*,' -- apps/ packages/`` returns no matches), and `.claude/rules/youtube-test-limits.md` plus code review remain the backstop; upgrade to MEDIUM if a helper or test introduces split template-literal fixture paths with quoted defaults (check via `git grep -n 'fixtures' -- apps/extension/src/ apps/extension/test/`).

**Evidence** — `lint/test-limits.mjs:32-33`:

```js
const savedPageSegments =
  /(['"`])(?:[^'"`\n]*\/)?fixtures\/?\1\s*,\s*(['"`])(?:studio|youtube)(?:\/[^'"`\n]*)?\2/
```

**Failure mode** — Because ``[^'"`\n]*`` excludes `'` and `"` regardless of which quote `\1` or `\2` matched, ``join(import.meta.dirname, '../../test/fixtures', `youtube/${name ?? 'watch'}.html`)``, ``join(import.meta.dirname, '../../test/fixtures', `studio/${tab || "dashboard"}.html`)``, and ``join(import.meta.dirname, `${base || '../../test'}/fixtures`, 'youtube', 'watch.html')`` all resolve to existing saved pages under `apps/extension/test/fixtures/` while `lint/test-limits.mjs` exits 0 (`node docs/reviews/stillstats-429/repro/02-template-inner-quotes-segment.mjs` exits 1, reporting all 3 cases bypassed).

**Recommended fix** — Match each quote delimiter independently so backtick template literals allow single and double quotes inside `${...}` (and single/double strings allow the other quote character); shown here including Finding 1's `(?:\.?\/)?` prefix:

```diff
-const savedPageSegments =
-  /(['"`])(?:[^'"`\n]*\/)?fixtures\/?\1\s*,\s*(['"`])(?:studio|youtube)(?:\/[^'"`\n]*)?\2/
+const fixturesSegment =
+  "(?:'(?:[^'\\n]*\\/)?fixtures\\/?'|\"(?:[^\"\\n]*\\/)?fixtures\\/?\"|`(?:[^`\\n]*\\/)?fixtures\\/?`)"
+const savedSubdirSegment =
+  "(?:'(?:\\.?\\/)?(?:studio|youtube)(?:\\/[^'\\n]*)?'|\"(?:\\.?\\/)?(?:studio|youtube)(?:\\/[^\"\\n]*)?\"|`(?:\\.?\\/)?(?:studio|youtube)(?:\\/[^`\\n]*)?`)"
+const savedPageSegments = new RegExp(`${fixturesSegment}\\s*,\\s*${savedSubdirSegment}`)
```

**Remediation brief**

- **Design intent:** Split-segment matching should treat single-quoted, double-quoted, and backtick template-literal segments according to each delimiter's own closing character so `${...}` interpolations containing quoted string fallbacks (or apostrophes inside double-quoted strings) do not abort the match before `fixtures` or before the closing backtick. Nested backticks inside `${...}` remain outside single-pass regex matching and stay covered by `.claude/rules/youtube-test-limits.md` and review.
- **Full surface:** `lint/test-limits.mjs:32-33` and `lint/lint-fixtures.test.mjs:339-355` (add a failing fixture with a split backtick template literal containing a quoted fallback inside `${...}`).
- **Must preserve:** All 65 tests in `lint/lint-fixtures.test.mjs`, `node docs/reviews/stillstats-251/repro/r2-05-test-limits-bypasses-and-fp.mjs`, `node docs/reviews/stillstats-429/repro/01-leading-slash-or-dot-segment.mjs`, and `pnpm lint` passing on the live tree (verified on a patched copy against the live checkout: exit 0, zero false positives).
- **Do not touch:** `stripComments` (`lint/test-limits.mjs:34-35,83-87`) and inline type-only import handling (`lint/test-limits.mjs:38-39`).
- **Proof:** `node docs/reviews/stillstats-429/repro/02-template-inner-quotes-segment.mjs` (exits 1 now; must exit 0 after fix).

### 3. `standsInForGoogle` misses fixture loads split through a local `fixturesDir` variable, nested `new URL`, or an intermediate `'.'` segment — LOW

- **Location:** `lint/test-limits.mjs:32-33,97`
- **Attribution:** Pre-existing, untouched — `git show 86a2294c:lint/test-limits.mjs` (lines 27, 72) already checked only `savedPage = /fixtures\/(?:studio|youtube)\b/`. Commit `2176ffe4` added `savedPageSegments` for directly adjacent comma-separated literal segments, leaving local base-directory constants, reversed-argument nested `new URL`, and intermediate `'.'` segments uncovered.
- **Real-world trigger:** A test or helper under `apps/extension/` factors `const fixturesDir = join(import.meta.dirname, '../../test/fixtures')` (or `new URL('../../test/fixtures/', import.meta.url)`, mirroring `apps/extension/test/screenshot/studio-fixtures.ts:9,37` one level higher) and then loads `join(fixturesDir, 'youtube', 'watch.html')` or `new URL('youtube/watch.html', fixturesDir)` without a `// Limits:` header. LOW, capped: zero existing suite tests split `fixtures` into a base variable before appending `'youtube'` or `'studio'` (`apps/extension/test/screenshot/studio-fixtures.ts:9` embeds `'../fixtures/studio/'` directly in the base URL, which `savedPage` catches), and `.claude/rules/youtube-test-limits.md` plus code review remain the backstop; upgrade to MEDIUM if any suite test or helper under `apps/extension/` introduces a shared `fixturesDir` variable or nested `new URL` over `test/fixtures/` (check via `git grep -n -E "new URL.*fixtures|fixturesDir" -- apps/ packages/`).

**Evidence** — `lint/test-limits.mjs:32-33,96-97`:

```js
const savedPageSegments =
  /(['"`])(?:[^'"`\n]*\/)?fixtures\/?\1\s*,\s*(['"`])(?:studio|youtube)(?:\/[^'"`\n]*)?\2/
```
```js
  if (fakeGoogleImport.test(runtime)) return true
  if (savedPage.test(runtime) || savedPageSegments.test(runtime)) return true
```

**Failure mode** — All three expressions resolve to the real `apps/extension/test/fixtures/youtube/watch.html` file in Node, yet `lint/test-limits.mjs` exits 0 with no diagnostic (`node docs/reviews/stillstats-429/repro/03-variable-and-nested-url-fixtures.mjs` exits 1, reporting all 3 cases bypassed):

1. `const fixturesDir = join(import.meta.dirname, '../../test/fixtures'); readFileSync(join(fixturesDir, 'youtube', 'watch.html'), 'utf8')`
2. `readFileSync(new URL('youtube/watch.html', new URL('../../test/fixtures/', import.meta.url)), 'utf8')`
3. `readFileSync(join(import.meta.dirname, '../../test/fixtures', '.', 'youtube', 'watch.html'), 'utf8')`

**Recommended fix** — Building on `fixturesSegment` and `savedSubdirSegment` from Finding 2, allow optional intermediate `'.'` segments, match nested reversed-argument `new URL(subdir, new URL(fixtures, ...))`, and match single-hop local bindings declared from a `fixturesSegment` literal when passed to `join`/`resolve` or `new URL` with `savedSubdirSegment` (verified on a patched copy against the full live repo — including `packages/database/test/scopes.test.ts`, which mentions both `fixtures` and `youtube` separately — with exit 0 and zero false positives):

```diff
-const savedPageSegments = new RegExp(`${fixturesSegment}\\s*,\\s*${savedSubdirSegment}`)
+const dotSegments = "(?:\\s*,\\s*['\"`]\\.\\/?['\"`])*"
+const savedPageSegments = new RegExp(`${fixturesSegment}${dotSegments}\\s*,\\s*${savedSubdirSegment}`)
+const savedPageUrl = new RegExp(
+  `\\bnew\\s+URL\\s*\\(\\s*${savedSubdirSegment}\\s*,\\s*new\\s+URL\\s*\\(\\s*${fixturesSegment}`,
+)
+const fixturesVarDecl = new RegExp(
+  `\\b(?:const|let|var)\\s+([\\w$]+)\\s*=[^;\\n]*${fixturesSegment}`,
+  'g',
+)
+
+function usesFixturesVar(runtime) {
+  for (const [, name] of runtime.matchAll(fixturesVarDecl)) {
+    const escaped = name.replace(/\$/g, '\\$')
+    if (
+      new RegExp(`\\b${escaped}\\b${dotSegments}\\s*,\\s*${savedSubdirSegment}`).test(runtime) ||
+      new RegExp(`\\bnew\\s+URL\\s*\\(\\s*${savedSubdirSegment}\\s*,\\s*${escaped}\\b`).test(runtime)
+    ) {
+      return true
+    }
+  }
+  return false
+}
```
```diff
   if (fakeGoogleImport.test(runtime)) return true
-  if (savedPage.test(runtime) || savedPageSegments.test(runtime)) return true
+  if (
+    savedPage.test(runtime) ||
+    savedPageSegments.test(runtime) ||
+    savedPageUrl.test(runtime) ||
+    usesFixturesVar(runtime)
+  )
+    return true
```

**Remediation brief**

- **Design intent:** Detect the common single-file indirections around `apps/extension/test/fixtures/{youtube,studio}` — intermediate `'.'` segments, nested `new URL(subdir, new URL(fixtures, ...))`, and a single local variable holding the `fixtures` base path — without matching unrelated occurrences of the words `fixtures` and `youtube` elsewhere in a file (as in `packages/database/test/scopes.test.ts`, which must keep passing). Cross-module re-exports of a generic `fixtures` constant or multi-hop variable aliasing remain outside static regex tracking and stay backstopped by `.claude/rules/youtube-test-limits.md` and code review.
- **Full surface:** `lint/test-limits.mjs:32-33,97` and `lint/lint-fixtures.test.mjs:339-355,452-456` (add failing fixtures for a `fixturesDir` constant and nested `new URL`, plus a passing fixture where `const fixturesDir = join(..., 'fixtures')` is joined with `'highlights'`).
- **Must preserve:** All 65 tests in `lint/lint-fixtures.test.mjs`, `node docs/reviews/stillstats-251/repro/r2-05-test-limits-bypasses-and-fp.mjs`, `packages/database/test/scopes.test.ts` passing without a `// Limits:` header, and `pnpm lint` passing across the full repo with zero false positives.
- **Do not touch:** `stripComments` (`lint/test-limits.mjs:34-35,83-87`) and inline type-only import handling (`lint/test-limits.mjs:38-39`).
- **Proof:** `node docs/reviews/stillstats-429/repro/03-variable-and-nested-url-fixtures.mjs` (exits 1 now; must exit 0 after fix).

### 4. `opensWithLimits` falsely rejects same-line multi-directive block comments and multi-star docblocks that Vitest honors — LOW

- **Location:** `lint/test-limits.mjs:47-52`
- **Attribution:** Pre-existing, untouched — `git show 86a2294c:lint/test-limits.mjs` (lines 38-42) rejected all block-comment `@vitest-` directives. Commit `2176ffe4` added `blockComment` and `onlyDirectives` (`lint/test-limits.mjs:47-52`) to allow block-comment directives, but anchored `blockComment` to end-of-line (`(?:\n|$)`) and stripped at most one leading `*` (`^\s*\*?`), leaving same-line multiple directives and multi-star docblock delimiters rejected.
- **Real-world trigger:** A developer places both `@vitest-environment` and `@vitest-environment-options` on line 1 (`/* @vitest-environment jsdom */ /* @vitest-environment-options {"url": "..."} */` or `/* @vitest-environment jsdom */ // @vitest-environment-options {"url": "..."}`) or writes a triple-star docblock (`/*** @vitest-environment jsdom */` or `/**\n * @vitest-environment jsdom\n ***/`) above `// Limits:`. LOW, capped: zero existing files in the repo use block-comment Vitest directives (`git grep -n -E '/\*.*@vitest-' -- apps/ packages/` returns no matches), and the failure is a loud dev/CI false positive rather than a silent bypass; upgrade to MEDIUM if tests adopt block-comment Vitest directives on a single line or with multi-star banners (check via `git grep -n -E '/\*.*@vitest-' -- apps/ packages/`).

**Evidence** — `lint/test-limits.mjs:47-52`:

```js
const blockComment = /^[^\S\n]*\/\*((?:[^*]|\*(?!\/))*)\*\/[^\S\n]*(?:\n|$)/

function onlyDirectives(body) {
  const lines = body.split('\n').map((line) => line.replace(/^\s*\*?/, '').trim())
  return lines.some((line) => line !== '') && lines.every((line) => /^(?:@vitest-|$)/.test(line))
}
```

**Failure mode** — A scratch Vitest 5.1.2 run confirmed that `/* @vitest-environment jsdom */ /* @vitest-environment-options {"url": "https://www.youtube.com/watch?v=9SvyFna2XGM"} */`, `/* @vitest-environment jsdom */ // @vitest-environment-options {"url": "https://studio.youtube.com/"}`, and `/*** @vitest-environment jsdom */` all activate `jsdom` and set `window.location.href` cleanly (3/3 tests passed), yet `lint/test-limits.mjs` exits 1 on all four cases in `node docs/reviews/stillstats-429/repro/04-multi-block-and-multistar-directives.mjs`.

**Recommended fix** — Allow a directive block comment to be followed on the same line by another block comment or a `// @vitest-` line directive (while still rejecting same-line `// Limits:`, trailing prose, or code via the lookahead), and strip one or more leading asterisks per docblock line:

```diff
-const blockComment = /^[^\S\n]*\/\*((?:[^*]|\*(?!\/))*)\*\/[^\S\n]*(?:\n|$)/
+const blockComment =
+  /^[^\S\n]*\/\*((?:[^*]|\*(?!\/))*)\*\/[^\S\n]*(?=\n|$|\/\*|\/\/[^\S\n]*@vitest-)/
 
 function onlyDirectives(body) {
-  const lines = body.split('\n').map((line) => line.replace(/^\s*\*?/, '').trim())
+  const lines = body.split('\n').map((line) => line.replace(/^\s*\*+/, '').trim())
   return lines.some((line) => line !== '') && lines.every((line) => /^(?:@vitest-|$)/.test(line))
 }
```

**Remediation brief**

- **Design intent:** `opensWithLimits` skips leading blank lines, `// @vitest-` line directives, and block comments containing only `@vitest-` directives before verifying that the next line starts with `// Limits:`. Replacing `(?:\n|$)` with `(?=\n|$|\/\*|\/\/[^\S\n]*@vitest-)` lets multiple directive comments share a line (the next loop iteration validates the following block or line directive, or consumes the newline via `blankOrDirective`) while preserving rejection of trailing prose (`/* @vitest-environment jsdom */ // note`), code (`/* @vitest-environment jsdom */ const x = 1`), and same-line `// Limits:` (`/* @vitest-environment jsdom */ // Limits:`). Changing `^\s*\*?` to `^\s*\*+` accepts `/*** ... */` and `***/` banners while still rejecting star-only empty blocks (`/* *** */`, because `lines.some((line) => line !== '')` is `false`) and CRLF (`\r\n`, because `[^\S\n]*` consumes `\r` before `\n`).
- **Full surface:** `lint/test-limits.mjs:47-52` and `lint/lint-fixtures.test.mjs:385-392,414-430` (add passing fixtures for two block directives on one line and a multi-star docblock, plus failing guards for `/* *** */` and `/* @vitest-environment jsdom */ // note`).
- **Must preserve:** All 65 tests in `lint/lint-fixtures.test.mjs` (especially `header-below-block-comment.ts`, `header-after-block-directive.ts`, and `header-after-docblock-directive.ts`), `node docs/reviews/stillstats-251/repro/r2-05-test-limits-bypasses-and-fp.mjs`, rejection of empty block comments (`/* */`, `/** */`, `/* *** */`), rejection of same-line `/* @vitest-environment jsdom */ // Limits:`, and CRLF handling (all verified on a patched copy).
- **Do not touch:** `blankOrDirective` (`lint/test-limits.mjs:46`) and `// Limits:` line matching (`lint/test-limits.mjs:66`).
- **Proof:** `node docs/reviews/stillstats-429/repro/04-multi-block-and-multistar-directives.mjs` (exits 1 now; must exit 0 after fix).

### 5. `process.chdir(top.stdout.trim())` strips a trailing space from the checkout directory path and crashes with `ENOENT` — LOW

- **Location:** `lint/test-limits.mjs:113`
- **Attribution:** Introduced — `git show 86a2294c:lint/test-limits.mjs` (lines 79-88) did not run `git rev-parse --show-toplevel` or call `process.chdir`; commit `2176ffe4` (`git log --oneline --reverse -S'show-toplevel' 86a2294c..HEAD`) added lines 108-113.
- **Real-world trigger:** Cloning or checking out the repository into a folder whose name ends in whitespace (for example, a macOS folder or scratch directory ending with a space) and running `pnpm lint` or `node lint/test-limits.mjs`. LOW, capped: normal developer checkouts and CI paths do not end in whitespace, and the failure is a loud `ENOENT` crash (exit 1) rather than a silent pass; upgrade to MEDIUM only if automated harnesses or developer clones use directory names with trailing whitespace.

**Evidence** — `lint/test-limits.mjs:108-113`:

```js
const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' })
if (top.status !== 0) {
  console.error(`git rev-parse failed: ${top.stderr}`)
  process.exit(1)
}
process.chdir(top.stdout.trim())
```

**Failure mode** — `git rev-parse --show-toplevel` prints `<toplevel>\n`. When `<toplevel>` ends with a space (such as `.../repo `), `.trim()` removes both `\n` and the trailing space, so `process.chdir` throws `Error: ENOENT: no such file or directory, chdir '.../repo /apps/api' -> '.../repo'` and exits 1 even when every test file in the checkout is clean (`node docs/reviews/stillstats-429/repro/05-trailing-space-checkout-path.mjs` exits 1 with the `ENOENT` traceback).

**Recommended fix** — Strip only the trailing newline emitted by `git rev-parse --show-toplevel`:

```diff
-process.chdir(top.stdout.trim())
+process.chdir(top.stdout.replace(/\r?\n$/, ''))
```

**Remediation brief**

- **Design intent:** `git rev-parse --show-toplevel` emits the exact worktree root path terminated by a single line break (`\n` on POSIX, `\r\n` on Windows). Stripping only `/\r?\n$/` preserves every legal path character (including trailing or leading spaces) while keeping normal paths identical. If `git` fails or is absent, the `top.status !== 0` guard on line 109 already exits 1 before `chdir` runs.
- **Full surface:** `lint/test-limits.mjs:113` and `lint/lint-fixtures.test.mjs:533-567` (add a test running `lint/test-limits.mjs` inside a scratch checkout whose directory name ends in a space).
- **Must preserve:** All 65 tests in `lint/lint-fixtures.test.mjs` (especially the 3 subdirectory tests at `lint/lint-fixtures.test.mjs:533-567`), `node docs/reviews/stillstats-251/repro/r2-05-test-limits-bypasses-and-fp.mjs`, and fail-closed exit 1 when `git rev-parse` fails.
- **Do not touch:** The `git rev-parse --show-toplevel` anchor mechanism (do NOT replace with `runFromRepoRoot()`, which would break scratch-repo tests in `lint/lint-fixtures.test.mjs`).
- **Proof:** `node docs/reviews/stillstats-429/repro/05-trailing-space-checkout-path.mjs` (exits 1 now; must exit 0 after fix).

## Reviewed and Dismissed

- held: Attack 5 — Scratch Node harness verified all 12 `opensWithLimits` cases: single-line JSDoc `/** @vitest-environment jsdom */`, multi-directive docblock with blank `*` line, mixed block + line directive, CRLF (`\r\n`) block + docblock directives, indented block directive, and `**/` closing docblock all pass (exit 0); empty `/* */`, empty `/**\n *\n */`, directive + prose docblock, block directive + trailing `// note`, block directive with no `// Limits:`, and unclosed `/*` before `// Limits:` all fail (exit 1).
- held: Attack 6 — Scratch Node harness verified all 12 `savedPageSegments` cases: multiline formatted `join`, mixed `'fixtures', "studio/dashboard.html"` quotes, trailing slashes `'../../test/fixtures/', 'studio/'`, inline comment between `'fixtures',` and `'youtube'`, simple template literal `` `youtube/${n}.html` ``, transitive relative helper import using split segments, and split segments after a regex literal all fail (exit 1); comment-only split segments, `'my-fixtures', 'youtube'`, `'fixtures', 'youtube-help'`, `'fixtures', 'studio-v2'`, and `'test', 'fixtures', 'highlights'` all pass (exit 0).
- held: Attack 7 — Running `node lint/test-limits.mjs` from `.`, `apps/api`, `apps/extension/src/surfaces`, and `lint` inside this live git worktree exited 0 with zero output, and running it from `apps/web/src` inside a scratch linked git worktree (`git worktree add`) failed with exit 1 and reported the repo-relative path `apps/api/src/missing.test.ts` (never inspecting the parent repo).
- held: Attack 8 — Running `lint/test-limits.mjs` in a non-git temp directory, inside `.git`, and with `PATH=""` (missing `git`) all failed closed with exit 1; a staged-then-deleted test file and a broken symlink test file were both skipped cleanly with exit 0 and no `ENOENT` crash.
- held: Attack 9 — Running `docs/reviews/stillstats-251/repro/r2-05-test-limits-bypasses-and-fp.mjs` and all 9 new `lint/lint-fixtures.test.mjs` cases against `git show 86a2294c:lint/test-limits.mjs` proved all 3 repro cases and all 7 new behavior cases (`saved-page-segments.ts`, `saved-studio-segments.ts`, `header-after-block-directive.ts`, `header-after-docblock-directive.ts`, and all 3 subdirectory tests) are red at `$BASE` and green at `HEAD`, while the 2 negative-guard fixtures (`header-below-block-comment.ts`, `other-fixture-segments.ts`) stay green on both; audit of `lint/fixtures/test-limits/` confirmed all 32 fixtures are referenced (0 unused).
- cleared: Attack 11 (`lint/test-limits.mjs:46-67,108-134`, `lint/lint-fixtures.test.mjs:248-266`, `package.json:11`) — `lint/test-limits.mjs` is a read-only CLI script with no shared mutable state (each `standsInForGoogle` call creates a fresh `seen = new Set()`); `checkLimits` isolates every run in a fresh `mkdtempSync` directory removed in `finally`; `git grep test-limits` confirms `package.json:11` and `lint/lint-fixtures.test.mjs:258` are the only callers and exit codes/diagnostics are preserved; and `opensWithLimits` terminates strictly (`blankOrDirective` cannot match empty string when `rest !== ''`, `blockComment` consumes at least 4 characters, and `(?:[^*]|\*(?!\/))*` has mutually exclusive branches so it runs in linear time).

## Verdict

**0 CRITICAL, 0 HIGH, 0 MEDIUM, 5 LOW** — ready to merge as-is (zero merge blockers). All five proven breaks are **LOW** follow-ups (`01` leading `./` or `/` on split segments, `02` split template literals with inner quotes, `03` local `fixturesDir` constant / nested `new URL` / intermediate `'.'` segment, `04` same-line multiple Vitest block directives and multi-star docblocks, and `05` `top.stdout.trim()` stripping a trailing space from a checkout directory path).
