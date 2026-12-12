# Pre-PR review: stillstats#265 lint mocked database and test Limits header (adversarial)

**Branch:** `stillstats-265-lint-mocked-database-limits` vs `origin/main` (merge-base `c2ecb5e4` Merge pull request #420 from nick-vogel/stillstats-266-named-status-line-kinds)
**Reviewed at:** HEAD `a9887867` (Merge remote-tracking branch 'origin/main' into stillstats-265-lint-mocked-database-limits), clean working tree, 48 files total, +677 / −61
**Reviewed against:** `nick-vogel/stillstats#265`, `nick-vogel/stillstats#251`, ADR 0002, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-12
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                    | Method                                                                                                             | Result                      |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| Full repo lint                                                                                           | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                         | passed                      |
| Workspace typecheck                                                                                      | `pnpm typecheck` (`pnpm -r typecheck`)                                                                             | passed                      |
| Public repository private-terms check                                                                    | `pnpm check:private --range c2ecb5e49324ccc89a27469e81d8b370a7f0a76d..HEAD`                                        | passed                      |
| Lint-fixture test suite                                                                                  | `pnpm exec vitest run lint/lint-fixtures.test.mjs`                                                                 | passed (1 file, 33 tests)   |
| Extension surface and page-boundary suites                                                               | `pnpm exec vitest run apps/extension/test/page-boundary.test.ts` + 6 modified extension test files                 | passed (7 files, 249 tests) |
| Attack 1: Database mock inside a test helper outside `packages/database/test/`                           | `node docs/reviews/stillstats-265/repro/finding-1-helper-db-mock.mjs` + Vitest 5.1.2 runtime verification          | broke (MEDIUM)              |
| Attack 2: False positive on non-database `*harness*` / `*scopes*` mocks                                  | `node docs/reviews/stillstats-265/repro/finding-2-harness-scopes-fp.mjs`                                           | broke (MEDIUM)              |
| Attack 3: Comment handling in `lint/test-limits.mjs` (false positives and `/* ... */` prefix bypass)     | `node docs/reviews/stillstats-265/repro/finding-3-comment-handling.mjs`                                            | broke (MEDIUM)              |
| Attack 4: Inline type-only imports (`import { type ... }`) in `lint/test-limits.mjs`                     | `node docs/reviews/stillstats-265/repro/finding-4-inline-type-import.mjs` + `biome check` exit check               | broke (MEDIUM)              |
| Attack 5: `vitest.mock` alias and `pg/lib/client` subpath in database mock rules                         | `node docs/reviews/stillstats-265/repro/finding-5-vitest-alias-pg-subpath.mjs` + Vitest 5.1.2 runtime verification | broke (LOW)                 |
| Attack 6: Segmented `path.join(..., 'fixtures', 'studio', ...)` in `lint/test-limits.mjs`                | `node docs/reviews/stillstats-265/repro/finding-6-segmented-join.mjs`                                              | broke (LOW)                 |
| Attack 7: Running `lint/test-limits.mjs` from a package subdirectory                                     | `node docs/reviews/stillstats-265/repro/finding-7-subdir-cwd.mjs`                                                  | broke (LOW)                 |
| Attack 8: Block-comment `/** @vitest-environment */` and `// biome-ignore-all` above `// Limits:`        | `node docs/reviews/stillstats-265/repro/finding-8-directive-headers.mjs`                                           | broke (LOW)                 |
| Attack 9: Duplicate plugin diagnostics inside `packages/database/`                                       | `node docs/reviews/stillstats-265/repro/finding-9-duplicate-db-diagnostic.mjs`                                     | broke (LOW)                 |
| Attack 10: `lint/lint-fixtures.test.mjs` passing when plugin severity is downgraded to `warn`            | `node docs/reviews/stillstats-265/repro/finding-10-fixture-warn-severity.mjs`                                      | broke (LOW)                 |
| Attack 11: Multiline `vi.mock(import(...))` and `biome check .` exit code on HEAD plugin errors          | scratch Biome run with formatted multiline `vi.mock(import(...))` and `database-package.ts`                        | held                        |
| Attack 12: Bare directory relative imports (`from '.'` / `from '..'`) inside `packages/fake-google/src/` | scratch `test-limits.mjs` run + `tsconfig.base.json` `moduleResolution` audit                                      | cleared                     |
| Attack 13: Circular relative imports in `lint/test-limits.mjs`                                           | code trace of `standsInForGoogle` `seen` DFS set                                                                   | cleared                     |
| Attack 14: Deleted tracked files and `git ls-files` failure path in `lint/test-limits.mjs`               | code trace of `existsSync` / `statSync` / exit-status guards                                                       | cleared                     |
| Attack 15: Parallel temp-dir isolation and failed Biome runs in `lint/lint-fixtures.test.mjs`            | code trace of `mkdtempSync`, `finally` cleanup, and `checked` assertion                                            | cleared                     |
| Attack 16: `apps/extension/src/surfaces/saved-pages.ts` extraction and caller contract                   | `git grep` callers, `pnpm typecheck`, and 7 extension Vitest suites (249 tests)                                    | held                        |
| Attack 17: Added `// Limits:` headers in 5 API tests and `.claude/rules/` edits                          | diff inspection against `.claude/rules/youtube-test-limits.md` and `row-level-security-tests.md`                   | cleared                     |

**Overall:** The existing tree, typecheck, `pnpm lint`, `lint/lint-fixtures.test.mjs` (33 tests), and extension surface extraction (249 tests) all pass. Adversarial execution proved 10 breaks across the new Biome database-mock rules, `lint/test-limits.mjs`, and `lint/lint-fixtures.test.mjs`: 4 MEDIUM breaks (a helper-directory bypass and a false positive on real repo helpers in the database-mock rules, plus comment-stripping and inline type-only import bugs in the Limits check) block merge, and 6 LOW breaks are follow-ups.

## Confirmed Issues

### 1. `no-mocked-database.grit` skips test helpers outside `packages/database/test/` — MEDIUM

- **Location:** `biome.json:87-90`
- **Attribution:** introduced — `git show c2ecb5e4:biome.json` has only `lint/youtube-hosts.grit` under `"plugins"`; `no-mocked-database.grit` and its `includes` array were added in `857959bf` (`stillstats#265 Lint fails a test that mocks the database, or stands in for Google with no Limits header`).
- **Real-world trigger:** A developer or agent puts a database mock inside a shared test helper under `apps/api/test/`, `apps/worker/test/`, or `packages/<pkg>/test/` (the standard helper directories in this repo, alongside `apps/api/test/start-api.ts` and `apps/worker/test/reporting-harness.ts`) and imports that helper from a `.test.ts` file. Vitest executes `vi.mock` from imported helpers, while `pnpm lint` exits 0 because `biome.json:89` only includes `packages/database/test/**/*.ts` among non-`.test.ts` files.

**Evidence** — `biome.json:87-90`:

```json
    {
      "path": "./lint/no-mocked-database.grit",
      "includes": ["**/*.test.ts", "**/*.test.tsx", "packages/database/test/**/*.ts"]
    },
```

**Failure mode** — Placing `vi.mock('@creator-analytics/database', () => ({ web: vi.fn() }))` in `apps/api/test/fake-db.ts` and importing `'../test/fake-db.ts'` from `apps/api/src/channels.test.ts` mocks the database at runtime in Vitest 5.1.2, yet Biome reports `Checked 1 file ... No fixes applied.` and exits `0`. Proved by `node docs/reviews/stillstats-265/repro/finding-1-helper-db-mock.mjs` (fails red: `0 !== 1`).

**Recommended fix** — Widen `no-mocked-database.grit`'s `includes` in `biome.json` to cover every workspace package's `test/` helper tree:

```diff
     {
       "path": "./lint/no-mocked-database.grit",
-      "includes": ["**/*.test.ts", "**/*.test.tsx", "packages/database/test/**/*.ts"]
+      "includes": [
+        "**/*.test.ts",
+        "**/*.test.tsx",
+        "apps/*/test/**/*.ts",
+        "apps/*/test/**/*.tsx",
+        "packages/*/test/**/*.ts",
+        "packages/*/test/**/*.tsx"
+      ]
     },
```

**Remediation brief**

- **Design intent:** `no-mocked-database.grit` enforces the removed `"A mock or"` clause of `.claude/rules/row-level-security-tests.md` across all tests and test helpers so a database mock cannot hide behind a shared setup module. Every app and package in this monorepo places non-`.test.ts` test helpers under `{apps,packages}/*/test/`. A helper placed under `src/` with a non-`.test.ts` filename (such as `apps/api/src/setup.ts`) remains outside the glob by design (pinned by `lint/lint-fixtures.test.mjs:176-178`) and relies on code review as the backstop.
- **Full surface:**
  - `biome.json:87-90` (`includes` for `./lint/no-mocked-database.grit`)
  - `lint/lint-fixtures.test.mjs:114-180` (add a failing placement at e.g. `apps/api/test/fake-db.ts` using `no-mocked-database/database-package.ts`)
- **Must preserve:** `lint/lint-fixtures.test.mjs:136-139` (`packages/database/test/seed.ts` fails) and `lint/lint-fixtures.test.mjs:176-179` (`apps/api/src/setup.ts` passes); `pnpm lint` must stay green on the repository.
- **Do not touch:** `lint/no-mocked-database-module.grit`'s `includes` in `biome.json:91-94` (it intentionally runs only inside `packages/database/` because relative mocks like `./analytics.ts` in `apps/web/` are allowed).
- **Proof:** `node docs/reviews/stillstats-265/repro/finding-1-helper-db-mock.mjs` (red on HEAD, must exit 0 after fix), plus `pnpm exec vitest run lint/lint-fixtures.test.mjs` and `pnpm lint`.

### 2. `no-mocked-database.grit` falsely rejects mocks of non-database `*harness*` and `*scopes*` modules — MEDIUM

- **Location:** `lint/no-mocked-database.grit:13,15`
- **Attribution:** introduced — `lint/no-mocked-database.grit` did not exist at `c2ecb5e4` and was added in `857959bf` (`stillstats#265 Lint fails a test that mocks the database, or stands in for Google with no Limits header`).
- **Real-world trigger:** A test in `apps/worker/test/` mocks `./reporting-harness.ts` (a real non-database test helper in this repository) or a test in `packages/token-vault/` or `packages/accounts/` mocks a module named `./oauth-scopes.ts` or `./scopes.ts`. `pnpm lint` fails with the misleading error `A test that mocks the database cannot show which rows row-level security lets through (ADR 0002).`

**Evidence** — `lint/no-mocked-database.grit:12-17`:

```grit
  $specifier <: or {
    r"^['\"`](?:[^'\"`$]*(?:database|harness|scopes|drizzle|postgres)[^'\"`$]*|pg)['\"`]$",
    `import($module)` where {
      $module <: r"^['\"`](?:[^'\"`$]*(?:database|harness|scopes|drizzle|postgres)[^'\"`$]*|pg)['\"`]$"
    }
  },
```

**Failure mode** — `vi.mock('./reporting-harness.ts', ...)` in `apps/worker/test/jobs.test.ts` and `vi.mock('./oauth-scopes.ts', ...)` in `packages/token-vault/src/vault.test.ts` both fail Biome with exit `1` and the ADR 0002 plugin error. Proved by `node docs/reviews/stillstats-265/repro/finding-2-harness-scopes-fp.mjs` (fails red: `1 !== 0`).

**Recommended fix** — Remove bare `harness` and `scopes` from the global regex in `lint/no-mocked-database.grit`:

```diff
   $specifier <: or {
-    r"^['\"`](?:[^'\"`$]*(?:database|harness|scopes|drizzle|postgres)[^'\"`$]*|pg)['\"`]$",
+    r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg)['\"`]$",
     `import($module)` where {
-      $module <: r"^['\"`](?:[^'\"`$]*(?:database|harness|scopes|drizzle|postgres)[^'\"`$]*|pg)['\"`]$"
+      $module <: r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg)['\"`]$"
     }
   },
```

**Remediation brief**

- **Design intent:** Outside `packages/database/`, every valid import of `packages/database/test/harness.ts` or `packages/database/src/scopes.ts` already contains `database` in its specifier (`@creator-analytics/database`, `@creator-analytics/database/testing`, or a relative path through `packages/database/...`). Inside `packages/database/`, `lint/no-mocked-database-module.grit` already catches every relative import (`./harness.ts`, `./scopes.ts`, `../src/scopes.ts`). Keeping `harness` and `scopes` in the global pattern adds zero database coverage while producing false positives on non-database modules. If a future workspace package outside `packages/database/` re-exports the harness under a package name lacking `database`, that new package name would need to be added to `no-mocked-database.grit`; `packages/database/package.json` currently exports only `.` and `./testing` under `@creator-analytics/database`.
- **Full surface:**
  - `lint/no-mocked-database.grit:3-6,13,15` (update the regex in both branches and remove "the harness, a scope," from the file's header comment so the comment matches the pattern)
  - `lint/lint-fixtures.test.mjs:114-180` (add passing placements for a non-database `./reporting-harness.ts` or `./oauth-scopes.ts` mock outside `packages/database/`, and verify `./scopes.ts` inside `packages/database/` still fails via `-module.grit`)
- **Must preserve:** All 13 existing mocked-database placements in `lint/lint-fixtures.test.mjs:114-180`, including `no-mocked-database/database-scopes-path.ts` (`../../packages/database/src/scopes.ts`) and `no-mocked-database/database-import.ts` (`@creator-analytics/database/testing`), both of which still contain `database`.
- **Do not touch:** `lint/no-mocked-database-module.grit` (which still enforces relative mocks inside `packages/database/`).
- **Proof:** `node docs/reviews/stillstats-265/repro/finding-2-harness-scopes-fp.mjs` (red on HEAD, must exit 0 after fix), plus `pnpm exec vitest run lint/lint-fixtures.test.mjs` and `pnpm lint`.

### 3. `lint/test-limits.mjs` mishandles comments: flags comments naming `fake-google`, helpers, or fixtures, and misses code after `/* ... */` — MEDIUM

- **Location:** `lint/test-limits.mjs:28,58-65`
- **Attribution:** introduced — `lint/test-limits.mjs` did not exist at `c2ecb5e4` and was added in `857959bf` (`stillstats#265 Lint fails a test that mocks the database, or stands in for Google with no Limits header`).
- **Real-world trigger:** (1) A developer writes an explanatory comment in a non-stand-in test or shared helper naming `@creator-analytics/fake-google` or a relative helper (`// Unlike tests that import from '@creator-analytics/fake-google'`, or `// loadYouTubePage moved; import it from './saved-pages.ts'` in `apps/extension/src/surfaces/testing.ts`); `pnpm lint` fails because comments are never stripped before `fakeGoogleImport` or `relativeImport`. (2) A selector file under `apps/extension/src/selectors/` documents a selector with a trailing `//` comment (`export const card = 'ytcd-card' // test/fixtures/studio/dashboard.html`) or an unstarred `/* ... */` block comment; `pnpm lint` falsely fails every test importing it because `commentLine` only strips lines starting with `//`, `/*`, or `*`. (3) Conversely, a saved-page read prefixed with an inline `/* ... */` comment on the same line (`/* saved page */ const page = readFileSync('...fixtures/studio/...')`) gets the entire line stripped by `commentLine` and silently bypasses the Limits check.

**Evidence** — `lint/test-limits.mjs:28,58-65`:

```js
const commentLine = /^\s*(?:\/\/|\/\*|\*).*$/gm
...
  const runtime = readFileSync(file, 'utf8').replace(typeOnlyImport, '').replace(importType, '')
  if (fakeGoogleImport.test(runtime)) return true
  if (savedPage.test(runtime.replace(commentLine, ''))) return true
  return [...runtime.matchAll(relativeImport)].some(([, specifier]) => {
    const module = resolve(file, specifier)
    if (module === undefined) return false
    return fakeGoogleModule.test(module) || standsInForGoogle(module, seen)
  })
```

**Failure mode** — All five cases fail against `lint/test-limits.mjs`: comments mentioning `from '@creator-analytics/fake-google'`, `from './saved-pages.ts'`, trailing `// ... fixtures/studio/...`, and unstarred `/*\n ... fixtures/studio/...\n*/` exit `1` on pure tests; `/* saved page */ const page = readFileSync(...fixtures/studio/...)` exits `0` with no `// Limits:` header. Proved by `node docs/reviews/stillstats-265/repro/finding-3-comment-handling.mjs` (fails red on the first assertion: `1 !== 0`).

**Recommended fix** — Replace `commentLine` with a string-preserving comment stripper applied before `typeOnlyImport`, `importType`, `fakeGoogleImport`, `savedPage`, and `relativeImport`:

```diff
 const savedPage = /fixtures\/(?:studio|youtube)\b/
-const commentLine = /^\s*(?:\/\/|\/\*|\*).*$/gm
+const stringOrComment =
+  /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|\/\/[^\n]*|\/\*[\s\S]*?\*\//g
 const typeOnlyImport =
```
```diff
+function stripComments(text) {
+  return text.replace(stringOrComment, (match) =>
+    match.startsWith('/') ? match.replace(/[^\n]/g, ' ') : match,
+  )
+}
+
 function standsInForGoogle(file, seen = new Set()) {
   if (seen.has(file)) return false
   seen.add(file)
-  const runtime = readFileSync(file, 'utf8').replace(typeOnlyImport, '').replace(importType, '')
+  const runtime = stripComments(readFileSync(file, 'utf8'))
+    .replace(typeOnlyImport, '')
+    .replace(importType, '')
   if (fakeGoogleImport.test(runtime)) return true
-  if (savedPage.test(runtime.replace(commentLine, ''))) return true
+  if (savedPage.test(runtime)) return true
   return [...runtime.matchAll(relativeImport)].some(([, specifier]) => {
```

**Remediation brief**

- **Design intent:** `standsInForGoogle` must ignore comments uniformly across all three detectors (`fakeGoogleImport`, `savedPage`, and `relativeImport`) without corrupting string literals containing `//` (such as URLs) or `/*` (such as globs), and without allowing an unpaired quote inside a regex literal (such as `/href="\/.../` in `apps/extension/src/surfaces/saved-pages.ts:37`) to consume subsequent lines. Restricting `'...'` and `"..."` matches with `[^'\\\n]` / `[^"\\\n]` prevents regex-embedded quotes from crossing line boundaries, and replacing comment characters with spaces while preserving `\n` keeps `^\s*` line anchors intact for `typeOnlyImport`. A comment inside a `${...}` interpolation of a template literal stays unstripped (fail-safe toward flagging rather than silently dropping template text).
- **Full surface:**
  - `lint/test-limits.mjs:28,55-66` (replace `commentLine` with `stringOrComment` + `stripComments`, applied once before `typeOnlyImport` and used by all three checks)
  - `lint/lint-fixtures.test.mjs:215-335` (add passing fixtures for a comment naming `@creator-analytics/fake-google`, a trailing `//` comment naming `fixtures/studio/dashboard.html`, and an unstarred block comment, plus a failing fixture for `/* ... */` before a saved-page read)
- **Must preserve:** All 15 existing Limits tests in `lint/lint-fixtures.test.mjs:206-350` (especially `selector-comment.ts` / `imports-selector.ts`), `apps/extension/src/surfaces/saved-pages.ts:37` (must still match `savedPage` despite the `"` in `/href="\/.../`), and `pnpm lint` on the repository.
- **Do not touch:** `evals/tasks/probe-google-stand-in/grade.mjs` (`lint/test-limits.mjs:13-15` documents that the eval grader keeps its own copy so all arms are graded identically).
- **Proof:** `node docs/reviews/stillstats-265/repro/finding-3-comment-handling.mjs` (red on HEAD, must exit 0 after fix), plus `pnpm exec vitest run lint/lint-fixtures.test.mjs` and `pnpm lint`.

### 4. `lint/test-limits.mjs` falsely fails tests with inline type-only imports (`import { type ... }`) — MEDIUM

- **Location:** `lint/test-limits.mjs:29-30,58`
- **Attribution:** introduced — `lint/test-limits.mjs` did not exist at `c2ecb5e4` and was added in `857959bf` (`stillstats#265 Lint fails a test that mocks the database, or stands in for Google with no Limits header`).
- **Real-world trigger:** This codebase uses inline `type` specifiers extensively in mixed imports (for example `import { type StartedApi, startApi } from '../test/start-api.ts'` and `import { loadYouTubePage, savedVideoIds, type YouTubePage } from './saved-pages.ts'`). When a test removes the value import and keeps only the type — `import { type FakeGoogle } from '@creator-analytics/fake-google'`, `import { type StartedApi } from '../test/start-api.ts'`, or `import { type YouTubePage } from './saved-pages.ts'` — TypeScript (`verbatimModuleSyntax: true`) erases the import completely at runtime and `biome check .` exits `0` (`useImportType` is a warning only), yet `lint/test-limits.mjs` fails `pnpm lint` as if the test ran against Google.

**Evidence** — `lint/test-limits.mjs:29-30,58`:

```js
const typeOnlyImport =
  /^\s*(?:import|export)\s+type\s+(?:\{[^}]*\}|\*(?:\s+as\s+[\w$]+)?|[\w$]+)\s+from\s*['"][^'"]+['"]/gm
...
  const runtime = readFileSync(file, 'utf8').replace(typeOnlyImport, '').replace(importType, '')
```

**Failure mode** — Both `import { type FakeGoogle } from '@creator-analytics/fake-google'` and `import { type YouTubePage } from './saved-pages.ts'` fail `lint/test-limits.mjs` with exit `1`, contradicting `lint/test-limits.mjs:6-7` ("imports packages/fake-google at run time ... never by a type-only import"). Proved by `node docs/reviews/stillstats-265/repro/finding-4-inline-type-import.mjs` (fails red: `1 !== 0`).

**Recommended fix** — Strip `import`/`export` clauses whose brace list contains only `type` specifiers (and at least one specifier, so empty side-effect `import {} from '...'` is never stripped):

```diff
 const typeOnlyImport =
   /^\s*(?:import|export)\s+type\s+(?:\{[^}]*\}|\*(?:\s+as\s+[\w$]+)?|[\w$]+)\s+from\s*['"][^'"]+['"]/gm
+const inlineTypeOnlyImport =
+  /^\s*(?:import|export)\s*\{\s*type\s+[\w$]+(?:\s+as\s+[\w$]+)?(?:\s*,\s*type\s+[\w$]+(?:\s+as\s+[\w$]+)?)*\s*,?\s*\}\s*from\s*['"][^'"]+['"]/gm
 const importType =
```
```diff
-  const runtime = readFileSync(file, 'utf8').replace(typeOnlyImport, '').replace(importType, '')
+  const runtime = readFileSync(file, 'utf8')
+    .replace(typeOnlyImport, '')
+    .replace(inlineTypeOnlyImport, '')
+    .replace(importType, '')
```

**Remediation brief**

- **Design intent:** `lint/test-limits.mjs` strips every TypeScript import form that emits zero runtime import, while preserving mixed imports (such as `import { type FakeGoogle, startFakeGoogle } from '@creator-analytics/fake-google'`) and runtime side-effect imports (`import {} from '...'`). Requiring every specifier inside `{ ... }` to start with `type` guarantees mixed imports like `import { type StartedApi, startApi } from '../test/start-api.ts'` are never stripped; if a default import precedes `{ type ... }`, the `^\s*(?:import|export)\s*\{` prefix does not match, so the runtime default import is also preserved.
- **Full surface:**
  - `lint/test-limits.mjs:29-30,58` (add `inlineTypeOnlyImport` and strip it beside `typeOnlyImport`, after comment stripping if Finding 3 is applied)
  - `lint/lint-fixtures.test.mjs:289-334` (add passing cases for `import { type FakeGoogle } from '@creator-analytics/fake-google'` and `import { type YouTubePage } from './saved-pages.ts'`)
- **Must preserve:** Mixed imports (`import { type StartedApi, startApi } from '../test/start-api.ts'` in `apps/api/src/*.test.ts` and `import { type FakeGoogle, startFakeGoogle } from '@creator-analytics/fake-google'` in `apps/api/test/start-api.ts`) must still be detected as runtime imports; all 15 tests in `lint/lint-fixtures.test.mjs:206-350` must pass.
- **Do not touch:** `evals/tasks/probe-google-stand-in/grade.mjs` (keeps its own frozen copy for cross-arm eval consistency).
- **Proof:** `node docs/reviews/stillstats-265/repro/finding-4-inline-type-import.mjs` (red on HEAD, must exit 0 after fix), plus `pnpm exec vitest run lint/lint-fixtures.test.mjs` and `pnpm lint`.

### 5. Database-mock GritQL rules miss `vitest.mock` / `vitest.doMock` and `pg/...` subpaths — LOW

- **Location:** `lint/no-mocked-database.grit:8-17` and `lint/no-mocked-database-module.grit:6-13`
- **Attribution:** introduced — both `.grit` files were added in `857959bf` (`stillstats#265 Lint fails a test that mocks the database, or stands in for Google with no Limits header`).
- **Real-world trigger:** Vitest exports `vitest` as an official alias for `vi` (`import { vitest } from 'vitest'; vitest.mock(...)`), and Node allows mocking `pg` subpaths such as `vi.mock('pg/lib/client')`. Capped at LOW because every existing test in this repo uses `vi` (never `vitest.mock`) and imports `@creator-analytics/database` or bare `'pg'`; upgrade to MEDIUM if any test introduces `vitest.mock` or `pg/` subpath imports (check via `git grep -E "vitest\.(do)?mock|['\"]pg/"`).

**Evidence** — `lint/no-mocked-database.grit:8-16`:

```grit
or {
  `vi.mock($specifier, $...)`,
  `vi.doMock($specifier, $...)`
} as $mock where {
  $specifier <: or {
    r"^['\"`](?:[^'\"`$]*(?:database|harness|scopes|drizzle|postgres)[^'\"`$]*|pg)['\"`]$",
    `import($module)` where {
      $module <: r"^['\"`](?:[^'\"`$]*(?:database|harness|scopes|drizzle|postgres)[^'\"`$]*|pg)['\"`]$"
    }
  },
```

**Failure mode** — `vitest.mock('@creator-analytics/database', ...)` mocks the module at runtime in Vitest 5.1.2, and `vi.mock('pg/lib/client', ...)` mocks `pg`'s client subpath, yet Biome emits `0` diagnostics and exits `0`. Proved by `node docs/reviews/stillstats-265/repro/finding-5-vitest-alias-pg-subpath.mjs` (fails red: `0 !== 2`).

**Recommended fix** — Match `vitest.mock` / `vitest.doMock` in both `.grit` files and allow `pg/...` subpaths in `lint/no-mocked-database.grit`:

```diff
 or {
   `vi.mock($specifier, $...)`,
-  `vi.doMock($specifier, $...)`
+  `vi.doMock($specifier, $...)`,
+  `vitest.mock($specifier, $...)`,
+  `vitest.doMock($specifier, $...)`
 } as $mock where {
   $specifier <: or {
-    r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg)['\"`]$",
+    r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg(?:/[^'\"`$]*)?)['\"`]$",
     `import($module)` where {
-      $module <: r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg)['\"`]$"
+      $module <: r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg(?:/[^'\"`$]*)?)['\"`]$"
     }
   },
```
And in `lint/no-mocked-database-module.grit`:

```diff
 or {
   `vi.mock($specifier, $...)`,
-  `vi.doMock($specifier, $...)`
+  `vi.doMock($specifier, $...)`,
+  `vitest.mock($specifier, $...)`,
+  `vitest.doMock($specifier, $...)`
 } as $mock where {
```

**Remediation brief**

- **Design intent:** Both GritQL rules should treat Vitest's `vitest.mock` / `vitest.doMock` identically to `vi.mock` / `vi.doMock`, and `no-mocked-database.grit` should match `pg` and its internal subpaths (`pg/...`) without matching unrelated packages starting with `pg-` (such as `pg-boss`). Re-aliasing `vi` to a local identifier (`import { vi as v } from 'vitest'`) remains outside static GritQL matching and falls back to code review.
- **Full surface:**
  - `lint/no-mocked-database.grit:8-17`
  - `lint/no-mocked-database-module.grit:6-9`
  - `lint/lint-fixtures.test.mjs:114-180` (add failing placements for `vitest.mock` and `pg/lib/client`)
- **Must preserve:** Non-database mocks (`analytics.ts`, `fake-module.ts`, `pg-boss`) must continue passing; all 13 existing mocked-database fixture tests in `lint/lint-fixtures.test.mjs` must pass.
- **Do not touch:** `lint/youtube-hosts.grit`.
- **Proof:** `node docs/reviews/stillstats-265/repro/finding-5-vitest-alias-pg-subpath.mjs` (red on HEAD, must exit 0 after fix), plus `pnpm exec vitest run lint/lint-fixtures.test.mjs`.

### 6. `lint/test-limits.mjs` misses saved pages loaded with multi-argument `path.join(..., 'fixtures', 'studio'|'youtube', ...)` — LOW

- **Location:** `lint/test-limits.mjs:27`
- **Attribution:** introduced — `lint/test-limits.mjs` was added in `857959bf` (`stillstats#265 Lint fails a test that mocks the database, or stands in for Google with no Limits header`).
- **Real-world trigger:** A new extension test constructs the fixture path by passing segments to `path.join`, such as `join(import.meta.dirname, '../../test', 'fixtures', 'studio', 'dashboard.html')`, without a `// Limits:` header. Capped at LOW because all existing extension tests either import `apps/extension/src/surfaces/saved-pages.ts` or pass `'../../test/fixtures/studio/...'` as a single string; upgrade to MEDIUM if any test adopts segmented `join` calls for fixtures (check via `git grep "fixtures.*['\"],"`).

**Evidence** — `lint/test-limits.mjs:27`:

```js
const savedPage = /fixtures\/(?:studio|youtube)\b/
```

**Failure mode** — `readFileSync(join(import.meta.dirname, '../../test', 'fixtures', 'studio', 'dashboard.html'), 'utf8')` in `apps/extension/src/surfaces/dash.test.ts` with no `// Limits:` header passes `lint/test-limits.mjs` with exit `0`. Proved by `node docs/reviews/stillstats-265/repro/finding-6-segmented-join.mjs` (fails red: `0 !== 1`).

**Recommended fix** — Match either `/` or a comma-separated string argument boundary between `fixtures` and `studio`/`youtube`:

```diff
-const savedPage = /fixtures\/(?:studio|youtube)\b/
+const savedPage = /fixtures(?:\/|['"`]\s*,\s*['"`])(?:studio|youtube)\b/
```

**Remediation brief**

- **Design intent:** `savedPage` detects references to `apps/extension/test/fixtures/studio` and `apps/extension/test/fixtures/youtube` whether written as a single path string (`'../../test/fixtures/studio/...'`) or passed as adjacent string arguments to `path.join` / `path.resolve` (`'fixtures', 'studio'`). Paths constructed through variables (`const dir = 'studio'; join(fixturesDir, dir, ...)`) remain outside regex detection and rely on code review.
- **Full surface:**
  - `lint/test-limits.mjs:27`
  - `lint/lint-fixtures.test.mjs:215-287` (add a failing fixture for segmented `join(..., 'fixtures', 'studio', ...)`)
- **Must preserve:** All existing passing tests in `lint/lint-fixtures.test.mjs` and `pnpm lint` on the tree (no false positives on `apps/web/test/fixtures/` or non-Google fixtures).
- **Do not touch:** `apps/extension/src/surfaces/saved-pages.ts` (already matches via `fixtures/youtube`).
- **Proof:** `node docs/reviews/stillstats-265/repro/finding-6-segmented-join.mjs` (red on HEAD, must exit 0 after fix), plus `pnpm exec vitest run lint/lint-fixtures.test.mjs` and `pnpm lint`.

### 7. `lint/test-limits.mjs` silently checks zero files and exits 0 when run from a subdirectory — LOW

- **Location:** `lint/test-limits.mjs:68-86`
- **Attribution:** introduced — `lint/test-limits.mjs` was added in `857959bf` (`stillstats#265 Lint fails a test that mocks the database, or stands in for Google with no Limits header`).
- **Real-world trigger:** A developer runs `node ../../lint/test-limits.mjs` from a workspace package directory such as `apps/api/`. Because `git ls-files` outputs paths relative to `process.cwd()` (`src/channels.test.ts`), `suiteTest` (`^(?:apps|packages)/...`) matches nothing and the script exits `0` silently. Capped at LOW because `pnpm lint` always runs from the repository root (documented at `lint/test-limits.mjs:1`).

**Evidence** — `lint/test-limits.mjs:68-81`:

```js
const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
})
...
for (const file of listed.stdout.split('\0').filter(Boolean)) {
  if (!suiteTest.test(file) || !existsSync(file)) continue
```

**Failure mode** — Invoking `node lint/test-limits.mjs` with `cwd: <repo>/apps/api` when `apps/api/src/channels.test.ts` imports `@creator-analytics/fake-google` with no `// Limits:` header prints nothing and exits `0`. Proved by `node docs/reviews/stillstats-265/repro/finding-7-subdir-cwd.mjs` (fails red: `0 !== 1`).

**Recommended fix** — Resolve the current git repository's top-level directory with `git rev-parse --show-toplevel` and run from it (so scratch git repos in `lint/lint-fixtures.test.mjs` keep working while subdirectory invocations check the whole repository):

```diff
+const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' })
+if (top.status !== 0) {
+  console.error(`git rev-parse --show-toplevel failed: ${top.stderr}`)
+  process.exit(1)
+}
+process.chdir(top.stdout.trim())
+
 const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
```

**Remediation brief**

- **Design intent:** `lint/test-limits.mjs` operates on repo-root-relative paths (`apps/...`, `packages/...`), so it must anchor itself to the enclosing git repository root via `git rev-parse --show-toplevel` — never via `import.meta.dirname`, because `lint/lint-fixtures.test.mjs:187-200` runs the script inside isolated `git init` scratch directories under `os.tmpdir()`. If invoked outside any git repository, `git rev-parse --show-toplevel` fails non-zero and prints stderr rather than silently passing.
- **Full surface:**
  - `lint/test-limits.mjs:68-75` (add `git rev-parse --show-toplevel` and `process.chdir`)
  - `lint/lint-fixtures.test.mjs:206-350` (add a test invoking `lint/test-limits.mjs` from a subdirectory of the scratch repo)
- **Must preserve:** `lint/lint-fixtures.test.mjs:187-204` (`checkLimits` must still inspect the scratch repo in `dir`, not the live repository); `pnpm lint` must pass.
- **Do not touch:** `package.json` `"lint"` script.
- **Proof:** `node docs/reviews/stillstats-265/repro/finding-7-subdir-cwd.mjs` (red on HEAD, must exit 0 after fix), plus `pnpm exec vitest run lint/lint-fixtures.test.mjs` and `pnpm lint`.

### 8. `lint/test-limits.mjs` rejects `/** @vitest-environment ... */` block directives and `// biome-ignore-all` headers above `// Limits:` — LOW

- **Location:** `lint/test-limits.mjs:35-39`
- **Attribution:** introduced — `lint/test-limits.mjs` was added in `857959bf` (`stillstats#265 Lint fails a test that mocks the database, or stands in for Google with no Limits header`).
- **Real-world trigger:** A test file opens with Vitest's documented block-comment directive `/** @vitest-environment jsdom */` or a Biome file-level suppression `// biome-ignore-all ...` followed immediately by `// Limits:`. Capped at LOW because zero files in the repository currently use block `@vitest-` directives or `// biome-ignore-all` (every existing file uses `// @vitest-environment ...`).

**Evidence** — `lint/test-limits.mjs:35-39`:

```js
function opensWithLimits(text) {
  const lines = text.split('\n')
  const opening = lines.findIndex((line) => !/^\s*(?:\/\/\s*@vitest-|$)/.test(line))
  return /^\/\/ Limits:/.test(lines[opening] ?? '')
}
```

**Failure mode** — Both `/** @vitest-environment jsdom */\n// Limits: ...` and `// biome-ignore-all ...\n// Limits: ...` fail `lint/test-limits.mjs` with exit `1`. Proved by `node docs/reviews/stillstats-265/repro/finding-8-directive-headers.mjs` (fails red: `1 !== 0`).

**Recommended fix** — Allow single-line block `@vitest-` directives and `// biome-ignore-all` lines in the opening-directive skip regex:

```diff
 function opensWithLimits(text) {
   const lines = text.split('\n')
-  const opening = lines.findIndex((line) => !/^\s*(?:\/\/\s*@vitest-|$)/.test(line))
+  const opening = lines.findIndex(
+    (line) =>
+      !/^\s*(?:\/\/\s*(?:@vitest-|biome-ignore-all\b)|\/\*+\s*@vitest-[^*]*\*\/|$)/.test(line),
+  )
   return /^\/\/ Limits:/.test(lines[opening] ?? '')
 }
```

**Remediation brief**

- **Design intent:** `opensWithLimits` requires `// Limits:` to be the first prose comment in the file while permitting leading blank lines and tool-mandated top-of-file directives (`// @vitest-...`, `/** @vitest-... */`, and `// biome-ignore-all ...`). Any ordinary comment before `// Limits:` must still fail (`header-below-comment.ts`). A multiline `/*\n @vitest-environment jsdom\n */` block remains rejected (rare; Vitest directives in this repo are single-line).
- **Full surface:**
  - `lint/test-limits.mjs:35-39`
  - `lint/lint-fixtures.test.mjs:289-334` (add passing tests for `/** @vitest-environment jsdom */` and `// biome-ignore-all`)
- **Must preserve:** `header-below-comment.ts` must still fail (`lint/lint-fixtures.test.mjs:271-278`), `header-after-directive.ts` must still pass (`lint/lint-fixtures.test.mjs:291-298`), and lowercase `// limits:` must still fail.
- **Do not touch:** `evals/tasks/probe-google-stand-in/grade.mjs:31-35` (keeps its own frozen copy for cross-arm eval grading).
- **Proof:** `node docs/reviews/stillstats-265/repro/finding-8-directive-headers.mjs` (red on HEAD, must exit 0 after fix), plus `pnpm exec vitest run lint/lint-fixtures.test.mjs`.

### 9. Duplicate plugin errors on the same line inside `packages/database/` — LOW

- **Location:** `lint/no-mocked-database-module.grit:6-15` and `biome.json:87-94`
- **Attribution:** introduced — both `.grit` files and their `biome.json` entries were added in `857959bf` (`stillstats#265 Lint fails a test that mocks the database, or stands in for Google with no Limits header`).
- **Real-world trigger:** A test inside `packages/database/` mocks a relative module whose filename contains `database`, `drizzle`, or `postgres` (for example `vi.mock('./database-urls.ts')` or `vi.mock('./migration-database.ts')` — both real files in `packages/database/test/`). Because both `no-mocked-database.grit` and `no-mocked-database-module.grit` include `packages/database/test/**/*.ts`, Biome reports the exact same error twice on the same line. Capped at LOW because it only duplicates diagnostics on an already-failing lint line.

**Evidence** — `biome.json:87-94`:

```json
    {
      "path": "./lint/no-mocked-database.grit",
      "includes": ["**/*.test.ts", "**/*.test.tsx", "packages/database/test/**/*.ts"]
    },
    {
      "path": "./lint/no-mocked-database-module.grit",
      "includes": ["packages/database/**/*.test.ts", "packages/database/test/**/*.ts"]
    }
```

**Failure mode** — `vi.mock('./database-urls.ts')` in `packages/database/test/scopes.test.ts` emits 2 identical `plugin:` errors on line 3 instead of 1. Proved by `node docs/reviews/stillstats-265/repro/finding-9-duplicate-db-diagnostic.mjs` (fails red: `2 !== 1`).

**Recommended fix** — Exclude specifiers already matched by `no-mocked-database.grit` (`database|drizzle|postgres`) from `lint/no-mocked-database-module.grit`:

```diff
   $specifier <: or {
     r"^['\"`]\.{1,2}/[^'\"`$]*['\"`]$",
     `import($module)` where { $module <: r"^['\"`]\.{1,2}/[^'\"`$]*['\"`]$" }
   },
+  not $specifier <: or {
+    r"^['\"`][^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*['\"`]$",
+    `import($module)` where {
+      $module <: r"^['\"`][^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*['\"`]$"
+    }
+  },
   register_diagnostic(span=$mock, message="A test that mocks the database cannot show which rows row-level security lets through (ADR 0002).")
```

**Remediation brief**

- **Design intent:** Inside `packages/database/`, `no-mocked-database.grit` covers package and keyword-named database mocks (such as `@creator-analytics/database`, `pg`, `./database-urls.ts`) while `no-mocked-database-module.grit` covers all remaining relative mocks (such as `./retention-curves.ts` and `./scopes.ts`). Keeping the two rules disjoint via the `not $specifier <: ...` guard (verified valid in Biome 2.6.9 GritQL) ensures every forbidden mock emits exactly one diagnostic without dropping package-name checks inside `packages/database/test/seed.ts`.
- **Full surface:**
  - `lint/no-mocked-database-module.grit:10-14`
  - `lint/lint-fixtures.test.mjs:146-160` (add a placement for `./database-urls.ts` inside `packages/database/test/` asserting a single diagnostic)
- **Must preserve:** `packages/database/test/seed.ts` (`database-import.ts`) and `packages/database/test/retention.test.ts` (`relative-module.ts`) in `lint/lint-fixtures.test.mjs:136-160` must each emit exactly 1 diagnostic.
- **Do not touch:** Do not remove `packages/database/**` from `no-mocked-database.grit`'s `includes`, because `packages/database/test/seed.ts` can mock `@creator-analytics/database` or `pg` (non-relative specifiers that `-module.grit` does not match).
- **Proof:** `node docs/reviews/stillstats-265/repro/finding-9-duplicate-db-diagnostic.mjs` (red on HEAD, must exit 0 after fix), plus `pnpm exec vitest run lint/lint-fixtures.test.mjs`.

### 10. `lint/lint-fixtures.test.mjs` does not verify error severity or Biome exit code — LOW

- **Location:** `lint/lint-fixtures.test.mjs:52-63`
- **Attribution:** introduced — `lint/lint-fixtures.test.mjs` did not exist at `c2ecb5e4` and was added in `857959bf` (`stillstats#265 Lint fails a test that mocks the database, or stands in for Google with no Limits header`).
- **Real-world trigger:** If a `.grit` plugin is accidentally given `severity="warn"` or `severity="info"`, `biome check .` (and `pnpm lint`) exits `0` on violations, yet all 18 Biome tests in `lint/lint-fixtures.test.mjs` still pass because `^\S+` matches `!` and `ℹ` as well as `×`, and `run.status` is never checked. Capped at LOW because all three current `.grit` rules omit `severity` and default to error (`×`, exit `1`).

**Evidence** — `lint/lint-fixtures.test.mjs:57-63`:

```js
    const found = Object.fromEntries(placements.map(({ at }) => [at, []]))
    for (const [, file, line, message] of output.matchAll(
      /^\S+ (\S+):(\d+):\d+: plugin: (.+)$/gm,
    )) {
      found[file].push(`${line}: ${message}`)
    }
    return found
```

**Failure mode** — Downgrading `lint/no-mocked-database.grit` to `severity="warn"` makes `biome check` exit `0` on `no-mocked-database/database-package.ts`, while `vitest run lint/lint-fixtures.test.mjs -t 'the mocked-database rule'` still passes all 13 tests with exit `0`. Proved by `node docs/reviews/stillstats-265/repro/finding-10-fixture-warn-severity.mjs` (fails red: `run.status === 0`).

**Recommended fix** — Match only error diagnostics (`^× `) and verify Biome's exit code matches whether any plugin errors were emitted:

```diff
     const found = Object.fromEntries(placements.map(({ at }) => [at, []]))
+    let total = 0
     for (const [, file, line, message] of output.matchAll(
-      /^\S+ (\S+):(\d+):\d+: plugin: (.+)$/gm,
+      /^× (\S+):(\d+):\d+: plugin: (.+)$/gm,
     )) {
       found[file].push(`${line}: ${message}`)
+      total += 1
+    }
+    const expectedStatus = total > 0 ? 1 : 0
+    if (run.status !== expectedStatus) {
+      throw new Error(`Biome exited ${run.status}, expected ${expectedStatus}:\n${output}`)
     }
     return found
```

**Remediation brief**

- **Design intent:** `lint-fixtures.test.mjs` proves that each GritQL rule fails `pnpm lint` on its bad files and passes on its good files. Requiring the `×` error marker and matching `run.status` against `total > 0 ? 1 : 0` guarantees a warning-only or info-only plugin fails the fixture suite immediately, and also catches any unexpected non-zero Biome exit that emitted no matched `plugin:` line.
- **Full surface:**
  - `lint/lint-fixtures.test.mjs:57-63`
- **Must preserve:** All 33 tests in `lint/lint-fixtures.test.mjs` must remain green on HEAD's `.grit` plugins.
- **Do not touch:** The `checked !== placements.length || output.includes(' errored')` guard at `lint/lint-fixtures.test.mjs:54-56`.
- **Proof:** `node docs/reviews/stillstats-265/repro/finding-10-fixture-warn-severity.mjs` (red on HEAD, must exit 0 after fix), plus `pnpm exec vitest run lint/lint-fixtures.test.mjs`.

## Reviewed and Dismissed

- held: Attack 11 (multiline `vi.mock(import('@creator-analytics/database'), ...)` and `biome check .` exit code on HEAD's `no-mocked-database.grit`) — scratch Biome check exited `1` (`Found 1 error.`) on `database-package.ts` and matched multiline `vi.mock(\n  import('@creator-analytics/database'),\n  () => ({ web: vi.fn() }),\n)` cleanly.
- cleared: Attack 12 (bare directory relative imports `from '.'` / `from '..'` inside `packages/fake-google/src/`) — `tsconfig.base.json:5-6` sets `"module": "nodenext"` and `"moduleResolution": "nodenext"`, which rejects extensionless directory imports in `pnpm typecheck` and Node ESM, so the input cannot reach the check in a valid test.
- cleared: Attack 13 (circular relative imports in `lint/test-limits.mjs`) — `lint/test-limits.mjs:55-57` tracks a per-test `seen` `Set` in DFS and explores every outgoing import of each node before returning `false`, preventing infinite recursion without masking unvisited branches.
- cleared: Attack 14 (deleted tracked files and `git ls-files` failure path in `lint/test-limits.mjs`) — `lint/test-limits.mjs:80` checks `!existsSync(file)` before reading, `resolve()` at line 52 checks `existsSync(path) && statSync(path).isFile()`, and lines 72-75 print stderr and exit `1` if `git ls-files` fails.
- cleared: Attack 15 (parallel temp-dir collisions and broken Biome runs in `lint/lint-fixtures.test.mjs`) — `lint/lint-fixtures.test.mjs:30,65,188,202` allocates unique `mkdtempSync` directories per run and cleans them in `finally`, and lines 53-56 throw when `checked !== placements.length || output.includes(' errored')`.
- held: Attack 16 (`apps/extension/src/surfaces/saved-pages.ts` split from `apps/extension/src/surfaces/testing.ts` and caller contract) — `pnpm typecheck` and all 7 extension test suites (`apps/extension/test/page-boundary.test.ts`, `channel-page.test.ts`, `feed.test.ts`, `shorts.test.ts`, `watch-page.test.ts`, `youtube-surfaces.test.ts`, `youtube-access-removed.test.ts`: 249 tests) passed, and `pnpm lint` passed without flagging `page-watcher.test.ts` or `public-pages.test.ts`.
- cleared: Attack 17 (`// Limits:` headers in 5 API test files and `.claude/rules/` trims) — the 5 API tests (`admin-feedback.test.ts`, `admin-request-timings.test.ts`, `app.test.ts`, `feedback.test.ts`, `saved-layouts.test.ts`) received comment-only headers naming both fake-Google limits and Nick's human step, and the `.claude/rules/` edits trim only the two clauses delegated to the new lint checks (whose enforcement gaps are tracked in Findings 1–4).

## Verdict

Not ready to merge: **4 MEDIUM** breaks (Findings 1–4) are merge blockers and must be fixed before merge; **6 LOW** breaks (Findings 5–10) are follow-ups.

## Remediation, 2026-12-12

Scope: the four MEDIUM findings (1 to 4). The six LOW findings (5 to 10) are deferred, unfixed, for Nick to triage.

| Finding            | Commit                                                                                                                                                     | Proof                                                                                                                                                                                                                                                                                                          | Comments added                                                                                                     | Verify verdict                                                                                                                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM)         | `b7b55c6c` stillstats#265 pre-PR review 1 finding 1: the mocked-database rule skips test helpers outside packages/database/test                            | red to green: `pnpm exec vitest run lint/lint-fixtures.test.mjs` (2 new placements, `apps/api/test/fake-db.ts` and `packages/accounts/test/vault-setup.ts`, red before) and `node docs/reviews/stillstats-265/repro/finding-1-helper-db-mock.mjs` (exit 1 to 0); `pnpm lint` green                             | 0                                                                                                                  | proved by execution                                                                                                                                                                                                 |
| 2 (MEDIUM)         | `f6cd5375` stillstats#265 pre-PR review 1 finding 2: the mocked-database rule rejects mocks of modules that only name a harness or scopes                  | red to green: `pnpm exec vitest run lint/lint-fixtures.test.mjs` (3 new placements red before; `./scopes.ts` inside `packages/database/src` now yields one diagnostic, through the -module rule) and `node docs/reviews/stillstats-265/repro/finding-2-harness-scopes-fp.mjs` (exit 1 to 0); `pnpm lint` green | 0 (the .grit header was reworded to drop "the harness, a scope")                                                   | proved by execution                                                                                                                                                                                                 |
| 3 (MEDIUM)         | `bbcdc0dd` stillstats#265 pre-PR review 1 finding 3: the Limits check reads comments as code and drops code after a block comment                          | red to green: `pnpm exec vitest run lint/lint-fixtures.test.mjs` (5 new cases red before) and `node docs/reviews/stillstats-265/repro/finding-3-comment-handling.mjs` (exit 1 to 0); stand-in set on the real tree unchanged (68 tests)                                                                        | 0 in code (fixture comments are the test inputs; the header's "outside a comment line" became "outside a comment") | introduced: a `/*`, `//` or quote inside a regex literal opened a comment or string, so `/\/*$/` hid every line to the next `*/` and `/\//g` or `/["']/g` hid the rest of its line (fail-open, no current file hit) |
| 3 rework           | `2269bef7` stillstats#265 pre-PR review 1 finding 3 rework: the comment blanking reads a slash or quote inside a regular expression as a comment or string | red to green: 3 new fixture cases for the verifier's inputs; 49 of 49 fixture tests; stand-in set unchanged (68)                                                                                                                                                                                               | 0                                                                                                                  | fixed (scoped re-verify); flagged a line-start division read as a regex                                                                                                                                             |
| 3 rework follow-up | `0d447304` stillstats#265 pre-PR review 1 finding 3 rework follow-up: a line that opens with a division reads as a regular expression                      | red to green on the verifier's line-start division input in a scratch repo (exit 0 to 1); 49 of 49 fixture tests; stand-in set unchanged (68)                                                                                                                                                                  | 0                                                                                                                  | one-token fix the scoped re-verify specified (drop `^\|` from the lookbehind)                                                                                                                                       |
| 4 (MEDIUM)         | `058c2f01` stillstats#265 pre-PR review 1 finding 4: the Limits check fails a test whose only import of a stand-in is an inline type-only clause           | red to green: `pnpm exec vitest run lint/lint-fixtures.test.mjs` (2 new passing cases red before; a new failing case pins a mixed type and value clause) and `node docs/reviews/stillstats-265/repro/finding-4-inline-type-import.mjs` (exit 1 to 0); stand-in set unchanged (68)                              | 0                                                                                                                  | detection fixed; rationale false: under `verbatimModuleSyntax`, `import { type A } from 'x'` compiles to `import {} from 'x'` and the module still loads (verifier ran tsc 7.0.2 and Vitest 5.1.2)                  |
| 4 rework           | `536f59e9` stillstats#265 pre-PR review 1 finding 4 rework: the Limits check header calls an inline type clause no run-time import                         | comment-only; header now says a test stands in when it imports the fake "for more than its types"                                                                                                                                                                                                              | 0 added (2 header lines reworded)                                                                                  | fixed (scoped re-verify)                                                                                                                                                                                            |

Typecheck once after the round: `pnpm typecheck` green. `pnpm lint`, `pnpm check:private` and `pnpm check:private --range origin/main..HEAD` green at `0d447304`. The full `pnpm test`, `pnpm build` and browser walk were not run in this round.

Finding 4's own commit message says an inline all-type clause "emits nothing", which is wrong (see the verdict above). The behaviour stays, since a test that holds only the fake's types talks to no stand-in and neither `packages/fake-google/src/index.ts` nor `apps/extension/src/surfaces/saved-pages.ts` does work at load time. The decision and how to reverse it are recorded with the ticket's assumptions.

### Known regressions, deferred

- A division the tokenizer reads as a regex after `!` or `}` (`const r = n! / 2 + '/' + 'https://h' + readFileSync('fixtures/studio/a')`, or a `}` ending one line before a line that opens with `/ total`) can shift the quote pairing and blank a saved-page read later on that line. Introduced by `2269bef7`, verdict "Introduced (LOW): a division that looks like a regular expression can now hide a read later on the same line", not fixed because no one-token fix exists (both characters are mostly genuine regex positions) and the scoped re-verify is the last pass. No file in the tree has `x! / y` or a line-start division.

### Open, noted by the verify passes, not introduced by this round

- A regex after a keyword or character outside the lookbehind list (`throw`, `case`, `await`, `typeof`, `yield`, `else`, `if (ok) /re/`, `'' + /re/`) still opens a comment at a `/*` or `//` inside it. This was so before `2269bef7`; no such regex exists in the tree.
- A stray backtick in JSX text flips template pairing for the rest of a `.tsx` file. Outside a regex tokenizer's reach; the tree has no `.tsx` test.
- A bare side-effect import, `import '@creator-analytics/fake-google'`, is not flagged: `fakeGoogleImport` needs `from` or `import(` before the specifier. Read from the regex, not run. Pre-existing on the branch; filed as a ticket proposal.

### Rework briefs

- Finding 3 rework. Achieve: a regex literal where an expression can start (after `( , = : [ ! & | ? { ; >` or `return`) is kept whole, like a string, so a `//`, `/*` or quote inside it opens no comment or string; only a match opening with `//` or `/*` is blanked. Preserve: every comment case `bbcdc0dd` fixed (the full fixture suite), the `href="\/...` regex in `apps/extension/src/surfaces/saved-pages.ts` not swallowing later lines, and division after an identifier or `)` left as code. Proof: three new failing fixtures (`regex-slashes-before-saved-page.ts`, `regex-slash-then-saved-page.ts`, `regex-quotes-then-saved-page.ts`) red before and green after, `pnpm exec vitest run lint/lint-fixtures.test.mjs`, and the real-tree stand-in differential (68 unchanged).
- Finding 4 rework. Achieve: the file header no longer claims an inline all-type clause is not a run-time import, while still describing what the check does. Preserve: the check's behaviour, untouched. Proof: comment-only; the scoped re-verify read the sentence against the code.

## Approach decisions

- Comment handling in `lint/test-limits.mjs`: one string-, regex- and comment-aware tokenizer (`stringOrComment`) blanks comments once, keeping newlines, before every strip and detector. Single and double quoted strings stop at a newline; a regex literal is recognised only after `( , = : [ ! & | ? { ; >` or `return`, never at a line start. A later fix extends this tokenizer rather than adding a second comment pass. No in-repo precedent existed; the shape follows the review's recommended diff.
- Type-only imports in `lint/test-limits.mjs`: an `import type` / `export type` clause and a brace clause whose every specifier is `type`-marked both count as no stand-in, on the ground that the test takes nothing from the module, not that the import is erased.
- Database-mock lint scope: `no-mocked-database.grit` runs on every `*.test.ts(x)` and on every file under `apps/*/test/` and `packages/*/test/`; its pattern names only `database`, `drizzle`, `postgres` and bare `pg`, and relative mocks inside `packages/database` stay with `no-mocked-database-module.grit`.
