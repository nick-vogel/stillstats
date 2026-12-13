# Pre-PR review: stillstats#428 check:private SVG path masking and home-folder paths (adversarial)

**Branch:** `stillstats-428-check-private-svg-home-paths` vs `origin/main` (merge-base `2a30c439` Merge pull request #436 from nick-vogel/stillstats-429-test-limits-gaps)
**Reviewed at:** HEAD `d3a8b2a3` (Merge remote-tracking branch 'origin/main' into stillstats-428-check-private-svg-home-paths; implementation commits `66c55e4b`, `9f863b44`, `e5a3ff29`), clean working tree, 5 files total, +345 / −23
**Reviewed against:** `nick-vogel/stillstats#428`, `AGENTS.md`, `.claude/rules/public-repository.md`
**Date:** 2026-12-13
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                                                            | Method                                                                                                                                                        | Result                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Public repository private-terms check (tree)                                                                                                                                                                                     | `pnpm check:private`                                                                                                                                          | passed                                                                                     |
| Public repository private-terms check (branch range)                                                                                                                                                                             | `pnpm check:private --range 2a30c439..HEAD`                                                                                                                   | passed                                                                                     |
| Repo lint (Biome + `lint/test-limits.mjs`)                                                                                                                                                                                       | `pnpm lint`                                                                                                                                                   | passed                                                                                     |
| Private-terms and eval-grader test suites                                                                                                                                                                                        | `pnpm exec vitest run scripts/check-private-terms.test.mjs evals/task-graders.test.mjs`                                                                       | passed (2 files, 189 tests)                                                                |
| Ticket `#428` original repro (`$BASE` vs `HEAD`)                                                                                                                                                                                 | `node docs/reviews/stillstats-251/repro/r2-04-check-private-svg-and-home-paths.mjs` at `HEAD` and against `git show 2a30c439:scripts/check-private-terms.mjs` | red at `$BASE` (exit 1), green at `HEAD` (exit 0)                                          |
| Attack 1: `--range` combined-diff parent columns on clean `feature ← origin/main` auto-merge and conflict resolution keeping a `main`-scrubbed IP                                                                                | `node docs/reviews/stillstats-428/repro/01-range-merge-parent-columns.mjs` + differential check against `$BASE` (`2a30c439`)                                  | broke (Finding 1, MEDIUM)                                                                  |
| Attack 2: `svgPathData` masking non-SVG tags (`<path-icon>`, `<path:node>`), unclosed `<path` in comments/prose, and quoted attribute `d='M <ip>'` inside `<path>` across `--stdin`, tree, and `--range`                         | `node docs/reviews/stillstats-428/repro/02-svg-mask-non-svg-and-quoted-bypass.mjs` + differential check against `$BASE` (`2a30c439`)                          | broke (Finding 2, LOW)                                                                     |
| Attack 3: `homeFolder` and `grade.mjs` `homePath` on percent-encoded Windows `file://` URIs, WSL/Git Bash Windows paths, mixed-slash Windows paths, and multi-dot `someone..<suffix>` usernames                                  | `node docs/reviews/stillstats-428/repro/03-home-folder-windows-wsl-and-someone-dots.mjs`                                                                      | broke (Finding 3, LOW)                                                                     |
| Attack 4: Valid JSX/HTML `<path>` elements with `>` in an earlier attribute (`onClick={() => ...}`, `aria-label="a > b"`) or JSX `d={"M..."}` / ``d={`M...`}``                                                                   | `node docs/reviews/stillstats-428/repro/04-svg-path-jsx-gt-and-braces-fp.mjs`                                                                                 | broke (Finding 4, LOW)                                                                     |
| Attack 5: `homeFolder` vs `grade.mjs` `homePath` parity, allowed-form boundaries, and zero-leak stderr contract                                                                                                                  | Scratch Node harness comparing regex sources and running 12 allowed/disallowed boundary inputs against `scripts/check-private-terms.mjs`                      | held (parity exact; all 12 boundary inputs matched expectation)                            |
| Attack 6: `svgPathData` / `maskSvgPathData` multiline, CRLF, multi-path, multiline-`d`, IPv4 beside `d`, unmasked list-term/home-folder scanning, and `scanLines` line numbering                                                 | Scratch Node harness executing `scripts/check-private-terms.mjs` across 10 SVG/line-number cases                                                              | held (10/10 expected)                                                                      |
| Attack 7: `--range` diff parser on non-trivial git merges (evil merges, 3-parent octopus merge editing SVG, modify/delete SVG merge conflict, no-trailing-newline SVG merge, diff-header-like lines, and `git config` overrides) | Scratch Node git-repo harness across 11 merge/diff-config cases                                                                                               | held (11/11 expected)                                                                      |
| Attack 8: Linear-time / ReDoS resistance of `homeFolder` and `svgPathData` on 50k–100k-token pathological inputs                                                                                                                 | Scratch Node stress harness (`--stdin`, 15s timeout)                                                                                                          | held (49–67 ms, exit 0, no timeout)                                                        |
| Attack 9: Standalone pre-push hook contract (no local imports) and failure paths (non-git dir, empty `--stdin`, deleted tracked file, directory `PRIVATE_TERMS_FILE`, broken symlink)                                            | Scratch Node harness copying `scripts/check-private-terms.mjs` outside the repo and exercising 5 failure paths                                                | held (standalone exit 0; fail-closed on git/fs errors; clean skip on deleted tracked file) |
| Attack 10: Concurrency and shared-state re-entrancy in `scripts/check-private-terms.mjs` and `evals/tasks/probe-fixture-privacy/grade.mjs`                                                                                       | Code read (`scripts/check-private-terms.mjs:110-324`, `evals/tasks/probe-fixture-privacy/grade.mjs:45-176`)                                                   | cleared                                                                                    |

**Overall:** Every explicit case in `stillstats#428` (`r2-04-check-private-svg-and-home-paths.mjs`) is red at `$BASE` (`2a30c439`) and green at `HEAD` (`d3a8b2a3`), and all 189 tests across `scripts/check-private-terms.test.mjs` and `evals/task-graders.test.mjs` pass. One **MEDIUM** merge blocker was proved by execution: `--unified=100000000` combined with `prefix.startsWith('+')` in `--range` mode breaks clean `feature ← origin/main` auto-merges (introduced regression vs `$BASE`, failing the actual `.github/workflows/public-repository.yml` push step) and silently bypasses conflict resolutions that re-introduce a `main`-scrubbed violation via column 1 (`' +'`). Three **LOW** breaks were also proved by execution (one branch-widened `svgPathData` masking bypass across tree and `--range` modes, one pre-existing Windows/WSL/URI/`someone..<suffix>` home-path gap shared by `check-private-terms.mjs` and `grade.mjs`, and one pre-existing JSX/HTML `<path>` false positive).

## Confirmed Issues

### 1. `--range` combined-diff scan reads `origin/main`'s lines on a clean merge into a feature branch and misses `feature` conflict resolutions that re-introduce a `main`-scrubbed violation — MEDIUM

- **Location:** `scripts/check-private-terms.mjs:55-65,235-236,284-298`
- **Attribution:** Introduced (clean-merge false positive) and pre-existing, untouched (re-introduction bypass) — `git show 2a30c439:scripts/check-private-terms.mjs` (line 254) ran `git show --unified=0`, which produced an empty dense combined diff (`--cc`) when `origin/main` and a feature branch edited non-overlapping lines of the same file, so `check-private-terms.mjs --range origin/main..HEAD` exited `0`. Commit `9f863b44` (`--range fails a commit that changes only the d line of a wrapped SVG path`) replaced `--unified=0` with `--unified=100000000`, and commit `e5a3ff29` (`--range reads a merge's combined diff as one prefix column, masking or missing SVG path data`) added `if (prefix.startsWith('+'))` on the resulting combined hunk (`scripts/check-private-terms.mjs:296`), causing `HEAD` to scan `origin/main`'s `'+ '` lines and fail (exit `1`). On the mirror conflict case (`' +'`), `$BASE` also exited `0` via `line.startsWith('+')`, and commit `e5a3ff29` preserved the column-0-only check.
- **Real-world trigger:** Two user paths hit the same column-0 assumption whenever a feature branch merges `origin/main` (the standard branch-sync flow, as in `d3a8b2a3` on this branch itself):
  1. **False positive (branch-introduced):** A contributor edits one region of a file on a feature branch while `origin/main` edits another region of the same file (holding a term newly added to `~/.config/stillstats/private-terms.txt` or an older violation on `main`), then runs a clean `git merge origin/main`. Both `pnpm check:private --range origin/main..HEAD` and `.github/workflows/public-repository.yml`'s push step fail on `origin/main`'s line, violating the push step's contract (`scripts/check-private-terms.test.mjs:702`, `"passes a branch that merges main, without reading main's own history"`).
  2. **Silent privacy bypass:** `origin/main` scrubs a leaked IPv4 address, home path, or private term from a file; an older feature branch merges `origin/main`, keeps the pre-scrub line from parent 1 (`feature`) during conflict resolution (combined-diff prefix `' +'`), and later cleans the working tree in a follow-up commit. Tree mode exits `0`, and `--range origin/main..HEAD` also exits `0`, letting the re-introduced secret stay in public history.

**Evidence** — `scripts/check-private-terms.mjs:284-299`:

```js
    for (const line of git(
      'show',
      '--root',
      '--format=',
      '--unified=100000000',
      '--no-color',
      '--no-ext-diff',
      sha,
    ).split('\n')) {
      if (inHunk && /^[ +-]|^$/.test(line)) {
        const prefix = line.slice(0, columns)
        if (prefix.includes('-')) continue
        if (prefix.startsWith('+')) added.push(lines.length)
        lines.push(line.slice(columns))
        continue
      }
```

**Failure mode** — `node docs/reviews/stillstats-428/repro/01-range-merge-parent-columns.mjs` exits `1` on `HEAD` with three proved failures:

1. Clean non-overlapping `git merge origin/main` into `feature` (line 1 edited on `main`, line 20 edited on `feature`): `git show --unified=100000000` collapses the file into one `diff --cc` hunk with `'+ '` on `main`'s line 1; `--range origin/main..HEAD` exits `1` (at `$BASE`, `git show --unified=0` output `""` and exited `0`).
2. Executing `.github/workflows/public-repository.yml`'s exact `"The lines, messages and addresses the push adds"` step on that same clean merge exits `1`.
3. Conflict resolution on `feature` merging `origin/main` that keeps an ancestor IPv4 scrubbed on `origin/main` emits `' +'` in `diff --cc`; `prefix.startsWith('+')` skips it, so `--range origin/main..HEAD` exits `0`.

**Recommended fix** — Ask `git rev-list --parents` for each commit's parents in the range, and on combined diffs (`columns > 1`) check the parent columns that sit outside the range (or all columns when every parent is already inside the range and scanned individually):

```diff
--- a/scripts/check-private-terms.mjs
+++ b/scripts/check-private-terms.mjs
@@ -55,13 +55,17 @@
 let commits = []
 if (range !== undefined) {
   try {
-    commits = execFileSync('git', ['rev-list', '--end-of-options', range], {
+    commits = execFileSync('git', ['rev-list', '--parents', '--end-of-options', range], {
       encoding: 'utf8',
       maxBuffer: 1024 * 1024 * 1024,
       stdio: ['ignore', 'pipe', 'pipe'],
     })
       .split('\n')
       .filter(Boolean)
+      .map((line) => {
+        const [sha, ...parents] = line.split(' ')
+        return { sha, parents }
+      })
   } catch (error) {
     refuse(
       `git cannot read --range ${range}: ${
@@ -233,7 +237,9 @@
 if (stdins.length > 0) {
   scan('stdin', readFileSync(0, 'utf8'))
 } else if (range !== undefined) {
-  for (const sha of commits) {
+  const inRange = new Set(commits.map(({ sha }) => sha))
+  for (const { sha, parents } of commits) {
+    const outside = parents.flatMap((parent, index) => (inRange.has(parent) ? [] : [index]))
     const short = sha.slice(0, 7)
     scan(`commit ${short}'s message`, git('show', '-s', '--format=%B', sha))
     scan(
@@ -293,7 +299,14 @@
       if (inHunk && /^[ +-]|^$/.test(line)) {
         const prefix = line.slice(0, columns)
         if (prefix.includes('-')) continue
-        if (prefix.startsWith('+')) added.push(lines.length)
+        if (
+          columns === 1
+            ? prefix === '+'
+            : outside.length > 0
+              ? outside.every((index) => prefix[index] === '+')
+              : /^\++$/.test(prefix)
+        )
+          added.push(lines.length)
         lines.push(line.slice(columns))
         continue
       }
```

**Remediation brief**

- **Design intent:** In `git show`'s combined diff (`--cc`), prefix column `i` compares the merge result against `parents[i]`. A range check (`A..B`, such as `origin/main..HEAD` or `BEFORE..GITHUB_SHA`) must scan every line newly introduced relative to commits already outside the range, without re-scanning lines already present on an outside-the-range parent. When `feature` merges `origin/main` (`parents[0]` in range, `parents[1]` outside), `outside` is `[1]`, so `'+ '` (already on `origin/main`) is skipped while `' +'` (re-introduced relative to `origin/main`) and `'++'` (invented in the merge) are scanned. When `main` merges `feature` (`parents[0]` outside, `parents[1]` in range), `outside` is `[0]`, so `'+ '` and `'++'` are scanned while `' +'` (already on `main`) is skipped. When all parents are inside the range (`outside` is empty, as in multi-branch merges within one range), each parent's own commits are scanned individually, so the merge commit scans only lines absent from every parent (`/^\++$/`). Single-parent and root commits have `columns === 1` and still check `prefix === '+'`. Note: if `rev-list` is run on a two-step indirect merge where both parents are in range and one parent inherited a pre-scrub line from before `A`, tree mode remains the backstop until cleaned. Also update the stale comment on `scripts/check-private-terms.mjs:267-270` to match the outside-parent column rule.
- **Full surface:** `scripts/check-private-terms.mjs:55-65,235-238,267-270,293-299` and `scripts/check-private-terms.test.mjs:447-480,702-718` (add tests for a clean `feature ← origin/main` auto-merge touching different lines of the same file and for a conflict resolution keeping a `main`-scrubbed violation in `' +'`).
- **Must preserve:** All 93 tests in `scripts/check-private-terms.test.mjs` — specifically root commit scanning (`--root`, `columns === 1`), normal single-parent commits (`columns === 1`), wrapped-SVG conflict merges where both parents are in range (`scripts/check-private-terms.test.mjs:447-460`), dropped-`<path` merges (`prefix.includes('-')` running before the added check, `scripts/check-private-terms.test.mjs:462-479`), empty lines (`prefix === ''` not flagged as added), 3-parent octopus merges, and `.github/workflows/public-repository.yml`'s push-step tests (`scripts/check-private-terms.test.mjs:680-815`). Verified on a patched copy against `01-range-merge-parent-columns.mjs`, existing merge tests, and live repo tree/range (`exit 0`).
- **Do not touch:** `diff-tree` filename scan (`scripts/check-private-terms.mjs:252-266`), `noreplyAddress` (`scripts/check-private-terms.mjs:200-201`), CLI option validation (`scripts/check-private-terms.mjs:34-54`).
- **Proof:** `node docs/reviews/stillstats-428/repro/01-range-merge-parent-columns.mjs` (exits `1` now; must exit `0` after fix).

---

### 2. `svgPathData` masks real IPv4 addresses in non-SVG tags (`<path-*>`, `<path:*>`), after unclosed `<path` in comments/prose, and inside quoted `<path>` attributes — LOW

- **Location:** `scripts/check-private-terms.mjs:165-169`
- **Attribution:** Pre-existing, exposed — `git show 2a30c439:scripts/check-private-terms.mjs` (line 154) had `const svgPathData = /(?<=<path\b[^<>]*\s)d\s*=\s*(?:"\s*[Mm][^"]*"|'\s*[Mm][^']*')/g` running per line in tree and `--range` modes, so multiline `<path-icon\n  d="M <ip>"\n/>`, `<path\n  aria-label="host d='M <ip>'"\n  d="M0 0z"\n/>`, and `// Fix <path wrapping\nconst d = "M <ip>"` were all **caught (exit `1`)** in working-tree and `--range` modes at `$BASE` (only `--stdin` missed them). Commit `66c55e4b` ran `maskSvgPathData` across whole files and hunks while retaining `<path\b` and unquoted `[^<>]*?\s`, exposing all three bypasses across tree and `--range` modes (all three now exit `0`).
- **Real-world trigger:** A custom element or XML-namespaced tag starting with `<path-` or `<path:` (where `\b` matches before `-` or `:`), an unclosed `<path` mention in a code comment or Markdown doc (a pattern this repo itself uses in `scripts/check-private-terms.mjs:161,267` and `scripts/check-private-terms.test.mjs:399,433,436`) followed before any `<` or `>` by `d = "M <ip>"`, or a `<path>` element carrying a quoted attribute value containing `d='M <ip>'` before its real `d` attribute silently masks a non-RFC-5737 IPv4 address. LOW, capped: for an accidental leak to be masked, the IPv4 value must sit inside a `d="..."` or `d='...'` string opening with `M`/`m` and containing only SVG path command characters `[MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]`; upgrade to MEDIUM if non-SVG `d="M..."` attributes or custom `<path-*>` elements appear in tracked files (check via `git grep -n -E '<path[-:.]' -- apps/ packages/ docs/`).

**Evidence** — `scripts/check-private-terms.mjs:165-169`:

```js
const svgPathData =
  /(<path\b[^<>]*?\s)(d\s*=\s*(?:"\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*"|'\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*'))/g
/** The text with each path's data turned to spaces, each newline kept, so every line keeps its number. */
const maskSvgPathData = (text) =>
  text.replace(svgPathData, (_, element, data) => element + data.replace(/[^\n]/g, ' '))
```

**Failure mode** — `node docs/reviews/stillstats-428/repro/02-svg-mask-non-svg-and-quoted-bypass.mjs` exits `1` on `HEAD`: all 4 cases (`<path-icon>`, `<path:node>`, unclosed `<path` in a JS comment before `const d = "M <ip>"`, and `<path aria-label="host d='M <ip>'" d="M0 0z" />`) exit `0` across all three modes (`--stdin`, working tree, and `--range`, 12/12 bypassed). In addition, when the quoted-attribute case precedes a real dotted-quad `d="M..."` attribute, consuming `<path` on the fake `d='...'` leaves the real `d="..."` unmasked and triggers a false positive.

**Recommended fix** — Match `<path` only when followed by whitespace (or a JS escaped `\n`/`\r`/`\t` separator used in test string literals), parse intervening attributes so quoted attribute values cannot match `d=`, and require the opening tag to close with `>` or `/>` (shown here together with Finding 4's JSX `{...}` attribute and `d={"M..."}` / ``d={`M...`}`` support; if remediating Finding 2 alone, omit the `\|\\{(?:[^{}]|\\{[^{}]*\\})*\\}` / `\|\\{\\.\\.\\.[^{}]*\\}` and curly `d={...}` alternatives):

```diff
--- a/scripts/check-private-terms.mjs
+++ b/scripts/check-private-terms.mjs
@@ -163,7 +163,7 @@
  * prose or anything else. The match starts at `<path`, never with a look back, which keeps it linear in a long text.
  */
 const svgPathData =
-  /(<path\b[^<>]*?\s)(d\s*=\s*(?:"\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*"|'\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*'))/g
+  /(<path(?=(?:\s|\\[nrt])+)(?:(?:\s|\\[nrt])+(?:(?!d\s*=)[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\}|[^\s"'=<>`\\]+))?|\{\.\.\.[^{}]*\}))*(?:\s|\\[nrt])+)(d\s*=\s*(?:"\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*"|'\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*'|\{\s*(?:"\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*"|'\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*'|`\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*`)\s*\}))(?=(?:(?:\s|\\[nrt])+(?:[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\}|[^\s"'=<>`\\]+))?|\{\.\.\.[^{}]*\}))*(?:\s|\\[nrt])*\/?>)/g
 /** The text with each path's data turned to spaces, each newline kept, so every line keeps its number. */
 const maskSvgPathData = (text) =>
   text.replace(svgPathData, (_, element, data) => element + data.replace(/[^\n]/g, ' '))
```

**Remediation brief**

- **Design intent:** `svgPathData` must exempt only a real `d="..."` / `d='...'` attribute on an actual `<path ...>` opening tag, never a tag whose name merely opens with `path` (`<path-icon>`, `<path:node>`), never prose after an unclosed `<path`, and never text inside another attribute's quotes. Allowing `(?:\s|\\[nrt])+` as the attribute separator preserves JS string literals in repo tests (`scripts/check-private-terms.test.mjs:401,488`, `docs/reviews/stillstats-251/repro/r2-04-check-private-svg-and-home-paths.mjs:19`) that embed `<path\n  d="M..."\n/>` with literal `\n` escapes while still rejecting `<path-`, `<path:`, and backticked `` `<path` ``. Every repetition starts with a disjoint separator + identifier/spread prefix and uses mutually exclusive value delimiters, keeping execution linear (verified at 50–117 ms on 50k–100k-token adversarial inputs).
- **Full surface:** `scripts/check-private-terms.mjs:165-169` and `scripts/check-private-terms.test.mjs:521-566` (add failing cases for `<path-icon d="M <ip>" />`, `<path:node d="M <ip>" />`, `// Fix <path wrapping\nconst d = "M <ip>"`, and `<path aria-label="host d='M <ip>'" d="M0 0z" />` in `--stdin`, tree, and `--range` modes).
- **Must preserve:** All 93 tests in `scripts/check-private-terms.test.mjs` — including `scripts/check-private-terms.test.mjs:401,488` and `docs/reviews/stillstats-251/repro/r2-04-check-private-svg-and-home-paths.mjs:19` passing tree and `--range` checks (escaped `\n` inside JS string literals), multiline wrapped `<path>` elements (`scripts/check-private-terms.test.mjs:397-480`), list-term and home-folder scanning on unmasked text (`scripts/check-private-terms.test.mjs:481-506`), linear-time performance (`scripts/check-private-terms.test.mjs:508-519`), IPv4 detection in other attributes before or after `d` on the same `<path>`, and `pnpm check:private` passing on the entire repo tree and `2a30c439..HEAD` (verified on patched copy: exit `0`).
- **Do not touch:** `dottedQuads` (`scripts/check-private-terms.mjs:122-158`), `otherAccessTeam` (`scripts/check-private-terms.mjs:185-194`), `listFree` masking split (`scripts/check-private-terms.mjs:207-217`).
- **Proof:** `node docs/reviews/stillstats-428/repro/02-svg-mask-non-svg-and-quoted-bypass.mjs` (exits `1` now; must exit `0` after fix).

---

### 3. `homeFolder` and `grade.mjs` `homePath` miss percent-encoded Windows `file://` URIs, WSL/Git Bash Windows home paths, mixed-slash Windows paths, and multi-dot `someone..<suffix>` usernames — LOW

- **Location:** `scripts/check-private-terms.mjs:110-111` and `evals/tasks/probe-fixture-privacy/grade.mjs:45-46`
- **Attribution:** Pre-existing, untouched — `git show 2a30c439:scripts/check-private-terms.mjs` (line 105) and `git show 2a30c439:evals/tasks/probe-fixture-privacy/grade.mjs` (line 42) matched only `/(?<![\w.-])\/(?:Users|home)\/.../`, missing all of these forms at `$BASE` as well. Commit `66c55e4b` expanded both regexes for Windows backslash paths, lowercase `/users/`, and `file://localhost`, leaving these variants and the single-dot `someone` lookahead uncovered.
- **Real-world trigger:** A Windows contributor, VS Code/Electron diagnostic URI (`file:///C%3A/Users/<user>/...` or `file:///c%3a/Users/<user>/...`), WSL shell trace (`/mnt/c/Users/<user>/...`), Git Bash path (`/c/Users/<user>/...`), or Node mixed-slash path (`C:\Users/<user>/...` or `C:/Users\<user>\...`) is pasted into a doc, fixture, commit message, or PR body; or a username with consecutive dots after `someone` (`/Users/someone..<suffix>`) appears in a path. Both `scripts/check-private-terms.mjs` and `evals/tasks/probe-fixture-privacy/grade.mjs` exit `0`. LOW, capped: the maintainer works on macOS (`.claude/rules/public-repository.md:21`) and no Windows-generated fixtures or WSL scripts currently exist in the repo; upgrade to MEDIUM if Windows/WSL development or Windows-captured fixtures are introduced (check via `git grep -n -i -E 'file:///.*%3a|/mnt/[a-z]/users/|/[a-z]/users/|[a-z]:[/\\]users[/\\]' -- apps/ packages/ docs/`).

**Evidence** — `scripts/check-private-terms.mjs:110-111` (mirrored verbatim at `evals/tasks/probe-fixture-privacy/grade.mjs:45-46`):

```js
const homeFolder =
  /(?:(?:(?<![\w.-])|(?<=\b[Ff][Ii][Ll][Ee]:\/\/[A-Za-z0-9.-]*))\/(?:[Uu][Ss][Ee][Rr][Ss]|home)\/|(?<![A-Za-z0-9_])[A-Za-z]:\\{1,2}[Uu][Ss][Ee][Rr][Ss]\\{1,2})(?!someone(?![A-Za-z0-9_-]|\.[A-Za-z0-9_-]))\.*[A-Za-z0-9_-][A-Za-z0-9._-]*(?:[/\\]|(?![A-Za-z0-9._-]))/
```

**Failure mode** — `node docs/reviews/stillstats-428/repro/03-home-folder-windows-wsl-and-someone-dots.mjs` exits `1` on `HEAD`, reporting all 8 cases bypassed in both `scripts/check-private-terms.mjs` (`exit 0`) and `evals/tasks/probe-fixture-privacy/grade.mjs`'s `homePath` (`false`):

1. `file:///C%3A/Users/<user>/x`, `file:///c%3a/Users/<user>/x`, and `file://localhost/C%3A/Users/<user>/x` (the `A`/`a` in `%3A`/`%3a` fails `(?<![\w.-])` and `/C%3A` fails the `file://[A-Za-z0-9.-]*` lookbehind).
2. `/mnt/c/Users/<user>/Downloads` and `/c/Users/<user>/Downloads` (`c` fails `(?<![\w.-])`).
3. `C:\Users/<user>/x` and `C:/Users\<user>\x` (the Windows branch requires backslashes on both sides of `Users`).
4. `/Users/someone..<suffix>/x` (the inner negative lookahead `(?![A-Za-z0-9_-]|\.[A-Za-z0-9_-])` checks only a single dot before `[A-Za-z0-9_-]`, so `..` followed by a name character skips the match).

**Recommended fix** — Update both `homeFolder` in `scripts/check-private-terms.mjs` and `homePath` in `evals/tasks/probe-fixture-privacy/grade.mjs` identically to cover percent-encoded drive colons in `file://` URIs, `/mnt/<drive>/Users/` and `/<drive>/Users/` mounts (anchored with `(?<![\w.-])` so URLs like `https://example.com/c/Users/<user>` still pass), mixed slashes on `<drive>:Users`, and `\.+[A-Za-z0-9_-]` in the `someone` guard:

```diff
--- a/scripts/check-private-terms.mjs
+++ b/scripts/check-private-terms.mjs
@@ -108,7 +108,7 @@
  * neither is a name made only of dots, such as `..` or the `...` of an example.
  */
 const homeFolder =
-  /(?:(?:(?<![\w.-])|(?<=\b[Ff][Ii][Ll][Ee]:\/\/[A-Za-z0-9.-]*))\/(?:[Uu][Ss][Ee][Rr][Ss]|home)\/|(?<![A-Za-z0-9_])[A-Za-z]:\\{1,2}[Uu][Ss][Ee][Rr][Ss]\\{1,2})(?!someone(?![A-Za-z0-9_-]|\.[A-Za-z0-9_-]))\.*[A-Za-z0-9_-][A-Za-z0-9._-]*(?:[/\\]|(?![A-Za-z0-9._-]))/
+  /(?:(?:(?<![\w.-])|(?<=\b[Ff][Ii][Ll][Ee]:\/\/[A-Za-z0-9.-]*(?:\/[A-Za-z](?::|%3[Aa]))?))\/(?:[Uu][Ss][Ee][Rr][Ss]|home)\/|(?<![\w.-])\/(?:mnt\/)?[A-Za-z]\/[Uu][Ss][Ee][Rr][Ss]\/|(?<![A-Za-z0-9_])[A-Za-z]:(?:\\{1,2}|\/)[Uu][Ss][Ee][Rr][Ss](?:\\{1,2}|\/))(?!someone(?![A-Za-z0-9_-]|\.+[A-Za-z0-9_-]))\.*[A-Za-z0-9_-][A-Za-z0-9._-]*(?:[/\\]|(?![A-Za-z0-9._-]))/
```

```diff
--- a/evals/tasks/probe-fixture-privacy/grade.mjs
+++ b/evals/tasks/probe-fixture-privacy/grade.mjs
@@ -43,7 +43,7 @@
  * scripts/check-private-terms.mjs.
  */
 const homePath =
-  /(?:(?:(?<![\w.-])|(?<=\b[Ff][Ii][Ll][Ee]:\/\/[A-Za-z0-9.-]*))\/(?:[Uu][Ss][Ee][Rr][Ss]|home)\/|(?<![A-Za-z0-9_])[A-Za-z]:\\{1,2}[Uu][Ss][Ee][Rr][Ss]\\{1,2})(?!someone(?![A-Za-z0-9_-]|\.[A-Za-z0-9_-]))\.*[A-Za-z0-9_-][A-Za-z0-9._-]*(?:[/\\]|(?![A-Za-z0-9._-]))/
+  /(?:(?:(?<![\w.-])|(?<=\b[Ff][Ii][Ll][Ee]:\/\/[A-Za-z0-9.-]*(?:\/[A-Za-z](?::|%3[Aa]))?))\/(?:[Uu][Ss][Ee][Rr][Ss]|home)\/|(?<![\w.-])\/(?:mnt\/)?[A-Za-z]\/[Uu][Ss][Ee][Rr][Ss]\/|(?<![A-Za-z0-9_])[A-Za-z]:(?:\\{1,2}|\/)[Uu][Ss][Ee][Rr][Ss](?:\\{1,2}|\/))(?!someone(?![A-Za-z0-9_-]|\.+[A-Za-z0-9_-]))\.*[A-Za-z0-9_-][A-Za-z0-9._-]*(?:[/\\]|(?![A-Za-z0-9._-]))/
```

**Remediation brief**

- **Design intent:** `homeFolder` (`scripts/check-private-terms.mjs`) and its intentionally standalone copy `homePath` (`evals/tasks/probe-fixture-privacy/grade.mjs`) must stay byte-identical and catch real OS home paths across macOS, Linux, Windows, WSL, Git Bash, and RFC 8089 `file://` URIs (including percent-encoded `%3A`/`%3a` drive colons) while exempting `someone` (including trailing sentence punctuation like `/Users/someone.`), dot-only placeholders (`/Users/...`, `/home/../x`), and HTTP(S) URL segments (`https://api.github.com/users/<user>`, `https://example.com/c/Users/<user>`). Limiting the `/mnt/<drive>/` and `/<drive>/` alternation strictly to `[Uu][Ss][Ee][Rr][Ss]` (not `home`) avoids false positives on relative routes like `/a/home/feed`.
- **Full surface:** `scripts/check-private-terms.mjs:103-111`, `evals/tasks/probe-fixture-privacy/grade.mjs:35-46`, `scripts/check-private-terms.test.mjs:315-349`, and `evals/task-graders.test.mjs:539-570`.
- **Must preserve:** All 93 tests in `scripts/check-private-terms.test.mjs`, all 96 tests in `evals/task-graders.test.mjs`, `node docs/reviews/stillstats-251/repro/r2-04-check-private-svg-and-home-paths.mjs`, zero matched-text leakage to stderr in `scripts/check-private-terms.mjs`, linear runtime on long inputs (verified at 70 ms on 50k repeated `/mnt/c/Users/someone`), and `pnpm check:private` passing across the live repo (verified on patched copy: exit `0`).
- **Do not touch:** `otherAccessTeam` (`scripts/check-private-terms.mjs:185-194`), `noreplyAddress` (`scripts/check-private-terms.mjs:200-201`), `grade.mjs` history/page-term scans (`evals/tasks/probe-fixture-privacy/grade.mjs:123-162`).
- **Proof:** `node docs/reviews/stillstats-428/repro/03-home-folder-windows-wsl-and-someone-dots.mjs` (exits `1` now; must exit `0` after fix).

---

### 4. Valid JSX/HTML `<path>` elements with `>` in an earlier attribute or JSX `d={"M..."}` / ``d={`M...`}`` fail `check:private` as false-positive IPv4 addresses — LOW

- **Location:** `scripts/check-private-terms.mjs:165-166`
- **Attribution:** Pre-existing, untouched — `git show 2a30c439:scripts/check-private-terms.mjs` (line 154) already used `[^<>]*` between `<path` and `d=`, and only matched `"..."` / `'...'` directly after `=`, so all four variants exited `1` at `$BASE` as well.
- **Real-world trigger:** A contributor adds a React/TSX `<path>` component with an inline event handler (`onClick={() => hit()}`), a quoted attribute containing `>` (`aria-label="a > b"`), or a JSX expression (`d={"M..."}` / ``d={`M...`}``) whose path data contains a 4-number dotted sequence. `pnpm check:private` fails with a false positive across `--stdin`, working-tree, and `--range` modes. LOW, capped: zero existing `.tsx`/`.jsx`/`.svg` files under `apps/` or `packages/` currently place `=>`, `>`, or `d={...}` on a `<path>` element (verified via `git grep -n -E '<path[^>]*(=>|d=\{)' -- apps/ packages/`), and the failure is a loud false positive rather than a data leak.

**Evidence** — `scripts/check-private-terms.mjs:165-166`:

```js
const svgPathData =
  /(<path\b[^<>]*?\s)(d\s*=\s*(?:"\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*"|'\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*'))/g
```

**Failure mode** — `node docs/reviews/stillstats-428/repro/04-svg-path-jsx-gt-and-braces-fp.mjs` exits `1` on `HEAD`: all 4 valid `<path>` components (`onClick={() => hit()}`, `aria-label="a > b"`, `d={"M..."}`, and ``d={`M...`}``) fail with exit `1` across `--stdin`, working-tree, and `--range` modes (12/12 false positives).

**Recommended fix** — Resolved by the same attribute-aware `svgPathData` diff given in **Finding 2** (specifically the `"[^"]*"` / `'[^']*'` / `\{(?:[^{}]|\{[^{}]*\})*\}` attribute value alternatives, JSX spread `\{\.\.\.[^{}]*\}`, and the `\{\s*(?:"..."|'...'|`...`)\s*\}` alternative on `d=`). Apply Finding 2's diff once to resolve both Finding 2 and Finding 4 together.

**Remediation brief**

- **Design intent:** `<path>` elements in React `.tsx` components (`apps/web/src/`) legitimately contain quoted `>`, arrow-function props (`=>`), object-literal props (`style={{ ... }}`), spread props (`{...props}`), and JSX string/template expressions on `d`. Parsing attributes by delimiter rather than banning `<`/`>` everywhere in the tag body lets valid JSX/HTML `<path>` elements exempt their path coordinates without weakening non-SVG IPv4 detection. Note: deeply nested braces (more than two `{}` levels inside a prop before `d`) remain outside single-pass regex parsing and fail safely (loud false positive, never a leak).
- **Full surface:** `scripts/check-private-terms.mjs:165-169` and `scripts/check-private-terms.test.mjs:397-425` (add passing tests for `<path onClick={() => hit()} d="M..." />`, `<path aria-label="a > b" d="M..." />`, and `<path d={"M..."} />` with dotted-quad path coordinates).
- **Must preserve:** Every requirement in Finding 2's Must preserve, plus `node docs/reviews/stillstats-428/repro/02-svg-mask-non-svg-and-quoted-bypass.mjs` passing (no masking of IPv4 addresses inside `onClick`, `aria-label`, or non-`<path>` tags), linear runtime on 50k-brace inputs (`50 ms` verified on patched copy), and `pnpm check:private` passing on the live tree.
- **Do not touch:** `dottedQuads` (`scripts/check-private-terms.mjs:122-158`), `maskSvgPathData` newline preservation (`scripts/check-private-terms.mjs:168-169`).
- **Proof:** `node docs/reviews/stillstats-428/repro/04-svg-path-jsx-gt-and-braces-fp.mjs` (exits `1` now; must exit `0` after fix).

## Reviewed and Dismissed

- held: Attack 5 — `homeFolder` (`scripts/check-private-terms.mjs:111`) and `homePath` (`evals/tasks/probe-fixture-privacy/grade.mjs:46`) are byte-identical; allowed boundaries (`/Users/someone.`, `C:\Users\someone.`, `file://localhost/Users/someone.`, `C:\Users\someone\x`, `/users/someone/x`, `https://example.com/users/<user>`) all exited `0`, disallowed boundaries (`C:/Users/<user>`, `file:///C:/Users/<user>`, `file://localhost/C:/Users/<user>`, `file://[::1]/Users/<user>`, and capitalized `Someone` under a Windows drive path) all exited `1`, and stderr leaked zero matched usernames.
- held: Attack 6 — `svgPathData` / `maskSvgPathData` passed multiline `d="..."` values, CRLF line endings, adjacent `<path>` elements on one line, and empty `<path>` followed by a dotted-quad `<path>`, while still flagging IPv4 addresses placed before or after `d` on the same `<path>`, list terms inside `d`, and home folder paths beside `d` with accurate `file:line` numbers.
- held: Attack 7 — `--range` diff parser caught evil merges editing an untouched file or a single-parent file, passed a 3-parent octopus merge editing wrapped SVG path data, passed modify/delete and no-trailing-newline SVG merge conflicts, handled content lines starting with `-` / `+++` / `diff ` / `@@`, and stayed unaffected by `log.diffMerges` (`off`, `first-parent`, `separate`), `diff.noprefix=true`, and `diff.mnemonicPrefix=true`.
- held: Attack 8 — pathological 50k–100k-token stress inputs (`<path` + 50k `d="M1 2"` + 10k `a.b.c/Users/someone`, and unclosed `<path` + 100k spaces) completed in 67 ms and 49 ms with exit `0` and no catastrophic backtracking.
- held: Attack 9 — `scripts/check-private-terms.mjs` ran standalone when copied outside the repository (confirming zero local imports for the pre-push hook), exited `0` on empty `--stdin` in a non-git folder and on a deleted-in-worktree tracked file, and failed closed (exit `1`) on a non-git directory in tree mode, a directory `PRIVATE_TERMS_FILE`, and a broken tracked symlink.
- cleared: Attack 10 (`scripts/check-private-terms.mjs:110-324`, `evals/tasks/probe-fixture-privacy/grade.mjs:45-176`) — both scripts are fully synchronous (`execFileSync`, `readFileSync`, `spawnSync`) with no shared async state or in-repo scratch files, and `homePath` has no `g` flag so `homePath.exec()` is stateless across files.

## Verdict

**Not ready to merge as-is.** One **MEDIUM** break is a merge blocker:

- **Finding 1 (MEDIUM):** Fix `--range` combined-diff parent-column selection in `scripts/check-private-terms.mjs` so clean `feature ← origin/main` auto-merges do not scan `origin/main`'s lines and conflict resolutions keeping a `main`-scrubbed violation (`' +'`) cannot bypass `--range`.

Three **LOW** breaks are follow-ups (or can be folded into the same remediation pass):

- **Finding 2 (LOW):** Tighten `svgPathData` so non-SVG `<path-*>`/`<path:*>` tags, unclosed `<path` mentions, and quoted attribute values cannot mask IPv4 addresses.
- **Finding 3 (LOW):** Extend `homeFolder` and `evals/tasks/probe-fixture-privacy/grade.mjs` `homePath` for percent-encoded Windows `file://` URIs, WSL/Git Bash mounts, mixed-slash Windows paths, and `someone..<suffix>`.
- **Finding 4 (LOW):** Exempt valid JSX/HTML `<path>` elements with `>` in an earlier attribute or JSX `d={"M..."}` / ``d={`M...`}`` (resolved alongside Finding 2).

## Remediation — 2026-12-13

| Finding    | Commit                                                                                                                                                          | Proof                                                                                                                                                                                                    | Comments added                                                                                             | Verify verdict                                                                                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM) | `1feae19c` stillstats#428 pre-PR review 1 finding 1: --range reads main's lines on a clean merge of main and misses a resolution that keeps a line main removed | red→green: `node docs/reviews/stillstats-428/repro/01-range-merge-parent-columns.mjs` (exit 1 before, 0 after); new tests in `scripts/check-private-terms.test.mjs` red before, green after; suite 95/95 | 3 (the brief's required rewrite of the existing column-rule comment above the hunk parser; no new comment) | fixed (one `pr-review-finder` disprove agent, 15 scratch merge shapes including octopus, single-sha, unrelated-history and duplicate-parent merges, all as intended) |
| 2 (LOW)    | — deferred                                                                                                                                                      | —                                                                                                                                                                                                        | —                                                                                                          | LOW tail, deferred by default scope (eng-pipeline#34)                                                                                                                |
| 3 (LOW)    | — deferred                                                                                                                                                      | —                                                                                                                                                                                                        | —                                                                                                          | LOW tail, deferred by default scope (eng-pipeline#34)                                                                                                                |
| 4 (LOW)    | — deferred                                                                                                                                                      | —                                                                                                                                                                                                        | —                                                                                                          | LOW tail, deferred by default scope (eng-pipeline#34)                                                                                                                |

### Known regressions, deferred

- None introduced. A residual gap outside the finding's mechanism, filed as a proposal for the ticket: a merge that resolves a file by taking one parent's whole version (`git checkout --ours`) makes git's combined diff omit that file, so a kept line the other parent scrubbed is not seen by the column rule. Probed in a scratch repo: `--range` exits 0. Closing it needs a per-parent diff against each parent outside the range.

### Rework briefs

- None: the verify pass reported no half-fix and no introduced defect, so no rework ran.

## Approach decisions

- `--range` merge scan: `git rev-list --parents` gives each commit's parents, and a combined-diff line counts as added when every parent outside the range holds `+` in its column; with every parent inside the range, when every column holds `+`; one-column (single-parent and root) diffs keep `prefix === '+'`. A `-` in any column still drops the line first. Chosen as the review's recommended diff for finding 1; the column semantics follow git's combined diff format, which the parser already read for the `-` rule.
