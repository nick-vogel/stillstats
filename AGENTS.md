# Stillstats

The rules for this repository are in `.claude/rules/`. Read `public-repository.md` first: everything a commit carries is published.

## Branch flow

**Stillstats moves to the per-ticket flow, starting with the next Pro or billing epic.** That epic and every epic that starts after it run the per-ticket flow: each ticket branches from `main` and reaches `main` through its own pull request, with no epic branch. The worktree rules hold the full flow: `~/.claude/docs/worktrees.md`, "The per-ticket flow (trial)".

**Every other epic runs the epic-branch flow.** That covers an epic already in flight, and an epic that starts before the next Pro or billing epic. An epic is in flight when its epic branch exists, which `git branch -a --list '*stillstats-<epic number>-*'` shows. Its tickets keep landing on that branch until the epic lands.

**First per-ticket epic: none yet.** The next Pro or billing epic's first ticket writes the epic's issue number here, as `stillstats#<n>`, and its pull request carries the line to `main`. The session that writes that epic's tickets puts this edit in the first ticket's acceptance criteria. From then on, every epic without an epic branch runs the per-ticket flow.
