# Pre-PR review: stillstats-private-terms-wrap Find a private term when a wrap or extra white space parts its words

**Branch:** `stillstats-private-terms-wrap` vs `origin/main` (merge-base `bde24505b1f414b5457923c206d1929836e402b7`, Merge pull request #664 from nick-vogel/stillstats-663-stale-comments-dead-code)
**Reviewed at:** HEAD `b6e152c4b1818c30f1c2360b8ee3f5f8d764d825` (`Find a private term when a wrap or extra white space parts its words`) + 0 files with uncommitted changes, 0 untracked files at start, 2 files total, +327 / −37
**Reviewed against:** commit `b6e152c4` message (no linked issue or plan docs found), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `.github/workflows/public-repository.yml`, and global review rules (`comments-must-be-load-bearing`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `test-every-fallback-path`, `nearest-in-repo-precedent`, `leave-the-code-better`)
**Date:** 2026-12-23
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                                                 | Method                                                                                                                                                                                                                                                   | Result                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tooling test suite                                                    | `pnpm test:tooling` (`vitest run --config vitest.tooling.config.ts scripts lint`)                                                                                                                                                                        | Passed (10 files, 269 tests, including 107 in `scripts/check-private-terms.test.mjs`).                                                                                                                                                                                                                                                                                                                        |
| Lint                                                                  | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and targeted `pnpm exec biome check scripts/check-private-terms.mjs scripts/check-private-terms.test.mjs`                                                                                     | Passed (0 errors; 0 warnings on changed files; 88 pre-existing warnings and 2 infos in untouched files).                                                                                                                                                                                                                                                                                                      |
| Typecheck                                                             | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                   | Passed across all 19 workspace packages.                                                                                                                                                                                                                                                                                                                                                                      |
| Public-repo guard                                                     | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                  | Passed both with the local private terms list.                                                                                                                                                                                                                                                                                                                                                                |
| Full `pnpm test` (Postgres/RLS) and `pnpm test:browser`               | Not run                                                                                                                                                                                                                                                  | Only `scripts/check-private-terms.mjs` and its tooling test changed; no app, database, or UI code changed, and infrastructure was not started.                                                                                                                                                                                                                                                                |
| Phase 4.5 tautology / `$BASE` oracle                                  | Extracted `$BASE` (`bde24505`) `scripts/check-private-terms.mjs` via `git show` into `mktemp -d` and ran all 10 new test cases (8 test blocks) from HEAD's `scripts/check-private-terms.test.mjs` against it                                             | All 10 new test cases failed red with real assertion errors on `$BASE`; 0 green at `$BASE`, 0 tautology or removal shapes.                                                                                                                                                                                                                                                                                    |
| Differential scope check (`$BASE` vs HEAD)                            | Scratch Node harness importing `$BASE` and HEAD copies of `check-private-terms.mjs` across 13 unaffected inputs (single-line terms, `word:EXF` vs `EXFIL`, home paths, RFC 5737 / loopback / tailnet IPv4, SVG `<path>`, Cloudflare Access team domains) | 13/13 identical outputs, 0 divergences.                                                                                                                                                                                                                                                                                                                                                                       |
| Adversarial probes (`--range` diffs, merges, Unicode, ReDoS, hyphens) | Scratch Node harnesses in `mktemp -d` plus preserved repro `docs/reviews/stillstats-private-terms-wrap/repro/trailing-and-spaced-hyphen.mjs`                                                                                                             | Found 1 confirmed defect: word-boundary hyphen expansion in `compileTerms` (`scripts/check-private-terms.mjs:91`). All other probes cleared (same-line unchanged + added span, 2-parent merge combining parts, 3-parent octopus merge, CRLF delete-middle, no-newline-at-EOF delete-middle, `diff.suppressBlankEmpty=true`, emoji surrogate-pair terms, 150k-match scaling, and non-hyphenated backtracking). |
| Recommended fix verification                                          | Patched `mktemp -d` copy of `scripts/check-private-terms.mjs` with `/(?<=.)-(?=.)/gu` and ran the preserved repro plus all 107 Vitest tests                                                                                                              | Repro switched from 3/3 FAIL (`2139.8ms` on 40k spaces) to 3/3 PASS (`<1ms` on 40k spaces); 107/107 existing tests passed.                                                                                                                                                                                                                                                                                    |

**Overall:** The wrapped-term matching, whole-file line indexing, `word:` trimming and empty-term rejection, overlap scanning in `findTerms`, and parent-column `--range` attribution are well-structured and well-tested, with all 10 new test cases verified red on `$BASE`. One defect was found and proved: `compileTerms` expands every `-` in a term with `-(?:BREAK)?`, including hyphens at the start or end of a word, which causes false positives in `--range` for trailing-hyphen prefix terms, matches across blank lines for spaced-hyphen terms, and triggers quadratic `O(N^2)` regex backtracking on runs of horizontal whitespace. Fix that one line and add regression tests before opening the PR.

## Confirmed Issues

### 1. Expanding word-boundary hyphens in `compileTerms` causes `--range` false positives, blank-line matches, and quadratic backtracking — MEDIUM

- **Location:** `scripts/check-private-terms.mjs:91`
- **Attribution:** Introduced — `git show bde24505b1f414b5457923c206d1929836e402b7:scripts/check-private-terms.mjs` (lines 72–77) compiled each term with plain `escapeRegExp(term)` and had no `BREAK` or `.replaceAll('-', ...)`; commit `b6e152c4` introduced line 91.
- **Real-world trigger:** A maintainer adds either a trailing-hyphen prefix term (such as `acme-` or `word:acme-`, to match prefixed identifiers without matching bare `acme`) or a spaced-hyphen name (such as `Acme - Studio` or `Foo- Bar`) to `~/.config/stillstats/private-terms.txt`. In `--range` mode, adding an indented or quote/comment-prefixed line (or deleting a line before one) directly under an unchanged line ending in `acme-` fails the commit as if it introduced the term. In `--stdin` (including `.github/workflows/public-repository.yml:90`, which joins PR title and body with `\n\n`), `foo -\n\nbar` falsely matches across the blank line. On a file with `foo -\n` followed by tens of thousands of spaces or tabs, scanning stalls quadratically (`~2.1s` at 40k spaces; `~95s` projected at 300k spaces, where the rest of the script enforces linear time).

**Evidence** — `scripts/check-private-terms.mjs:89-93`:

```js
      const body = term
        .split(/\s+/u)
        .map((each) => escapeRegExp(each).replaceAll('-', `-(?:${BREAK})?`))
        .join(`(?:${SPACE}+|${BREAK})`)
```

**Failure mode** — Three concrete failures stem from `.replaceAll('-', \`-(?:\${BREAK})?\`)` expanding hyphens that are not between two characters of a word:

1. **Trailing hyphen (`acme-`, `word:beta-`):** The compiled regex ends with `-(?:${BREAK})?`. On `"prefix acme-\n  indented clean line\n"`, the greedy quantifier swallows `\n  `, producing match offsets `7..15` (`end - 1` is on line 1 instead of line 0). In `--range`, `counts(0, 1)` sees line 1 as added (or preceded by a dropped line) and returns `true`, blaming the commit for an unchanged line (`HEAD` exits `1`; `$BASE` exited `0`).
2. **Word-ending hyphen before whitespace (`foo- bar`, `foo - bar`):** Expanding the trailing/standalone `-` places `-(?:${BREAK})?` directly before `.join(\`(?:\${SPACE}+|\${BREAK})\`)`. Together they match two line breaks (`foo-\n\nbar`, `foo -\n\nbar`), violating the one-line-break contract documented at lines 8–11 and 66–68.
3. **Quadratic backtracking (`foo- bar`, `foo - bar`):** Because `BREAK` ends with `${SPACE}*` and the adjacent word-join starts with `${SPACE}+` / `${SPACE}*`, a non-matching input `"foo -\n" + " ".repeat(N) + "x"` backtracks in `O(N^2)` time: measured `105.8ms` at 10k spaces, `420.7ms` at 20k spaces (4.0×), and `1,667.7ms`–`2,139.8ms` at 40k spaces (4.0×). A leading hyphen (`-foo`) also matches a bare Markdown bullet `-\nfoo`.

Executed repro `node docs/reviews/stillstats-private-terms-wrap/repro/trailing-and-spaced-hyphen.mjs` failed all 3 assertions on HEAD (exit `1`) and passed all 3 (with 40k spaces completing in `<1ms`) when line 91 was changed to `.replace(/(?<=.)-(?=.)/gu, \`-(?:\${BREAK})?\`)`.

**Recommended fix** — `scripts/check-private-terms.mjs:91`:

```diff
       const body = term
         .split(/\s+/u)
-        .map((each) => escapeRegExp(each).replaceAll('-', `-(?:${BREAK})?`))
+        .map((each) => escapeRegExp(each).replace(/(?<=.)-(?=.)/gu, `-(?:${BREAK})?`))
         .join(`(?:${SPACE}+|${BREAK})`)
```

**Remediation brief**

- **Design intent:** `compileTerms` converts each non-comment line of the private terms file into a case-insensitive global Unicode `RegExp` whose words match across horizontal whitespace or one line break (with optional quote/list/comment prefixes). Hyphen line-break wrapping (`-(?:${BREAK})?`) applies only to hyphens _internal_ to a word (connecting two characters of the same whitespace-delimited token, like `retired-host-01`), never at the start or end of a token, where the word join `(?:${SPACE}+|${BREAK})` already handles wrapping between words (`foo-\nbar`, `foo -\nbar`) and a trailing hyphen has no following character in the term to wrap.
- **Full surface:**
  - `scripts/check-private-terms.mjs:91` — restrict hyphen replacement to internal hyphens with `/(?<=.)-(?=.)/gu`.
  - `scripts/check-private-terms.test.mjs` (next to the `SPLIT` tests around lines 165–279) — add regression tests covering: (a) a trailing-hyphen term (`acme-` / `word:beta-`) on an unchanged line not failing `--range` when an indented or prefixed line is added or a middle line is deleted beneath it, (b) a spaced-hyphen term (`foo - bar` / `foo- bar`) still matching across one line break (`foo -\nbar`, `foo-\nbar`) while not matching across a blank line (`foo -\n\nbar`, `foo-\n\nbar`), and (c) linear-time scanning of a spaced-hyphen term against a long run of spaces after a line break (mirroring the linear-time tests at lines 740 and 820).
- **Must preserve:**
  - Internal hyphen wrapping across one or more breaks (`retired-\nhost-01`, `retired-\nhost-\n01`) and internal hyphens adjacent to regex-escaped punctuation (`retired-\n.host`) or surrogate pairs (`🎉-\nfoo`).
  - Word-join wrapping for spaced-hyphen terms across a single line break (`foo-\nbar`, `foo -\nbar`, `foo\n- bar`).
  - All 107 tests in `scripts/check-private-terms.test.mjs` and the full `pnpm test:tooling` suite (10 files, 269 tests).
- **Do not touch:** `SPACE` and `BREAK` definitions (`scripts/check-private-terms.mjs:69-70`), `findTerms` overlap stepping (`scripts/check-private-terms.mjs:105-119`), `lineIndex` (`scripts/check-private-terms.mjs:122-135`), and the `--range` diff parser (`scripts/check-private-terms.mjs:421-490`) — all verified and dismissed below.
- **Proof:** `node docs/reviews/stillstats-private-terms-wrap/repro/trailing-and-spaced-hyphen.mjs` fails (exit `1`) on HEAD and passes (exit `0`) after the fix; then run `pnpm test:tooling && pnpm lint && pnpm check:private && pnpm check:private --range origin/main..HEAD`.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Trailing `""` from `git show ... .split('\n')` entering `if (inHunk && /^[ +-]|^$/.test(line))` (`scripts/check-private-terms.mjs:461`)** — Cleared. Although git's trailing newline pushes one phantom empty `""` line onto the last file in `git show`, `marks[last].lacks` is all `false` (so list-free checks skip it), and `starts[lines.length - 1] === text.length`, which no non-empty regex match can reach at `end - 1`, so `counts(from, to)` can never trigger on the phantom line (probed with EOF line deletion: exit `0`). Do not rewrite the hunk loop for this.
- **`compileTerms` changing `RegExp` flags from `'iu'` to `'giu'` (`scripts/check-private-terms.mjs:95`)** — Cleared. Repo-wide `git grep` confirmed `compileTerms` is called only by `scripts/check-private-terms.mjs` and `scripts/check-private-terms.test.mjs`, and every consumer passes compiled terms into `findTerms` / `scanText` / `scanLinesText`, which resets `pattern.lastIndex = 0` before every scan.
- **`findTerms` continuing after the first match when `scanText` uses the default `place = () => ''` (`scripts/check-private-terms.mjs:105-119`)** — Cleared. Even on 150,000 matches in `stdin`, `scanText` finished in `37.9ms` and deduplicated to a single finding via `named`.
- **Merge-commit combined-diff attribution (`counted`, `counts(from, to)`, and multi-parent merges at `scripts/check-private-terms.mjs:424-487`)** — Cleared. Probed 2-parent merges where each branch adds half of a split term (both inside range -> caught), merges where one parent already joined the term (-> not blamed), and 3-parent octopus merges (`@@@@` -> 3 columns -> caught). The known case where a merge takes one parent's whole file identically so `git show --cc` emits no hunk is pre-existing and tracked separately in `nick-vogel/stillstats#480`.
- **`-c diff.suppressBlankEmpty=false` override (`scripts/check-private-terms.mjs:450-451`)** — Cleared. Prevents a local/global `diff.suppressBlankEmpty=true` setting from stripping the prefix space on blank context lines in 1-parent diffs; probed with `git config diff.suppressBlankEmpty true` and blank context lines stayed intact (`Example\n\nFellowship` did not collapse).
- **`EmptyWordTerm` catch block rethrowing other errors (`scripts/check-private-terms.mjs:358-366`)** — Cleared. Not a fallback path: it converts only `EmptyWordTerm` to exit `2` and rethrows I/O or unexpected errors unchanged, matching `$BASE`.
- **Triple-slash comments (`///`) not matched by `//` in `BREAK` (`scripts/check-private-terms.mjs:70`)** — Cleared. Allowing single `/` would false-match path segments (`/path/word`) after a line break, and this repository uses `//` and `/* *` for prose comments rather than `///` doc comments.
- **Same-line unchanged + spanning-added matches, surrogate-pair (emoji) terms, CRLF diffs, and no-newline-at-EOF diffs** — Cleared. All four were executed in scratch git repositories against HEAD and produced exact expected results.
- **Comments added in `scripts/check-private-terms.mjs` and `scripts/check-private-terms.test.mjs`** — Cleared against `comments-must-be-load-bearing`. Every added comment documents external file format rules, non-obvious regex/overlap invariants, git combined-diff semantics, or fixture layout; no em-dashes appear in the diff.

## Minor / nits

None.

## Test quality

- **Tests added:** 10 test cases across 8 `it` / `it.for` blocks in `scripts/check-private-terms.test.mjs:131-306` (`word:` space trimming, 3 empty `word:` variants, 16-shape split-term matching across tree/range/message and stdin, line-order interleaving with list-free checks, range attribution for added/unchanged/joined files, overlapping self-prefix matches, and merge-resolution line-drop joins).
- **Green against `$BASE` (assert nothing new):** 0. All 10 test cases failed with real assertion errors when run against `$BASE` (`bde24505`) in `mktemp -d`.
- **Tautology / removal shapes found:** 0. Every test exercises real `runCheck` execution against scratch git repositories and asserts concrete exit codes and finding strings. Adding regression tests for trailing-hyphen and spaced-hyphen terms is part of Finding 1's brief.

## Before opening the PR

- **CI readiness:** `pnpm test:tooling` (269/269), `pnpm lint` (0 errors), `pnpm typecheck` (19/19 packages), and `pnpm check:private` (tree and `--range origin/main..HEAD`) all pass on HEAD.
- **Commit hygiene:** Working tree had 0 uncommitted changes before this review; commit `b6e152c4` is clean and passes `pnpm check:private`. Remediate Finding 1 before opening the PR.
- **Likely reviewer asks:** Regression tests for trailing-hyphen prefix terms in `--range` and spaced-hyphen terms across blank lines / long horizontal whitespace (included in Finding 1's brief).

## Verdict

**Not ready to open a PR.** Fix Finding 1 (**MEDIUM** — word-boundary hyphen expansion in `scripts/check-private-terms.mjs:91`) and add its regression tests before opening the PR.

## Remediation, 2026-12-23

| Finding    | Commit                                                                                                         | Proof                                                                                                                                                                                                                                                    | Comments added                    | Verify verdict             |
| ---------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | -------------------------- |
| 1 (MEDIUM) | `7dff6c57` stillstats-private-terms-wrap pre-PR review 1 finding 1: Let only a hyphen inside a word end a line | red then green: `pnpm vitest run --config vitest.tooling.config.ts scripts/check-private-terms.test.mjs -t hyphen` (2 new tests) and `node docs/reviews/stillstats-private-terms-wrap/repro/trailing-and-spaced-hyphen.mjs` (3 of 3 failed, then passed) | 0 (one existing comment reworded) | fixed, proved by execution |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Hyphen wrap in `compileTerms`: only a hyphen with a character of the same word on each side may be followed by a line break (`/(?<=.)-(?=.)/gu`); a hyphen at the edge of a word relies on the word join, as the review recommended.
