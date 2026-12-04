# Stillstats

The rules for this repository are in `.claude/rules/`. Read `public-repository.md` first: everything a commit carries is published.

## Branch flow

**Stillstats moves to the per-ticket flow, starting with creator-analytics#1037 (Nick, 2026-12-04).** That epic and every epic that starts after it run the per-ticket flow: each ticket branches from `main` and reaches `main` through its own pull request, with no epic branch. The worktree rules hold the full flow: `~/.claude/docs/worktrees.md`, "The per-ticket flow (trial)".

**Every other epic runs the epic-branch flow.** That covers an epic already in flight. An epic is in flight when its epic branch exists, which `git branch -a --list '*stillstats-<epic number>-*'` shows. Its tickets keep landing on that branch until the epic lands.

**First per-ticket epic: creator-analytics#1037**, making Stillstats faster. Its issue stays in the private archive, `nick-vogel/creator-analytics`, since it was filed before 2026-11-27 (`.claude/rules/public-repository.md`, "The tracker"), and its tickets are filed here. From then on, every epic without an epic branch runs the per-ticket flow.
