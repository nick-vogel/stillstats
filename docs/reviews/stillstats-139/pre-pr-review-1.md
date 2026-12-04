# Pre-PR review: stillstats#139 Name the per-ticket flow in a rules file

**Branch:** `stillstats-139-per-ticket-flow` vs `origin/main` (merge-base `a1484921`, "Merge pull request #140 from nick-vogel/stillstats-123-get-more-views-card")
**Reviewed at:** HEAD `75c39a00` (stillstats#139 code review 1: the flow starts with the next Pro or billing epic, and an epic with an epic branch keeps the epic-branch flow) + 0 files with uncommitted changes, 0 untracked files, 2 files total, +12 / −0
**Reviewed against:** issue not read: no network; judged against the commit messages (`fc0e379c` and `75c39a00`), `.claude/rules/` (`public-repository`, `row-level-security-tests`, `youtube-test-limits`), the global rules in `~/.claude/rules/`, `docs/merge-rules.md`, `README.md`, `CONTEXT.md`, `~/.claude/docs/worktrees.md`, and the pipeline skills that consume the repo rules file (`~/.claude/skills/worktree-bootstrap/SKILL.md`, `~/.claude/skills/epic-loop/SKILL.md`, `~/.claude/skills/epic-loop/references/repos.md`, `prep.md`, `implement.md`, `review.md`, `~/.claude/skills/to-spec/SKILL.md`, and `~/.claude/skills/to-tickets/SKILL.md`). Run with `--fresh`; no prior review doc exists in `docs/reviews/stillstats-139/`, and no plan or spec doc under `docs/` names this issue.
**Date:** 2026-12-02
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                                | Method                                                                                                              | Result                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                                          | live worktree, HEAD `75c39a00`                                                                                      | pass (943 files)                                                                                                                                                                                                                                                              |
| `pnpm typecheck`                                     | same                                                                                                                | pass (19 of 20 workspace projects)                                                                                                                                                                                                                                            |
| `pnpm build`, `pnpm test`, `pnpm test:browser`       | not run                                                                                                             | branch adds only two root Markdown files (`AGENTS.md`, `CLAUDE.md`); `.dockerignore` excludes `*.md`, and `git grep` confirmed no test or script reads either file                                                                                                            |
| `pnpm check:private` and `--range origin/main..HEAD` | not run (sandbox blocked)                                                                                           | `EPERM` opening `~/.config/stillstats/private-terms.txt` inside the sandbox; manual line-by-line audit of `AGENTS.md`, `CLAUDE.md`, both commit messages (`fc0e379c`, `75c39a00`), and author/committer noreply addresses against `.claude/rules/public-repository.md` passed |
| `gh issue view 139 --repo nick-vogel/stillstats`     | not run                                                                                                             | `EPERM` reading `~/.config/gh/config.yml` and no network in sandbox                                                                                                                                                                                                           |
| `git branch -a --list '*stillstats-<n>-*'`           | executed on live repo refs (`stillstats-139`, `stillstats-122`, `stillstats-99`, `stillstats-6`, `stillstats-1037`) | confirmed leading `*` matches both local and `remotes/origin/` refs and finds local-only in-flight worktree `stillstats-122-custom-layouts`                                                                                                                                   |
| Pipeline consumer trace                              | read `~/.claude/docs/worktrees.md`, `docs/merge-rules.md`, and the skills listed above                              | confirmed Finding 1 against `worktree-bootstrap/SKILL.md:34-36`, `docs/merge-rules.md:7-10`, and `epic-loop/references/workers/implement.md:14`; cleared all other candidates                                                                                                 |
| Tautology audit (Phase 4.5)                          | skipped                                                                                                             | branch adds no tests                                                                                                                                                                                                                                                          |
| Node version                                         | every pnpm command                                                                                                  | ran on Node 26.3.0 against the repo's `>=24.22.1 <25`: engine warning only                                                                                                                                                                                                    |

**Overall:** `AGENTS.md` and `CLAUDE.md` concisely establish the repository rules pointer and the transition to the per-ticket flow starting with the next Pro or billing epic, matching `~/.claude/docs/worktrees.md`, `/worktree-bootstrap`, and `/epic-loop` Step 0. Lint, typecheck, and manual public-repository checks pass, with zero CRITICAL, HIGH, or MEDIUM findings. One LOW finding remains on `AGENTS.md:11`, which directs the session starting the next Pro or billing epic to record its issue number "in that epic's first commit", whereas under the per-ticket flow starting an epic creates no code worktree or commit and the first commit happens in the epic's first ticket PR. Run `pnpm check:private` and `pnpm check:private --range origin/main..HEAD` outside the sandbox before merge; nothing in the diff blocks opening the PR.

## Approach decisions

- Keep `AGENTS.md` as the single source of truth for repository-wide agent rules and `CLAUDE.md` as a one-line `@AGENTS.md` import shim so both Claude Code (which auto-loads `CLAUDE.md`) and other agents (which auto-load `AGENTS.md`) read the same rules without duplicating them.
- Keep `git branch -a --list '*stillstats-<epic number>-*'` without `--no-merged origin/main`, because a freshly bootstrapped zero-commit epic branch is an ancestor of `origin/main` and `--no-merged` would wrongly exclude it.

## Confirmed Issues

### 1. `AGENTS.md:11` assigns the `First per-ticket epic:` edit to the epic-starting session's first commit, which does not exist in the per-ticket flow — LOW

- **Location:** `AGENTS.md:11`
- **Attribution:** introduced. `git show a1484921:AGENTS.md` fails (base has no `AGENTS.md`); `git log --oneline --reverse -S"First per-ticket epic:" a1484921..HEAD` names `75c39a00` (stillstats#139 code review 1: the flow starts with the next Pro or billing epic, and an epic with an epic branch keeps the epic-branch flow).
- **Real-world trigger:** Starting the next Pro or billing epic under the per-ticket flow through `/to-spec`, `/to-tickets`, `/worktree-bootstrap`, and `/epic-loop`. Starting a per-ticket epic creates no code worktree, branch, or commit in `stillstats`, and an `/epic-loop` implement worker on the first ticket builds only that ticket's acceptance criteria — so `First per-ticket epic: none yet.` can stay untouched on `main` after the Pro or billing epic starts or lands, leaving a later non-Pro epic on the epic-branch flow until someone edits the line by hand. LOW: internal workflow documentation with no user-facing or data impact and a trivial manual recovery.

**Evidence**

```markdown
**First per-ticket epic: none yet.** The session that starts the next Pro or billing epic writes its issue number here, as `stillstats#<n>`, in that epic's first commit. From then on, every epic without an epic branch runs the per-ticket flow.
```

**Failure mode** — traced across the live pipeline docs and repo rules:

1. Under `~/.claude/skills/worktree-bootstrap/SKILL.md:34-36`, an epic in the per-ticket flow gets "no code worktree, no branch, and no handoff" (only a Knowsmore vault worktree), and under `docs/merge-rules.md:7-10`, `main` requires a pull request with green CI and has no bypass actor. Thus "the session that starts the next Pro or billing epic" has no branch or commit in `stillstats`.
2. The epic's first code commit is made by its first ticket's lane (for example, the release-flag ticket from `~/.claude/skills/to-tickets/SKILL.md:44`), landing on `main` only when that ticket's PR merges. Under `~/.claude/skills/epic-loop/references/workers/prep.md:16` and `implement.md:14`, a ticket worker receives only its ticket reference and is instructed to "Build the acceptance criteria and only those", so unless the edit is scoped into the epic's first ticket (which `/to-spec` reads `AGENTS.md` to plan, per `~/.claude/skills/to-spec/SKILL.md:13`), `AGENTS.md` stays at `none yet` on `main`.

**Recommended fix**

```diff
-**First per-ticket epic: none yet.** The session that starts the next Pro or billing epic writes its issue number here, as `stillstats#<n>`, in that epic's first commit. From then on, every epic without an epic branch runs the per-ticket flow.
+**First per-ticket epic: none yet.** Include writing the epic's issue number here, as `stillstats#<n>`, in the next Pro or billing epic's first ticket, so its pull request updates `main`. From then on, every epic without an epic branch runs the per-ticket flow.
```

**Remediation brief**

- **Design intent:** `AGENTS.md` holds the repository's branch-flow cutover marker (`First per-ticket epic:`) so sessions can tell whether the next Pro or billing epic has started the per-ticket flow for all subsequent epics. Under the per-ticket flow, every repository change reaches `main` through a ticket pull request (never an epic branch or a direct push to `main`), so the marker edit belongs in the next Pro or billing epic's first ticket.
- **Full surface:** `AGENTS.md:11`. (`CLAUDE.md:1` imports `AGENTS.md` via `@AGENTS.md` and needs no change; no other file in the repository repeats this sentence.)
- **Must preserve:** The `**First per-ticket epic: none yet.**` marker, the `` `stillstats#<n>` `` reference format, the cutover rule ("every epic without an epic branch runs the per-ticket flow"), the literal `"per-ticket flow"` phrase read by `~/.claude/skills/epic-loop/SKILL.md:94`, and `.claude/rules/public-repository.md` compliance (checked by `pnpm lint`, `pnpm check:private`, and `pnpm check:private --range origin/main..HEAD`).
- **Do not touch:** `CLAUDE.md:1` (`@AGENTS.md` import shim — Dismissed item 1), `git branch -a --list '*stillstats-<epic number>-*'` at `AGENTS.md:9` (Dismissed items 2 to 4), and the `"per-ticket flow"` wording at `AGENTS.md:7` (Dismissed item 5).
- **Proof:** Inspect `AGENTS.md:11` to verify it assigns the update to the next Pro or billing epic's first ticket / pull request to `main` rather than an epic-starting commit, then run `pnpm lint && pnpm check:private && pnpm check:private --range origin/main..HEAD`.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `CLAUDE.md` (`@AGENTS.md`) alongside `AGENTS.md` in the repository root — intentional one-line Claude Code import shim so Claude Code auto-loads `AGENTS.md` while keeping `AGENTS.md` as the single source of truth; every pipeline skill (`epic-loop`, `worktree-bootstrap`, `to-spec`, `code-review`, `handoff`, `pr-review-remediate`) reads `AGENTS.md` first, so `CLAUDE.md` must stay.
- Leading `*` in `git branch -a --list '*stillstats-<epic number>-*'` (`AGENTS.md:9`) — load-bearing: tested on this repo, `git branch -a --list 'stillstats-139-*'` omits `remotes/origin/stillstats-139-per-ticket-flow` whereas `'*stillstats-139-*'` matches both local and remote-tracking refs, and the trailing `-` prevents numeric prefix collisions such as `5` matching `56`.
- Already-merged local branches still appearing in `git branch -a --list '*stillstats-<epic number>-*'` (`AGENTS.md:9`) — confirmed on `stillstats-99-revenue-only-view` (merged into `origin/main` in `c39f88ad` but not yet torn down), but filtering with `--no-merged origin/main` would wrongly hide freshly bootstrapped zero-commit epic branches, and landed epics do not take new tickets; omitting `--no-merged` is the right trade-off.
- Pre-rename `creator-analytics-<epic number>-*` branches excluded by `'*stillstats-<epic number>-*'` (`AGENTS.md:9`) — checked `creator-analytics-6-compliance-audit` and `creator-analytics-1037-make-stillstats-faster`: both sit 2400+ commits off `origin/main` on the pre-2026-11-27 private `archive` history, and per `.claude/rules/public-repository.md:27` and `~/.claude/skills/epic-loop/references/repos.md:26-30`, re-started epics are filed anew as `stillstats#<n>`.
- `AGENTS.md:7` containing `"per-ticket flow"` while `First per-ticket epic: none yet.` (`AGENTS.md:11`) interacting with `/epic-loop` Step 0 (`~/.claude/skills/epic-loop/SKILL.md:85-96`) — a pre-switch non-Pro epic bootstrapped through `/worktree-bootstrap` gets an integration worktree (`stillstats-<n>-*`), which `/epic-loop` Step 0 item 2 detects before item 3 reads `AGENTS.md`; without `/worktree-bootstrap`, per-ticket Step 0 stops on the missing vault worktree rather than running in the wrong flow.
- Home-relative path `~/.claude/docs/worktrees.md` in `AGENTS.md:7` against `.claude/rules/public-repository.md` — `public-repository.md:11` explicitly permits `~/` (matching `docs/release-notes.md:3`, `scripts/lib/local-env.mjs:8`, and `scripts/lib/with-env.mjs:10`), and the cited heading `"The per-ticket flow (trial)"` matches `~/.claude/docs/worktrees.md:85` verbatim.

## Minor / nits

None.

## Test quality

Branch adds no tests (only `AGENTS.md` and `CLAUDE.md` are added); Phase 4.5 tautology audit skipped.

## Before opening the PR

- **CI readiness:** `pnpm lint` (943 files) and `pnpm typecheck` (19 of 20 workspace projects) pass locally; `pnpm build`, `pnpm test`, and the image smoke run will execute in CI on the PR.
- **Commit hygiene:** Two clean commits (`fc0e379c`, `75c39a00`) with `stillstats#139` subjects and GitHub noreply author/committer addresses; tree was clean at review time. Run `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, and `pnpm check:private --stdin` (on PR title and body) outside the sandbox before merge (`docs/merge-rules.md:21-23`).
- **Likely reviewer asks:** Confirm `stillstats#139`'s GitHub issue text matches (unread here due to sandbox/no-network), and decide whether to take the one-line Finding 1 wording clarification in `AGENTS.md:11` before merge or leave it as-is.

## Verdict

**Ready to open PR** (once `pnpm check:private` and `pnpm check:private --range origin/main..HEAD` pass outside the sandbox). Zero CRITICAL, HIGH, or MEDIUM findings; Finding 1 is LOW and optional before merge.

## Remediation — 2026-12-02

| Finding | Commit     | Proof | Comments added | Verify verdict                                   |
| ------- | ---------- | ----- | -------------- | ------------------------------------------------ |
| 1 (LOW) | — deferred | —     | —              | not worked: LOW findings wait for Nick to opt in |

## Remediation — 2026-12-02, second pass

| Finding | Commit                                              | Proof                                                                                                                                                                             | Comments added | Verify verdict                                              |
| ------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------------------------------- |
| 1 (LOW) | `ff7578b1` stillstats#139 pre-PR review 1 finding 1 | read `AGENTS.md:11`: the edit sits in the epic's first ticket and reaches `main` through its pull request; `pnpm lint`, `pnpm check:private` and `--range origin/main..HEAD` pass | 0              | proved by reading (docs only); Nick opted in to the LOW fix |
