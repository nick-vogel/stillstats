# Stillstats

The rules for this repository are in `.claude/rules/`. Read `public-repository.md` first: everything a commit carries is published.

## Branch flow

**Stillstats moved to the per-ticket flow on 2026-12-04, starting with creator-analytics#1037 (Nick).** That epic and every epic that starts after that day run the per-ticket flow: each ticket branches from `main` and reaches `main` through its own pull request, with no epic branch. The worktree rules hold the full flow: `~/.claude/docs/worktrees.md`, "The per-ticket flow (trial)".

**Every other epic runs the epic-branch flow.** That covers an epic already in flight on 2026-12-04, other than creator-analytics#1037. An epic is in flight when its epic branch exists. The branch is named for the tracker that numbers the epic, so `git branch -a --list '*<tracker>-<epic number>-*'` shows it, with `creator-analytics` for an epic filed in the private archive and `stillstats` for one filed here. Its tickets keep landing on that branch until the epic lands.

**First per-ticket epic: creator-analytics#1037**, making Stillstats faster. It began on the epic-branch flow, and from 2026-12-04 each of its tickets branches from `main`, not from its epic branch `creator-analytics-1037-make-stillstats-faster`. Its issue stays in the private archive, `nick-vogel/creator-analytics`, since it was filed before 2026-11-27 (`.claude/rules/public-repository.md`, "The tracker"), and its tickets are filed here. From then on, every epic without an epic branch runs the per-ticket flow.
