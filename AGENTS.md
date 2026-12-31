# Stillstats

The rules for this repository are in `.claude/rules/`. Read `public-repository.md` first: everything a commit carries is published.

## Tests

`pnpm test <files>`, from the root, runs the `*.test.ts` files in an app's or a package's `src/` and `test/`. It starts Postgres in Docker only for a file that `packages/database/test/uses-postgres.ts` names, such as any in `apps/api`. It names none in `apps/web/src`, so those run without Docker. A throwaway test there is a `*.test.ts` file beside the code it tests, run the same way and deleted after. It needs no Vitest config of its own.

Leave the suite under production's flag values (`STILLSTATS_SUITE_FLAGS`) to CI. Its `flag-values` job runs it on every pull request, in about a minute, and the merge waits for it. Run a single file that way here when that job failed on it.

## Branch flow

**Stillstats moved from the epic-branch flow to the per-ticket flow on 2026-12-04 (Nick).** Before you cut a branch for an epic's ticket, run `pnpm flow '<tracker>#<epic number>'`, such as `pnpm flow 'stillstats#251'`: it prints the flow the epic runs and the branch its tickets start from. Under the per-ticket flow, each ticket reaches `main` through its own pull request, with no epic branch. The worktree rules hold each flow: `~/.claude/docs/worktrees.md`, "The per-ticket flow (trial)". The first per-ticket epic, creator-analytics#1037, keeps its issue in the private archive, `nick-vogel/creator-analytics`, since it was filed before 2026-11-27 (`.claude/rules/public-repository.md`, "The tracker"), and its tickets are filed here.

## The privacy policy

`apps/site/privacy.html` tells creators what Stillstats reads and stores, for how long, and who receives it. Tests hold a few facts in it, such as the hosts the extension asks for, and none checks that everything stored is listed. When a change stores something new (a column, a saved preference, browser storage, a cookie), reads something new from YouTube, keeps it for a different time, or sends it somewhere new, the policy needs a line. Nick approves its wording, so end your report with the line you propose and where it goes, even when a later ticket ships the screen.

## Ideas

**An idea that isn't ready to build lives in GitHub Discussions, in the "Ideas" category, not as an open issue (Nick, 2026-12-28).** An issue search does not find them. This lists the open ones, and only that category:

```bash
gh api graphql --paginate -f query='query($endCursor:String){repository(owner:"nick-vogel",name:"stillstats"){discussions(first:100,after:$endCursor,states:OPEN,categoryId:"DIC_kwDOV-Ttk84DOncO"){pageInfo{hasNextPage endCursor} nodes{id number title url}}}}'
```

- Read that list when Nick asks what ideas there are, and before you file an idea, so it is not filed twice.
- When Nick says an idea is ready, file it as an issue that links to its discussion. Then comment on the discussion with a link to the issue, and close it as resolved.
- Discussions are public and CI does not check them, so `.claude/rules/public-repository.md` holds there too: run `pnpm check:private --stdin` on the title and body before you post one.
