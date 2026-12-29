# An eval of the mistakes agents repeat here

It stands in for an issue. Nick asked for it on 2026-12-29: find the failures that come back in the agent history, turn them into an eval that runs Claude Code itself on the subscription, and use it to score changes to the instructions, skills and tools.

## 1. What should change, and why?

A fix to `AGENTS.md`, a rule or a script is a guess today. `pnpm evals:history --out <dir>` gives ten tasks, taken from failures that came back in the transcripts, to real Claude Code sessions and grades each with a script. `evals/history/README.md` says how to run it, what a session can reach, and how to add a task.

## 2. How will we know it works?

- [ ] A run scores the working tree, uncommitted edits included, or the commit `--arm` names, and never changes either.
- [ ] A session works in a copy with no git history, no remote and no `evals/`.
- [ ] A session that anything but the signed-in plan pays for is ended at its first event, and the run stops.
- [ ] A run that is stopped, or that fails, leaves no session and no scratch folder behind, and starts none of the runs still to come.
- [ ] `--out` is refused when the results would land inside the repository, by any path that leads there.
- [ ] Each run writes one row and its stream. A session that times out or ends in an error is a failed row.
- [ ] A grader fails an agent that did nothing, and passes one that did the work without the failure the task is about.

## 3. What must stay true?

- No session reaches the network, this repository, the results, the transcripts, or the folders that hold credentials, by the harness's own settings. The user's own settings can widen that, and the README says so.
- No app code, CI workflow or existing test changes. CI runs the unit test alone and starts no session.
- Nothing from a real transcript is in the repository.

## 4. What is the risk?

Low. Only a local tool is added. The harm to look for is a session left running or billed to an API key, a stream written into the public repository, and a grader whose verdict is wrong, since a wrong score sends a change to the instructions the wrong way.
