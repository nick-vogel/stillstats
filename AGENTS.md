# Stillstats

The rules for this repository are in `.claude/rules/`. Read `public-repository.md` first: everything a commit carries is published.

## Branch flow

**Stillstats moved from the epic-branch flow to the per-ticket flow on 2026-12-04 (Nick).** Before you cut a branch for an epic's ticket, run `pnpm flow '<tracker>#<epic number>'`, such as `pnpm flow 'stillstats#251'`: it prints the flow the epic runs and the branch its tickets start from. Under the per-ticket flow, each ticket reaches `main` through its own pull request, with no epic branch. The worktree rules hold each flow: `~/.claude/docs/worktrees.md`, "The per-ticket flow (trial)". The first per-ticket epic, creator-analytics#1037, keeps its issue in the private archive, `nick-vogel/creator-analytics`, since it was filed before 2026-11-27 (`.claude/rules/public-repository.md`, "The tracker"), and its tickets are filed here.

## Ideas

**An idea that isn't ready to build lives in GitHub Discussions, in the "Ideas" category, not as an open issue (Nick, 2026-12-28).** An issue search does not find them. List them with `gh api graphql -f query='{repository(owner:"nick-vogel",name:"stillstats"){discussions(first:100,states:OPEN){nodes{number title url category{name}}}}}'`. Read that list when Nick asks what ideas there are, and before you file an idea, so it is not filed twice. When Nick says an idea is ready, file it as an issue that links to its discussion, then close the discussion with a link to the issue. Discussions are public, so `.claude/rules/public-repository.md` holds there too.
