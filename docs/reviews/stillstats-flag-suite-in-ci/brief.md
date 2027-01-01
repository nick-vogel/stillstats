# Leave the suite under production's flag values to CI

It stands in for an issue. It comes from Nick's request of 2026-12-31 to find where this repository spends compute it need not.

## 1. What should change, and why?

Agents run the whole suite a second time on the Mac with `STILLSTATS_SUITE_FLAGS` set, though CI runs the same suite on every pull request and the merge waits for it. `AGENTS.md` should tell them to leave it to CI.

## 2. How will we know it works?

- [ ] What the paragraph says of CI is true: the job, what starts it, about how long it takes, and that the merge waits for it.
- [ ] An agent can still run one file under those values, to look into a failure of that job.
- [ ] No other rule or doc in this repository tells an agent to run that suite locally.

## 3. What must stay true?

- CI and the merge rules do not change.
- The plain suite still runs here before a commit.

## 4. What is the risk?

Low in code, since only `AGENTS.md` changes. It is a shared instruction, so Nick decides whether it lands. The harm to look for is a failure under production's values that nothing catches before the merge.
