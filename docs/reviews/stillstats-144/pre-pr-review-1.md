# Pre-PR review: stillstats#144 Point the release docs at /release-notes and /deploy

**Branch:** `stillstats-144-release-docs` vs `origin/main` (merge-base `a1484921`, "Merge pull request #140 from nick-vogel/stillstats-123-get-more-views-card")
**Reviewed at:** HEAD `48a71817` (stillstats#144: point the release docs at /release-notes and /deploy) + 0 files with uncommitted changes, 0 untracked files, 2 files total, +5 / −3
**Reviewed against:** issue not read: no network; judged against commit `48a71817`'s message, `~/.claude/skills/deploy/SKILL.md`, `~/.claude/skills/release-notes/SKILL.md`, `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `.github/workflows/rollback.yml`, `packages/releases/`, `apps/site/release-pages.ts`, `apps/api/src/app.ts`, `docs/merge-rules.md`, ADR 0018, `.claude/rules/public-repository.md`, and the global rules in `~/.claude/rules/`. Fresh whole-branch review (`--fresh`, first review on this branch; no `AGENTS.md` or `CLAUDE.md` exists at this merge-base).
**Date:** 2026-12-02
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                                    | Method                                                                                                                                                                                            | Result                                                                                                                                                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Diff & `/deploy` contract audit                          | line-by-line read of `docs/deploy.md` and `docs/release-notes.md` against `~/.claude/skills/deploy/SKILL.md` (all 5 contract questions + Steps 1–5) and `~/.claude/skills/release-notes/SKILL.md` | added prose holds; 2 pre-existing stale repo-name contracts exposed in `docs/deploy.md` (Finding 1) and `docs/release-notes.md` (Finding 2)                                                        |
| Workflow & route verification                            | read `.github/workflows/ci.yml`, `release.yml`, `rollback.yml`, `packages/releases/src/tag-check.ts`, `apps/site/release-pages.ts`, `apps/api/src/app.ts`, and `git remote -v`                    | draft-release behavior, release body rewrite, and clean `/releases/<version>` serving hold; workflows push `ghcr.io/${{ github.repository }}-{api,worker}` (`stillstats`, not `creator-analytics`) |
| `merged-since-release` execution                         | `node packages/releases/src/merged-since-release-cli.ts --to origin/main` (Node 26.3.0)                                                                                                           | ran cleanly: 9 merged PRs on `nick-vogel/stillstats` since `2026.11.30`; all 8 `stillstats-*` PRs emit `"issues": []` (Finding 3)                                                                  |
| Repo-wide `/release` reference search                    | `git grep -n -E '`/release`                                                                                                                                                                       | /release\b                                                                                                                                                                                         | skills/release'` | 0 stale references to the retired `/release` skill remain |
| Em-dash & public-repo check (manual)                     | `git diff a1484921 \| grep -E '^\+.*—'` and manual read of diff and commit author against `.claude/rules/public-repository.md`                                                                    | 0 em-dashes added; author is GitHub noreply; no private terms or disallowed paths in the diff                                                                                                      |
| `pnpm check:private`                                     | live worktree                                                                                                                                                                                     | not run: sandbox blocks reading `~/.config/stillstats/private-terms.txt` (`EPERM`)                                                                                                                 |
| `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` | live worktree                                                                                                                                                                                     | not run: `node_modules` is not installed in this docs-only worktree, and sandbox has no network                                                                                                    |
| GitHub issue `nick-vogel/stillstats#144`                 | `gh issue view 144 --repo nick-vogel/stillstats`                                                                                                                                                  | not run: sandbox blocks `~/.config/gh/config.yml` and has no network                                                                                                                               |
| Tautology audit (Phase 4.5)                              | skipped                                                                                                                                                                                           | branch adds no tests                                                                                                                                                                               |

**Overall:** The 5 added lines across `docs/deploy.md` and `docs/release-notes.md` accurately describe the split into `/release-notes` and `/deploy`, the draft-release staging step, and the post-run `/releases/<version>` check, and no stale reference to the retired `/release` skill remains. However, wiring the repo-agnostic `/deploy` and `/release-notes` skills to read these two docs as their contract exposes two pre-existing stale `creator-analytics` names inside the exact files this PR updates: `docs/deploy.md` still names the old `ghcr.io/nick-vogel/creator-analytics-{api,worker}` images (while CI pushes `stillstats-{api,worker}`), and `docs/release-notes.md` still points `gh pr view` at `--repo nick-vogel/creator-analytics`. Fix Findings 1 and 2 before opening or merging the PR; Finding 3 (`merged-since-release` skipping `stillstats` issue numbers) is untouched by this branch and fits a follow-up ticket.

## Approach decisions

- Release docs on `nick-vogel/stillstats` name `nick-vogel/stillstats` for GitHub repository slugs and GHCR image names (matching `origin` and `ghcr.io/${{ github.repository }}-{api,worker}` in `.github/workflows/{ci,release,rollback}.yml`), while keeping `@creator-analytics/*` for workspace package names and `creator-analytics/local.env` for the secrets-repo path where those names have not changed.

## Confirmed Issues

### 1. docs/deploy.md names the archived creator-analytics GHCR images instead of stillstats's — MEDIUM

- **Location:** `docs/deploy.md:83-84`, `docs/deploy.md:153-154`
- **Attribution:** pre-existing, exposed. `git show a1484921:docs/deploy.md` already carries `ghcr.io/nick-vogel/creator-analytics-{api,worker}` from `4b11d677` ("Stillstats, the first public commit"). This branch exposes it by making `docs/deploy.md` the contract read by the repo-agnostic `/deploy` skill (`~/.claude/skills/deploy/SKILL.md:11,15,29,49`), which holds no repo-specific facts and reads the registry artifact name from `docs/deploy.md` to verify the image in Step 1 (Gate) and read back the version record in Step 4.
- **Real-world trigger:** Every `/deploy` run on `nick-vogel/stillstats`, starting with the next app release after `2026.11.30`. `/deploy` reads `docs/deploy.md` in full, checks GHCR for `sha-<commit>` under `ghcr.io/nick-vogel/creator-analytics-{api,worker}`, finds no image for the `stillstats` commit, and stops at Step 1 Gate (or fails Step 4 version-record readback). Fails closed with no wrong code deployed, so MEDIUM.

**Evidence**

```markdown
# docs/deploy.md:83-84 (under Images)
- `ghcr.io/nick-vogel/creator-analytics-api`
- `ghcr.io/nick-vogel/creator-analytics-worker`
```
```yaml
# .github/workflows/ci.yml:19-21 (identical in release.yml:19-21 and rollback.yml:23-25)
env:
  API_IMAGE: ghcr.io/${{ github.repository }}-api
  WORKER_IMAGE: ghcr.io/${{ github.repository }}-worker
```
`git remote -v` confirms `origin` is `https://github.com/nick-vogel/stillstats.git`, so `${{ github.repository }}` evaluates to `nick-vogel/stillstats`, pushing `ghcr.io/nick-vogel/stillstats-api` and `ghcr.io/nick-vogel/stillstats-worker`.

**Failure mode** — `/deploy` runs Step 1 Gate against a `main` merge commit on `nick-vogel/stillstats`, reads the GHCR image names from `docs/deploy.md:83-84`, checks `ghcr.io/nick-vogel/creator-analytics-{api,worker}:sha-<commit>`, and halts the deploy reporting missing registry artifacts even though `ghcr.io/nick-vogel/stillstats-{api,worker}:sha-<commit>` were pushed by `ci.yml`. Similarly, Dokploy setup from `docs/deploy.md:153-154` would point at the archived private repo's images rather than `stillstats`'s.

**Recommended fix**

```diff
--- a/docs/deploy.md
+++ b/docs/deploy.md
@@ -82,4 +82,4 @@
 
-- `ghcr.io/nick-vogel/creator-analytics-api`
-- `ghcr.io/nick-vogel/creator-analytics-worker`
+- `ghcr.io/nick-vogel/stillstats-api`
+- `ghcr.io/nick-vogel/stillstats-worker`
```
And apply the matching two replacements at `docs/deploy.md:153-154`:

- `ghcr.io/nick-vogel/creator-analytics-api:latest` → `ghcr.io/nick-vogel/stillstats-api:latest`
- `ghcr.io/nick-vogel/creator-analytics-worker:latest` → `ghcr.io/nick-vogel/stillstats-worker:latest`

**Remediation brief**

- **Design intent:** `docs/deploy.md` is the executable contract for `/deploy` (`~/.claude/skills/deploy/SKILL.md`), which holds no repo-specific facts and reads registry image names from `## Images` and `## Dokploy`. Those names must match the images `.github/workflows/{ci,release,rollback}.yml` actually build, push, and retag (`ghcr.io/${{ github.repository }}-{api,worker}` on `nick-vogel/stillstats`).
- **Full surface:** `docs/deploy.md:83`, `docs/deploy.md:84`, `docs/deploy.md:153`, `docs/deploy.md:154` (`git grep -n 'ghcr\.io/nick-vogel/' -- ':!docs/reviews/'` returns only these four lines).
- **Must preserve:** Keep `@creator-analytics/releases` and `@creator-analytics/database` workspace package names (`docs/deploy.md:32,64,105`), keep `creator-analytics/local.env` (`docs/deploy.md:24`), keep historical `creator-analytics#<n>` issue references (`.claude/rules/public-repository.md:27`), keep all tags (`:latest`, `:staging`), ports, and environment-variable descriptions on lines 153–154, and introduce no em-dashes.
- **Do not touch:** `docs/deploy.md:28` and `:40` (Reviewed and Dismissed bullet 1); `docs/deploy.md:24` (`creator-analytics/local.env`, Dismissed bullet 5).
- **Proof:** `git grep -n 'ghcr\.io/nick-vogel/creator-analytics-' -- docs/deploy.md` currently returns 4 hits (`:83`, `:84`, `:153`, `:154`) and must return 0 hits after the fix, while `git grep -n 'ghcr\.io/nick-vogel/stillstats-' -- docs/deploy.md` returns 4 hits.

### 2. docs/release-notes.md points gh pr view at the archived creator-analytics repository — MEDIUM

- **Location:** `docs/release-notes.md:39`
- **Attribution:** pre-existing, exposed. `git show a1484921:docs/release-notes.md` already has `--repo nick-vogel/creator-analytics` from `4b11d677` ("Stillstats, the first public commit"). This branch exposes it by wiring `docs/release-notes.md:3` to the repo-agnostic `/release-notes` skill (`~/.claude/skills/release-notes/SKILL.md:11,27`), which supplies no `gh pr view` command of its own and instructs the agent to follow `docs/release-notes.md` wherever the skill is silent.
- **Real-world trigger:** Every `/release-notes` run on `nick-vogel/stillstats`, starting with the next release after `2026.11.30`. Running `node packages/releases/src/merged-since-release-cli.ts --to origin/main` returns 9 `stillstats` PRs (#91, #93, #95, #96, #97, #98, #116, #140, #141). Running `gh pr view <number> --repo nick-vogel/creator-analytics` on those numbers silently reads unrelated historical PRs from the archived private repository `nick-vogel/creator-analytics` (which went past #1108 and holds private material excluded by `.claude/rules/public-repository.md`). Nick's word-for-word local preview (Step 5) and `pnpm check:private` backstop prevent wrong or private text from silently shipping to creators, so MEDIUM.

**Evidence**

```markdown
# docs/release-notes.md:39 (under 2. Read what changed)
Read each pull request with `gh pr view <number> --repo nick-vogel/creator-analytics`, and its issues with `gh issue view <number>` when the pull request alone does not say what a creator gets. For an entry in `commits`, read `git show --first-parent <commit>`, which for a merge shows everything it brought to `main`.
```
Executed range output (`node packages/releases/src/merged-since-release-cli.ts --to origin/main`) confirms every PR since `2026.11.30` is a `nick-vogel/stillstats` PR (`#91`, `#93`, `#95`, `#96`, `#97`, `#98`, `#116`, `#140`, `#141`).

**Failure mode** — `/release-notes` runs Step 2 ("The range"), gets PR numbers `#91`–`#141` from `merged-since-release`, and follows `docs/release-notes.md:39` literally: `gh pr view 116 --repo nick-vogel/creator-analytics` returns a months-old private PR from `nick-vogel/creator-analytics` instead of `stillstats#99` ("Revenue only view, Get more views, and Edit in YouTube Studio"), drafting wrong release notes or pulling private archive context into the draft.

**Recommended fix**

```diff
--- a/docs/release-notes.md
+++ b/docs/release-notes.md
@@ -38,3 +38,3 @@
 
-Read each pull request with `gh pr view <number> --repo nick-vogel/creator-analytics`, and its issues with `gh issue view <number>` when the pull request alone does not say what a creator gets. For an entry in `commits`, read `git show --first-parent <commit>`, which for a merge shows everything it brought to `main`.
+Read each pull request with `gh pr view <number> --repo nick-vogel/stillstats`, and its issues with `gh issue view <number>` when the pull request alone does not say what a creator gets. For an entry in `commits`, read `git show --first-parent <commit>`, which for a merge shows everything it brought to `main`.
 
 Keep what a creator can notice: a new screen, chart, number or setting, a change to one, a fix to something they could see go wrong, something that got faster, something that went away. Drop what they cannot: refactors, tests, CI, docs, dependency bumps and internal tooling.
```

**Remediation brief**

- **Design intent:** `docs/release-notes.md` owns the repo-specific range and PR-reading commands that `/release-notes` follows. Every PR merged to `main` on this repository lives in `nick-vogel/stillstats`; passing `--repo nick-vogel/stillstats` explicitly also avoids `gh` remote ambiguity when a clone has both `origin` (`nick-vogel/stillstats`) and `archive` (`nick-vogel/creator-analytics`).
- **Full surface:** `docs/release-notes.md:39` (`git grep -n 'nick-vogel/creator-analytics' -- docs/ ':!docs/reviews/'` returns only `docs/release-notes.md:39` and the four `ghcr.io` lines covered by Finding 1).
- **Must preserve:** Keep `gh issue view <number>`, `git show --first-parent <commit>`, the `@creator-analytics/releases` and `@creator-analytics/site` filter names (`docs/release-notes.md:19,25,101,115`), and no em-dashes.
- **Do not touch:** `docs/release-notes.md:3` and `:118` (Reviewed and Dismissed bullet 2).
- **Proof:** `grep -n 'nick-vogel/creator-analytics' docs/release-notes.md` currently prints line 39 and must return 0 hits after the fix, while `grep -n 'gh pr view <number> --repo nick-vogel/stillstats' docs/release-notes.md` prints line 39.

### 3. merged-since-release drops issue numbers for stillstats branches and titles — LOW

- **Location:** `packages/releases/src/merged-since-release.ts:75-77`
- **Attribution:** pre-existing, untouched. `git show a1484921:packages/releases/src/merged-since-release.ts` has the exact same regexes from `4b11d677` ("Stillstats, the first public commit"), and this branch does not modify `packages/releases/`. Follow-up ticket material rather than a merge gate for this PR.
- **Real-world trigger:** Every run of `pnpm --silent --filter @creator-analytics/releases merged-since-release` on `nick-vogel/stillstats`. `pullRequests` still lists each PR's `number`, `title`, `branch`, and `commit`, so `/release-notes` misses no PR and still sees issue numbers via `gh pr view`; only the JSON `issues` array is empty, so LOW.

**Evidence**

```ts
// packages/releases/src/merged-since-release.ts:75-77
const branchIssue = /^creator-analytics-(\d+)-/
// `#268` or `creator-analytics#268`, never another repository's `riverbed#42`.
const titleIssue = /(?<![\w-])(?:creator-analytics)?#(\d+)\b/g
```
Executed proof (`node packages/releases/src/merged-since-release-cli.ts --to origin/main`):

```json
{
  "number": 116,
  "title": "stillstats#99 Revenue only view, Get more views, and Edit in YouTube Studio",
  "branch": "stillstats-99-revenue-only-view",
  "issues": [],
  "commit": "c39f88add930233e6f88272e70dfc893770a0490"
}
```
All 8 `stillstats-*` PRs merged since `2026.11.30` (#91, #93, #95, #96, #98, #116, #140, #141) emit `"issues": []`, contradicting `docs/release-notes.md:33` ("the `issues` its branch and title name"); only PR #97 (`creator-analytics#976`) emits `[976]`.

**Failure mode** — `merged-since-release` runs over `nick-vogel/stillstats` merges whose branches use `stillstats-<n>-<slug>` and whose titles use `stillstats#<n>`, and emits `"issues": []` for every one of them because both regexes match only `creator-analytics`.

**Recommended fix**

```diff
--- a/packages/releases/src/merged-since-release.ts
+++ b/packages/releases/src/merged-since-release.ts
@@ -72,9 +72,8 @@ async function rangeBase(
 const fieldSeparator = '\u001f'
 const recordSeparator = '\u001e'
 const pullRequestMerge = /^Merge pull request #(\d+) from [^/\s]+\/(\S+)$/
-const branchIssue = /^creator-analytics-(\d+)-/
-// `#268` or `creator-analytics#268`, never another repository's `riverbed#42`.
-const titleIssue = /(?<![\w-])(?:creator-analytics)?#(\d+)\b/g
+const branchIssue = /^(?:stillstats|creator-analytics)-(\d+)-/
+const titleIssue = /(?<![\w-])(?:stillstats|creator-analytics)?#(\d+)\b/g
 
 function issuesOf(branch: string, title: string): number[] {
```
Plus a unit test in `packages/releases/test/merged-since-release.test.ts` asserting `stillstats-99-revenue-only-view` / `stillstats#99` extracts `[99]` while `riverbed#42` and `my-stillstats#42` are still ignored.

**Remediation brief**

- **Design intent:** `issuesOf` in `packages/releases/src/merged-since-release.ts` extracts this repository's issue numbers from a merged PR's branch name and title (both current `stillstats` issues and carried-over `creator-analytics` archive references per `.claude/rules/public-repository.md:27`) while excluding unrelated repositories such as `riverbed#42`.
- **Full surface:** `packages/releases/src/merged-since-release.ts:75-77`, `packages/releases/test/merged-since-release.test.ts:224-247`.
- **Must preserve:** All existing tests in `packages/releases/test/merged-since-release.test.ts` (including bare `#301`, `creator-analytics#268`, `creator-analytics-267-...`, deduplication, numeric sorting, and excluding `riverbed#42`).
- **Do not touch:** `docs/release-notes.md:33` already states the intended contract accurately.
- **Proof:** `node packages/releases/src/merged-since-release-cli.ts --to origin/main` currently prints `"issues": []` for PR #116 (`stillstats-99-revenue-only-view`) and PR #140 (`stillstats-123-get-more-views-card`), and must emit `[99]` and `[123]` after the fix; run `pnpm test -- packages/releases/test/merged-since-release.test.ts` in an environment with dependencies installed.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Added draft-release staging and post-run production check prose in `docs/deploy.md:28,40` — verified against `.github/workflows/release.yml` (`on: release: types: [published]`, step 3 `gh release edit`, step 7 polling only `/api/client-settings`), `packages/releases/src/tag-check.ts`, `apps/site/release-pages.ts`, and `apps/api/src/app.ts:447-457` (clean path `/releases/<version>` serves `releases/<version>.html` with 200). Accurate.
- Skill split and handoff wording in `docs/release-notes.md:3,118` — both `~/.claude/skills/release-notes/SKILL.md` and `~/.claude/skills/deploy/SKILL.md` exist, `[deploy.md](deploy.md#release)` resolves to `docs/deploy.md:26`, and every requirement moved out of `docs/release-notes.md:118` is preserved in `docs/deploy.md:28` and `docs/release-notes.md:3`.
- Remaining references to the retired `/release` skill — `git grep -n -E '`/release`|/release\b|skills/release'` finds zero stale references anywhere in the repository.
- No `## Rollback` link inside `docs/deploy.md`'s `## Release` section, and no staging release URL in `docs/deploy.md` — `~/.claude/skills/deploy/SKILL.md:15` reads `docs/deploy.md` in full (`## Rollback` is the immediately following section at line 51), `deploy/SKILL.md:37` explicitly makes a staging URL optional ("when the doc names one"), and `docs/deploy.md:18` explains why staging sits behind Cloudflare Access.
- `@creator-analytics/*` package filter names (`docs/deploy.md:32,64,105`, `docs/release-notes.md:19,25,101,115`) and `creator-analytics/local.env` (`docs/deploy.md:24`) — verified against `packages/releases/package.json`, `apps/site/package.json`, `packages/database/package.json`, `README.md:62`, and `scripts/with-env.mjs`; all are still the real package and secrets-repo names.
- Public-repository and em-dash compliance of the diff — author is Nick's GitHub noreply address, `~/` is explicitly permitted by `.claude/rules/public-repository.md:11`, and zero em-dashes appear in added lines.

## Minor / nits

None.

## Test quality

Branch adds no tests (docs-only diff across `docs/deploy.md` and `docs/release-notes.md`); Phase 4.5 tautology audit skipped.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, and `pnpm check:private` could not run in this sandboxed, dependency-free worktree; confirm `pnpm check:private --range origin/main..HEAD` and CI pass before merging.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review time. Commit this review doc as `stillstats#144 pre-PR review 1` if keeping the audit trail on the branch.
- **Likely reviewer asks:** Confirm whether Dokploy's production and staging applications already pull `ghcr.io/nick-vogel/stillstats-{api,worker}` (matching `ci.yml`/`release.yml`), and file a follow-up ticket for Finding 3 (`merged-since-release` issue extraction on `stillstats` branches/titles).

## Verdict

**Not ready** to open or merge as-is. Fix **Finding 1** (`docs/deploy.md` GHCR image names) and **Finding 2** (`docs/release-notes.md` `gh pr view --repo`) first, since both sit in the two files this branch edits to serve as the `/deploy` and `/release-notes` contracts and both will fail on the next release. **Finding 3** (`merged-since-release` skipping `stillstats` issue numbers) is pre-existing and untouched by this branch and can ship as a follow-up ticket.

## Remediation, 2026-12-03

| Finding    | Commit                                                                                                                              | Proof                                                                                                                                                                                                                                                                          | Comments added                                                 | Verify verdict                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1 (MEDIUM) | `512d422d` stillstats#144 pre-PR review 1 finding 1: docs/deploy.md names the archived creator-analytics images                     | red→green: `git grep -n 'ghcr\.io/nick-vogel/creator-analytics-' -- docs/deploy.md` 4 hits → 0, `ghcr\.io/nick-vogel/stillstats-` 0 → 4                                                                                                                                        | 0                                                              | proved by execution                                                   |
| 2 (MEDIUM) | `cc11b7d5` stillstats#144 pre-PR review 1 finding 2: docs/release-notes.md reads PRs from the archived repository                   | red→green: `grep -n 'nick-vogel/creator-analytics' docs/release-notes.md` line 39 → 0 hits, line 39 now names `--repo nick-vogel/stillstats`                                                                                                                                   | 0                                                              | proved by execution                                                   |
| 3 (LOW)    | `eb82286c` stillstats#144 pre-PR review 1 finding 3: merged-since-release drops the issue numbers of stillstats branches and titles | red→green: `pnpm vitest run packages/releases/test/merged-since-release.test.ts` new test failed with `issues: []`, then 18 of 18 pass; `pnpm vitest run packages/releases/test/` 127 of 127; the range against `origin/main` gives `[99]` for PR #116 and `[123]` for PR #140 | 0 (one existing comment line updated to name `stillstats#268`) | proved by execution; worked on Nick's request after the first closure |

Approach decision, findings 1 and 2: a name that `${{ github.repository }}` or `origin` derives (the GHCR images, the `gh --repo` slug) becomes `nick-vogel/stillstats`; workspace package names and the secrets-repo path stay `creator-analytics`, as the review's Approach decisions line says. Before the change, the registry showed `ghcr.io/nick-vogel/stillstats-api` tagged `2026.11.30,latest` and the 2026.11.30 release run green, so Dokploy production already pulls the stillstats images.
