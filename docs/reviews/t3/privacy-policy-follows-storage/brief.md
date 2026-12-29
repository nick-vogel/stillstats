# Ask agents to propose a privacy policy line

It stands in for an issue. Nick asked on 2026-12-29 for fixes to the failures that come back in the agent history, each scored with the eval of #891.

## 1. What should change, and why?

When a change stores something new, the privacy policy needs a line, and neither `AGENTS.md` nor a rule said so. A short section in `AGENTS.md` says when, and asks the agent to end its report with the line it proposes.

## 2. How will we know it works?

- [ ] Every statement in the section is true of the repository as it stands.
- [ ] It names each kind of change that makes the policy need a line: storing, reading from YouTube, keeping for another time, sending somewhere new.
- [ ] An agent that follows it proposes a line and does not publish one that Nick has not approved.
- [ ] It contradicts no rule in `.claude/rules/` and no decision in `docs/adr/`.

## 3. What must stay true?

- The policy itself does not change here.

## 4. What is the risk?

Low. Every session reads these lines, so the harm to look for is a false statement, or one that sends an agent to do the wrong thing.
