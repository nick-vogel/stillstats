# Pre-PR review: stillstats#136 Feature flags and the per-ticket flow trial

**Branch:** `stillstats-136-feature-flags` vs `origin/main` (merge-base `de01e913`, "Merge pull request #145 from nick-vogel/stillstats-144-release-docs")
**Reviewed at:** HEAD `aad3d3c9` (stillstats#136 Merge main into the feature flags epic) + 0 files with uncommitted changes, 0 untracked files, 29 files total, +1015 / −22
**Reviewed against:** `nick-vogel/stillstats#136` (epic) and closed sub-issues `#137`, `#138`, `#139`, `nick-vogel/eng-pipeline#87` and `#103`, `~/.claude/skills/deploy/SKILL.md` and `flip.md`, `AGENTS.md`, `CLAUDE.md`, `.claude/rules/{public-repository,row-level-security-tests,youtube-test-limits}.md`, `~/.claude/rules/*.md`, `apps/api/Dockerfile`, `.dockerignore`, and `.github/workflows/{ci,release,rollback}.yml`. Fresh whole-branch review (`--fresh`, first pre-PR review on this branch).
**Date:** 2026-12-03
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                            | Method                                                                                                                                                                                | Result                                                                                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lint                                             | `pnpm lint` (`biome check .`)                                                                                                                                                         | passed (955 files, 0 errors)                                                                                                                                 |
| Typecheck                                        | `pnpm typecheck` (`pnpm -r typecheck`, 19 workspace packages)                                                                                                                         | passed (0 errors)                                                                                                                                            |
| Public-repo & private-terms check                | `pnpm check:private --range de01e913c970e01c9eafa830dfa0f5e21e19c230..HEAD` (real `~/.config/stillstats/private-terms.txt` present), plus commit author & em-dash scan on added lines | passed (0 private terms, 0 em-dashes, all commit authors GitHub noreply)                                                                                     |
| Flag values CLI                                  | `pnpm --silent flags check`, `pnpm flags list production`, `pnpm flags list staging`, `pnpm flags`                                                                                    | passed (exit 0 on check/list, exit 1 with usage on missing subcommand)                                                                                       |
| Targeted Vitest suites (touched/new test files)  | `pnpm exec vitest run` on all 9 touched/added test files + `apps/api/src/server.test.ts`                                                                                              | passed: 99/99 across the 9 flag/client-settings/site/web test files + 14/14 in `apps/api/src/server.test.ts`                                                 |
| Biome byte-identity on `formatFlagValues` output | piped 0-, 1-, and 2-flag outputs through `biome format --stdin-file-path=apps/api/flags/production.json` and compared with `od -c`                                                    | exact byte match for 0, 1, and 2 flags                                                                                                                       |
| `flagOf` type safety with populated registry     | `tsc --noEmit --strict` on scratch file with non-empty `flags` array                                                                                                                  | passed: registry names accepted, misspelled literal and widened `string` rejected                                                                            |
| CI `jq` expression                               | ran `jq -e 'any(.[]; . == true)'` on `{}`, `{"a":false}`, `{"a":true}`                                                                                                                | exit 1 on `{}` and `{"a":false}`, exit 0 on `{"a":true}`                                                                                                     |
| Repro suite for Confirmed Findings 1–3           | `node --test docs/reviews/stillstats-136/repro/review-1-findings.test.ts`                                                                                                             | 3/3 failed as expected (proving Findings 1, 2, and 3)                                                                                                        |
| Tautology audit — static read (Phase 4.5)        | read all 52 new/modified tests across 6 test files against `tautology-audit.md` and `tests-can-go-red`                                                                                | 1 weak test assertion found (`apps/api/src/flags.test.ts:103-106`, Finding 3); live-registry loops cleared                                                   |
| Tautology audit — `$BASE` checkout run           | not run                                                                                                                                                                               | non-Claude reviewer rule prohibits `git worktree add`; verified statically and by inspecting `$BASE` via `git show`                                          |
| Full repo Vitest suite & Docker image smoke run  | not run                                                                                                                                                                               | ran targeted affected suites (113 tests) and inspected `apps/api/Dockerfile`, `.dockerignore`, and `ci.yml`; full 256-file suite and Docker build left to CI |

**Overall:** The flag architecture, startup fail-closed contract, client-settings delivery, web `flagOf` type safety, `pnpm flags` CLI, CI `flag-values` job, and `docs/deploy.md` `/deploy flip` contract are well aligned and cleanly wired. However, three introduced edge-case defects survived verification: `suiteFlags` silently returns all-off defaults on non-object JSON (`[]`, `true`, `false`, `123`, `""`) and throws a raw `TypeError` on `null` (Finding 1, MEDIUM), `setFlagValue` crashes with raw `TypeError` / unwrapped `SyntaxError` on non-object or malformed JSON in a values file (Finding 2, LOW), and `flagsOf().read()` returns values for names outside the registry when `values` carries them while its test passes `{}` (Finding 3, LOW), plus two minor JSDoc mismatches (Finding 4). Fix Finding 1 before opening the PR; Findings 2–4 are tiny and fit cleanly in the same remediation pass.

## Approach decisions

- Flag values live in `apps/api/flags/{staging,production}.json`, ship inside the API image, and are read once at start via `STILLSTATS_ENVIRONMENT` (no `FLAG_` env vars, no Dokploy API writes), per `stillstats#138` (`90cc6e7e`).
- Every JSON flag-values parser (`parseFlagValues`, `setFlagValue`, and `suiteFlags`) rejects non-object JSON (`null`, arrays, booleans, numbers, strings) using the same `typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)` guard already used in `parseFlagValues` (`apps/api/src/flag-values.ts:39-40`).
- `flagsOf().read()` gates every lookup on registry membership (`defaults.get(name)`) and own properties (`Object.hasOwn`) with `=== true` coercion, mirroring `flagOf` in `apps/web/src/client-settings.ts:25`.
- `setFlagValue` intentionally backfills missing registry flags to `false` (`apps/api/src/flag-values.ts:83`) so `pnpm flags set` works in the commit that adds a new flag to the registry (`f3e5813a`).

## Confirmed Issues

### 1. `suiteFlags` silently falls back to all-off defaults on non-object JSON (`[]`, `true`, `false`, `123`, `""`) and throws a raw `TypeError` on `null` — MEDIUM

- **Location:** `packages/api-types/test/testing.ts:31-40`
- **Attribution:** introduced. `git show de01e913:packages/api-types/test/testing.ts` has no `suiteFlags`; added in `f3e5813a` ("stillstats#138 code review 2: set adds a new flag, and both harnesses share one suite flags reader").
- **Real-world trigger:** A developer running tests locally sets `STILLSTATS_SUITE_FLAGS=true pnpm test` (or `=1`, `=[]`, `=false`, `='""'`), mistaking `STILLSTATS_SUITE_FLAGS` for a boolean switch or passing shell/jq output that is not a JSON object. Instead of throwing as its contract states ("so a misread file never runs the suite on the defaults"), `suiteFlags` returns every flag as `false` and the suite passes green without exercising any enabled flag. CI's `flag-values` job runs `pnpm --silent flags check` before `jq`, which prevents malformed `production.json` from reaching `STILLSTATS_SUITE_FLAGS` in CI, keeping this MEDIUM rather than HIGH.

**Evidence**

```ts
// packages/api-types/test/testing.ts:31-41
  let given: Record<string, unknown> = {}
  if (json) {
    try {
      given = JSON.parse(json) as Record<string, unknown>
    } catch (error) {
      throw new Error(`STILLSTATS_SUITE_FLAGS is not JSON: ${(error as Error).message}`)
    }
  }
  const known = new Set<string>(registry.map(({ name }) => name))
  for (const [name, value] of Object.entries(given)) {
```

**Failure mode** — `JSON.parse` accepts any valid JSON value (`[]`, `true`, `false`, `123`, `""`, `null`, `"abc"`). For `[]`, `true`, `false`, `123`, and `""`, `Object.entries(given)` returns `[]`, so the validation loop executes zero iterations and `suiteFlags` returns `{ release_new_chart: false, ops_slow_query: false }` with no error. For `null`, `Object.entries(null)` throws `TypeError: Cannot convert undefined or null to object` without naming `STILLSTATS_SUITE_FLAGS`. For `"abc"`, `Object.entries("abc")` iterates character indices and throws `STILLSTATS_SUITE_FLAGS names 0, not in the registry`. Proved by execution (`node --test docs/reviews/stillstats-136/repro/review-1-findings.test.ts`, Finding 1 fails on `[]` returning defaults instead of throwing).

**Recommended fix**

```diff
--- a/packages/api-types/test/testing.ts
+++ b/packages/api-types/test/testing.ts
@@ -30,11 +30,15 @@ export function suiteFlags(
 ): Record<string, boolean> {
   let given: Record<string, unknown> = {}
   if (json) {
+    let parsed: unknown
     try {
-      given = JSON.parse(json) as Record<string, unknown>
+      parsed = JSON.parse(json)
     } catch (error) {
       throw new Error(`STILLSTATS_SUITE_FLAGS is not JSON: ${(error as Error).message}`)
     }
+    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
+      throw new Error('STILLSTATS_SUITE_FLAGS is not a JSON object of flag names to true or false')
+    given = parsed as Record<string, unknown>
   }
   const known = new Set<string>(registry.map(({ name }) => name))
   for (const [name, value] of Object.entries(given)) {
```

**Remediation brief**

- **Design intent:** `suiteFlags` is the shared parser for `STILLSTATS_SUITE_FLAGS` consumed by both the API test harness (`apps/api/test/start-api.ts:88`) and the web app's fake API (`apps/web/src/fake-api.ts:1040`). When `json` is unset or empty (`undefined` / `''`), it returns every registry flag at its default (`false`); when `json` is non-empty, it must parse to a plain JSON object whose keys are all in `registry` and whose values are booleans, failing loudly on anything else so a misconfigured run never silently tests only defaults.
- **Full surface:** `packages/api-types/test/testing.ts:31-38` (implementation) and `packages/api-types/test/suite-flags.test.ts:27-35` (add test cases for `[]`, `null`, `true`, `123`, `""`, `"abc"`). Call sites verified via `git grep 'suiteFlags('`: `apps/api/test/start-api.ts:88` and `apps/web/src/fake-api.ts:1040` (no call-site edits needed).
- **Must preserve:** `suiteFlags(undefined, registry)` and `suiteFlags('', registry)` return all registry defaults; partial JSON objects (omitting some registry flags) default omitted flags to `off`; invalid JSON keeps the `STILLSTATS_SUITE_FLAGS is not JSON: <parser message>` error; unknown flag names and non-boolean values throw naming the flag. Pinned by `packages/api-types/test/suite-flags.test.ts`.
- **Do not touch:** `apps/api/test/start-api.ts:88` and `apps/web/src/fake-api.ts:1040` (already delegate cleanly to `suiteFlags`).
- **Proof:** `node --test docs/reviews/stillstats-136/repro/review-1-findings.test.ts` (Finding 1 fails now; passes after fix) and `pnpm exec vitest run packages/api-types/test/suite-flags.test.ts`.

### 2. `setFlagValue` crashes with raw `TypeError` on non-object JSON (`null`, `123`, `true`, `"hello"`) and unwrapped `SyntaxError` on broken JSON — LOW

- **Location:** `apps/api/src/flag-values.ts:82-85`
- **Attribution:** introduced. `apps/api/src/flag-values.ts` did not exist at `$BASE` (`de01e913`); added in `e0937a50` and updated to read raw text in `f3e5813a` ("stillstats#138 code review 2: set adds a new flag, and both harnesses share one suite flags reader").
- **Real-world trigger:** A developer edits `apps/api/flags/staging.json` or `production.json` by hand or leaves a corrupted merge result (`null`, a scalar, or broken JSON) and runs `pnpm flags set staging <flag> true`. `flags-command.ts:61-62` passes the raw file text to `setFlagValue`, which crashes with an internal JS `TypeError` (`Cannot use 'in' operator to search for '...' in null`) or raw `SyntaxError` instead of `parseFlagValues`'s values-file refusal. Because the throw precedes `writeFileSync`, the file is not modified (fails closed), so LOW.

**Evidence**

```ts
// apps/api/src/flag-values.ts:80-86
  if (!registry.some((flag) => flag.name === name))
    throw new Error(`${name} is not in the flag registry`)
  const withEveryFlag = JSON.parse(text) as Record<string, unknown>
  for (const flag of registry) if (!(flag.name in withEveryFlag)) withEveryFlag[flag.name] = false
  withEveryFlag[name] = value
  const checked = parseFlagValues(JSON.stringify(withEveryFlag), registry)
  return formatFlagValues(checked)
```

**Failure mode** — `setFlagValue('null', 'release_new_chart', true, registry)` throws `TypeError: Cannot use 'in' operator to search for 'release_new_chart' in null` (same for `'123'`, `'true'`, `'"hello"'`); `setFlagValue('{ bad', ...)` throws raw `SyntaxError` without `The values file is not JSON (...)`; `setFlagValue('[]', ...)` mutates a named property onto the Array and only fails downstream by accident because `JSON.stringify` drops non-index array properties. Proved by execution (`node --test docs/reviews/stillstats-136/repro/review-1-findings.test.ts`, Finding 2).

**Recommended fix**

```diff
--- a/apps/api/src/flag-values.ts
+++ b/apps/api/src/flag-values.ts
@@ -21,16 +21,7 @@ export function valuesFile(environment: Environment, root = valuesRoot): string
   return join(root, `${environment}.json`)
 }
 
-/**
- * Reads a values file. It refuses text that is not a JSON object, a name the registry lacks, a
- * flag of the registry the file leaves out, and a value that is not `true` or `false`, and names
- * every problem in one error.
- */
-export function parseFlagValues(
-  text: string,
-  registry: readonly FlagDefinition[],
-): Record<string, boolean> {
+function parseJsonObject(text: string): Record<string, unknown> {
   let parsed: unknown
   try {
     parsed = JSON.parse(text)
@@ -41,7 +32,19 @@ export function parseFlagValues(
   if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
     throw new Error('The values file is not a JSON object of flag names to true or false')
 
-  const entries = Object.entries(parsed)
+  return parsed as Record<string, unknown>
+}
+
+/**
+ * Reads a values file. It refuses text that is not a JSON object, a name the registry lacks, a
+ * flag of the registry the file leaves out, and a value that is not `true` or `false`, and names
+ * every problem in one error.
+ */
+export function parseFlagValues(
+  text: string,
+  registry: readonly FlagDefinition[],
+): Record<string, boolean> {
+  const entries = Object.entries(parseJsonObject(text))
   const known = new Set<string>(registry.map(({ name }) => name))
   const problems: string[] = []
   for (const [name, value] of entries) {
@@ -79,8 +82,9 @@ export function setFlagValue(
 ): string {
   if (!registry.some((flag) => flag.name === name))
     throw new Error(`${name} is not in the flag registry`)
-  const withEveryFlag = JSON.parse(text) as Record<string, unknown>
-  for (const flag of registry) if (!(flag.name in withEveryFlag)) withEveryFlag[flag.name] = false
+  const withEveryFlag = parseJsonObject(text)
+  for (const flag of registry)
+    if (!Object.hasOwn(withEveryFlag, flag.name)) withEveryFlag[flag.name] = false
   withEveryFlag[name] = value
   const checked = parseFlagValues(JSON.stringify(withEveryFlag), registry)
   return formatFlagValues(checked)
```

**Remediation brief**

- **Design intent:** `flag-values.ts` owns parsing and updating `apps/api/flags/<environment>.json`. Both `parseFlagValues` (strict read) and `setFlagValue` (update that permits missing registry flags so the commit adding a flag can populate both files) must share the same JSON-object parsing contract so malformed or non-object files always produce the same values-file error and never leak `in`-operator `TypeError`s.
- **Full surface:** `apps/api/src/flag-values.ts:29-42,74-87` (extract shared `parseJsonObject` and replace `in` with `Object.hasOwn`) and `apps/api/src/flag-values.test.ts:71-105` (add test cases for `setFlagValue` on non-object JSON and invalid JSON). Call sites verified via `git grep 'setFlagValue('`: `apps/api/src/flags-command.ts:62` (no call-site edit needed).
- **Must preserve:** `parseFlagValues` keeps identical error wording, parser-error preservation, and multi-problem reporting; `setFlagValue` still rejects unknown `name` first, backfills missing registry flags to `false`, rejects unknown flags already present in the file, and writes sorted 2-space JSON with trailing newline matching Biome. Pinned by `apps/api/src/flag-values.test.ts` and `apps/api/src/flags-command.test.ts`.
- **Do not touch:** `setFlagValue`'s backfill of missing registry flags to `false` (Reviewed and Dismissed bullet 1).
- **Proof:** `node --test docs/reviews/stillstats-136/repro/review-1-findings.test.ts` (Finding 2 fails now; passes after fix) and `pnpm exec vitest run apps/api/src/flag-values.test.ts apps/api/src/flags-command.test.ts`.

### 3. `flagsOf().read()` returns values for names outside the registry when `values` carries them, and its test passes `{}` — LOW

- **Location:** `apps/api/src/flags.ts:35-36`, `apps/api/src/flags.test.ts:103-106`
- **Attribution:** introduced. Neither file existed at `$BASE` (`de01e913`); introduced in `befdaec8` and rewritten from env vars to a `values` map in `90cc6e7e` ("stillstats#138 Ship the flag values inside the API image instead of writing them to Dokploy").
- **Real-world trigger:** No production user path today: `server.ts:56` calls `flagsOfEnvironment`, which validates keys through `parseFlagValues` before calling `flagsOf`, and TypeScript rejects non-registry names via `FlagName`. **LOW, capped:** upgrade to MEDIUM if any caller constructs `flagsOf(values)` from an unvalidated object at runtime (check via `git grep 'flagsOf('`). The test at `apps/api/src/flags.test.ts:103-106` states the rule ("reads only a name it holds: any other name is a type error, and reads off") while passing `{}` so the runtime assertion passes vacuously without testing registry membership (`tests-can-go-red`).

**Evidence**

```ts
// apps/api/src/flags.ts:35-36
  const defaults = new Map<string, boolean>(registry.map((flag) => [flag.name, flag.default]))
  const read = (name: Name): boolean => values[name] ?? defaults.get(name) ?? false
```
```ts
// apps/api/src/flags.test.ts:103-106
  test('reads only a name it holds: any other name is a type error, and reads off', () => {
    // @ts-expect-error: no flag of this name is in the registry
    expect(flagsOf({}).read('release_misspelt')).toBe(false)
  })
```

**Failure mode** — `flagsOf({ release_misspelt: true }).read('release_misspelt' as never)` returns `true` instead of `false`, because `values[name]` short-circuits before `defaults` is consulted; `flagsOf({}).read('toString' as never)` returns `Object.prototype.toString` (`typeof === 'function'`) instead of `false`. Proved by execution (`node --test docs/reviews/stillstats-136/repro/review-1-findings.test.ts`, Finding 3).

**Recommended fix**

```diff
--- a/apps/api/src/flags.ts
+++ b/apps/api/src/flags.ts
@@ -33,7 +33,11 @@ export function flagsOf<const Registry extends readonly FlagDefinition[] = typeof
 ): Flags<Registry[number]['name']> {
   type Name = Registry[number]['name']
   const defaults = new Map<string, boolean>(registry.map((flag) => [flag.name, flag.default]))
-  const read = (name: Name): boolean => values[name] ?? defaults.get(name) ?? false
+  const read = (name: Name): boolean => {
+    const fallback = defaults.get(name)
+    if (fallback === undefined) return false
+    return Object.hasOwn(values, name) ? values[name] === true : fallback
+  }
   return {
     read,
     values: () =>
```
```diff
--- a/apps/api/src/flags.test.ts
+++ b/apps/api/src/flags.test.ts
@@ -102,6 +102,6 @@ describe('the registry', () => {
 
   test('reads only a name it holds: any other name is a type error, and reads off', () => {
     // @ts-expect-error: no flag of this name is in the registry
-    expect(flagsOf({}).read('release_misspelt')).toBe(false)
+    expect(flagsOf({ release_misspelt: true }).read('release_misspelt')).toBe(false)
   })
 })
```

**Remediation brief**

- **Design intent:** `flagsOf` wraps a `values` record against a `registry` and exposes `read(name)` and `values()`. Only names in `registry` may read `true`; any name outside `registry` (or an inherited `Object.prototype` property) must read `false` even if `values` contains it, matching the `defaults` map already built on line 35 and matching `flagOf`'s `=== true` coercion in `apps/web/src/client-settings.ts:25`.
- **Full surface:** `apps/api/src/flags.ts:35-36` and `apps/api/src/flags.test.ts:103-106`. Call sites verified via `git grep 'flagsOf('`: `apps/api/src/flags.ts:54`, `apps/api/src/flags.test.ts`, and `apps/api/src/client-settings.test.ts` (all pass valid flag names and stay green).
- **Must preserve:** `read` returns `true` for a registry flag set to `true`, `false` for `false` or omitted, and keeps the compile-time `@ts-expect-error` rejection of non-registry names; `values()` returns an entry for every registry flag. Pinned by `apps/api/src/flags.test.ts` and `apps/api/src/client-settings.test.ts`.
- **Do not touch:** `apps/api/src/flags.test.ts:85-99` (Reviewed and Dismissed bullet 2).
- **Proof:** `node --test docs/reviews/stillstats-136/repro/review-1-findings.test.ts` (Finding 3 fails now; passes after fix) and `pnpm exec vitest run apps/api/src/flags.test.ts apps/api/src/client-settings.test.ts`.

### 4. Comment hygiene — LOW (aggregated)

- `apps/web/src/fake-api.ts:538-539` — `an OpenPanel client ID and no flag on, unless set.` → `an OpenPanel client ID and the suite's flags (\`suiteFlags\`), unless set.`(mirrors`apps/api/test/start-api.ts:79-80`; currently contradicts lines 1039–1043 when `STILLSTATS_SUITE_FLAGS` is set).
- `apps/api/src/routes/client-settings.ts:8` — `The answer from the process's deployment and \`OPENPANEL_WEB_CLIENT_ID\``→`The answer from the process's deployment, \`OPENPANEL_WEB_CLIENT_ID\`, and the process's feature flags`(omits the`flags` argument added by this branch).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `setFlagValue` backfilling all missing registry flags to `false` (`apps/api/src/flag-values.ts:83`) — intentional and explicitly tested (`apps/api/src/flags-command.test.ts:85-90`) so `pnpm flags set` works from `{}` in the commit that introduces a flag; do not tighten to only `name`.
- Live-registry loops in `apps/api/src/flags.test.ts:85-99` running zero iterations while `flags` is `[]` — deliberate structural invariants over `packages/api-types/src/flags.ts` that go red the moment a malformed or duplicate flag is added.
- `formatFlagValues` output formatting (`apps/api/src/flag-values.ts:65-68`) — verified byte-for-byte against `biome format --stdin-file-path=apps/api/flags/production.json` for 0, 1, and 2 flags; matches Biome without reformatting.
- `flagOf` compile-time type safety on a populated registry (`apps/web/src/client-settings.ts:21-26`) — verified with `tsc --noEmit --strict` on a populated test registry: `NoInfer<Name>` with `Name = FlagName` accepts valid names and rejects misspelled literals and widened `string`.
- `flags` not yet added to `ApiDependencies` (`apps/api/src/app.ts`) — intentional per `stillstats#137` closing comment ("joins `ApiDependencies` when the first route needs a flag"); `docs/deploy.md:60` accurately describes the test harnesses as answering the suite's flags via client settings.
- `flag-values` CI job omitting Fontshare font checkout (`.github/workflows/ci.yml:97-145`) — `packages/visual-system/test/styles.test.ts:102-104` and fork PR runs already pass with fallback fonts; `jq -e 'any(.[]; . == true)'` verified for `{}`, `{"a":false}`, and `{"a":true}`.
- Both `AGENTS.md` and `CLAUDE.md` present at the repository root — pre-existing on `main` and untouched by this branch; `CLAUDE.md` is `@AGENTS.md`, so Claude Code loads `AGENTS.md` through it.
- `apps/api/flags/{staging,production}.json` shipping in the API Docker image — verified against `apps/api/Dockerfile` (`COPY . .`) and `.dockerignore` (neither excludes `apps/api/flags/`).
- `docs/deploy.md` `/deploy flip` sixth answer — verified against `~/.claude/skills/deploy/flip.md:11,23-27`: registry path, production values file, `pnpm flags set`/`list` commands, and job name (`Production flag values`) all match.

## Minor / nits

- `apps/api/src/flags-command.ts:44-86`: extra trailing CLI arguments (e.g. `pnpm flags list production extra`, `pnpm flags check staging`, `pnpm flags set production release_new_chart true false`) are silently ignored rather than refused with usage.
- `apps/api/src/flags-command.test.ts:40`: `await runFlagsCommand(...)` awaits a synchronous `number` return.
- `apps/api/src/flags-command.ts:62`: when `setFlagValue` throws, the error does not wrap with the environment and file path the way `readFlagValues` does for `list` and `check`.

## Test quality

tests added: 52 (across `packages/api-types/test/suite-flags.test.ts`, `apps/api/src/flags.test.ts`, `apps/api/src/flag-values.test.ts`, `apps/api/src/flags-command.test.ts`, `apps/api/src/client-settings.test.ts`, and `apps/web/src/client-settings.test.ts`) · green against `$BASE`: not run (non-Claude rule forbids `git worktree add`; checked statically against `$BASE` via `git show`) · tautology shapes found: 1 (`apps/api/src/flags.test.ts:103-106`, Finding 3 — passes `{}` instead of `{ release_misspelt: true }`, so its "and reads off" runtime check does not exercise registry membership). All other tests assert concrete literal expectations against real function outputs, real HTTP `/api/client-settings` responses, real CLI subprocess output, or rendered React DOM, and every `try/catch` wrapper has a failure-path test that checks the underlying error surfaces. Add non-object JSON cases to `suite-flags.test.ts` (Finding 1) and `flag-values.test.ts` (Finding 2), and strengthen `flags.test.ts:105` (Finding 3).

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm check:private`, `pnpm flags check`, and 113 targeted tests (including `server.test.ts`) pass locally. After fixing Finding 1 (and optionally Findings 2–4), re-run `pnpm lint`, `pnpm typecheck`, and the flag/client-settings suites; let CI run the 4 shards, `Production flag values`, and the Docker smoke run.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review time. Commit this review doc and `docs/reviews/stillstats-136/repro/review-1-findings.test.ts` with subject `stillstats#136 pre-PR review 1`, then run `/pr-review-remediate` for one commit per finding.
- **Likely reviewer asks:** None beyond the edge-case validation in Findings 1–3; the move from Dokploy API writes to image-baked JSON files is well documented in commit `90cc6e7e`, `stillstats#138`, and `docs/deploy.md`.

## Verdict

**Not ready** — fix **Finding 1 (MEDIUM)** before opening the PR so `STILLSTATS_SUITE_FLAGS` cannot silently fall back to all-off defaults on non-object JSON. **Findings 2, 3, and 4 (LOW)** are small and self-contained and can be fixed in the same remediation pass or tracked as follow-ups.

## Remediation, 2026-12-03

| Finding    | Commit                                                                                                        | Proof                                                                                                                                                                                                                                               | Comments added | Verify verdict                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------- |
| 1 (MEDIUM) | `3363f0b3` stillstats#136 pre-PR review 1 finding 1: the suite's flags read non-object JSON as every flag off | red→green: `pnpm exec vitest run packages/api-types/test/suite-flags.test.ts` 7 new cases (`[]`, `true`, `false`, `123`, `""`, `"abc"`, `null`) failed, then 12 of 12 pass; repro Finding 1 passes; the flag and client settings suites, 169 of 169 | 0              | proved by execution                            |
| 2 (LOW)    | deferred                                                                                                      | repro Finding 2 still fails                                                                                                                                                                                                                         |                | not worked: LOW, outside this round by default |
| 3 (LOW)    | deferred                                                                                                      | repro Finding 3 still fails                                                                                                                                                                                                                         |                | not worked: LOW, outside this round by default |
| 4 (LOW)    | deferred                                                                                                      |                                                                                                                                                                                                                                                     |                | not worked: LOW, outside this round by default |

Approach decision, finding 1: `suiteFlags` refuses non-object JSON with the guard `parseFlagValues` already uses (`apps/api/src/flag-values.ts`), as the review's Approach decisions line says.
