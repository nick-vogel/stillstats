# Stillstats

The rules for this repository are in `.claude/rules/`. Read `public-repository.md` first: everything a commit carries is published.

## Branch flow

**Stillstats runs the per-ticket flow.** Each ticket branches from `main`, opens its own pull request to `main`, and merges through the merge owner. There is no epic branch. User-visible work sits behind the epic's release flag, off, until the epic is done. The worktree rules hold the full flow: `~/.claude/docs/worktrees.md`, "The per-ticket flow (trial)".

**The per-ticket flow starts with the next Pro or billing epic.** An epic already in flight keeps the epic-branch flow until it lands: its tickets keep landing on its epic branch, and the epic reaches `main` through one pull request.
