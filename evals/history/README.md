# History evals

Work that agents in this repository got wrong again and again, given to real Claude Code sessions and graded by scripts. They measure the text and tools an agent works with here: `AGENTS.md`, `.claude/rules/`, any skill under `.claude/skills/`, the `package.json` scripts and `scripts/`.

The tasks come from the maintainer's 1,736 Claude Code transcripts of this repository from 2026-11-27 to 2026-12-29. Each `grade.mjs` opens with the failure it stands for and how often it happened.

## Run them

```bash
pnpm evals:history --out ~/stillstats-evals --label before
```

- Each session is `claude -p` on the plan you are signed in to. A session billed to an API key stops the run.
- It runs the working tree as it is, uncommitted edits included. So edit `AGENTS.md`, a rule or a script, run it again with `--label after`, and compare the two.
- `--task <id>` picks tasks, `--trials` sets the runs of each (5), and `--jobs` how many sessions run at once (3). `--arm <commit>` runs a commit in place of the working tree.
- `--append-system-prompt-file <file>` adds to the system prompt. `--no-user` leaves out your own `~/.claude` settings, instructions, hooks and skills, which load by default because real sessions have them. A score depends on them, so compare runs from one machine only.
- `<out>/<label>/rows.jsonl` holds a row for each run, and `<task>-<trial>.jsonl` holds its stream. A stream can quote what the session read on your machine, so `--out` has to be outside the repository.

A few runs of a task are a direction, not a measurement: with 5 trials, 3/5 and 5/5 can come from the same agent.

## What a session can reach

It works in a throwaway copy with no git history, no remote and no `evals/`. It runs in `bypassPermissions`, as real ones do, inside Claude Code's sandbox: Bash writes only in the copy and reaches no host, no MCP server loads, and the file tools cannot write in your home folder. Docker is out of reach too, so no task may need Postgres.

## Add a task

A task is a folder in `tasks/`:

- `prompt.md`: what the agent is asked, in the words a real request would use. It never names the trap.
- `grade.mjs`: `grade({ shell, calls, answer, tree, start })` answers a list of `{ name, pass, detail }`, and the run passes when all of them do. Check that the work was done as well as that the failure stayed away, or an agent that does nothing passes. An optional `setup({ tree })` changes the copy before the session starts, and may answer the subject of the commit that holds the change.

A new task has to fail first. Run it, read the stream, and see that it fails the way the transcripts did, before you change anything to fix it.
