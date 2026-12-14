# Pre-PR review: stillstats#263 The private-terms check runs in CI, with the checks that need no private list (adversarial)

**Branch:** `stillstats-263-private-terms-check-ci` vs `origin/main` (merge-base `c2ecb5e4` Merge pull request #420 from nick-vogel/stillstats-266-named-status-line-kinds)
**Reviewed at:** HEAD `0c03c6f25975e481c1e18d8f1af6db0ae6c10f23` (`Merge remote-tracking branch 'origin/main' into stillstats-263-private-terms-check-ci`), clean working tree, 9 files total (`.claude/rules/public-repository.md`, `.github/workflows/public-repository.yml`, `apps/api/src/cloudflare-access.test.ts`, `apps/api/src/server.test.ts`, `apps/api/test/cloudflare-access.ts`, `docs/deploy.md`, `docs/reviews/creator-analytics-567/pre-pr-review-4.md`, `scripts/check-private-terms.mjs`, `scripts/check-private-terms.test.mjs`), +373 / −26
**Reviewed against:** `nick-vogel/stillstats#263` (and its four acceptance criteria), parent epic `nick-vogel/stillstats#251` (User Stories 8–18), PR #422 (`stillstats#263 The private-terms check runs in CI, with the checks that need no private list`), `AGENTS.md`, `.claude/rules/public-repository.md`, and the global rules in `~/.claude/rules/` and `~/.claude/docs/review/rules/`.
**Date:** 2026-12-12
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                                             | Method                                                                                                                                                                                                                                                                                        | Result                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Setup: scripts test suite                                                                                                                                         | `pnpm exec vitest run scripts/` (includes `scripts/check-private-terms.test.mjs`, 39 tests; `scripts/lib/repo-root.test.mjs`)                                                                                                                                                                 | passed (9 files, 136 tests)                                                              |
| Setup: API tests touched by branch                                                                                                                                | `pnpm exec vitest run apps/api/src/server.test.ts` and `pnpm exec vitest run apps/api/src/cloudflare-access.test.ts -t "seam 1"`                                                                                                                                                              | passed (14/14 and 9/9; seam 2 requires Postgres, not started)                            |
| Setup: lint and typecheck                                                                                                                                         | `pnpm exec biome check` on all 9 changed files, `pnpm lint`, and `pnpm typecheck`                                                                                                                                                                                                             | passed (0 errors across 9 changed files; typecheck passed across all workspace packages) |
| Setup: tree, range, and PR #422 check                                                                                                                             | `node scripts/check-private-terms.mjs` (both default list and `PRIVATE_TERMS_FILE=/nonexistent`), `--range c2ecb5e4..HEAD`, and `gh pr view 422` piped to `--stdin`                                                                                                                           | passed (exit 0; tree run took 5,038 ms vs 68 ms on `$BASE`)                              |
| Attack 1: `otherAccessTeam` (`accessDomain`) backtracking on long alphanumeric and dotted lines                                                                   | Timed `node scripts/check-private-terms.mjs --stdin` on 10k/20k/40k alphanumeric strings and on tracked line `evals/tasks/replay-220-bundle-budget/plant.patch:23` (`docs/reviews/stillstats-263/repro/access-domain-redos.mjs`)                                                              | broke: Finding 1                                                                         |
| Attack 2: `outsideDocumentationRanges` (`dottedQuad`) on IPv4 addresses with `.tld`/file-extension suffixes or `_` boundaries                                     | Executed tree, `--range`, and `--stdin` checks against `.nip.io`, `.sslip.io`, `.in-addr.arpa`, `docs/<ip>.md`, `<ip>.log`, missing-space sentence dot, and underscore-bounded IPv4s (`docs/reviews/stillstats-263/repro/ipv4-suffix-bypass.mjs`)                                             | broke: Finding 2                                                                         |
| Attack 3: `.github/workflows/public-repository.yml` push step range on merge-from-`main` and concurrency-dropped intermediate pushes                              | Extracted and ran the workflow's exact push `run:` block against scratch git repos for (a) clean feature branch merging `origin/main` after a historical `main` commit and (b) push 3 after concurrency-dropped push 2 (`docs/reviews/stillstats-263/repro/push-range-after-merge.mjs`)       | broke: Finding 3                                                                         |
| Attack 4: `svgPathData` exemption on Biome-formatted multi-line `<path>` elements in TSX/SVG                                                                      | Committed a multi-line JSX `<path>` (matching `apps/web/src/StillstatsMark.tsx:29-32` with compact decimal coordinates from `apps/extension/test/fixtures/youtube/channel-home.html:172`) and ran tree, `--range`, and `--stdin` (`docs/reviews/stillstats-263/repro/multiline-svg-path.mjs`) | broke: Finding 4                                                                         |
| Attack 5: `homeFolder` check against Windows home-folder paths                                                                                                    | Executed tree, `--range`, and `--stdin` against raw and JSON-escaped `<drive>:\Users\<name>` paths alongside the allowed `someone` variant (`docs/reviews/stillstats-263/repro/windows-home-folder.mjs`)                                                                                      | broke: Finding 5                                                                         |
| Attack 6: Unix/macOS `homeFolder` edge inputs, `someone` boundaries, CRLF lines, and non-leak of matched text                                                     | Executed `check-private-terms.mjs` in scratch repos on `file://` URLs, `/Users/someone` paired with a real user on the same line, `(/Users/someone.)`, CRLF `\r\n`, and verified stderr never echoes matched values                                                                           | held                                                                                     |
| Attack 7: `--range` commit scanning on merge commits, evil merges, root commits, and author/committer noreply formats                                             | Executed `--range` in scratch repos on a 2-parent merge commit with conflict-resolution home folder, evil edit to an untouched file with IPv4, evil new file in a non-conflicting merge with team domain, and a root commit with non-noreply author/committer                                 | held                                                                                     |
| Attack 8: Caller contract — standalone pre-push hook copy, missing list note, and `apps/api` fake Access issuer                                                   | Copied `scripts/check-private-terms.mjs` alone to `mktemp -d` and ran against a scratch repo; verified missing-list note text; checked `apps/api/src/cloudflare-access.ts` (`jwtVerify` checks exact issuer string)                                                                           | held                                                                                     |
| Attack 9: Concurrent invocations of `scripts/check-private-terms.mjs`                                                                                             | Spawned 8 parallel `node scripts/check-private-terms.mjs --stdin` processes against a violating payload                                                                                                                                                                                       | held                                                                                     |
| Attack 10: Pre-existing failure paths (`PRIVATE_TERMS_FILE` as directory, binary-only repository with zero text files)                                            | Executed standalone copy against a directory `PRIVATE_TERMS_FILE` (`EISDIR`) and a binary-only scratch repo (`git grep` exit 1); compared with `git show c2ecb5e4:scripts/check-private-terms.mjs`                                                                                            | cleared                                                                                  |
| Attack 11: Promise audit (`stillstats#263` ACs 1–4, PR #422 carrier table, `.claude/rules/public-repository.md`, `docs/deploy.md`, `pnpm-lock.yaml`, and CI runs) | Diffed `.claude/rules/public-repository.md` line by line against PR #422's table, scanned `pnpm-lock.yaml` against all list-free regexes (0 hits), inspected GitHub runs `49021548307` (`push`) and `49021573376` (`pull_request`)                                                            | cleared                                                                                  |

**Overall:** The four list-free checks and CI workflow work for the happy paths and existing test cases, the tree and PR #422 pass cleanly, and the `.claude/rules/public-repository.md` trim matches PR #422's carrier table. Five breaks were proved by execution, three of them **MEDIUM** merge blockers: `otherAccessTeam` backtracks quadratically (already adding ~4.1 seconds on a single tracked line in the repo and risking CI timeouts on larger files), `dottedQuad` silently lets real IPv4 addresses through whenever followed by `.tld`/file extensions (such as Dokploy `.nip.io`/`.sslip.io` URLs and `docs/<ip>.md`) or bounded by `_`, and the `push` workflow's `$BEFORE..$GITHUB_SHA` range pulls `origin/main`'s history into feature-branch merges while letting concurrency-dropped intermediate pushes slip past unchecked. Two **LOW** follow-ups affect multi-line JSX `<path>` icons and Windows home-folder paths.

## Confirmed Issues

### 1. `otherAccessTeam` (`accessDomain`) backtracks quadratically on long alphanumeric runs — MEDIUM

- **Location:** `scripts/check-private-terms.mjs:131-133`
- **Attribution:** introduced by this branch. `git show c2ecb5e49324ccc89a27469e81d8b370a7f0a76d:scripts/check-private-terms.mjs` has no `accessDomain`; `git log --oneline --reverse -S'accessDomain' c2ecb5e49324ccc89a27469e81d8b370a7f0a76d..HEAD -- scripts/check-private-terms.mjs` points to `17088037` (`stillstats#263 The private-terms check runs in CI, with the checks that need no private list`).
- **Real-world trigger:** already triggered on every run against the current repository. Tracked line `evals/tasks/replay-220-bundle-budget/plant.patch:23` holds a 70,028-character alphanumeric string that costs ~4.1–4.3 seconds by itself, accounting for ~91% of the 5.0-second `pnpm check:private` tree scan (profiling all 1,664 tracked text files / 464,571 lines: `homeFolder` 27 ms, `outsideDocumentationRanges` 144 ms, `otherAccessTeam` 4,569 ms). Any future saved HTML fixture with an inline base64 data URI, a larger bundle-budget patch, or a PR body containing a few hundred KB of alphanumeric/dotted text stalls the check for tens of seconds to minutes and can hit the workflow's `timeout-minutes: 5` cap or freeze the maintainer's pre-push hook.

**Evidence**

```js
// scripts/check-private-terms.mjs:131-133
const accessDomain = /([a-z0-9-]+(?:\.[a-z0-9-]+)*)\.cloudflareaccess\.com/gi
const otherAccessTeam = (text) =>
  [...text.matchAll(accessDomain)].some((match) => match[1].toLowerCase() !== 'example')
```

**Failure mode**

Because `accessDomain` starts with an unanchored `[a-z0-9-]+` followed by `(?:\.[a-z0-9-]+)*` and has no cheap literal check for `cloudflareaccess.com`, on any $N$-character `[a-z0-9.-]` run that does not end in `.cloudflareaccess.com`, V8 tries matching from every index $0 \dots N-1$ and scans to the end of the run each time ($O(N^2)$). Running `node docs/reviews/stillstats-263/repro/access-domain-redos.mjs` against HEAD `0c03c6f2` measures 151 ms at 10k chars, 334 ms at 20k chars, 1,090 ms at 40k chars, and 4,323 ms on `evals/tasks/replay-220-bundle-budget/plant.patch:23` (70,028 chars), exiting 1.

**Recommended fix**

```diff
--- a/scripts/check-private-terms.mjs
+++ b/scripts/check-private-terms.mjs
@@ -128,9 +128,14 @@ const outsideDocumentationRanges = (text) => {
 }
 
 /** A Cloudflare Access team domain's labels: `<team>.cloudflareaccess.com` and the bare domain have none. */
-const accessDomain = /([a-z0-9-]+(?:\.[a-z0-9-]+)*)\.cloudflareaccess\.com/gi
-const otherAccessTeam = (text) =>
-  [...text.matchAll(accessDomain)].some((match) => match[1].toLowerCase() !== 'example')
+const accessDomain = /(?<![a-z0-9.-])([a-z0-9.-]*[a-z0-9-])\.cloudflareaccess\.com/gi
+const otherAccessTeam = (text) => {
+  if (!/cloudflareaccess\.com/i.test(text)) return false
+  for (const match of text.matchAll(accessDomain)) {
+    const labels = match[1].split('..').at(-1).replace(/^\.+/, '')
+    if (labels && labels.toLowerCase() !== 'example') return true
+  }
+  return false
+}
 
 /**
  * A GitHub noreply address: `<login>@users.noreply.github.com`, the `<id>+<login>` form, a bot's `[bot]` login, or
```

**Remediation brief**

- **Design intent:** `otherAccessTeam` runs on every line of every tracked text file, every added diff line, commit messages, and PR stdin. It must execute in linear $O(N)$ time both when `cloudflareaccess.com` is absent and when a line contains a long alphanumeric/dotted prefix ahead of `example.cloudflareaccess.com`. The negative lookbehind `(?<![a-z0-9.-])` prevents restarting inside a single `[a-z0-9.-]` run, and normalizing leading dots / `..` preserves catching wildcard or dot-prefixed forms like `*.<team>.cloudflareaccess.com` and `.<team>.cloudflareaccess.com` while keeping bare `cloudflareaccess.com` and `<team>.cloudflareaccess.com` allowed.
- **Full surface:** `scripts/check-private-terms.mjs:131-133`; add a linear-time regression test in `scripts/check-private-terms.test.mjs` covering a long alphanumeric line (both standalone and followed by `example.cloudflareaccess.com`) and a dot-prefixed team domain (`.<team>.cloudflareaccess.com`).
- **Must preserve:** all 39 existing tests in `scripts/check-private-terms.test.mjs` (especially `passes example.cloudflareaccess.com in any case and a placeholder, and fails another team domain`), rejecting nested subdomains of `example.cloudflareaccess.com` (`<sub>.example.cloudflareaccess.com`), mixed lines holding both `example.cloudflareaccess.com` and another team domain, and passing `<team>.cloudflareaccess.com` and bare `cloudflareaccess.com`.
- **Do not touch:** the list-check regexes at `scripts/check-private-terms.mjs:86-101` or `noreplyAddress` at `:139-140`.
- **Proof:** `node docs/reviews/stillstats-263/repro/access-domain-redos.mjs` fails today (40k chars takes >1,000 ms; `plant.patch:23` takes >4,000 ms) and passes after the fix (both <= 100 ms; full tree `node scripts/check-private-terms.mjs` drops from ~5,000 ms to ~400 ms). Then `pnpm exec vitest run scripts/check-private-terms.test.mjs`.

### 2. IPv4 check (`dottedQuad`) silently passes real addresses followed by `.tld`/file extensions or bounded by `_` — MEDIUM

- **Location:** `scripts/check-private-terms.mjs:111-112`
- **Attribution:** introduced by this branch. `git show c2ecb5e49324ccc89a27469e81d8b370a7f0a76d:scripts/check-private-terms.mjs` has no `dottedQuad`; `git log --oneline --reverse -S'dottedQuad' c2ecb5e49324ccc89a27469e81d8b370a7f0a76d..HEAD -- scripts/check-private-terms.mjs` points to `17088037` (later refined in `69cc0095`, `stillstats#263 review pass 1 finding 2: the IPv4 check skipped real addresses after any slash or in any d attribute`).
- **Real-world trigger:** Stillstats deploys through Dokploy/Traefik (`docs/deploy.md`, `.github/workflows/ci.yml`), whose default unconfigured/preview domains format a server's IPv4 address as `<ip>.nip.io` or `<ip>.sslip.io`. Developers also name notes or log captures after an IP (`docs/<ip>.md`, `<ip>.log` — directly parallel to the branch's own test `docs/<ip>-notes.md` at `scripts/check-private-terms.test.mjs:343`), paste reverse-DNS PTR records (`<reversed-ip>.in-addr.arpa`), omit a space after a sentence period (`<ip>.Restart`), or write underscore-delimited identifiers (`host_<ip>`, `<ip>_prod`). Every one of these silently exits 0 in tree, `--range`, and `--stdin` checks.

**Evidence**

```js
// scripts/check-private-terms.mjs:111-112
const dottedQuad =
  /(?<![\w.])(?<!\b(?:Chrome|Chromium|CriOS|Edg|HeadlessChrome|OPR)\/)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?!\w|\.\w)/g
```

**Failure mode**

In `(?!\w|\.\w)`, `\.\w` rejects any dotted quad followed by a dot and a letter or underscore (originally meant only to reject 5-segment dotted numbers like `1.2.3.4.5`), and `\w` in both `(?<![\w.])` and `(?!\w|\.\w)` treats `_` as an attached word character. Executing `node docs/reviews/stillstats-263/repro/ipv4-suffix-bypass.mjs` against HEAD `0c03c6f2` confirms all 10 leak cases exit 0 instead of 1: `https://<tailnet-ip>.nip.io/api`, `http://<tailnet-ip>.sslip.io:3000`, `<reversed-ip>.in-addr.arpa`, `docs/<tailnet-ip>.md` (in stdin, as a tracked file path in tree mode, and as an added path in `--range`), `<tailnet-ip>.log`, `The box is <tailnet-ip>.Restart it.`, `host_<tailnet-ip>`, and `<tailnet-ip>_prod`.

**Recommended fix**

```diff
--- a/scripts/check-private-terms.mjs
+++ b/scripts/check-private-terms.mjs
@@ -109,7 +109,7 @@ const homeFolder =
  * after a browser's product token in a user agent, such as `Chrome/`, is a version, not an address.
  */
 const dottedQuad =
-  /(?<![\w.])(?<!\b(?:Chrome|Chromium|CriOS|Edg|HeadlessChrome|OPR)\/)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?!\w|\.\w)/g
+  /(?<![A-Za-z0-9.])(?<!\b(?:Chrome|Chromium|CriOS|Edg|HeadlessChrome|OPR)\/)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![A-Za-z0-9]|\.\d)/g
 /** An SVG `<path>`'s data, such as `d="M1.41.58.55 0"`, which reads as dotted quads and holds no address. */
 const svgPathData = /(?<=<path\b[^<>]*\s)d\s*=\s*(?:"\s*[Mm][^"]*"|'\s*[Mm][^']*')/g
 /** RFC 5737's three documentation ranges, loopback, and 0.0.0.0. */
```

**Remediation brief**

- **Design intent:** `dottedQuad` rejects non-documentation IPv4 addresses while skipping 5-part dotted numbers/OIDs (`.\d`), letter-attached version tokens (`v1.2.3.4`, `1.2.3.4a`), and browser user-agent versions (`Chrome/141.0.0.0`). Tightening `\.\w` to `\.\d` and `\w` to `[A-Za-z0-9]` closes `.nip.io`/`.sslip.io`/`.in-addr.arpa`/file-extension/underscore bypasses with zero false positives across all 1,664 tracked text files (464,571 lines) in this repository.
- **Full surface:** `scripts/check-private-terms.mjs:111-112` (and its JSDoc comment at `:108`, which remains accurate); extend the `it.each` block in `scripts/check-private-terms.test.mjs:340-357` with `.nip.io`, `docs/<ip>.md`, `.in-addr.arpa`, and `host_<ip>` cases (building the IP at runtime via `tailnetAddress`).
- **Must preserve:** all 39 tests in `scripts/check-private-terms.test.mjs` — in particular passing RFC 5737 ranges (`192.0.2.x`, `198.51.100.x`, `203.0.113.x`), loopback (`127.x.x.x`), `0.0.0.0`, 5-part versions (`1.2.3.4.5`), 3-part versions (`1.2.3`), out-of-range quads (`300.1.1.1`), browser UA tokens (`Chrome/141.0.0.0`), and the full repo tree (`node scripts/check-private-terms.mjs` exits 0).
- **Do not touch:** `allowedAddress` at `scripts/check-private-terms.mjs:116-121` or the browser product token lookbehind.
- **Proof:** `node docs/reviews/stillstats-263/repro/ipv4-suffix-bypass.mjs` fails today (all 10 leak cases exit 0) and passes after the fix (all 10 leak cases exit 1, all 4 allowed cases exit 0). Then `pnpm exec vitest run scripts/check-private-terms.test.mjs` and `node scripts/check-private-terms.mjs`.

### 3. Push workflow range `$BEFORE..$GITHUB_SHA` scans `origin/main` history on branch merges and skips commits dropped by concurrency — MEDIUM

- **Location:** `.github/workflows/public-repository.yml:46-58` (interacting with `concurrency` at `:18-20`)
- **Attribution:** introduced by this branch. `git show c2ecb5e49324ccc89a27469e81d8b370a7f0a76d:.github/workflows/public-repository.yml` confirms the file did not exist on `$BASE`; `git log --oneline --reverse -S'base=origin/main' c2ecb5e49324ccc89a27469e81d8b370a7f0a76d..HEAD -- .github/workflows/public-repository.yml` points to `17088037`.
- **Real-world trigger:** two ordinary branch workflows hit this on every non-`main` branch:
  1. **Merging `origin/main` into an existing feature branch** (GitHub's "Update branch" button or `git merge origin/main && git push`): `CREATED` is `false` and `BEFORE` (parent 1 of the merge commit) exists in the clone, so `base=$BEFORE` is selected. `git rev-list "$BEFORE..$GITHUB_SHA"` then expands to every commit that landed on `origin/main` since the branch was cut or last updated — re-scanning `main`'s history and failing clean feature branches whenever `main` holds any historical commit that predates a check rule (while the `pull_request` step `$BASE_SHA..$HEAD_SHA` excludes `main` and passes).
  2. **Rapid pushes to a branch with no PR** (which the workflow's own comment at `:11-12` notes gets only the `push` run): `concurrency` with `cancel-in-progress: false` keeps at most one running and one pending run per group, so a third push cancels a pending second push. When push 3 runs with `BEFORE = push 2`, `$BEFORE..$GITHUB_SHA` skips push 2's commits entirely — if push 2 added a private value and push 3 removed it from the tree, neither `"The tree"` nor `"The lines, messages and addresses the push adds"` catches the leak left in public history.

**Evidence**

```yaml
# .github/workflows/public-repository.yml:46-58
      - name: The lines, messages and addresses the push adds
        if: github.event_name == 'push'
        env:
          BEFORE: ${{ github.event.before }}
          CREATED: ${{ github.event.created }}
        run: |
          if [ "$CREATED" = true ] || ! git cat-file -e "$BEFORE^{commit}" 2>/dev/null; then
            base=origin/main
          else
            base=$BEFORE
          fi
          echo "Reading $base..$GITHUB_SHA"
          node scripts/check-private-terms.mjs --range "$base..$GITHUB_SHA"
```

**Failure mode**

Executing `node docs/reviews/stillstats-263/repro/push-range-after-merge.mjs` extracts and runs the workflow's exact push `run:` block against scratch git repositories:

1. A clean feature branch merging `origin/main` (after `main` fixed a historical pre-rule commit) runs `$BEFORE..$GITHUB_SHA`, scans `main`'s already-landed commit, and exits `1` on a clean branch.
2. Push 3 on a PR-less branch after concurrency drops push 2 (which leaked an IPv4 address that push 3 deleted from the tree) runs `push2..push3` and exits `0`, silently missing push 2's public-history violation.

**Recommended fix**

```diff
--- a/.github/workflows/public-repository.yml
+++ b/.github/workflows/public-repository.yml
@@ -41,8 +41,9 @@ jobs:
       # The script imports nothing outside Node, so there is no install.
       - name: The tree
         run: node scripts/check-private-terms.mjs
-      # A new branch has no previous tip, and a force push's previous tip is not in the clone: both read
-      # what the push holds beyond main.
+      # Any branch push other than main reads everything the branch holds beyond origin/main, so merging
+      # main never re-scans main's history and a superseded push cannot skip a commit. Pushes to main
+      # read from the previous tip, falling back to origin/main only if that commit is absent.
       - name: The lines, messages and addresses the push adds
         if: github.event_name == 'push'
         env:
@@ -50,7 +51,7 @@ jobs:
           CREATED: ${{ github.event.created }}
         run: |
-          if [ "$CREATED" = true ] || ! git cat-file -e "$BEFORE^{commit}" 2>/dev/null; then
+          if [ "$GITHUB_REF" != "refs/heads/main" ] || [ "$CREATED" = true ] || ! git cat-file -e "$BEFORE^{commit}" 2>/dev/null; then
             base=origin/main
           else
             base=$BEFORE
```

**Remediation brief**

- **Design intent:** `actions/checkout` with `fetch-depth: 0` populates `origin/main` on every push. For any ref other than `refs/heads/main`, `origin/main..$GITHUB_SHA` is the exact set of commits not yet on `main` (matching what `pull_request` scans with `$BASE_SHA..$HEAD_SHA` and what new/force-pushed branches already scan), so merging `origin/main` never pulls `main`'s history into the range and a concurrency-dropped intermediate push is still covered by the next push's range. For `refs/heads/main` itself, `origin/main` equals `$GITHUB_SHA`, so `main` pushes must continue using `$BEFORE..$GITHUB_SHA`.
- **Full surface:** `.github/workflows/public-repository.yml:44-58`.
- **Must preserve:** pushes to `refs/heads/main` MUST continue reading `$BEFORE..$GITHUB_SHA` (not `origin/main..$GITHUB_SHA`, which is empty on `main`); branch deletions stay skipped (`if: ${{ !github.event.deleted }}`); `pull_request` steps at `:60-71` stay unchanged.
- **Do not touch:** `concurrency` at `:18-20` or the `pull_request` steps at `:60-71`.
- **Proof:** `node docs/reviews/stillstats-263/repro/push-range-after-merge.mjs` fails both cases today and passes both cases after the fix.

### 4. Multi-line SVG `<path>` elements in TSX/SVG false-positive in tree and `--range` modes — LOW

- **Location:** `scripts/check-private-terms.mjs:114, 212, 220-221`
- **Attribution:** introduced by this branch. `git show c2ecb5e49324ccc89a27469e81d8b370a7f0a76d:scripts/check-private-terms.mjs` has no `svgPathData`; `git log --oneline --reverse -S'svgPathData' c2ecb5e49324ccc89a27469e81d8b370a7f0a76d..HEAD -- scripts/check-private-terms.mjs` points to `17088037` (tightened in `69cc0095`).
- **Real-world trigger:** Biome wraps `<path>` attributes onto separate lines whenever a `<path>` element has multiple props exceeding line width, as already seen in `apps/web/src/StillstatsMark.tsx:29-32`. If a newly added or reformatted inline SVG icon carries compact decimal path coordinates containing four dot-separated `0-255` numbers (the same SVGO format that occurs 74 times in `apps/extension/test/fixtures/youtube/channel-home.html`, e.g., `<path d="M21.41 ... 1.41.58.55 0">`), tree mode and `--range` mode reject the valid icon while `--stdin` accepts the exact same file. Rated **LOW** because it is a loud false positive rather than a silent leak and requires both multi-line `<path>` formatting and compact 4-dot decimals.

**Evidence**

```js
// scripts/check-private-terms.mjs:114
const svgPathData = /(?<=<path\b[^<>]*\s)d\s*=\s*(?:"\s*[Mm][^"]*"|'\s*[Mm][^']*')/g
// scripts/check-private-terms.mjs:220-221
for (const [index, line] of readFileSync(file, 'utf8').split('\n').entries()) {
  scan(`${file}:${index + 1}`, line)
}
```

**Failure mode**

Because tree mode (`:220-221`) and `--range` mode (`:212`) pass one line at a time to `scan`, the lookbehind `(?<=<path\b[^<>]*\s)` never matches when `d="..."` sits on its own indented line below `<path`. Running `node docs/reviews/stillstats-263/repro/multiline-svg-path.mjs` against HEAD `0c03c6f2` passes `--stdin` (exit 0) but fails both tree mode (`Icon.tsx:6 holds an IP address outside the documentation ranges`) and `--range` mode (exit 1).

**Recommended fix**

```diff
--- a/scripts/check-private-terms.mjs
+++ b/scripts/check-private-terms.mjs
@@ -111,7 +111,8 @@ const homeFolder =
 const dottedQuad =
   /(?<![\w.])(?<!\b(?:Chrome|Chromium|CriOS|Edg|HeadlessChrome|OPR)\/)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?!\w|\.\w)/g
 /** An SVG `<path>`'s data, such as `d="M1.41.58.55 0"`, which reads as dotted quads and holds no address. */
-const svgPathData = /(?<=<path\b[^<>]*\s)d\s*=\s*(?:"\s*[Mm][^"]*"|'\s*[Mm][^']*')/g
+const svgPathData =
+  /(?:(?<=<path\b[^<>]*\s)|^\s*)d\s*=\s*(?:"\s*[Mm][0-9.,+\-\seEMmZzLlHhVvCcSsQqTtAa]*"|'\s*[Mm][0-9.,+\-\seEMmZzLlHhVvCcSsQqTtAa]*')/gm
 /** RFC 5737's three documentation ranges, loopback, and 0.0.0.0. */
 const allowedAddress = ([a, b, c, d]) =>
   (a === 192 && b === 0 && c === 2) ||
```

**Remediation brief**

- **Design intent:** SVG path data contains only SVG command letters (`MmZzLlHhVvCcSsQqTtAa`), digits, `.`, `,`, `+`, `-`, `e`/`E`, and whitespace — never arbitrary prose, URLs, or `ssh`/`root@`. Restricting the `d="..."` body to valid SVG path characters allows matching indented standalone `d="M..."` lines in multi-line JSX/SVG `<path>` elements without re-opening the `const d = "<ip>"`, `let d = "ssh root@<ip>"`, or `<path d="ssh <ip>">` bypasses closed in `69cc0095`. Note that if applied together with Finding 2, keep Finding 2's `dottedQuad` change on `:112`.
- **Full surface:** `scripts/check-private-terms.mjs:114`; add a multi-line JSX `<path>` passing test (and a `d = "My host <ip>"` failing test) in `scripts/check-private-terms.test.mjs`.
- **Must preserve:** all six failing cases in `scripts/check-private-terms.test.mjs:340-357` (`const d = "..."`, `let d = "ssh root@..."`, `<path d="ssh ...">`, and the slash-prefixed paths), plus all 74 existing SVG `<path>` hits in `apps/extension/test/fixtures/youtube/` passing `node scripts/check-private-terms.mjs`.
- **Do not touch:** the line-by-line reporting format (`${file}:${index + 1}`) at `:221`.
- **Proof:** `node docs/reviews/stillstats-263/repro/multiline-svg-path.mjs` fails tree and `--range` modes today and passes all three modes after the fix. Then `pnpm exec vitest run scripts/check-private-terms.test.mjs` and `node scripts/check-private-terms.mjs`.

### 5. Windows home-folder paths silently pass the home-folder check — LOW

- **Location:** `scripts/check-private-terms.mjs:104-105`
- **Attribution:** introduced by this branch. `git show c2ecb5e49324ccc89a27469e81d8b370a7f0a76d:scripts/check-private-terms.mjs` has no `homeFolder`; `git log --oneline --reverse -S'homeFolder' c2ecb5e49324ccc89a27469e81d8b370a7f0a76d..HEAD -- scripts/check-private-terms.mjs` points to `17088037` (updated in `a6a5d6e4`).
- **Real-world trigger:** an external contributor on Windows pastes a local file path or stack trace (`<drive>:\Users\<name>\...` or JSON-escaped `<drive>:\\Users\\<name>\\...`) into a commit, doc, or PR body. Rated **LOW** because the maintainer develops on macOS and CI runs on Ubuntu (`ubuntu-latest`), so no first-party environment emits Windows home paths today (upgrade to MEDIUM if Windows contributors or Windows CI runners become active; check via `gh pr list --state all` for Windows paths).

**Evidence**

```js
// scripts/check-private-terms.mjs:104-105
const homeFolder =
  /(?<![\w.-])\/(?:Users|home)\/(?!someone(?![A-Za-z0-9_-]|\.[A-Za-z0-9_-]))[A-Za-z0-9._-]+(?:\/|(?![A-Za-z0-9._-]))/
```

**Failure mode**

`homeFolder` matches only forward-slash `/Users/` and `/home/` prefixes. Running `node docs/reviews/stillstats-263/repro/windows-home-folder.mjs` against HEAD `0c03c6f2` confirms raw (`['C:', 'Users', 'jordan', 'stillstats'].join('\\')`) and JSON-escaped (`\\\\`) Windows home paths exit `0` across tree, `--range`, and `--stdin` modes.

**Recommended fix**

```diff
--- a/scripts/check-private-terms.mjs
+++ b/scripts/check-private-terms.mjs
@@ -102,7 +102,7 @@ const terms = (listExists ? readFileSync(termsFile, 'utf8') : '')
 
 /** A home folder at the start of a path: any user but the made-up `someone` the rule allows, a full stop after it too. */
 const homeFolder =
-  /(?<![\w.-])\/(?:Users|home)\/(?!someone(?![A-Za-z0-9_-]|\.[A-Za-z0-9_-]))[A-Za-z0-9._-]+(?:\/|(?![A-Za-z0-9._-]))/
+  /(?:(?<![\w.-])\/(?:Users|home)\/|(?<![A-Za-z0-9_])[A-Za-z]:\\{1,2}Users\\{1,2})(?!someone(?![A-Za-z0-9_-]|\.[A-Za-z0-9_-]))[A-Za-z0-9._-]+(?:\/|\\|(?![A-Za-z0-9._-]))/
 
 /**
  * A dotted quad that no digit, letter or dot runs into, though a sentence's full stop may follow it. One straight
```

**Remediation brief**

- **Design intent:** `.claude/rules/public-repository.md` removed the text rule against home folders in any path because `check-private-terms.mjs` carries it for every contributor in CI. Matching `<drive>:\Users\<name>` and JSON-escaped `<drive>:\\Users\\<name>` (while preserving `someone` as allowed) closes Windows paths with zero false positives across the current repository. Forward-slash Windows paths (`C:/Users/<name>`) are already matched by the existing `(?<![\w.-])\/(?:Users|home)\/` branch because `:` is not in `[\w.-]`.
- **Full surface:** `scripts/check-private-terms.mjs:104-105`; add a Windows path failing case (and `someone` passing case) in `scripts/check-private-terms.test.mjs` using runtime string construction.
- **Must preserve:** all existing Unix/macOS home-folder cases in `scripts/check-private-terms.test.mjs:255-294` (`~/`, `/Users/someone`, `/Users/someone.`, `https://www.youtube.com/home/feed`, and non-leak of the username in stderr) and `node scripts/check-private-terms.mjs` exiting 0 on the repository tree.
- **Do not touch:** the URL lookbehind `(?<![\w.-])` on the Unix/macOS branch (which prevents false positives on `https://www.youtube.com/home/feed`).
- **Proof:** `node docs/reviews/stillstats-263/repro/windows-home-folder.mjs` fails all 4 Windows-path cases today and passes all 5 cases after the fix. Then `pnpm exec vitest run scripts/check-private-terms.test.mjs` and `node scripts/check-private-terms.mjs`.

## Reviewed and Dismissed

- held: Unix/macOS `homeFolder` edge inputs — executed in scratch repos against `file://` URLs, `/Users/someone` paired with a real username on the same line, `(/Users/someone.)`, and CRLF (`\r\n`) tracked files; all produced the expected exit code and never leaked the matched username to stderr.
- held: `--range` commit scanning on merge commits, evil merges, root commits, and author/committer noreply formats — executed in scratch repos against a 2-parent merge commit adding a home folder in conflict resolution, an evil edit to an untouched file adding an IPv4 address, an evil new file in a non-conflicting merge adding a team domain, and a root commit with non-noreply author and committer addresses; all exited 1 and named each violation without printing the matched secret.
- held: caller contract — copied `scripts/check-private-terms.mjs` alone to a `mktemp -d` directory (matching the local pre-push hook contract) and ran it against a scratch repo with zero local imports; verified missing-list note text; ran `apps/api/src/server.test.ts` (14/14 pass) and `apps/api/src/cloudflare-access.test.ts -t "seam 1"` (9/9 pass), and confirmed `apps/api/src/cloudflare-access.ts:88` verifies the exact `issuer` string so `https://another-team.example` tests the same refusal path as before.
- held: concurrent invocations — spawned 8 parallel `node scripts/check-private-terms.mjs --stdin` processes against a violating payload; all 8 exited 1 cleanly with identical diagnostics.
- cleared: `scripts/check-private-terms.mjs:87, 217` failure paths (`PRIVATE_TERMS_FILE` pointing to a directory throws `EISDIR`, and a binary-only repository with zero text files causes `git grep` to exit 1) — both are pre-existing, untouched from `$BASE` (`c2ecb5e4:scripts/check-private-terms.mjs:77, 152`), and the repository holds 1,664 tracked text files.
- cleared: promise audit (`stillstats#263` ACs 1–4, `stillstats#251` User Stories 8–18, `.claude/rules/public-repository.md`, `docs/deploy.md`, `pnpm-lock.yaml`, and CI runs `49021548307`/`49021573376`) — every removed/rewritten line in `.claude/rules/public-repository.md` is listed 1-for-1 in PR #422's table, `docs/deploy.md:169` uses `example.cloudflareaccess.com`, `pnpm-lock.yaml` has 0 list-free hits, and both `push` and `pull_request` CI runs passed on `0c03c6f2`; PR #422 explicitly notes the manual planted-violation test-branch run for AC 2 has not been pushed yet.

## Verdict

Not ready to merge as-is. Five breaks were proved by execution (3 **MEDIUM**, 2 **LOW**):

- **Merge blockers (MEDIUM):** Finding 1 (quadratic $O(N^2)$ backtracking in `otherAccessTeam`), Finding 2 (`dottedQuad` silently passing IPv4 addresses with `.tld`/file-extension suffixes or `_` boundaries), and Finding 3 (`.github/workflows/public-repository.yml` push range pulling `origin/main` history on branch merges and skipping commits dropped by concurrency).
- **Follow-ups (LOW):** Finding 4 (multi-line JSX/SVG `<path>` false positive in tree and `--range` modes) and Finding 5 (Windows home-folder paths silently passing `homeFolder`).

## Remediation (2026-12-12)

| Finding    | Commit                                                                                                                                                                                                                                                                                   | Proof                                                                                                                                                                                                                                                                                          | Comments added                                          | Verify verdict                                                                                                                                                                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM) | `a8cd4ba0` stillstats#263 pre-PR review 1 finding 1: the Access team domain check backtracked quadratically on long runs of letters, digits and dots                                                                                                                                     | red→green: `node docs/reviews/stillstats-263/repro/access-domain-redos.mjs` (987 ms at 40k and 4,264 ms on `plant.patch:23`, then 61 ms and 59 ms; tree scan about 5 s to 0.48 s) and the new linear-time test in `scripts/check-private-terms.test.mjs` (killed at its 10 s cap, then 349 ms) | 0 net (the JSDoc above the check rewritten to match)    | fixed: same verdict as the old pattern on 300,000 random strings (verifier) and on every tracked line under 20,000 characters (of 465,408 lines, the longer ones skipped because the old pattern takes seconds on them), linear on 1M-character inputs (verifier) |
| 2 (MEDIUM) | `2cce2471` stillstats#263 pre-PR review 1 finding 2: the IPv4 check passed a real address followed by a dot and a name, or joined by an underscore; rework `fbdff6bd` stillstats#263 pre-PR review 1 finding 2 rework: the IPv4 check still passed a real address after a name and a dot | red→green: `node docs/reviews/stillstats-263/repro/ipv4-suffix-bypass.mjs` (10 leak cases exited 0, then 1) and 10 new `it.each` rows in `scripts/check-private-terms.test.mjs`; tree exits 0                                                                                                  | 0 net (the JSDoc above `dottedQuad` rewritten to match) | first pass: half-fixed (`<name>.<ip>` still passed, including `app.<ip>.nip.io`); after rework: half-fixed, a name ending in a digit next to the address still passes (open, below)                                                                               |
| 3 (MEDIUM) | `e9935881` stillstats#263 pre-PR review 1 finding 3: the push step read main's history on a branch that merged main, and skipped a superseded push                                                                                                                                       | red→green: `node docs/reviews/stillstats-263/repro/push-range-after-merge.mjs` and three new tests in `scripts/check-private-terms.test.mjs` that run the step's own `run:` block; `actionlint` clean                                                                                          | 0 (workflow step comment rewritten to match)            | proved by execution                                                                                                                                                                                                                                               |
| 4 (LOW)    | deferred                                                                                                                                                                                                                                                                                 |                                                                                                                                                                                                                                                                                                |                                                         | LOW tail, not worked this round                                                                                                                                                                                                                                   |
| 5 (LOW)    | deferred                                                                                                                                                                                                                                                                                 |                                                                                                                                                                                                                                                                                                |                                                         | LOW tail, not worked this round                                                                                                                                                                                                                                   |

Suites after the last fix: `pnpm exec vitest run scripts/` (9 files, all pass), `pnpm typecheck`, `pnpm lint` (no errors), `node scripts/check-private-terms.mjs` and `--range origin/main..HEAD` (both exit 0). An old-versus-new differential of both list-free checks over all 1,670 tracked text files changed no verdict before the rework. `pnpm test`, `pnpm build` and the browser walk were not run: this round touched only `scripts/check-private-terms.mjs`, its test file and `.github/workflows/public-repository.yml`.

### Open items

- Finding 2, scoped re-verify on `fbdff6bd`: "Names ending in a digit (`node1.<ip>.nip.io`, `s3.<ip>`, `web01.<ip>`, `api-v2.<ip>.nip.io`) still pass. The new rule, 'a digit then a dot marks a longer dotted number', can't tell a hostname label like `node1` apart from a numeric part like `1`. ... Its mirror on the trailing side is older too: `<ip>.3s` and `<ip>.1a.nip.io` pass because of `(?!…|\.\d)`." Present before this round as well. Not fixed because the fix is larger than one line: the verifier's one-line candidate `(?<![A-Za-z0-9]|(?<![A-Za-z0-9_-])\d+\.)` fails the five-part versions `v10.0.0.1.2` and `v1.10.0.0.1`, and both sides need one design.

### Known regressions, deferred

- New false positives where four numbers in the 0 to 255 range follow a label that ends in a letter and a dot, outside the documentation ranges: a semver prerelease (`1.0.0-rc.` then four dotted numbers), build metadata (`+build.` then four), an SNMP-style `iso.` name, and a package file name (`pkg.` then four, then `.tgz`). Introduced by `fbdff6bd`, verdict "Introduced, LOW: new false positives after a label that ends in a letter. These are the intended mirror of `<ip>.md` failing, but they used to pass and now fail ... None of these occur in the tree (exit 0)". The examples are described rather than quoted, since the check now refuses them in this doc too. Not fixed because each form needs its own exemption with its own surface, and a loud false positive is the safe side of a leak guard.

### Rework briefs

- Finding 2 rework (`fbdff6bd`). Achieve: a non-documentation IPv4 address after a name and a dot (`app.<ip>.nip.io`, `host.<ip>`) fails, mirroring the trailing side; only a digit and a dot before the first number marks a longer dotted number. Preserve: everything in finding 2's Must preserve (documentation ranges, loopback, `0.0.0.0`, five-part numbers from either end, three-part versions, out-of-range quads, letter-attached versions, the browser product token lookbehind, SVG path data) and the tree exiting 0. Proof: the new rows `https://app.<ip>.nip.io/api` and `host.<ip>` in the `it.each` block red before and green after, `ipv4-suffix-bypass.mjs` passing, `node scripts/check-private-terms.mjs` exiting 0.

## Remediation (2026-12-12, open item pass)

Scope: the one item under "Open items" for finding 2, per Nick's ruling of 2026-12-12 (one design for both sides of the address, five-part versions such as `v10.0.0.1.2` and `v1.10.0.0.1` keep passing, test first). Findings 1 and 3 were already closed; findings 4 and 5 stay deferred as the LOW tail.

| Finding               | Commit                                                                                                                                                                                                                                                                                                                            | Proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Comments added                                        | Verify verdict                                                                                                                                                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2 (MEDIUM), open item | `bcfc9afa` stillstats#263 pre-PR review 1 finding 2 open item: the IPv4 check passed a real address beside a label that ends or starts with a digit; rework `2a75e39a` stillstats#263 pre-PR review 1 finding 2 open item rework: the IPv4 check still passed a real address beside a host label joined by a hyphen or underscore | red→green: 8 new `it.each` rows in `scripts/check-private-terms.test.mjs` (`node1.<ip>.nip.io`, `s3.<ip>`, `web01.<ip>`, `api-v2.<ip>.nip.io`, `v2.<ip>` after `//` and `@`, `<ip>.3s`, `<ip>.1a.nip.io`) failed before `bcfc9afa` and pass after; 8 more (`worker-2.<ip>.nip.io`, a dash-separated EC2-style label, `db_1.<ip>`, `nodé1.<ip>`, `<ip>.1-a.nip.io`, `<ip>.3_s`, `<ip>.3ñ`, a Windows share path with `v2`) failed before `2a75e39a` and pass after; the passing test's new line (`v10.0.0.1.2`, `v1.10.0.0.1`, `V1.2.3.4`, `v1.10.0.0.1-beta`, `10.0.0.1.2`) passes on all three versions. Old-versus-new differential: no verdict changed on any of 473,458 tracked lines, against both the pre-round script and `bcfc9afa`, and over a grid of labels around an address the change only turned a pass into a fail. `ipv4-suffix-bypass.mjs` passes, the tree exits 0, and 1.6M-character adversarial lines scan in under 80 ms | +1 net (the JSDoc above the check rewritten to match) | first pass: half-fixed (a digit joined to a host label by `-`, `_` or a letter outside ASCII still passed, on both sides); after rework: half-fixed, the same join through a letter outside the Basic Multilingual Plane or a combining mark still passes (open, below) |
| 4 (LOW)               | deferred                                                                                                                                                                                                                                                                                                                          |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |                                                       | LOW tail, not worked this round                                                                                                                                                                                                                                         |
| 5 (LOW)               | deferred                                                                                                                                                                                                                                                                                                                          |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |                                                       | LOW tail, not worked this round                                                                                                                                                                                                                                         |

Suites after the rework: `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` (298 files, 8,374 passed, 1 expected fail), `pnpm run --if-present test:browser` (the browser walk passed), `pnpm check:private` with the list, `pnpm check:private --range origin/main..HEAD`, and the tree with no list (`PRIVATE_TERMS_FILE=/nonexistent`), all exit 0.

### Open items

- Finding 2, scoped re-verify on `2a75e39a`: "It does not close it for non-ASCII letters or numbers made of two code units (a surrogate pair), on either side. Those still pass, as they did on bcfc9afa, so this is a gap left open rather than a regression." Examples it ran: a CJK Extension B letter or a mathematical bold letter or digit, then a digit, then `.<ip>`, and the mirror on the trailing side; and the version mark still counting after such a letter. Also, rated LOW by the verifier: "decomposed letters at the head still pass. `nodé1.<ip>` written in decomposed form (NFD, which macOS uses for file names) puts the combining mark U+0301 right before the `1`." Not fixed because the fix is larger than the one-token or one-line follow-up the round allows: reading each neighbour as a whole code point changes two lines (the head neighbour and the tail neighbour), and the combining mark needs `\p{M}` in two patterns. The verifier rated the surrogate pair gap MEDIUM. The remediator reads it as LOW: a DNS label is ASCII letters, digits and hyphens, an internationalized one travels as `xn--` punycode, and a host label that ends in a digit after a letter outside the Basic Multilingual Plane has no real-world trigger in this repository. That rating is Nick's call.

### Known regressions, deferred

- New false positives where a version of five dotted numbers is joined to a name by `-` or `_`, on either side, and the four numbers that remain once the joined one is dropped fall outside the documentation ranges: a release tag (`release-` then five numbers), a package name (`pkg_` then five numbers), and a prerelease (five numbers then `-beta`). Introduced by `2a75e39a`, verdict "Not a new defect, for your records: ... now fail where bcfc9afa passed them, because dropping the joined first number leaves a non-documentation quad. This is the [release tag] class you already accepted." (the bracket replaces the five-number tag the verdict quoted) Also from `bcfc9afa`: five numbers whose last carries a letter, and a one-letter prefix other than `v` with a digit before four numbers (`r` then a digit), now fail; they are the exact mirrors of `<ip>.3s` and `node1.<ip>`, which the ruling requires to fail. The examples are described rather than quoted, since the check now refuses them in this doc too. None occur in the tree (no tracked line changed verdict). Not fixed because each is structurally identical to a case the ruling requires to fail, and a loud false positive is the safe side of a leak guard.
- Still passing, by the ruling: `v2.<ip>` at the start of a word, which is structurally identical to the required `v1.10.0.0.1`. A mark after `-`, `_`, `/`, `@`, a backslash, or a letter or digit outside ASCII does not count, so `api-v2.<ip>`, `https://v2.<ip>` and `root@v2.<ip>` fail.

### Rework briefs

- Finding 2 open item rework (`2a75e39a`). Achieve: a real address beside a host label whose digit is joined to the rest of the label by `-`, `_` or a letter outside ASCII fails on both sides (`worker-2.<ip>.nip.io`, `db_1.<ip>`, `nodé1.<ip>`, `<ip>.1-a.nip.io`, `<ip>.3_s`), and the version mark stops counting after a backslash. Preserve: everything `bcfc9afa` failed and passed, including `host_<ip>` and `<ip>-notes.md` failing on the full reading, the five-part versions in the ruling, the browser token and SVG skips, linear time, and the tree exiting 0. Proof: the 8 new rows red before and green after, the differential against `bcfc9afa` loosening nothing, `node scripts/check-private-terms.mjs` exiting 0.

## Approach decisions

- Access team domain check (finding 1): split the text once into labels joined by single dots with a pattern that cannot fail once started, and test the prefix before the last `.cloudflareaccess.com` in each. This gives the old `matchAll` verdict exactly, since that match could not cross `..`, could not start or end on a dot, and ran greedily to the last occurrence in a run. The recommended diff's `split('..').at(-1)` was not used: it passed `<team>.cloudflareaccess.com..example.cloudflareaccess.com`, a mixed line that Must preserve names. Precedent: the old pattern's own label grammar.
- IPv4 boundaries (finding 2): letters and digits run into an address on either side; `_`, a dot and a name, or a full stop do not. Only a dot and a digit beside the quad marks a longer dotted number, on both sides. A digit-ending or digit-starting label beside the address stays open (above).
- Push range (finding 3): a push to any ref other than `refs/heads/main` reads `origin/main..$GITHUB_SHA`, the range the new-branch, force-push and pull request paths already read; a push to `main` keeps `$BEFORE..$GITHUB_SHA`. Tested by running the step's own `run:` block out of the workflow against scratch repositories.
- IPv4 rows (finding 2 open item): the check splits each run of ASCII letters and digits joined by single dots into labels and flags exactly four all-digit labels in a row; a fifth number on either side makes a longer dotted number, and a label holding a letter is a name. A number at either end of a row that `-`, `_` or a letter outside ASCII joins to a name outside the run is read both with and without it. A run's first label of `v` and digits counts as a number, so five-part versions with a `v` keep passing, unless something that joins a host name or a path comes before it. Precedent: the Access team domain check's own split of a run into dotted labels (finding 1), which also keeps the scan linear.
