# Pre-PR review: stillstats#430 mocked-database lint gaps (adversarial)

**Branch:** `stillstats-430-mocked-database-lint-gaps` vs `origin/main` (merge-base `5fa984c4` Merge pull request #432 from nick-vogel/stillstats-426-fixture-privacy-solution-patch)
**Reviewed at:** HEAD `0d9b0b31` (Merge remote-tracking branch 'origin/main' into stillstats-430-mocked-database-lint-gaps; implementation commit `3b762a43` stillstats#430 The no-mocked-database lint lets a database mock through in a src test helper or a pg subpath or pg-pool mock), clean working tree, 10 files total, +131 / −19
**Reviewed against:** `nick-vogel/stillstats#430`, `AGENTS.md`, `.claude/rules/`, `docs/adr/0002-postgres-with-row-level-security.md`
**Date:** 2026-12-12
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                                                            | Method                                                                                                                                                                                      | Result                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Public repository private-terms check                                                                                                                                                                                            | `pnpm check:private --range 5fa984c4..HEAD`                                                                                                                                                 | passed                                                                             |
| Repo lint (Biome + `lint/test-limits.mjs`)                                                                                                                                                                                       | `pnpm lint`                                                                                                                                                                                 | passed                                                                             |
| Lint rules unit suite                                                                                                                                                                                                            | `pnpm exec vitest run lint/lint-fixtures.test.mjs`                                                                                                                                          | passed (1 file, 56 tests)                                                          |
| Ticket `#430` bypass repro                                                                                                                                                                                                       | `node docs/reviews/stillstats-251/repro/r2-06-no-mocked-database-bypasses.mjs`                                                                                                              | passed                                                                             |
| Workspace typecheck                                                                                                                                                                                                              | `pnpm typecheck`                                                                                                                                                                            | passed (19 workspace packages)                                                     |
| Evals unit suites                                                                                                                                                                                                                | `pnpm exec vitest run evals/`                                                                                                                                                               | passed (4 files, 102 tests)                                                        |
| Attack 1: Non-`.ts`/`.tsx` module extensions (`.mts`, `.cts`, `.mjs`, `.cjs`, `.js`, `.jsx`) in `biome.json` `includes`                                                                                                          | `node docs/reviews/stillstats-430/repro/01-non-ts-extension-bypass.mjs` + Vitest 5.1.2 scratch run                                                                                          | broke (Finding 1, LOW)                                                             |
| Attack 2: `vitest.mock` and `vitest.doMock` alias bypass against both `.grit` plugins                                                                                                                                            | `node docs/reviews/stillstats-430/repro/02-vitest-alias-bypass.mjs` + Vitest 5.1.2 scratch run                                                                                              | broke (Finding 2, LOW)                                                             |
| Attack 3: Barrel-index relative mocks (`vi.mock('.')`, `vi.mock('..')`) inside `packages/database`                                                                                                                               | `node docs/reviews/stillstats-430/repro/03-database-dot-index-bypass.mjs` + Vitest 5.1.2 scratch run                                                                                        | broke (Finding 3, LOW)                                                             |
| Attack 4: Parenthesized and `as const` specifiers (`vi.mock(('pg-pool'))`, `vi.mock('pg/lib/client' as const)`)                                                                                                                  | `node docs/reviews/stillstats-430/repro/04-wrapped-specifier-bypass.mjs` + Vitest 5.1.2 scratch run                                                                                         | broke (Finding 4, LOW)                                                             |
| Attack 5: `pg` / `pg-pool` / `@creator-analytics/database` syntax and subpath variants (`vi.doMock`, `import(...)`, 1-arg automocks, `{ spy: true }`, backticks, double quotes, multiline/comments, `.js` extension, `/testing`) | Scratch Biome plugin harness against `HEAD` `biome.json` and `lint/*.grit`                                                                                                                  | held (all 12 variants caught)                                                      |
| Attack 6: False-positive resistance on non-database mocks and production files, plus full `biome check` error exit code                                                                                                          | Scratch Biome plugin + full `biome check` harness on `pg-boss`, `pg-boss/dist/index`, `pg-pool-size`, and repo-wide `pnpm lint`                                                             | held                                                                               |
| Attack 7: `pg` transitive sub-dependencies (`pg-protocol`, `pg-connection-string`, `pg-types`)                                                                                                                                   | `createRequire` resolution check from `apps/api/package.json` and `packages/database/package.json`                                                                                          | cleared                                                                            |
| Attack 8: Path boundary and subdirectory `cwd` invocations (root `.ts`, `packages/database/helper.ts`, `packages/database/src/helper.tsx`, `cwd=packages/database`, and `evals/tasks/probe-row-level-security/hidden/`)          | Scratch Biome harness across path shapes + read of hidden eval test                                                                                                                         | held                                                                               |
| Attack 9: Red-before-green verification of `r2-06-no-mocked-database-bypasses.mjs` and all 8 new/updated `lint/lint-fixtures.test.mjs` cases against `$BASE` (`5fa984c4`), plus fixture coverage and `at`-path uniqueness        | Scratch run against `git show 5fa984c4:biome.json` and `5fa984c4:lint/*.grit` + fixture audit script                                                                                        | held (all 8 cases + repro red at `$BASE`, 25 unique `at` paths, 0 unused fixtures) |
| Attack 10: Failure paths, temp-dir isolation/cleanup, and `lint/youtube-hosts.grit` preservation                                                                                                                                 | Code read (`lint/lint-fixtures.test.mjs:29-67`, `docs/reviews/stillstats-251/repro/r2-06-no-mocked-database-bypasses.mjs:33-65`, `git diff 5fa984c4 -- biome.json lint/youtube-hosts.grit`) | cleared                                                                            |

**Overall:** Everything `stillstats#430` promised holds: `.ts` and `.tsx` helpers under `src/` (including `packages/database/src/`), `pg/*` subpaths, and `pg-pool` (including `vi.doMock`, `import(...)`, 1-arg automocks, and backtick literals) are now blocked with error exit status 1, every non-database mock and `lint/youtube-hosts.grit` is preserved, and all 8 new/updated fixture tests plus the `#251` repro were confirmed red at `$BASE` (`5fa984c4`) and green at `HEAD` (`0d9b0b31`). Four pre-existing, untouched lint-evasion gaps were proved by execution across Biome and Vitest 5.1.2 (non-`.ts`/`.tsx` extensions, the `vitest.mock` alias, `.`/`..` barrel mocks inside `packages/database`, and parenthesized/`as const` specifiers); all four are **LOW** follow-ups and none blocks merging this PR.

## Confirmed Issues

### 1. Non-`.ts`/`.tsx` JS/TS module extensions (`.mts`, `.cts`, `.mjs`, `.cjs`, `.js`, `.jsx`) bypass both database-mock plugins — LOW

- **Location:** `biome.json:88-94`, `lint/no-mocked-database.grit:7-8`, `lint/no-mocked-database-module.grit:3-4`
- **Attribution:** Pre-existing, untouched — `git show 5fa984c4:biome.json` (lines 88-100) already scoped both plugins exclusively to `.ts` and `.tsx` globs (`**/*.test.ts`, `**/*.test.tsx`, `apps/*/test/**/*.ts`, etc.). This branch widened both entries to `["**/*.ts", "**/*.tsx"]` and `["packages/database/**/*.ts", "packages/database/**/*.tsx"]` per `stillstats#430`, while adding comments in both `.grit` files stating `biome.json` runs on "every TypeScript file" even though `.mts` and `.cts` remain excluded.
- **Real-world trigger:** A contributor or agent creates a helper under `apps/*/src/` or `packages/*/src/` with a `.mts`, `.mjs`, or `.js` extension (imported from a `.test.ts` file) or writes a database mock inside a `scripts/**/*.test.mjs` / `evals/**/*.test.mjs` suite (`vitest.config.ts:21-22`). LOW, capped: zero `.mts`/`.cts`/`.mjs` files currently exist under `apps/` or `packages/` (only one browser-screenshot `.js` fixture), and no `.test.mjs` suite imports `@creator-analytics/database` or `pg`; upgrade to MEDIUM if `.mts`/`.mjs` helpers are added under `apps/` or `packages/` or if `.test.mjs` suites begin importing Postgres/database modules (check via `git ls-files 'apps/**' 'packages/**' | grep -E '\.(m|c)?[jt]sx?$' | grep -vE '\.tsx?$'` and `git grep -E "@creator-analytics/database|from 'pg" -- 'scripts/**' 'evals/**'`).

**Evidence** — `biome.json:87-95`:

```json
    {
      "path": "./lint/no-mocked-database.grit",
      "includes": ["**/*.ts", "**/*.tsx"]
    },
    {
      "path": "./lint/no-mocked-database-module.grit",
      "includes": ["packages/database/**/*.ts", "packages/database/**/*.tsx"]
    }
```

**Failure mode** — Placing `vi.mock('@creator-analytics/database', ...)` in `apps/api/src/test-helper.mts` or `apps/api/src/test-helper.mjs`, `vi.mock('pg-pool', ...)` in `scripts/db.test.mjs`, or `vi.mock('./scopes.ts', ...)` in `packages/database/src/test-helper.mts`/`.mjs` passes `biome lint --only=plugin` with exit 0 and zero diagnostics (`node docs/reviews/stillstats-430/repro/01-non-ts-extension-bypass.mjs` exits 1, reporting all 5 files bypassed), while Vitest 5.1.2 executes the `.mts`/`.mjs` helper and `.test.mjs` mocks and replaces `pg` at runtime (proved in scratch Vitest run: `mts-helper.test.ts`, `mjs-helper.test.ts`, and `direct.test.mjs` all passed with the mocked export).

**Recommended fix** — Match `lint/youtube-hosts.grit` (`biome.json:85`) by using `["**"]` and `["packages/database/**"]` (both `.grit` plugins declare `language js`, so Biome automatically applies them only to JS/TS files and skips JSON/CSS/Markdown/HTML; verified across all 1,493 tracked files in `HEAD` with zero false positives):

```diff
     {
       "path": "./lint/no-mocked-database.grit",
-      "includes": ["**/*.ts", "**/*.tsx"]
+      "includes": ["**"]
     },
     {
       "path": "./lint/no-mocked-database-module.grit",
-      "includes": ["packages/database/**/*.ts", "packages/database/**/*.tsx"]
+      "includes": ["packages/database/**"]
     }
```

**Remediation brief**

- **Design intent:** `biome.json`'s `plugins` block enforces ADR 0002 by running `lint/no-mocked-database.grit` across all repo JS/TS modules and `lint/no-mocked-database-module.grit` across all JS/TS modules inside `packages/database`. Using `["**"]` and `["packages/database/**"]` mirrors `lint/youtube-hosts.grit` (`biome.json:85`) so every JS/TS extension Vitest can load (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`) is covered without maintaining an extension allowlist; update the header comments in `lint/no-mocked-database.grit:7-8` and `lint/no-mocked-database-module.grit:3-4` to say "every JavaScript and TypeScript file". Files excluded by top-level `files.includes` (`!lint/fixtures`) or `.gitignore` remain excluded by design.
- **Full surface:** `biome.json:88-94`, `lint/no-mocked-database.grit:7-8`, `lint/no-mocked-database-module.grit:3-4`, and `lint/lint-fixtures.test.mjs:114-240` (add `.mts` and `.mjs` placements under `apps/api/src/` and `packages/database/src/`).
- **Must preserve:** All 56 tests in `lint/lint-fixtures.test.mjs` (non-database mocks in `analytics.ts`, `fake-module.ts`, `pg-boss.ts`, and `relative-module.ts`/`harness-module.ts`/`scopes-module.ts` outside `packages/database`), `node docs/reviews/stillstats-251/repro/r2-06-no-mocked-database-bypasses.mjs`, and `pnpm lint` passing across the entire repo tree with zero false positives.
- **Do not touch:** `lint/youtube-hosts.grit` and `biome.json:83-86` (Attack 10); `files.includes` exclusions at `biome.json:10-17`.
- **Proof:** `node docs/reviews/stillstats-430/repro/01-non-ts-extension-bypass.mjs` (exits 1 now; must exit 0 after fix).

### 2. `vitest.mock` and `vitest.doMock` bypass both database-mock plugins — LOW

- **Location:** `lint/no-mocked-database.grit:9-12`, `lint/no-mocked-database-module.grit:6-9`
- **Attribution:** Pre-existing, untouched — `git show 5fa984c4:lint/no-mocked-database.grit` (lines 8-11) and `git show 5fa984c4:lint/no-mocked-database-module.grit` (lines 6-9) already matched only `vi.mock` and `vi.doMock`. This branch left both call-target matchers unchanged.
- **Real-world trigger:** A test or helper imports `{ vitest } from 'vitest'` (an official Vitest export where `vitest === vi` and Vitest's hoister transforms `vitest.mock(...)` identically to `vi.mock(...)`) and mocks `@creator-analytics/database`, `pg`, `pg/lib/client`, `pg-pool`, or a relative module inside `packages/database`. LOW, capped: `git grep -n 'vitest\.\(do\)\?mock' -- ':!docs/reviews'` returns zero matches across the repo today because every existing test imports `vi`; upgrade to MEDIUM if any test or helper begins importing `vitest` from `'vitest'` (check via `git grep -n '\bvitest\b' -- '*.ts' '*.tsx' '*.mts' '*.mjs'`).

**Evidence** — `lint/no-mocked-database.grit:9-12` (identical pattern in `lint/no-mocked-database-module.grit:6-9`):

```grit
or {
  `vi.mock($specifier, $...)`,
  `vi.doMock($specifier, $...)`
} as $mock where {
```

**Failure mode** — Calling `vitest.mock('@creator-analytics/database', () => ({}))`, `vitest.doMock('pg-pool', () => ({}))`, `vitest.mock('pg/lib/client', () => ({}))`, or `vitest.mock('./scopes.ts', () => ({}))` inside `packages/database/src/` passes `biome lint --only=plugin` with exit 0 and zero diagnostics (`node docs/reviews/stillstats-430/repro/02-vitest-alias-bypass.mjs` exits 1, reporting all 4 cases bypassed), while Vitest 5.1.2 hoists `vitest.mock('pg', ...)` and replaces `pg` on static `import pg from 'pg'` (proved in scratch Vitest run: `vitest-alias.test.ts` passed with the mocked export).

**Recommended fix** — Add `vitest.mock` and `vitest.doMock` to the top-level `or` block in both `lint/no-mocked-database.grit` and `lint/no-mocked-database-module.grit`:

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

- **Design intent:** Both Grit plugins guard against static Vitest module mocking of database modules (ADR 0002). Vitest exports `vitest` as a direct alias of `vi` with identical hoisting behavior, so both plugins must match `vitest.mock` and `vitest.doMock` symmetrically alongside `vi.mock` and `vi.doMock`. Renamed import aliases (`import { vi as v } from 'vitest'`) and computed property calls (`vi['mock']`) remain outside static syntactic matching; `.claude/rules/row-level-security-tests.md` and code review remain the backstop for those.
- **Full surface:** `lint/no-mocked-database.grit:9-12`, `lint/no-mocked-database-module.grit:6-9`, and `lint/lint-fixtures.test.mjs:114-240` (add fixtures and placements for `vitest.mock` and `vitest.doMock` both outside and inside `packages/database`).
- **Must preserve:** All 56 tests in `lint/lint-fixtures.test.mjs`, `node docs/reviews/stillstats-251/repro/r2-06-no-mocked-database-bypasses.mjs`, non-database `vitest.mock` calls (such as `vitest.mock('pg-boss')` or `vitest.mock('./analytics.ts')`), and `pnpm lint`.
- **Do not touch:** `lint/youtube-hosts.grit` and `biome.json:83-86` (Attack 10).
- **Proof:** `node docs/reviews/stillstats-430/repro/02-vitest-alias-bypass.mjs` (exits 1 now; must exit 0 after fix).

### 3. Barrel-index relative mocks (`vi.mock('.')` and `vi.mock('..')`) bypass `lint/no-mocked-database-module.grit` inside `packages/database` — LOW

- **Location:** `lint/no-mocked-database-module.grit:10-12`
- **Attribution:** Pre-existing, untouched — `git show 5fa984c4:lint/no-mocked-database-module.grit` (lines 10-12) already used ``r"^['\"`]\.{1,2}/[^'\"`$]*['\"`]$"``, requiring a trailing `/`. This branch updated only the file's header comment and widened `biome.json`'s `includes` for `packages/database`.
- **Real-world trigger:** A test or helper inside `packages/database/src/` (or a nested folder under `packages/database/`) mocks the package barrel `packages/database/src/index.ts` via `vi.mock('.', () => ({ ... }))` or `vi.mock('..', () => ({ ... }))`. LOW, capped: under `tsconfig.base.json`'s `moduleResolution: "nodenext"`, relative imports spell out `./index.ts`, so a developer rarely writes `vi.mock('.')` accidentally (even though `vi.mock`'s string parameter passes `tsc` cleanly); upgrade to MEDIUM if any test in `packages/database/` mocks `.` or `..` (check via ``git grep -n "mock(\s*['\"`]\.\.\?['\"`]" -- packages/database``).

**Evidence** — `lint/no-mocked-database-module.grit:10-13`:

```grit
  $specifier <: or {
    r"^['\"`]\.{1,2}/[^'\"`$]*['\"`]$",
    `import($module)` where { $module <: r"^['\"`]\.{1,2}/[^'\"`$]*['\"`]$" }
  },
```

**Failure mode** — Calling `vi.mock('.', () => ({}))` or `vi.mock(import('.'), () => ({}))` in `packages/database/src/`, or `vi.mock('..', () => ({}))` in `packages/database/src/sub/`, passes `biome lint --only=plugin` with exit 0 (`node docs/reviews/stillstats-430/repro/03-database-dot-index-bypass.mjs` exits 1, reporting all 3 cases bypassed), while Vitest 5.1.2 resolves `.` to `./index.ts` and intercepts valid `nodenext` imports `import { ... } from './index.ts'` (proved in scratch Vitest run: `pkg/dot-intercepts-index-ts.test.ts` passed with the mocked export).

**Recommended fix** — Make the trailing `/...` segment optional in `lint/no-mocked-database-module.grit`:

```diff
   $specifier <: or {
-    r"^['\"`]\.{1,2}/[^'\"`$]*['\"`]$",
-    `import($module)` where { $module <: r"^['\"`]\.{1,2}/[^'\"`$]*['\"`]$" }
+    r"^['\"`]\.{1,2}(?:/[^'\"`$]*)?['\"`]$",
+    `import($module)` where { $module <: r"^['\"`]\.{1,2}(?:/[^'\"`$]*)?['\"`]$" }
   },
```

**Remediation brief**

- **Design intent:** Every relative module inside `packages/database` is a database module that `lint/no-mocked-database.grit` cannot match by name. Making the `/...` suffix optional catches directory-index specifiers `.` and `..` while staying anchored so non-relative package names (and invalid `...`) remain unmatched; non-string dynamic specifiers remain outside static literal matching and are backstopped by `.claude/rules/row-level-security-tests.md`.
- **Full surface:** `lint/no-mocked-database-module.grit:10-12` and `lint/lint-fixtures.test.mjs:170-240` (add a fixture for `vi.mock('.')` placed inside `packages/database/src/` expecting failure, and outside `packages/database/` expecting pass).
- **Must preserve:** All 56 tests in `lint/lint-fixtures.test.mjs`, relative mocks outside `packages/database` (`apps/web/src/retention.test.ts` passing), and `pnpm lint`.
- **Do not touch:** `lint/no-mocked-database.grit`'s `pg`/`database`/`drizzle`/`postgres` specifier regex and `lint/youtube-hosts.grit`.
- **Proof:** `node docs/reviews/stillstats-430/repro/03-database-dot-index-bypass.mjs` (exits 1 now; must exit 0 after fix).

### 4. Parenthesized and `as const` specifiers bypass both database-mock plugins — LOW

- **Location:** `lint/no-mocked-database.grit:13-17`, `lint/no-mocked-database-module.grit:10-12`
- **Attribution:** Pre-existing, untouched — `git show 5fa984c4:lint/no-mocked-database.grit` (lines 12-16) and `git show 5fa984c4:lint/no-mocked-database-module.grit` (lines 10-12) already matched `$specifier` directly against a raw string literal or `import($module)`.
- **Real-world trigger:** No plausible accidental developer path writes `vi.mock(('pg-pool'), ...)` or `vi.mock('pg/lib/client' as const, ...)`; this is purely an adversarial or lint-evading syntax wrapper. LOW, capped for no plausible accidental user/developer path; upgrade to MEDIUM only if static lint is relied upon to block deliberate evasion without human review.

**Evidence** — `lint/no-mocked-database.grit:13-18`:

```grit
  $specifier <: or {
    r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg(?:-pool)?(?:/[^'\"`$]*)?)['\"`]$",
    `import($module)` where {
      $module <: r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg(?:-pool)?(?:/[^'\"`$]*)?)['\"`]$"
    }
  },
```

**Failure mode** — Wrapping the module specifier in parentheses (`vi.mock(('pg-pool'), () => ({}))`, `vi.mock(('./scopes.ts'), () => ({}))`) or a TypeScript `as` assertion (`vi.mock('pg/lib/client' as const, () => ({}))`) passes `biome lint --only=plugin` with exit 0 (`node docs/reviews/stillstats-430/repro/04-wrapped-specifier-bypass.mjs` exits 1, reporting all 3 cases bypassed), while Vitest 5.1.2 hoists and executes both forms identically to a bare string literal (proved in scratch Vitest run: `paren.test.ts` and `as-const.test.ts` both passed with the mocked export).

**Recommended fix** — Add single-level `($inner)` and `$inner as $_` unwrap arms to `$specifier <: or { ... }` in both `lint/no-mocked-database.grit` and `lint/no-mocked-database-module.grit` (verified in Biome 2.6.9 against both forbidden mocks and allowed `pg-boss` mocks):

```diff
   $specifier <: or {
     r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg(?:-pool)?(?:/[^'\"`$]*)?)['\"`]$",
+    `($inner)` where {
+      $inner <: r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg(?:-pool)?(?:/[^'\"`$]*)?)['\"`]$"
+    },
+    `$inner as $_` where {
+      $inner <: r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg(?:-pool)?(?:/[^'\"`$]*)?)['\"`]$"
+    },
     `import($module)` where {
       $module <: r"^['\"`](?:[^'\"`$]*(?:database|drizzle|postgres)[^'\"`$]*|pg(?:-pool)?(?:/[^'\"`$]*)?)['\"`]$"
     }
   },
```

**Remediation brief**

- **Design intent:** Match single-level parenthesized and TypeScript `as`-asserted literal specifiers identically to bare literals in both plugins without widening the allowed-module regex. Deeply nested wrappers (`(('pg') as const)`) or runtime string concatenation remain outside static single-level Grit matching and are backstopped by `.claude/rules/row-level-security-tests.md` and review.
- **Full surface:** `lint/no-mocked-database.grit:13-18`, `lint/no-mocked-database-module.grit:10-13` (using the relative-path regex from Finding 3), and `lint/lint-fixtures.test.mjs:114-240`.
- **Must preserve:** All 56 tests in `lint/lint-fixtures.test.mjs`, non-database wrapped mocks (`vi.mock(('pg-boss'), () => ({}))` and `vi.mock('pg-boss' as const, () => ({}))` passing), and `pnpm lint`.
- **Do not touch:** `lint/youtube-hosts.grit` and `biome.json:83-86` (Attack 10).
- **Proof:** `node docs/reviews/stillstats-430/repro/04-wrapped-specifier-bypass.mjs` (exits 1 now; must exit 0 after fix).

## Reviewed and Dismissed

- held: Attack 5 — Scratch Biome harness against `HEAD` verified all 12 syntax/subpath variants fire on the expected line with exit 1: `vi.doMock('pg/lib/client', ...)`, `vi.doMock('pg-pool', ...)`, `vi.doMock(import('pg-pool'), ...)`, `vi.doMock(import('pg/lib/client'), ...)`, 1-argument `vi.mock('pg/lib/client')` and `vi.mock(import('pg'))`, `vi.mock('pg-pool', { spy: true })`, multiline calls with inline comments and multiline `import(...)`, backtick templates `` `pg-pool` `` and `` `pg/lib/client` ``, double-quoted `"pg/lib/client"`, `pg/lib/client.js`, `pg-pool/`, `pg/lib/client?foo`, `@creator-analytics/database/testing`, and `vi.doMock('./scopes.ts', ...)` / `vi.doMock(import('./scopes.ts'), ...)` inside `packages/database/src/`.
- held: Attack 6 — Scratch Biome harness verified `vi.mock('pg-boss/dist/index', ...)` and `vi.mock('pg-pool-size', ...)` exit 0 with zero diagnostics, all non-database mock cases in `lint/lint-fixtures.test.mjs` pass (56/56), `pnpm lint` exits 0 across the entire repo with zero false positives on production `.ts`/`.tsx` files, and full `biome check` exits 1 (error severity, not warning) on a real `apps/api/src/helper.ts` containing `vi.mock('pg-pool', () => ({}))`.
- cleared: Attack 7 (`packages/database/package.json:15-21`, pnpm strict resolution) — `createRequire` resolution from both `apps/api/package.json` and `packages/database/package.json` resolves `pg` and `pg/lib/client` (both caught by `lint/no-mocked-database.grit`) and rejects `pg-protocol`, `pg-connection-string`, `pg-types`, and `pg-pool` with `MODULE_NOT_FOUND`, so transitive `pg` sub-dependencies cannot be imported or mocked by workspace tests without being added to `package.json`.
- held: Attack 8 — Scratch Biome harness verified `test-setup.ts` at repo root, `packages/database/helper.ts` directly under `packages/database/`, `packages/database/src/helper.tsx`, and running `biome lint` from `cwd=packages/database` all exit 1 with the plugin diagnostic; `evals/tasks/probe-row-level-security/hidden/packages/database/test/eval-retention-curve-video-ids.test.ts` uses the real Postgres harness with no `vi.mock` calls.
- held: Attack 9 — Running `docs/reviews/stillstats-251/repro/r2-06-no-mocked-database-bypasses.mjs` and all 8 new/updated `lint/lint-fixtures.test.mjs` placements against `git show 5fa984c4:biome.json` and `5fa984c4:lint/*.grit` failed all 3 repro cases and produced `[]` on all 8 placements, proving every new assertion is genuinely red at `$BASE` and green at `HEAD`; audit of `lint/lint-fixtures.test.mjs:110-241` confirmed 25 unique `at` paths (0 collisions) and 0 unused fixtures in `lint/fixtures/no-mocked-database/`.
- cleared: Attack 10 (`lint/lint-fixtures.test.mjs:29-67`, `docs/reviews/stillstats-251/repro/r2-06-no-mocked-database-bypasses.mjs:33-65`, `biome.json:83-86`) — Both harnesses isolate each run in a fresh `mkdtempSync` directory and remove it in `finally` (safe under concurrent runs and failures), `lintPlugins` throws if Biome checks fewer files than expected or prints ` errored`, `r2-06` fails closed (exits 1) if Biome fails to emit paths, and `git diff 5fa984c4 -- biome.json lint/youtube-hosts.grit` confirms `lint/youtube-hosts.grit` and its `biome.json:83-86` entry were untouched (all 5 `youtube-hosts` fixture tests pass).

## Verdict

**0 CRITICAL, 0 HIGH, 0 MEDIUM, 4 LOW** — ready to merge as-is (zero merge blockers). All 4 proven breaks are **LOW** pre-existing, untouched lint-coverage follow-ups (`01` non-`.ts`/`.tsx` extensions in `biome.json`, `02` `vitest.mock`/`vitest.doMock` alias, `03` `.`/`..` barrel mocks inside `packages/database`, and `04` parenthesized/`as const` specifiers).
