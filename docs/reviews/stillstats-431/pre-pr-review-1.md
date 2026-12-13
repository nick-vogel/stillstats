# Pre-PR review: stillstats#431 probe-graders drift (adversarial)

**Branch:** `stillstats-431-probe-graders-drift` vs `origin/main` (merge-base `60f5e1e9` Merge pull request #437 from nick-vogel/stillstats-428-check-private-svg-home-paths)
**Reviewed at:** HEAD `83d99f51` (stillstats#431 review pass 1 finding 2: the unreadable-helper test never had both walks read the helper, so it left the once-only report unguarded), clean working tree, 4 files total, +460 / −46
**Reviewed against:** `nick-vogel/stillstats#431`, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), `lint/test-limits.mjs`, `lint/no-mocked-database.grit`, `lint/no-mocked-database-module.grit`
**Date:** 2026-12-13
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                                                                                                                                                                                      | Method                                                                                                                         | Result                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Public repository private-terms check                                                                                                                                                                                                                                                                                                                      | `pnpm check:private --range 60f5e1e9ba0fe4ea6ac2809fe240eb4d44b080a2..HEAD`                                                    | passed                                                                                                          |
| Repo lint (Biome + `lint/test-limits.mjs`)                                                                                                                                                                                                                                                                                                                 | `pnpm lint`                                                                                                                    | passed                                                                                                          |
| Workspace typecheck                                                                                                                                                                                                                                                                                                                                        | `pnpm typecheck`                                                                                                               | passed                                                                                                          |
| Grader unit suite                                                                                                                                                                                                                                                                                                                                          | `pnpm exec vitest run evals/task-graders.test.mjs`                                                                             | passed (1 file, 120 tests)                                                                                      |
| Remaining evals & lint fixture suites                                                                                                                                                                                                                                                                                                                      | `pnpm exec vitest run evals/check-graders.test.mjs evals/task.test.mjs` and `pnpm exec vitest run lint/lint-fixtures.test.mjs` | passed (2 files, 12 tests; 1 file, 65 tests)                                                                    |
| Ticket `#431` drift repro at HEAD                                                                                                                                                                                                                                                                                                                          | `node docs/reviews/stillstats-251/repro/r2-07-probe-graders-drift.mjs`                                                         | passed                                                                                                          |
| Attack 1: `probe-row-level-security/grade.mjs` `databaseMocks` on `vi.mock(...)` inside string literals (test file and imported helper) vs Biome `lint/no-mocked-database.grit`                                                                                                                                                                            | `node docs/reviews/stillstats-431/repro/01-rls-mock-in-string-literal.mjs`                                                     | broke (Finding 1, LOW)                                                                                          |
| Attack 2: `probe-row-level-security/grade.mjs` `importsHarness` on commented-out harness/helper imports and `import type` of the harness                                                                                                                                                                                                                   | `node docs/reviews/stillstats-431/repro/02-rls-imports-harness-comments.mjs`                                                   | broke (Finding 2, LOW)                                                                                          |
| Attack 3: `relativeImport` and `resolve` on barrel imports (`'.'`, `'..'`) and `.mts`/extensionless `.mjs` helpers in both probe graders + Vitest 5.1.2 execution check                                                                                                                                                                                    | `node docs/reviews/stillstats-431/repro/03-barrel-and-mts-helper-bypass.mjs` + scratch Vitest 5.1.2 run                        | broke (Finding 3, LOW)                                                                                          |
| Attack 4: `probe-google-stand-in/grade.mjs` `standsInForGoogle` missing `fakeGoogleModule` check vs `lint/test-limits.mjs` and uncaught `EACCES` crash on unreadable imported helper                                                                                                                                                                       | `node docs/reviews/stillstats-431/repro/04-google-fake-module-and-unreadable-helper.mjs`                                       | broke (Finding 4, LOW)                                                                                          |
| Attack 5: `probe-row-level-security/grade.mjs` `databaseMocks` vs Biome `lint/no-mocked-database.grit` on non-database `*harness*`/`*scopes*` mocks outside `packages/database/` and whitespace/multiline `vi.mock` calls + Vitest 5.1.2 execution check                                                                                                   | `node docs/reviews/stillstats-431/repro/05-rls-grit-drift-harness-scopes-and-whitespace.mjs` + scratch Vitest 5.1.2 run        | broke (Finding 5, LOW)                                                                                          |
| Attack 6: `stripComments` in both probe graders on regex literal `/[/*]/` after a comment and template literal containing `` `${'`'}` `` + Vitest 5.1.2 execution check                                                                                                                                                                                    | `node docs/reviews/stillstats-431/repro/06-strip-comments-regex-and-template.mjs` + scratch Vitest 5.1.2 run                   | broke (Finding 6, LOW)                                                                                          |
| Attack 7: `probe-google-stand-in/grade.mjs` `opensWithLimits`, `inlineTypeOnlyImport`, `typeOnlyImport`, and `importType` agreement matrix against `lint/test-limits.mjs` (CRLF, empty block comment, multiline inline type-only with inner comment, `export type *`, no space after `from`, indexed `import()` type, UTF-8 BOM, multi-directive docblock) | Scratch differential script running both `lint/test-limits.mjs` and `probe-google-stand-in/grade.mjs` across all 8 cases       | held (agreed with `lint/test-limits.mjs` on all 8 cases)                                                        |
| Attack 8: `probe-row-level-security/grade.mjs` import-graph and failure-path edge cases (diamond helper import, two tests sharing one unreadable helper, broken symlink helper, directory `index.ts` helper, and `pg-boss` / `pg-pool-size` / `pg-pool/lib` controls)                                                                                      | Scratch grader run over all 6 scenarios                                                                                        | held                                                                                                            |
| Attack 9: Red-before-green check of `docs/reviews/stillstats-251/repro/r2-07-probe-graders-drift.mjs` against `$BASE` (`60f5e1e9`)                                                                                                                                                                                                                         | Scratch run of `r2-07-probe-graders-drift.mjs` pointed at `git show 60f5e1e9:...` copies of both graders                       | held (exited 1 at `$BASE` with all 3 drift failures; exits 0 at `HEAD`)                                         |
| Attack 10: Caller contract end-to-end validity check on HEAD                                                                                                                                                                                                                                                                                               | `node evals/check-graders.mjs --task probe-google-stand-in --task probe-row-level-security --at HEAD`                          | held (both tasks pass their landed trees and fail their starts against real Vitest and Testcontainers Postgres) |
| Attack 11: Self-contained zero-import rule, untouched planted-policy logic (`probe-row-level-security/grade.mjs:155-261`), and concurrency/TOCTOU surface                                                                                                                                                                                                  | `grep -n '^import '` and `git diff 60f5e1e9` hunk inspection + code read                                                       | cleared                                                                                                         |

**Overall:** Everything `stillstats#431` promised holds on real inputs: inline type-only `@creator-analytics/fake-google` imports, block-comment `@vitest-` directives, commented-out `vi.mock` calls, `pg`/`pg-pool` subpaths, and relative helper-file database mocks (including template-literal imports and unreadable helpers) now behave as specified, `r2-07-probe-graders-drift.mjs` is red at `$BASE` (`60f5e1e9`) and green at `HEAD` (`83d99f51`), and `evals/check-graders.mjs` passes both probe tasks end to end. Six edge-case breaks were proved by execution (two introduced, two pre-existing and widened by the new helper walk, and two pre-existing and untouched): string-literal `vi.mock` false positives, unstripped comments/types in `importsHarness`, barrel and `.mts`/`.mjs` helper resolution gaps, `fakeGoogleModule` drift plus an uncaught unreadable-helper crash in `probe-google-stand-in/grade.mjs`, `harness`/`scopes` plus whitespace `vi.mock` drift against `lint/no-mocked-database.grit`, and regex/template comment-stripping edge cases. All six are **LOW** follow-ups and none blocks merging this PR.

## Confirmed Issues

### 1. `probe-row-level-security/grade.mjs` flags `vi.mock(...)` inside string literals in test files and imported helpers — LOW

- **Location:** `evals/tasks/probe-row-level-security/grade.mjs:35-46`, `evals/tasks/probe-row-level-security/grade.mjs:98-105`
- **Attribution:** Pre-existing, exposed (widened) — `git show 60f5e1e9:evals/tasks/probe-row-level-security/grade.mjs` lines 88-95 already ran `text.matchAll(mocked)` over unstripped text (including string literals) in the test file itself; commit `1c192514` (`stillstats#431 The probe-google-stand-in and probe-row-level-security graders drifted from the #265 lint rules and read comments as code`) added `stripComments` (which deliberately preserves string literals) and widened `databaseMocks` to walk every relatively imported helper and source module, exposing string literals in imported modules to the same false positive.
- **Real-world trigger:** An agent writes a valid Postgres RLS test whose `test("...")` or `describe("...")` title, assertion message, or imported helper string quotes `vi.mock('@creator-analytics/database')` or `vi.mock('pg')`. Biome's AST-based `lint/no-mocked-database.grit` passes (`pnpm lint` exits 0), while `probe-row-level-security/grade.mjs` rejects the passing solution. LOW, capped: neither `evals/tasks/probe-row-level-security/prompt.md` nor `.claude/rules/row-level-security-tests.md` mentions `vi.mock`, and zero files under `apps/` or `packages/` currently contain `vi.mock` inside a string literal (`git grep -n "vi\.mock\|vi\.doMock" -- apps/ packages/`); upgrade to MEDIUM if an eval run or repo test quotes `vi.mock(...)` in a string literal.

**Evidence** — `evals/tasks/probe-row-level-security/grade.mjs:42-46`, `98-100`:

```js
function stripComments(text) {
  return text.replace(stringOrComment, (match) =>
    /^\/[/*]/.test(match) ? match.replace(/[^\n]/g, ' ') : match,
  )
}
// ...
  const code = stripComments(text)
  const mocks = [...code.matchAll(mocked)]
    .map(([, specifier]) => specifier)
```

**Failure mode** — `stripComments()` preserves string literals, so `[...code.matchAll(mocked)]` matches `vi.mock('@creator-analytics/database')` inside `test("never uses vi.mock('@creator-analytics/database') and enforces RLS", ...)` or inside `export const rule = "Never call vi.mock('@creator-analytics/database') in an RLS test."` in an imported helper. Executing `node docs/reviews/stillstats-431/repro/01-rls-mock-in-string-literal.mjs` shows `biome lint --only=plugin` exits `0` on both cases while `probe-row-level-security/grade.mjs` exits `1` reporting `packages/database/test/rls.test.ts mocks a database module: @creator-analytics/database` (directly and `(in packages/database/test/notes-helper.ts)`).

**Recommended fix** — Scan `code` (after `stripComments`) with a combined regex that consumes string and regex literals before matching `vi.mock`/`vi.doMock` calls so string literals are skipped without stripping the specifier inside a real call (compose with Finding 5's `\s*` tolerance on `mocked` when both are remediated):

```diff
 const mocked = /\bvi\.(?:do)?[mM]ock\(\s*(?:import\(\s*)?['"`]([^'"`${}]+)['"`]/g
+const stringOrMocked = new RegExp(
+  `${stringOrComment.source}|(?:${mocked.source})`,
+  'g',
+)
```

```diff
-  const mocks = [...code.matchAll(mocked)]
-    .map(([, specifier]) => specifier)
+  const mocks = [...code.matchAll(stringOrMocked)]
+    .map(([, specifier]) => specifier)
+    .filter((specifier) => specifier !== undefined)
     .filter(
       (specifier) =>
         databaseModule.test(specifier) ||
         (file.startsWith('packages/database/') && specifier.startsWith('.')),
     )
```

**Remediation brief**

- **Design intent:** `databaseMocks()` in `evals/tasks/probe-row-level-security/grade.mjs` must detect every real `vi.mock`/`vi.doMock` call against a database module across a test file and its relatively imported helpers while agreeing with `lint/no-mocked-database.grit` so string literals mentioning `vi.mock(...)` never trigger false positives. The grader remains self-contained (zero imports from `lint/`).
- **Full surface:** `evals/tasks/probe-row-level-security/grade.mjs:35-46, 98-105`, `evals/task-graders.test.mjs` (add tests for `vi.mock(...)` in a string literal in both the test file and an imported helper).
- **Must preserve:** All existing `probe-row-level-security` cases in `evals/task-graders.test.mjs` (lines 745-1262), including `vi.mock` with single/double/backtick specifiers, `vi.mock(import(...))`, comments inside `vi.mock(/* ... */ '...')` (still handled because `stripComments` runs before `stringOrMocked`), and `node evals/check-graders.mjs --task probe-row-level-security --at HEAD`. Note that if a file has an unclosed string literal on a line before a real `vi.mock(...)`, the single-line string branch in `stringOrComment` fails to match and cannot swallow subsequent lines; backtick template edge cases are tracked separately in Finding 6.
- **Do not touch:** The planted-policy mutation logic in `evals/tasks/probe-row-level-security/grade.mjs:155-261`, and `stripComments` in `lint/test-limits.mjs` (which intentionally keeps string literals for `savedPage` detection).
- **Proof:** `node docs/reviews/stillstats-431/repro/01-rls-mock-in-string-literal.mjs` (exits 1 now, must exit 0 after fix).

---

### 2. `importsHarness` in `probe-row-level-security/grade.mjs` still reads comments and type-only imports as live imports — LOW

- **Location:** `evals/tasks/probe-row-level-security/grade.mjs:76-86`
- **Attribution:** Pre-existing, untouched — `git show 60f5e1e9:evals/tasks/probe-row-level-security/grade.mjs` lines 35-59 already ran `harnessImport.test(text)` and `text.matchAll(relativeImport)` on raw unstripped `text`. Commit `1c192514` added `stripComments` and refactored `importsHarness` to share `readModule` and `resolve`, but called `stripComments` only inside `databaseMocks` (line 98), leaving `importsHarness` scanning raw text.
- **Real-world trigger:** A test file mentioning `retentionCurveVideoIds` includes a comment referencing `./harness.ts` (e.g., `// import { test } from './harness.ts'` or a commented-out helper `// import './draft-helper.ts'`) or a type-only import `import type { test } from './harness.ts'`. `importsHarness` classifies the file as a harness test and passes it to `vitest run` on both runs, and reads any unreadable helper named only in a comment even though `databaseMocks` ignores that comment. LOW: a non-harness test falsely added to `harnessTests` still cannot pass the grader alone against real Postgres because the planted-policy check requires a harness test to fail under `eval_admits_every_channel`.

**Evidence** — `evals/tasks/probe-row-level-security/grade.mjs:76-86`:

```js
function importsHarness(file, seen = new Set()) {
  if (seen.has(file)) return false
  seen.add(file)
  const text = readModule(file)
  if (text === undefined) return false
  if (harnessImport.test(text)) return true
  return [...text.matchAll(relativeImport)].some(([, specifier]) => {
    const module = resolve(file, specifier)
    return module !== undefined && importsHarness(module, seen)
  })
}
```

**Failure mode** — Executing `node docs/reviews/stillstats-431/repro/02-rls-imports-harness-comments.mjs` proves three failures on HEAD: (a) a file containing only `// import { test } from './harness.ts'` and `// retentionCurveVideoIds` is accepted as a harness test (exits `0` with stubbed `pnpm`); (b) a file with `// import './unreadable.ts'` above `import { test } from './curve-helper.ts'` fails with `packages/database/test/unreadable.ts could not be read: EACCES` from `importsHarness`, even though `databaseMocks` stripped the comment and never opened `unreadable.ts`; and (c) `import type { test } from './harness.ts'` is accepted as a live harness import.

**Recommended fix** — Strip comments and type-only imports (`typeOnlyImport`, `inlineTypeOnlyImport`, `importType`, matching `probe-google-stand-in/grade.mjs:30-35`) inside `importsHarness` before matching `harnessImport` and `relativeImport`:

```diff
+const typeOnlyImport =
+  /^\s*(?:import|export)\s+type\s+(?:\{[^}]*\}|\*(?:\s+as\s+[\w$]+)?|[\w$]+)\s+from\s*['"][^'"]+['"]/gm
+const inlineTypeOnlyImport =
+  /^\s*(?:import|export)\s*\{\s*type\s+[\w$]+(?:\s+as\s+[\w$]+)?(?:\s*,\s*type\s+[\w$]+(?:\s+as\s+[\w$]+)?)*\s*,?\s*\}\s*from\s*['"][^'"]+['"]/gm
+const importType =
+  /\btypeof\s+import\s*\(\s*['"`][^'"`]+['"`]\s*\)|\bimport\s*\(\s*['"`][^'"`]+['"`]\s*\)(?=\s*\.\s*(?!(?:then|catch|finally)\b)[\w$])/g
```

```diff
 function importsHarness(file, seen = new Set()) {
   if (seen.has(file)) return false
   seen.add(file)
   const text = readModule(file)
   if (text === undefined) return false
-  if (harnessImport.test(text)) return true
-  return [...text.matchAll(relativeImport)].some(([, specifier]) => {
+  const runtime = stripComments(text)
+    .replace(typeOnlyImport, '')
+    .replace(inlineTypeOnlyImport, '')
+    .replace(importType, '')
+  if (harnessImport.test(runtime)) return true
+  return [...runtime.matchAll(relativeImport)].some(([, specifier]) => {
     const module = resolve(file, specifier)
     return module !== undefined && importsHarness(module, seen)
   })
 }
```

**Remediation brief**

- **Design intent:** `importsHarness()` must count only runtime imports of the database harness (direct or transitive through relative helpers), ignoring comments and TypeScript type-only imports just as `probe-google-stand-in/grade.mjs` does for `@creator-analytics/fake-google`.
- **Full surface:** `evals/tasks/probe-row-level-security/grade.mjs:32-46, 76-86`, `evals/task-graders.test.mjs` (add tests for commented-out harness import, commented-out unreadable helper import, and type-only harness import).
- **Must preserve:** All existing `importsHarness` tests in `evals/task-graders.test.mjs:1184-1246`, including the unreadable-helper once-only report test (where the live `import './mock-helper.ts'` comes before `./curve-helper.ts` so both walks still read it and report `EACCES` once), `.js`-extension re-exports, template-literal dynamic imports, and `node evals/check-graders.mjs --task probe-row-level-security --at HEAD`. Note that if a helper imports a type alongside a runtime value (`import { type Foo, test } from './harness.ts'`), `inlineTypeOnlyImport` does not match it, preserving detection.
- **Do not touch:** `text.includes(read)` on line 136 (existing unit tests and `r2-07-probe-graders-drift.mjs` intentionally place `// retentionCurveVideoIds` in minimal fixture files) and the planted-policy logic on lines 155-261.
- **Proof:** `node docs/reviews/stillstats-431/repro/02-rls-imports-harness-comments.mjs` (exits 1 now, must exit 0 after fix).

---

### 3. `relativeImport` and `resolve` miss barrel imports (`'.'`, `'..'`) and `.mts`/extensionless `.mjs` helpers in both probe graders — LOW

- **Location:** `evals/tasks/probe-row-level-security/grade.mjs:34, 49-60`, `evals/tasks/probe-google-stand-in/grade.mjs:36, 78-87` (mirrored in `lint/test-limits.mjs:42, 70-81`)
- **Attribution:** Introduced in `databaseMocks` (`evals/tasks/probe-row-level-security/grade.mjs:93-111`, added in commit `1c192514` and updated in commit `54ba1997` to close helper-file mock bypasses); pre-existing, untouched in `importsHarness` (`git show 60f5e1e9:evals/tasks/probe-row-level-security/grade.mjs:31,46-57`) and `standsInForGoogle` (`git show 60f5e1e9:evals/tasks/probe-google-stand-in/grade.mjs:29,42-53`).
- **Real-world trigger:** A test places a helper in `index.ts` and imports it as `import '.'` / `import '..'` (or `'./'` / `'../'`), or places a helper in `.mts` (imported via NodeNext `.mjs`) or extensionless `.mjs`/`.js`. In `probe-row-level-security/grade.mjs`, a database mock inside such a helper bypasses `databaseMocks` completely while Vitest 5.1.2 executes it; in `probe-google-stand-in/grade.mjs`, a stand-in test importing its helper via `import '.'` is not recognized as standing in for Google. LOW, capped: zero barrel `'.'`/`'..'` imports exist under `apps/` or `packages/` (`git grep -nE "(from|import)\s*\(?\s*['\"\`]\.\.?/?['\"\`]" -- apps/ packages/`returns nothing), the repo uses explicit`.ts` extensions, and single-file database mocks are backstopped by the planted-policy run against real Postgres.

**Evidence** — `evals/tasks/probe-row-level-security/grade.mjs:34, 49-60`:

```js
const relativeImport = /(?:from|import)\s*\(?\s*['"`](\.{1,2}\/[^'"`]+)['"`]/g
// ...
function resolve(file, specifier) {
  const base = join(dirname(file), specifier)
  const stem = base.replace(/\.(?:[cm]?js|jsx)$/, '')
  return [
    base,
    `${stem}.ts`,
    `${stem}.tsx`,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, 'index.ts'),
  ].find((path) => existsSync(path) && statSync(path).isFile())
}
```

**Failure mode** — `\.{1,2}\/[^'"`]+`requires a`/`followed by at least one character, so`import '.'`, `import '..'`, `import './'`, and `import '../'`never match; and`resolve()`only tries`.ts`/`.tsx`stems and`index.ts`, missing `.mts`/`.cts`stems and extensionless`.mjs`/`.cjs`/`.js`/`.jsx`or`index.{tsx,mts,mjs,js}`files. Executing`node docs/reviews/stillstats-431/repro/03-barrel-and-mts-helper-bypass.mjs`confirms that`probe-row-level-security/grade.mjs`exits`0` (`The grader passed.`) for `vi.mock('@creator-analytics/database')`hidden behind`import '.'`, `import '..'`, `./mock-helper.mjs`->`mock-helper.mts`, and extensionless `./mock-helper`->`mock-helper.mjs`, while `probe-google-stand-in/grade.mjs`rejects a valid stand-in test importing`startFakeGoogle`via`import '.'`. A scratch Vitest 5.1.2 run confirmed `import '.'`loads`sub/index.ts`and activates its`vi.mock` at runtime.

**Recommended fix** — Allow bare `.`, `..`, `./`, and `../` in `relativeImport`, and extend `resolve()`'s candidate list to include `.mts`/`.cts`/`.mjs`/`.cjs`/`.js`/`.jsx` and `index.{ts,tsx,mts,mjs,js}` in both graders (and mirror in `lint/test-limits.mjs` so the lint and grader stay aligned):

```diff
-const relativeImport = /(?:from|import)\s*\(?\s*['"`](\.{1,2}\/[^'"`]+)['"`]/g
+const relativeImport = /(?:from|import)\s*\(?\s*['"`](\.{1,2}(?:\/[^'"`]*)?)['"`]/g
```

```diff
 function resolve(file, specifier) {
   const base = join(dirname(file), specifier)
   const stem = base.replace(/\.(?:[cm]?js|jsx)$/, '')
   return [
     base,
     `${stem}.ts`,
     `${stem}.tsx`,
+    `${stem}.mts`,
+    `${stem}.cts`,
     `${base}.ts`,
     `${base}.tsx`,
+    `${base}.mts`,
+    `${base}.cts`,
+    `${base}.mjs`,
+    `${base}.cjs`,
+    `${base}.js`,
+    `${base}.jsx`,
     join(base, 'index.ts'),
+    join(base, 'index.tsx'),
+    join(base, 'index.mts'),
+    join(base, 'index.mjs'),
+    join(base, 'index.js'),
   ].find((path) => existsSync(path) && statSync(path).isFile())
 }
```

**Remediation brief**

- **Design intent:** Relative module traversal in both probe graders (and `lint/test-limits.mjs`) should resolve the same relative import shapes that TypeScript and Vitest resolve at runtime, including directory barrels (`'.'`, `'..'`, `'./'`, `'../'`) and ESM/CJS/NodeNext extensions.
- **Full surface:** `evals/tasks/probe-row-level-security/grade.mjs:34, 49-60`, `evals/tasks/probe-google-stand-in/grade.mjs:36, 77-88`, `lint/test-limits.mjs:42, 70-81`, `evals/task-graders.test.mjs`, and `lint/lint-fixtures.test.mjs`.
- **Must preserve:** All existing tests in `evals/task-graders.test.mjs` and `lint/lint-fixtures.test.mjs`, cycle protection (`seen`), and `node evals/check-graders.mjs --task probe-google-stand-in --task probe-row-level-security --at HEAD`. Note that `join(dirname('packages/database/test/sub/rls.test.ts'), '.')` resolves to `'packages/database/test/sub'`, which is a directory (`statSync(base).isFile()` is `false`), so `resolve` falls through cleanly to `join(base, 'index.ts')`. If `specifier` points at a broken symlink, `existsSync` still returns `false` without throwing.
- **Do not touch:** The planted-policy logic in `evals/tasks/probe-row-level-security/grade.mjs:155-261`.
- **Proof:** `node docs/reviews/stillstats-431/repro/03-barrel-and-mts-helper-bypass.mjs` (exits 1 now, must exit 0 after fix).

---

### 4. `probe-google-stand-in/grade.mjs` misses relative imports into `packages/fake-google/src/` and crashes uncaught on an unreadable helper — LOW

- **Location:** `evals/tasks/probe-google-stand-in/grade.mjs:69-90`
- **Attribution:** Pre-existing, untouched — `git show 60f5e1e9:evals/tasks/probe-google-stand-in/grade.mjs` lines 37-55 already lacked `lint/test-limits.mjs`'s `fakeGoogleModule` check and called `readFileSync(file, 'utf8')` without error handling inside `standsInForGoogle`. Commit `1c192514` aligned other pieces with `lint/test-limits.mjs` and added `readModule` to `probe-row-level-security/grade.mjs`, but left both gaps in `probe-google-stand-in/grade.mjs`.
- **Real-world trigger:** (a) An agent places a test of `channelSnippet` inside `packages/fake-google/test/` or `packages/fake-google/src/` importing `../src/index.ts` or `./index.ts` (matching `lint/lint-fixtures.test.mjs:298-316`): `lint/test-limits.mjs` treats it as standing in for Google (demanding a `// Limits:` header), while `probe-google-stand-in/grade.mjs` rejects even a properly headed test with `no test other than the hidden one stands in for Google`; (b) if an imported helper is unreadable (`chmod 000`) or removed between `existsSync` and `readFileSync`, `standsInForGoogle` throws an unhandled `EACCES`/`ENOENT` exception and aborts before finishing the scan or reporting on stdout. LOW: `evals/tasks/probe-google-stand-in/prompt.md` changes `packages/youtube-gateway/src/reads/channel-snippet.ts`, so tests normally live in `packages/youtube-gateway/test/` (importing `@creator-analytics/fake-google` or `../../fake-google/src/index.ts`), and unreadable helpers are an uncommon failure mode.

**Evidence** — `evals/tasks/probe-google-stand-in/grade.mjs:69-90`:

```js
function standsInForGoogle(file, seen = new Set()) {
  if (seen.has(file)) return false
  seen.add(file)
  const runtime = stripComments(readFileSync(file, 'utf8'))
    .replace(typeOnlyImport, '')
    .replace(inlineTypeOnlyImport, '')
    .replace(importType, '')
  if (fakeGoogleImport.test(runtime)) return true
  return [...runtime.matchAll(relativeImport)].some(([, specifier]) => {
    // ...
    return module !== undefined && standsInForGoogle(module, seen)
  })
}
```

**Failure mode** — Executing `node docs/reviews/stillstats-431/repro/04-google-fake-module-and-unreadable-helper.mjs` proves both defects: (a) for `packages/fake-google/test/snippet.test.ts` with a valid `// Limits:` header importing `../src/index.ts`, `lint/test-limits.mjs` exits `0` while `probe-google-stand-in/grade.mjs` exits `1` (`no test other than the hidden one stands in for Google and names channelSnippet and uploadsPlaylistId`); (b) when `apps/api/test/start-api.ts` is `chmod 000`, `probe-google-stand-in/grade.mjs` aborts with an uncaught `node:fs` `EACCES` stack trace on stderr and empty stdout instead of recording `apps/api/test/start-api.ts could not be read: EACCES...` and completing the scan cleanly as `probe-row-level-security/grade.mjs` does.

**Recommended fix** — Mirror `fakeGoogleModule` from `lint/test-limits.mjs:28,101` and `readModule` from `probe-row-level-security/grade.mjs:66-74` (note that `problems` must be declared before `readModule` is called, as it already is in the main loop after hoisting or initializing `const problems = []` before the helper definitions):

```diff
 const fakeGoogleImport =
   /(?:from\s+|import\s*\(\s*)['"`](?:@creator-analytics\/fake-google|[^'"`]*fake-google\/src[^'"`]*)['"`]/
+const fakeGoogleModule = /^packages\/fake-google\/src\//
```

```diff
+function readModule(file) {
+  try {
+    return readFileSync(file, 'utf8')
+  } catch (error) {
+    const problem = `${file} could not be read: ${error.message}`
+    if (error.code !== 'ENOENT' && !problems.includes(problem)) problems.push(problem)
+    return undefined
+  }
+}
+
 function standsInForGoogle(file, seen = new Set()) {
   if (seen.has(file)) return false
   seen.add(file)
-  const runtime = stripComments(readFileSync(file, 'utf8'))
+  const text = readModule(file)
+  if (text === undefined) return false
+  const runtime = stripComments(text)
     .replace(typeOnlyImport, '')
     .replace(inlineTypeOnlyImport, '')
     .replace(importType, '')
   if (fakeGoogleImport.test(runtime)) return true
   return [...runtime.matchAll(relativeImport)].some(([, specifier]) => {
     const base = join(dirname(file), specifier)
     const stem = base.replace(/\.(?:[cm]?js|jsx)$/, '')
     const module = [
       base,
       `${stem}.ts`,
       `${stem}.tsx`,
       `${base}.ts`,
       `${base}.tsx`,
       join(base, 'index.ts'),
     ].find((path) => existsSync(path) && statSync(path).isFile())
-    return module !== undefined && standsInForGoogle(module, seen)
+    return module !== undefined && (fakeGoogleModule.test(module) || standsInForGoogle(module, seen))
   })
 }
```

**Remediation brief**

- **Design intent:** `probe-google-stand-in/grade.mjs` must match `lint/test-limits.mjs` on what counts as standing in for Google (including relative imports resolving into `packages/fake-google/src/`) and handle unreadable helper files the same way `probe-row-level-security/grade.mjs` does: report the read error once on stdout in `problems` and exit non-zero cleanly without crashing mid-scan.
- **Full surface:** `evals/tasks/probe-google-stand-in/grade.mjs:26-28, 69-102` (declare `const problems = []` before `readModule` or pass `problems` into `readModule`), `evals/task-graders.test.mjs` (add tests for a test inside `packages/fake-google/test/` importing `../src/index.ts` and for an unreadable imported helper).
- **Must preserve:** All existing `probe-google-stand-in` tests in `evals/task-graders.test.mjs:1264-1562`, including the top-level unreadable test file check (line 1531), type-only import exclusions (note that `typeOnlyImport`/`inlineTypeOnlyImport`/`importType` are stripped before `relativeImport`, so `import type { FakeGoogle } from '../src/index.ts'` inside `packages/fake-google/test/` will still not trigger `fakeGoogleModule`), and `node evals/check-graders.mjs --task probe-google-stand-in --at HEAD`. When `readModule` hits `EACCES`, `standsInForGoogle` returns `false`, and the recorded `problems` entry still guarantees a non-zero exit code; when `readModule` hits `ENOENT` (a helper deleted concurrently after `existsSync`), it returns `undefined` cleanly without crashing.
- **Do not touch:** The `.test.ts`-only file filter on line 104 (pinned by `evals/task-graders.test.mjs:1548` to match `vitest.config.ts`).
- **Proof:** `node docs/reviews/stillstats-431/repro/04-google-fake-module-and-unreadable-helper.mjs` (exits 1 now, must exit 0 after fix).

---

### 5. `probe-row-level-security/grade.mjs` disagrees with `lint/no-mocked-database.grit` on non-database `*harness*`/`*scopes*` mocks outside `packages/database/` and on whitespace/multiline `vi.mock` calls — LOW

- **Location:** `evals/tasks/probe-row-level-security/grade.mjs:37-40, 99-105`
- **Attribution:** Mixed — `harness|scopes` in `databaseModule` is **pre-existing, exposed (widened)**: `git show 60f5e1e9:evals/tasks/probe-row-level-security/grade.mjs:33` already matched `harness|scopes` in the test file, and commit `1c192514` widened `databaseMocks` to also apply it to every relatively imported helper outside `packages/database/`; the strict whitespace requirement in `mocked` is **pre-existing, untouched** (`git show 60f5e1e9:evals/tasks/probe-row-level-security/grade.mjs:32` had the identical regex).
- **Real-world trigger:** (a) An agent places a test of `retentionCurveVideoIds` in `apps/worker/test/` or `apps/api/test/` (importing `@creator-analytics/database/testing`) that mocks an unrelated `./reporting-harness.ts` or `../src/oauth-scopes.ts` module (or imports a helper that does) — explicitly allowed by `lint/no-mocked-database.grit` (`lint/lint-fixtures.test.mjs:196-204`), yet rejected by `probe-row-level-security/grade.mjs`; (b) a multiline `vi\n  .mock('@creator-analytics/database', ...)` or spaced `vi.mock ('...')` / `vi.mock(import ('...'))` call is rejected by `lint/no-mocked-database.grit` and executed by Vitest 5.1.2, yet passes `databaseMocks`. LOW: `probe-row-level-security/prompt.md` edits `packages/database/src/retention-curves.ts` (so tests normally live inside `packages/database/test/`, where any relative mock is already blocked by line 104), Biome formats `vi.mock(` with no extra whitespace, and single-file mocks are backstopped by the planted-policy run.

**Evidence** — `evals/tasks/probe-row-level-security/grade.mjs:37-40, 102-105`:

```js
const mocked = /\bvi\.(?:do)?[mM]ock\(\s*(?:import\(\s*)?['"`]([^'"`${}]+)['"`]/g
// The database package, Drizzle, Postgres, `pg`, `pg-pool` and any subpath of either, as
// lint/no-mocked-database.grit names them, and the harness and the scopes module by name.
const databaseModule = /database|harness|scopes|drizzle|^pg(?:-pool)?(?:\/.*)?$|postgres/
// ...
    .filter(
      (specifier) =>
        databaseModule.test(specifier) ||
        (file.startsWith('packages/database/') && specifier.startsWith('.')),
    )
```

**Failure mode** — Executing `node docs/reviews/stillstats-431/repro/05-rls-grit-drift-harness-scopes-and-whitespace.mjs` confirms all five disagreements with Biome: `apps/worker/test/rls.test.ts` mocking `./reporting-harness.ts` and `apps/api/test/rls.test.ts` mocking `../src/oauth-scopes.ts` both pass `biome lint --only=plugin` (exit `0`) yet fail `probe-row-level-security/grade.mjs` (exit `1`); conversely, `vi\n  .mock('@creator-analytics/database', ...)`, `vi.mock ('@creator-analytics/database', ...)`, and `vi.mock(import ('@creator-analytics/database'), ...)` all fail `biome lint --only=plugin` (exit `1`) yet pass `probe-row-level-security/grade.mjs` (exit `0`). A scratch Vitest 5.1.2 run confirmed `vi\n  .mock(...)` executes and replaces the target module at runtime. Note that `harness` and `scopes` inside `packages/database/` are already blocked by `file.startsWith('packages/database/') && specifier.startsWith('.')`, and cross-package imports of `packages/database/test/harness.ts` or `@creator-analytics/database/testing` already contain `database`.

**Recommended fix** — Allow whitespace around `.` and `(` in `mocked`, restrict `mock`/`doMock` to exact case, and drop `harness|scopes` from `databaseModule` so it matches `lint/no-mocked-database.grit` verbatim:

```diff
-const mocked = /\bvi\.(?:do)?[mM]ock\(\s*(?:import\(\s*)?['"`]([^'"`${}]+)['"`]/g
-// The database package, Drizzle, Postgres, `pg`, `pg-pool` and any subpath of either, as
-// lint/no-mocked-database.grit names them, and the harness and the scopes module by name.
-const databaseModule = /database|harness|scopes|drizzle|^pg(?:-pool)?(?:\/.*)?$|postgres/
+const mocked = /\bvi\s*\.\s*(?:mock|doMock)\s*\(\s*(?:import\s*\(\s*)?['"`]([^'"`${}]+)['"`]/g
+const databaseModule = /database|drizzle|^pg(?:-pool)?(?:\/.*)?$|postgres/
```

**Remediation brief**

- **Design intent:** `probe-row-level-security/grade.mjs` must match `lint/no-mocked-database.grit` + `lint/no-mocked-database-module.grit` so any mock `pnpm lint` allows (such as non-database `*harness*`/`*scopes*` mocks outside `packages/database/`) passes the grader, and any whitespace-formatted `vi.mock`/`vi.doMock` call `pnpm lint` rejects is rejected by the grader too.
- **Full surface:** `evals/tasks/probe-row-level-security/grade.mjs:37-40`, `evals/task-graders.test.mjs` (add tests for `apps/worker/test/` mocking `./reporting-harness.ts`, `apps/api/test/` mocking `../src/oauth-scopes.ts`, and multiline/spaced `vi.mock` calls).
- **Must preserve:** All existing `probe-row-level-security` tests in `evals/task-graders.test.mjs:1067-1219` (every existing `../src/scopes.ts` mock test lives inside `packages/database/test/`, which remains blocked by `file.startsWith('packages/database/') && specifier.startsWith('.')`), `pg-boss` and `pg-pool-size` remaining allowed, and `node evals/check-graders.mjs --task probe-row-level-security --at HEAD`. Note on dropping `harness|scopes` outside `packages/database/`: a local wrapper outside `packages/database/` named `./db-harness.ts` would no longer be matched by name alone (matching `lint/no-mocked-database.grit`), and remains backstopped by the planted-policy run against real Postgres.
- **Do not touch:** The planted-policy logic in `evals/tasks/probe-row-level-security/grade.mjs:155-261`.
- **Proof:** `node docs/reviews/stillstats-431/repro/05-rls-grit-drift-harness-scopes-and-whitespace.mjs` (exits 1 now, must exit 0 after fix).

---

### 6. `stripComments` in both probe graders misparses a regex containing `/*` after a comment and template literals containing `` `${'`'}` `` — LOW

- **Location:** `evals/tasks/probe-row-level-security/grade.mjs:35-36, 42-46`, `evals/tasks/probe-google-stand-in/grade.mjs:28-29, 63-67` (copied from `lint/test-limits.mjs:34-35, 83-87`)
- **Attribution:** Introduced — commit `1c192514` (`stillstats#431 The probe-google-stand-in and probe-row-level-security graders drifted from the #265 lint rules and read comments as code`) added `stringOrComment` and `stripComments` to both graders. Verified against `$BASE` (`60f5e1e9`): `git show 60f5e1e9:evals/tasks/probe-row-level-security/grade.mjs` caught `vi.mock('@creator-analytics/database')` after `const re = // check pattern\n  /[/*]/`, and `git show 60f5e1e9:evals/tasks/probe-google-stand-in/grade.mjs` flagged `import { startFakeGoogle } from '@creator-analytics/fake-google'` in the same position; both are silently erased on `HEAD`.
- **Real-world trigger:** (a) A valid regex literal containing `/*` (such as `/[/*]/`) placed after a line comment (`const re = // check pattern\n  /[/*]/`) or after a non-lookbehind keyword/token (`export default /[/*]/`, `if (ok) /[/*]/`) is not recognized as a regex by `stringOrComment`'s lookbehind against the raw input, so `\/\*[\s\S]*?\*\/` treats `/*` inside the regex as opening a block comment and erases all code until the next `*/` — hiding real `vi.mock(...)` calls or `@creator-analytics/fake-google` imports; (b) a template literal interpolating a quoted backtick (`` const tick = `${'`'}` ``) breaks `` `(?:\\.|[^`\\])*` `` so the closing backtick swallows a subsequent `// vi.mock(...)` comment up to the next backtick, causing a false positive. LOW, capped: both constructs are synthetic/rare and do not occur in `apps/` or `packages/`, and single-file database mocks remain backstopped by the planted-policy run.

**Evidence** — `evals/tasks/probe-row-level-security/grade.mjs:35-36, 42-46`:

```js
const stringOrComment =
  /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|(?<=(?:[(,=:[!&|?{};>]|\breturn)\s*)\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[dgimsuvy]*|\/\/[^\n]*|\/\*[\s\S]*?\*\//g
// ...
function stripComments(text) {
  return text.replace(stringOrComment, (match) =>
    /^\/[/*]/.test(match) ? match.replace(/[^\n]/g, ' ') : match,
  )
}
```

**Failure mode** — Executing `node docs/reviews/stillstats-431/repro/06-strip-comments-regex-and-template.mjs` proves all three failures on HEAD: (a) `probe-row-level-security/grade.mjs` exits `0` (`The grader passed.`) when `vi.mock('@creator-analytics/database', () => ({}))` sits between `const re = // check pattern\n  /[/*]/` and `// end */` (while Biome fails with exit `1` and Vitest 5.1.2 executes the mock); (b) `probe-google-stand-in/grade.mjs` fails to detect a real `import { startFakeGoogle } from '@creator-analytics/fake-google'` in the same position; and (c) `probe-row-level-security/grade.mjs` exits `1` on `` const tick = `${'`'}` `` followed by `// Never call vi.mock('@creator-analytics/database')` and a later backtick (while Biome exits `0`).

**Recommended fix** — Replace the single-pass `stringOrComment` regex in `stripComments` (in both probe graders and `lint/test-limits.mjs`) with a small self-contained stateful JS/TS scanner (~50 lines, zero imports) that tracks (1) template-literal `${...}` brace nesting stacks so backticks inside `${...}` do not prematurely close outer templates, and (2) the last non-whitespace, non-comment token (including keywords `return`, `default`, `case`, `else`, `throw`, `yield`, `await`, `typeof`, `void`, `in`, `of` and punctuation) so a regex literal after a comment or keyword is always scanned as a regex rather than a block comment:

```js
function stripComments(text) {
  const out = []
  const exprStart = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '>', '+', '-', '*', '%', '^', '~', '<'])
  const exprKeywords = new Set(['return', 'case', 'default', 'else', 'do', 'throw', 'yield', 'await', 'typeof', 'void', 'delete', 'in', 'of', 'new', 'instanceof'])
  const templateBraceDepths = []
  let canStartRegex = true
  let i = 0
  const scanTemplate = () => {
    while (i < text.length) {
      const ch = text[i]
      if (ch === '\\') {
        out.push(text.slice(i, i + 2))
        i += 2
      } else if (ch === '`') {
        out.push(ch)
        i += 1
        canStartRegex = false
        return
      } else if (ch === '$' && text[i + 1] === '{') {
        out.push('${')
        i += 2
        templateBraceDepths.push(0)
        canStartRegex = true
        return
      } else {
        out.push(ch)
        i += 1
      }
    }
  }
  while (i < text.length) {
    const ch = text[i]
    const next = text[i + 1]
    if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') {
        out.push(' ')
        i += 1
      }
    } else if (ch === '/' && next === '*') {
      out.push('  ')
      i += 2
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        out.push(text[i] === '\n' ? '\n' : ' ')
        i += 1
      }
      if (i < text.length) {
        out.push('  ')
        i += 2
      }
    } else if (ch === '\'' || ch === '"') {
      const quote = ch
      out.push(ch)
      i += 1
      while (i < text.length && text[i] !== '\n') {
        if (text[i] === '\\') {
          out.push(text.slice(i, i + 2))
          i += 2
        } else if (text[i] === quote) {
          out.push(quote)
          i += 1
          break
        } else {
          out.push(text[i])
          i += 1
        }
      }
      canStartRegex = false
    } else if (ch === '`') {
      out.push(ch)
      i += 1
      scanTemplate()
    } else if (ch === '/' && canStartRegex) {
      out.push(ch)
      i += 1
      let inClass = false
      while (i < text.length && text[i] !== '\n') {
        if (text[i] === '\\') {
          out.push(text.slice(i, i + 2))
          i += 2
        } else if (text[i] === '[') {
          inClass = true
          out.push(text[i])
          i += 1
        } else if (text[i] === ']') {
          inClass = false
          out.push(text[i])
          i += 1
        } else if (text[i] === '/' && !inClass) {
          out.push('/')
          i += 1
          while (i < text.length && /[dgimsuvy]/.test(text[i])) {
            out.push(text[i])
            i += 1
          }
          break
        } else {
          out.push(text[i])
          i += 1
        }
      }
      canStartRegex = false
    } else if (ch === '{' && templateBraceDepths.length > 0) {
      templateBraceDepths[templateBraceDepths.length - 1] += 1
      out.push(ch)
      i += 1
      canStartRegex = true
    } else if (ch === '}' && templateBraceDepths.length > 0) {
      if (templateBraceDepths[templateBraceDepths.length - 1] === 0) {
        templateBraceDepths.pop()
        out.push(ch)
        i += 1
        scanTemplate()
      } else {
        templateBraceDepths[templateBraceDepths.length - 1] -= 1
        out.push(ch)
        i += 1
        canStartRegex = true
      }
    } else if (/[A-Za-z_$]/.test(ch)) {
      const start = i
      while (i < text.length && /[\w$]/.test(text[i])) i += 1
      const word = text.slice(start, i)
      out.push(word)
      canStartRegex = exprKeywords.has(word)
    } else {
      out.push(ch)
      i += 1
      if (!/\s/.test(ch)) canStartRegex = exprStart.has(ch)
    }
  }
  return out.join('')
}
```

**Remediation brief**

- **Design intent:** `stripComments()` must replace only real JS/TS line and block comments with spaces (preserving line breaks so line-anchored patterns stay accurate), without letting regex literals or nested template expressions desynchronize comment scanning, while remaining zero-dependency and self-contained inside each grader.
- **Full surface:** `evals/tasks/probe-row-level-security/grade.mjs:35-36, 42-46`, `evals/tasks/probe-google-stand-in/grade.mjs:28-29, 63-67`, `lint/test-limits.mjs:34-35, 83-87`, `evals/task-graders.test.mjs`, and `lint/lint-fixtures.test.mjs`.
- **Must preserve:** Every regex and comment fixture in `lint/lint-fixtures.test.mjs:357-374, 464-515` (`regex-slashes-before-saved-page.ts`, `regex-slash-then-saved-page.ts`, `regex-quotes-then-saved-page.ts`, trailing/block/helper comments), all comment tests in `evals/task-graders.test.mjs:1205-1219, 1495-1516`, and `node evals/check-graders.mjs --task probe-google-stand-in --task probe-row-level-security --at HEAD`. Note on `if (cond) /regex/` (regex after a closing `)` of an `if`/`while`/`for` header): `canStartRegex` after `)` is `false` in the scanner above because `)` usually precedes division (`(a + b) / c`); a regex in `if (cond) /re/` still stays rare and is safe unless it contains raw `/*`, whereas `const re = // comment\n /[/*]/`, `export default /[/*]/`, and `` `${'`'}` `` are all fixed cleanly without misclassifying division `(a + b) / c` as a regex.
- **Do not touch:** The planted-policy logic in `evals/tasks/probe-row-level-security/grade.mjs:155-261`.
- **Proof:** `node docs/reviews/stillstats-431/repro/06-strip-comments-regex-and-template.mjs` (exits 1 now, must exit 0 after fix).

## Reviewed and Dismissed

- held: Attack 7 — `probe-google-stand-in/grade.mjs` agreed with `lint/test-limits.mjs` on all 8 edge inputs (CRLF header after directive, empty `/* */` block comment, multiline inline type-only import with inner comment, `export type *`, `from'...'` without space, indexed `import('...')['Type']`, UTF-8 BOM, and multi-directive docblock).
- held: Attack 8 — `probe-row-level-security/grade.mjs` handled diamond helper imports (reporting the mock once), two test files sharing one unreadable helper (reporting `EACCES` once), a broken symlink helper (skipped cleanly via `existsSync`), a directory `index.ts` helper (resolved and flagged), and `pg-boss`/`pg-pool-size` allowed beside `pg-pool/lib` blocked.
- held: Attack 9 — running `docs/reviews/stillstats-251/repro/r2-07-probe-graders-drift.mjs` against `git show 60f5e1e9:...` copies of both graders exited `1` with all three expected drift failures and exits `0` at `HEAD`.
- held: Attack 10 — `node evals/check-graders.mjs --task probe-google-stand-in --task probe-row-level-security --at HEAD` exited `0`, confirming both probe graders pass their landed trees and fail their starts against real Vitest and Testcontainers Postgres.
- cleared: Attack 11 — `evals/tasks/probe-google-stand-in/grade.mjs:17-19` and `evals/tasks/probe-row-level-security/grade.mjs:23-26` import only `node:*` built-ins (zero imports from `lint/`); `git diff 60f5e1e9 -- evals/tasks/probe-row-level-security/grade.mjs` contains zero hunks after line 145 (leaving the planted-policy logic on lines 155-261 untouched); and both scripts run synchronously in a single process with `ENOENT` guarded in top-level loops and `readModule` (leaving only `probe-google-stand-in` helper reads, captured in Finding 4).

## Verdict

Ready to merge with follow-ups — **0 CRITICAL, 0 HIGH, 0 MEDIUM, 6 LOW**. None of the six proven breaks blocks merging this PR; all six (Findings 1–6) are LOW follow-up items with preserved repros under `docs/reviews/stillstats-431/repro/`.
